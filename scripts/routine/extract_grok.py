#!/usr/bin/env python3
"""Convert scrubbed routine rows into draft RoutineFile JSON via xAI Grok API.

Required environment variables:
  XAI_API_KEY   xAI API key (never hardcoded)
  XAI_MODEL     Model id to use (never assumed/hardcoded)

Optional environment variable:
  XAI_BASE_URL  Defaults to https://api.x.ai/v1

Outputs a draft JSON object matching docs/data.md and the RoutineFile schema
in src/app/(apps)/routine/types.ts. Ambiguous or unreadable cells are flagged
with null fields and unreadable=true instead of guessing.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_BASE_URL = "https://api.x.ai/v1"
VALID_DAYS = ("sun", "mon", "tue", "wed", "thu", "fri", "sat")

SYSTEM_PROMPT = """You convert scrubbed university class routine rows into strict JSON.
Return ONLY a JSON object with a single key "entries" containing an array of objects.
Output exactly one entry per input row, preserving the same order.

Each entry MUST have these exact keys:
- "day": one of "sun", "mon", "tue", "wed", "thu", "fri", "sat", or null if unreadable
- "startTime": 24-hour "HH:MM", or null if unreadable
- "endTime": 24-hour "HH:MM", or null if unreadable
- "courseCode": string like "CSE225" or "PHY101" (uppercase, no spaces), or null if unreadable
- "courseTitle": null (the PDF table does not list course titles; never invent titles)
- "room": string room label from the input, or null if missing
- "teacherInitial": string teacher initial from the input, or null if missing
- "batch": string batch/cohort like "69", "70", or "RE" (for retake sections), or null if unreadable
- "section": string section like "A", "B", "K", or null if unreadable
- "labGroup": string lab group like "1" or "2" (or "J1" if split like "69_J1" -> section "J", labGroup "1"), or null for non-split classes
- "unreadable": boolean (true ONLY if courseCode, batch, section, day, or times could not be reliably parsed)

