#!/usr/bin/env python3
"""Deterministic QA harness for extracted OpenDIU RoutineFile JSON.

Checks:
  - Schema conformance matching docs/data.md and src/app/(apps)/routine/types.ts
  - Valid 24-hour times and startTime < endTime
  - Valid courseCode, room, and teacherInitial formats (warns on suspect typos)
  - Exact duplicate entries
  - Impossible overlaps (same room or same batch/section/labGroup)
  - PII leaks (phones, emails, student IDs) -> hard FAIL
  - Surviving [REDACTED_*] markers -> WARN for human review

Emits a machine-readable JSON summary (pass/warn/fail counts) and a concise
Markdown QA report suitable for a Draft PR description.
Exit code: 0 on pass/warn, 1 on fail.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
from collections import defaultdict
from pathlib import Path
from typing import Any

VALID_DAYS = ("sun", "mon", "tue", "wed", "thu", "fri", "sat")
TIME_RE = re.compile(r"^([01]\d|2[0-3]):([0-5]\d)$")
COURSE_CODE_RE = re.compile(r"^[A-Z]{2,5}-?\d{3}[A-Z]?$")
TEACHER_INITIAL_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._+-]{0,11}$")
ROOM_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\s()_./&-]{1,120}$")

# PII leak checks (hard FAIL if raw personal contact/ID patterns survive).
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(
    r"(?:\+?880[\s-]?)?0?1[3-9]\d{2}[\s-]?\d{6}\b"
    r"|\b\+?\d{1,3}[\s.-]\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}\b"
    r"|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b"
)
STUDENT_ID_RE = re.compile(r"\b\d{3}-\d{2}-\d{3,5}\b")
REDACTED_MARKER_RE = re.compile(r"\[REDACTED_[A-Z_]+\]")

ROUTINE_JSON_SCHEMA: dict[str, Any] = {
    "type": "object",
    "required": ["department", "semester", "entries"],
    "properties": {
        "department": {"type": "string", "minLength": 1},
        "name": {"type": "string"},
        "aliases": {"type": "array", "items": {"type": "string"}},
        "semester": {"type": "string", "minLength": 1},
        "sourceUpdatedAt": {"type": "string"},
        "semesterStart": {"type": "string"},
        "semesterEnd": {"type": "string"},
        "entries": {
            "type": "array",
            "items": {
                "type": "object",
                "required": [
                    "day",
                    "startTime",
                    "endTime",
                    "courseCode",
                    "courseTitle",
                    "room",
                    "teacherInitial",
                    "batch",
                    "section",
                ],
                "properties": {
                    "day": {"type": ["string", "null"], "enum": [*VALID_DAYS, None]},
                    "startTime": {"type": ["string", "null"]},
                    "endTime": {"type": ["string", "null"]},
                    "courseCode": {"type": ["string", "null"]},
                    "courseTitle": {"type": ["string", "null"]},
                    "room": {"type": ["string", "null"]},
                    "teacherInitial": {"type": ["string", "null"]},
                    "batch": {"type": ["string", "null"]},
                    "section": {"type": ["string", "null"]},
                    "labGroup": {"type": ["string", "null"]},
                    "unreadable": {"type": "boolean"},
                },
                "additionalProperties": False,
            },
        },
    },
    "additionalProperties": False,
}


def parse_minutes(value: Any) -> int | None:
    if not isinstance(value, str):
        return None
    match = TIME_RE.match(value.strip())
    if not match:
        return None
    return int(match.group(1)) * 60 + int(match.group(2))


def validate_schema(data: Any) -> list[str]:
    if not isinstance(data, dict):
        return ["Root JSON value must be an object."]
    try:
        import jsonschema  # noqa: PLC0415

        validator = jsonschema.Draft202012Validator(ROUTINE_JSON_SCHEMA)
        errors = sorted(validator.iter_errors(data), key=lambda err: list(err.path))
        return [
            f"Schema error at {'.'.join(str(p) for p in err.path) or '<root>'}: {err.message}"
            for err in errors
        ]
    except ImportError:
        errors: list[str] = []
        for field in ("department", "semester", "entries"):
            if field not in data:
                errors.append(f"Missing required top-level field: {field}")
        if not isinstance(data.get("entries"), list):
            errors.append("Field 'entries' must be a list.")
        return errors


def _norm(value: Any) -> str:
    return re.sub(r"\s+", " ", str(value or "").strip().lower())


def scan_for_pii(data: Any) -> tuple[list[str], list[str]]:
    """Returns (fail_messages, warn_messages) without printing raw matched values."""
    fails: list[str] = []
    warns: list[str] = []
    blob = json.dumps(data, ensure_ascii=False)
    for label, pattern in (
        ("email address", EMAIL_RE),
        ("phone number", PHONE_RE),
        ("student ID", STUDENT_ID_RE),
    ):
        count = len(pattern.findall(blob))
        if count:
            fails.append(f"Potential PII leak detected: {count} {label}(s) found in routine JSON.")
    redacted_count = len(REDACTED_MARKER_RE.findall(blob))
    if redacted_count:
        warns.append(f"Found {redacted_count} [REDACTED_*] placeholder(s) requiring manual review.")
    return fails, warns


def _check_overlaps(
    buckets: dict[tuple[str, ...], list[tuple[int, int, int, dict[str, Any]]]],
    *,
    label: str,
    issues: list[dict[str, str]],
) -> None:
    for key, slots in buckets.items():
        slots.sort(key=lambda item: (item[0], item[1]))
        prev_start, prev_end, prev_idx, prev_entry = slots[0]
        for start, end, idx, entry in slots[1:]:
            if start < prev_end:
                key_text = " / ".join(key)
                issues.append(
                    {
                        "severity": "warn",
                        "rule": f"overlap_{label}",
                        "message": (
                            f"Overlapping {label} ({key_text}): "
                            f"entry #{prev_idx} ({prev_entry.get('courseCode')}, {prev_entry.get('startTime')}-{prev_entry.get('endTime')}) "
                            f"and entry #{idx} ({entry.get('courseCode')}, {entry.get('startTime')}-{entry.get('endTime')})."
                        ),
                    }
                )
            if end > prev_end:
                prev_start, prev_end, prev_idx, prev_entry = start, end, idx, entry


def validate_routine(data: Any) -> dict[str, Any]:
    issues: list[dict[str, str]] = []

    for msg in validate_schema(data):
        issues.append({"severity": "fail", "rule": "schema", "message": msg})

    pii_fails, pii_warns = scan_for_pii(data)
    for msg in pii_fails:
        issues.append({"severity": "fail", "rule": "pii_leak", "message": msg})
    for msg in pii_warns:
        issues.append({"severity": "warn", "rule": "redacted_marker", "message": msg})

    entries = data.get("entries") if isinstance(data, dict) and isinstance(data.get("entries"), list) else []
    unreadable_rows: list[str] = []
    seen_duplicates: dict[tuple[str, ...], int] = {}
    room_buckets: dict[tuple[str, ...], list[tuple[int, int, int, dict[str, Any]]]] = defaultdict(list)
    section_buckets: dict[tuple[str, ...], list[tuple[int, int, int, dict[str, Any]]]] = defaultdict(list)
    valid_entries = 0

    for idx, entry in enumerate(entries, start=1):
        if not isinstance(entry, dict):
            issues.append({"severity": "fail", "rule": "entry_type", "message": f"Entry #{idx} is not an object."})
            continue

        day = entry.get("day")
        start_raw = entry.get("startTime")
        end_raw = entry.get("endTime")
        course = entry.get("courseCode")
        room = entry.get("room")
        teacher = entry.get("teacherInitial")
        batch = entry.get("batch")
        section = entry.get("section")
        lab_group = entry.get("labGroup")
        is_unreadable = bool(entry.get("unreadable"))

        if is_unreadable:
            unreadable_rows.append(
                f"#{idx}: {course or 'unknown'} | day={day or '?'} {start_raw or '?'}-{end_raw or '?'} | room={room or '?'}"
            )
            issues.append(
                {
                    "severity": "warn",
                    "rule": "unreadable_entry",
                    "message": f"Entry #{idx} flagged unreadable ({course or 'unknown'}).",
                }
            )
            continue

        entry_ok = True
        if day not in VALID_DAYS:
            issues.append(
                {
                    "severity": "fail",
                    "rule": "invalid_day",
                    "message": f"Entry #{idx} has invalid day: {day!r}.",
                }
            )
            entry_ok = False

        start_min = parse_minutes(start_raw)
        end_min = parse_minutes(end_raw)
        if start_min is None or end_min is None:
            issues.append(
                {
                    "severity": "fail",
                    "rule": "invalid_time",
                    "message": f"Entry #{idx} ({course}) has invalid time range: {start_raw!r}-{end_raw!r}.",
                }
            )
            entry_ok = False
        elif end_min <= start_min:
            issues.append(
                {
                    "severity": "fail",
                    "rule": "time_order",
                    "message": f"Entry #{idx} ({course}) has startTime >= endTime: {start_raw}-{end_raw}.",
                }
            )
            entry_ok = False

        if not isinstance(course, str) or not COURSE_CODE_RE.match(course.strip()):
            issues.append(
                {
                    "severity": "warn",
                    "rule": "suspect_course_code",
                    "message": f"Entry #{idx} has unusual courseCode format: {course!r}.",
                }
            )

        if room is not None and (not isinstance(room, str) or not ROOM_RE.match(room.strip())):
            issues.append(
                {
                    "severity": "warn",
                    "rule": "suspect_room",
                    "message": f"Entry #{idx} ({course}) has unusual room format: {room!r}.",
                }
            )
        elif room is None:
            issues.append(
                {
                    "severity": "warn",
                    "rule": "missing_room",
                    "message": f"Entry #{idx} ({course}) has null room.",
                }
            )

        if teacher is None or not str(teacher).strip():
            issues.append(
                {
                    "severity": "warn",
                    "rule": "missing_teacher",
                    "message": f"Entry #{idx} ({course}) has missing teacherInitial.",
                }
            )
        elif not TEACHER_INITIAL_RE.match(str(teacher).strip()):
            issues.append(
                {
                    "severity": "warn",
                    "rule": "suspect_teacher_initial",
                    "message": f"Entry #{idx} ({course}) has unusual teacherInitial: {teacher!r}.",
                }
            )

        dup_key = (
            _norm(day),
            _norm(start_raw),
            _norm(end_raw),
            _norm(course),
            _norm(room),
            _norm(teacher),
            _norm(batch),
            _norm(section),
            _norm(lab_group),
        )
        if dup_key in seen_duplicates:
            issues.append(
                {
                    "severity": "warn",
                    "rule": "duplicate_entry",
                    "message": (
                        f"Entry #{idx} duplicates entry #{seen_duplicates[dup_key]} "
                        f"({course}, {day} {start_raw}-{end_raw}, room {room}, {batch}_{section})."
                    ),
                }
            )
        else:
            seen_duplicates[dup_key] = idx

        if entry_ok and start_min is not None and end_min is not None and isinstance(day, str):
            valid_entries += 1
            if isinstance(room, str) and room.strip():
                room_buckets[(day, _norm(room))].append((start_min, end_min, idx, entry))
            if (
                isinstance(batch, str)
                and batch.strip()
                and batch.strip().upper() != "RE"
                and isinstance(section, str)
                and section.strip()
            ):
                section_key = (day, _norm(batch), _norm(section), _norm(lab_group) or "all")
                section_buckets[section_key].append((start_min, end_min, idx, entry))

    _check_overlaps(room_buckets, label="room", issues=issues)
    _check_overlaps(section_buckets, label="section", issues=issues)

    fail_count = sum(1 for item in issues if item["severity"] == "fail")
    warn_count = sum(1 for item in issues if item["severity"] == "warn")
    status = "fail" if fail_count > 0 else ("warn" if warn_count > 0 else "pass")

    return {
        "status": status,
        "entryCount": len(entries),
        "validEntries": valid_entries,
        "unreadableCount": len(unreadable_rows),
        "passCount": valid_entries,
        "warnCount": warn_count,
        "failCount": fail_count,
        "unreadableRows": unreadable_rows,
        "issues": issues,
    }


def render_markdown_report(result: dict[str, Any], *, department: str, semester: str) -> str:
    lines = [
        f"## Routine QA report ({department.upper()} — {semester})",
        "",
        "| Metric | Value |",
        "| --- | --- |",
        f"| Status | **{result['status'].upper()}** |",
        f"| Total entries | {result['entryCount']} |",
        f"| Valid entries | {result['validEntries']} |",
        f"| Unreadable entries | {result['unreadableCount']} |",
        f"| Warnings | {result['warnCount']} |",
        f"| Failures | {result['failCount']} |",
        "",
    ]

    fails = [i for i in result["issues"] if i["severity"] == "fail"]
    warns = [i for i in result["issues"] if i["severity"] == "warn"]

    if fails:
        lines.append("### Failures (must fix before merge)")
        lines.append("")
        for item in fails[:50]:
            lines.append(f"- `{item['rule']}`: {item['message']}")
        if len(fails) > 50:
            lines.append(f"- ...and {len(fails) - 50} more failure(s).")
        lines.append("")

    if warns:
        lines.append("### Warnings / suspect typos / review notes")
        lines.append("")
        for item in warns[:50]:
            lines.append(f"- `{item['rule']}`: {item['message']}")
        if len(warns) > 50:
            lines.append(f"- ...and {len(warns) - 50} more warning(s).")
        lines.append("")

    if result["unreadableRows"]:
        lines.append("### Unreadable or skipped slots")
        lines.append("")
        for row in result["unreadableRows"][:50]:
            lines.append(f"- {row}")
        if len(result["unreadableRows"]) > 50:
            lines.append(f"- ...and {len(result['unreadableRows']) - 50} more unreadable row(s).")
        lines.append("")

    if not fails and not warns:
        lines.append("All deterministic checks passed with no warnings.")
        lines.append("")

    return "\n".join(lines)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Validate a draft RoutineFile JSON and emit QA reports.")
    parser.add_argument("--input", type=Path, required=True, help="Draft RoutineFile JSON to validate.")
    parser.add_argument(
        "--json-report",
        type=Path,
        default=Path(tempfile.gettempdir()) / "opendiu-routine-qa.json",
        help="Output path for machine-readable QA JSON.",
    )
    parser.add_argument(
        "--md-report",
        type=Path,
        default=Path(tempfile.gettempdir()) / "opendiu-routine-qa.md",
        help="Output path for concise Markdown QA report.",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.input.exists():
        print(f"Input JSON not found: {args.input}", file=sys.stderr)
        return 1

    data = json.loads(args.input.read_text(encoding="utf-8"))
    result = validate_routine(data)
    department = str(data.get("department") or "unknown") if isinstance(data, dict) else "unknown"
    semester = str(data.get("semester") or "unknown") if isinstance(data, dict) else "unknown"
    markdown = render_markdown_report(result, department=department, semester=semester)

    args.json_report.parent.mkdir(parents=True, exist_ok=True)
    args.json_report.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    args.md_report.parent.mkdir(parents=True, exist_ok=True)
    args.md_report.write_text(markdown, encoding="utf-8")

    print(
        f"QA status={result['status']} entries={result['entryCount']} "
        f"valid={result['validEntries']} unreadable={result['unreadableCount']} "
        f"warnings={result['warnCount']} failures={result['failCount']}"
    )
    print(f"JSON report: {args.json_report}")
    print(f"Markdown report: {args.md_report}")
    return 1 if result["status"] == "fail" else 0


if __name__ == "__main__":
    raise SystemExit(main())