Rules:
- Never invent or guess course titles, missing teachers, dates, or unclear values.
- For retake tags like "CSE237(RE_A(3C))", set courseCode="CSE237", batch="RE", section="A", labGroup="3C".
- For split lab tags like "CSE216(69_J1)", set courseCode="CSE216", batch="69", section="J", labGroup="1".
- For normal tags like "CSE225(69_A)", set courseCode="CSE225", batch="69", section="A", labGroup=null.
- Always copy "day", "startTime", "endTime", "room", and "teacherInitial" verbatim from the input row.
"""


def is_inside_dir(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def chunk_rows(rows: list[dict[str, Any]], chunk_size: int) -> list[list[dict[str, Any]]]:
    """Groups rows by day first, then splits into chunks of at most chunk_size."""
    by_day: dict[str, list[dict[str, Any]]] = {}
    for row in rows:
        day = str(row.get("day") or "unknown")
        by_day.setdefault(day, []).append(row)

    chunks: list[list[dict[str, Any]]] = []
    for day in (*VALID_DAYS, *[d for d in by_day if d not in VALID_DAYS]):
        day_rows = by_day.get(day) or []
        for i in range(0, len(day_rows), chunk_size):
            chunks.append(day_rows[i : i + chunk_size])
    return chunks


def extract_json_object(content: str) -> dict[str, Any]:
    text = content.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
    parsed = json.loads(text)
    if not isinstance(parsed, dict):
        raise ValueError(f"Expected JSON object from model, got {type(parsed).__name__}")
    return parsed


def call_xai_chat(
    rows: list[dict[str, Any]],
    *,
    api_key: str,
    model: str,
    base_url: str,
    timeout: int,
) -> list[dict[str, Any]]:
    payload = {
        "model": model,
        "temperature": 0,
        "response_format": {"type": "json_object"},
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {
                "role": "user",
                "content": json.dumps({"rows": rows}, ensure_ascii=False),
            },
        ],
    }
    url = f"{base_url.rstrip('/')}/chat/completions"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    choices = data.get("choices") or []
    if not choices:
        raise ValueError("xAI API returned empty choices.")
    content = str(choices[0].get("message", {}).get("content") or "")
    parsed = extract_json_object(content)
    entries = parsed.get("entries")
    if not isinstance(entries, list):
        raise ValueError("xAI API JSON response missing 'entries' array.")
    return entries


def normalize_entry(raw: dict[str, Any], source_row: dict[str, Any]) -> dict[str, Any]:
    """Anchors deterministic time/day/room/teacher fields from parse_pdf.py."""
    day = source_row.get("day") if source_row.get("day") in VALID_DAYS else raw.get("day")
    start_time = source_row.get("startTime") or raw.get("startTime")
    end_time = source_row.get("endTime") or raw.get("endTime")
    room = source_row.get("room")
    teacher = source_row.get("teacherInitial")

    course_code = raw.get("courseCode")
    if isinstance(course_code, str):
        course_code = course_code.strip().upper().replace(" ", "") or None
    else:
        course_code = None

    batch = raw.get("batch")
    batch = batch.strip() if isinstance(batch, str) and batch.strip() else None

    section = raw.get("section")
    section = section.strip() if isinstance(section, str) and section.strip() else None

    lab_group = raw.get("labGroup")
    lab_group = lab_group.strip() if isinstance(lab_group, str) and lab_group.strip() else None

    unreadable = bool(raw.get("unreadable")) or not (
        day in VALID_DAYS and start_time and end_time and course_code and batch and section
    )

    entry: dict[str, Any] = {
        "day": day if day in VALID_DAYS else None,
        "startTime": start_time if isinstance(start_time, str) else None,
        "endTime": end_time if isinstance(end_time, str) else None,
        "courseCode": course_code,
        "courseTitle": None,
        "room": room if isinstance(room, str) and room.strip() else None,
        "teacherInitial": teacher if isinstance(teacher, str) and teacher.strip() else None,
        "batch": batch,
        "section": section,
        "labGroup": lab_group,
    }
    if unreadable:
        entry["unreadable"] = True
    return entry


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Convert scrubbed routine rows via xAI Grok.")
    parser.add_argument("--input", type=Path, required=True, help="Scrubbed JSON produced by parse_pdf.py.")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(tempfile.gettempdir()) / "opendiu-routine-draft.json",
        help="Output path for draft RoutineFile JSON (defaults to temp dir outside Git).",
    )
    parser.add_argument("--department", type=str, default=None, help="Override department id.")
    parser.add_argument("--semester", type=str, default=None, help="Override semester label.")
    parser.add_argument("--chunk-size", type=int, default=120, help="Max rows per API request.")
    parser.add_argument("--timeout", type=int, default=90, help="Request timeout in seconds.")
    parser.add_argument(
        "--allow-repo-output",
        action="store_true",
        help="Allow writing output inside the Git repository (e.g. CI writing draft JSON).",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    api_key = os.environ.get("XAI_API_KEY", "").strip()
    model = os.environ.get("XAI_MODEL", "").strip()
    base_url = os.environ.get("XAI_BASE_URL", DEFAULT_BASE_URL).strip() or DEFAULT_BASE_URL

    if not api_key:
        print("Missing required env var: XAI_API_KEY", file=sys.stderr)
        return 1
    if not model:
        print("Missing required env var: XAI_MODEL", file=sys.stderr)
        return 1

    if is_inside_dir(args.output, REPO_ROOT) and not args.allow_repo_output:
        print(
            f"Refusing to write draft JSON inside Git without --allow-repo-output: {args.output}",
            file=sys.stderr,
        )
        return 1

    parsed = json.loads(args.input.read_text(encoding="utf-8"))
    meta = parsed.get("metadata") or {}
    rows = parsed.get("rows") or []
    department = (args.department or meta.get("department") or "").strip().lower()
    semester = (args.semester or meta.get("semesterHint") or "").strip()

    if not department:
        print("Missing department id; pass --department.", file=sys.stderr)
        return 1
    if not semester:
        print("Missing semester label; pass --semester.", file=sys.stderr)
        return 1

    chunks = chunk_rows(rows, max(1, args.chunk_size))
    all_entries: list[dict[str, Any]] = []
    unreadable_count = 0

    for idx, chunk in enumerate(chunks, start=1):
        print(f"Extracting chunk {idx}/{len(chunks)} ({len(chunk)} rows)...")
        try:
            raw_entries = call_xai_chat(
                chunk,
                api_key=api_key,
                model=model,
                base_url=base_url,
                timeout=args.timeout,
            )
        except (urllib.error.URLError, ValueError, json.JSONDecodeError, OSError) as exc:
            print(f"Chunk {idx} failed: {exc}", file=sys.stderr)
            return 1

        if len(raw_entries) != len(chunk):
            print(
                f"Warning: chunk {idx} returned {len(raw_entries)} entries for {len(chunk)} rows; "
                "flagging unmatched rows as unreadable.",
                file=sys.stderr,
            )

        for r_idx, source_row in enumerate(chunk):
            raw = raw_entries[r_idx] if r_idx < len(raw_entries) and isinstance(raw_entries[r_idx], dict) else {}
            entry = normalize_entry(raw, source_row)
            if entry.get("unreadable"):
                unreadable_count += 1
            all_entries.append(entry)

    draft: dict[str, Any] = {
        "department": department,
        "semester": semester,
        "sourceUpdatedAt": datetime.now(timezone.utc).date().isoformat(),
        "entries": all_entries,
    }

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(draft, indent=2) + "\n", encoding="utf-8")
    print(f"Draft routine written to: {args.output} ({len(all_entries)} entries, {unreadable_count} unreadable)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
