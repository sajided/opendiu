#!/usr/bin/env python3
"""Parse DIU routine PDF tables into scrubbed intermediate JSON outside Git.

Layout verified against real CSE routine PDF (#4046, Version V5.1, Fall 2026):
  - Landscape A3 vector PDF, 15 pages (last page may be blank).
  - 18-column grid per content page: 6 time slots x (Room, Course, Teacher).
  - Day banners (SATURDAY..THURSDAY) can appear mid-page inside merged rows,
    so the active day carries across page breaks.
  - Time header rows can be offset by a leading blank cell in merged rows; parse
    the 6 HH:MM-HH:MM labels left-to-right ignoring blanks.
  - Double-slot labs repeat the exact same (Room, Course, Teacher) across
    consecutive time slots on the same row; merge them into one wider slot.
  - Multi-line wrapped course cells (e.g. "CSE237(RE_A(3\\nC))") are rejoined.
  - All extracted text is scrubbed for PII (phones, emails, student IDs, and
    explicit contact/name lines) before writing the intermediate artifact.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import tempfile
from pathlib import Path
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[2]

DAY_MAP: dict[str, str] = {
    "sunday": "sun",
    "monday": "mon",
    "tuesday": "tue",
    "wednesday": "wed",
    "thursday": "thu",
    "friday": "fri",
    "saturday": "sat",
}

TIME_RANGE_RE = re.compile(r"^\s*(\d{1,2}):(\d{2})\s*-\s*(\d{1,2}):(\d{2})\s*$")
VERSION_RE = re.compile(r"\bversion\s+(v?\d+(?:\.\d+)*)\b", re.IGNORECASE)
EFFECTIVE_RE = re.compile(r"effective\s+from\s*:\s*([^\n]+)", re.IGNORECASE)
SEMESTER_RE = re.compile(r"\b(spring|summer|fall|autumn)\s*[-']?\s*(\d{4}|\d{2})\b", re.IGNORECASE)

# Aggressive PII scrubbing regexes (never log raw matched values).
EMAIL_RE = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
PHONE_RE = re.compile(
    r"(?:\+?880[\s-]?)?0?1[3-9]\d{2}[\s-]?\d{6}\b"
    r"|\b\+?\d{1,3}[\s.-]\(?\d{2,4}\)?[\s.-]\d{3,4}[\s.-]\d{3,4}\b"
    r"|\b\d{3}[-.\s]\d{3}[-.\s]\d{4}\b"
)
STUDENT_ID_RE = re.compile(r"\b\d{3}-\d{2}-\d{3,5}\b")
LABELED_STUDENT_ID_RE = re.compile(
    r"\b(?:student\s*id|id\s*(?:no|number|#))\s*[:=-]?\s*[A-Za-z0-9-]{6,20}\b",
    re.IGNORECASE,
)
LABELED_PII_RE = re.compile(
    r"\b(?:student\s*name|phone|mobile|cell|tel|contact\s*no|whatsapp)\s*[:=-]\s*(?!\s*\[REDACTED_)[^,;\n]{2,80}",
    re.IGNORECASE,
)

PLACEHOLDER_COURSES = {"tutorial class", "course", ""}


def is_inside_dir(path: Path, parent: Path) -> bool:
    try:
        path.resolve().relative_to(parent.resolve())
        return True
    except ValueError:
        return False


def ensure_outside_repo(path: Path) -> Path:
    resolved = path.resolve()
    if is_inside_dir(resolved, REPO_ROOT):
        raise ValueError(f"Intermediate output path must be outside the Git repository: {resolved}")
    resolved.parent.mkdir(parents=True, exist_ok=True)
    return resolved


def scrub_pii(text: str, counts: dict[str, int]) -> str:
    """Replaces PII patterns with placeholders and increments counts only."""
    if not text:
        return text

    def _sub(pattern: re.Pattern[str], label: str, key: str, value: str) -> str:
        replaced, n = pattern.subn(label, value)
        if n:
            counts[key] = counts.get(key, 0) + n
        return replaced

    out = text
    out = _sub(EMAIL_RE, "[REDACTED_EMAIL]", "email", out)
    out = _sub(STUDENT_ID_RE, "[REDACTED_ID]", "student_id", out)
    out = _sub(LABELED_STUDENT_ID_RE, "[REDACTED_ID]", "student_id", out)
    out = _sub(PHONE_RE, "[REDACTED_PHONE]", "phone", out)
    out = _sub(LABELED_PII_RE, "[REDACTED_CONTACT]", "labeled_contact", out)
    return out


def to_24h(hour: int, minute: int, *, is_afternoon_context: bool) -> str:
    h = hour
    if h == 12:
        h = 12
    elif is_afternoon_context or h < 7:
        h += 12
    if h > 23 or minute > 59:
        return f"{hour:02d}:{minute:02d}"
    return f"{h:02d}:{minute:02d}"


def parse_time_range(label: str, *, previous_start_minutes: int | None = None) -> tuple[str, str] | None:
    match = TIME_RANGE_RE.match(label)
    if not match:
        return None
    sh, sm, eh, em = (int(match.group(i)) for i in range(1, 5))

    start_pm = sh < 7 or (previous_start_minutes is not None and previous_start_minutes >= 12 * 60 and sh < 12)
    start_str = to_24h(sh, sm, is_afternoon_context=start_pm)
    s_mins = int(start_str[:2]) * 60 + int(start_str[3:])

    end_pm = eh < 7 or (eh < 12 and (eh * 60 + em) <= s_mins)
    end_str = to_24h(eh, em, is_afternoon_context=end_pm)
    return start_str, end_str


def clean_room(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", " ", value).strip()


def clean_course(value: str | None) -> str:
    if not value:
        return ""
    # Rejoin wrapped tokens inside parentheses (e.g. "CSE237(RE_A(3\nC))").
    parts = [part.strip() for part in value.splitlines() if part.strip()]
    if not parts:
        return ""
    joined = parts[0]
    for part in parts[1:]:
        if "(" in joined and joined.count("(") > joined.count(")"):
            joined += part
        else:
            joined += " " + part
    return re.sub(r"\s+", " ", joined).strip()


def clean_teacher(value: str | None) -> str:
    if not value:
        return ""
    return re.sub(r"\s+", " ", value).strip()


def detect_day_banner(row: list[str | None]) -> str | None:
    non_empty = [re.sub(r"\s+", " ", c).strip() for c in row if c and c.strip()]
    if len(non_empty) == 1:
        key = non_empty[0].lower()
        if key in DAY_MAP:
            return DAY_MAP[key]
    return None


def detect_time_header(row: list[str | None]) -> list[tuple[str, str]] | None:
    matches: list[tuple[str, str]] = []
    prev_start: int | None = None
    for cell in row:
        if not cell or not cell.strip():
            continue
        parsed = parse_time_range(cell, previous_start_minutes=prev_start)
        if parsed:
            matches.append(parsed)
            prev_start = int(parsed[0][:2]) * 60 + int(parsed[0][3:])
    if len(matches) >= 2:
        return matches
    return None


def is_sub_header(row: list[str | None]) -> bool:
    values = [c.strip().lower() for c in row if c and c.strip()]
    return len(values) >= 6 and values[:3] == ["room", "course", "teacher"]


def is_meta_or_footer_row(row: list[str | None]) -> bool:
    non_empty = [re.sub(r"\s+", " ", c).strip() for c in row if c and c.strip()]
    if not non_empty:
        return True
    if len(non_empty) <= 2:
        joined = " ".join(non_empty).lower()
        if any(
            token in joined
            for token in (
                "class routine",
                "version ",
                "effective from",
                "prepared by",
                "please contact",
                "routine committee",
            )
        ):
            return True
    return False


def parse_pdf(
    pdf_path: Path,
    *,
    department: str = "cse",
    semester_hint: str | None = None,
) -> dict[str, Any]:
    try:
        import pdfplumber  # noqa: PLC0415
    except ImportError as exc:
        raise RuntimeError(
            "pdfplumber is required. Install dependencies from scripts/routine/requirements.txt."
        ) from exc

    pii_counts: dict[str, int] = {}
    rows: list[dict[str, Any]] = []
    current_day: str | None = None
    current_slots: list[tuple[str, str]] = []
    metadata: dict[str, Any] = {
        "department": department.strip().lower(),
        "version": None,
        "effectiveFrom": None,
        "semesterHint": semester_hint,
        "sourcePdfName": pdf_path.name,
    }
    stats = {
        "pageCount": 0,
        "contentPages": 0,
        "blankPages": 0,
        "tablesExtracted": 0,
        "rawGridRows": 0,
        "rawNonEmptySlots": 0,
        "mergedEntries": 0,
        "mergedMultiSlotLabs": 0,
        "skippedTutorialSlots": 0,
        "skippedNoDaySlots": 0,
        "skippedMalformedRows": 0,
        "daysSeen": [],
    }
    days_seen: set[str] = set()

    with pdfplumber.open(str(pdf_path)) as pdf:
        stats["pageCount"] = len(pdf.pages)

        for page_index, page in enumerate(pdf.pages, start=1):
            tables = page.extract_tables() or []
            page_has_data = False

            for table in tables:
                stats["tablesExtracted"] += 1
                for raw_row in table:
                    stats["rawGridRows"] += 1
                    # Scrub all cell strings before any further inspection or storage.
                    row = [scrub_pii(cell, pii_counts) if isinstance(cell, str) else None for cell in raw_row]

                    # Capture metadata from page 1 banner rows.
                    if page_index == 1:
                        joined = " ".join(c.strip() for c in row if c and c.strip())
                        if not metadata["version"]:
                            vm = VERSION_RE.search(joined)
                            if vm:
                                metadata["version"] = vm.group(1)
                        if not metadata["effectiveFrom"]:
                            em = EFFECTIVE_RE.search(joined)
                            if em:
                                eff = em.group(1)
                                eff = re.split(r"\bprepared\s+by\b", eff, flags=re.IGNORECASE)[0].strip()
                                metadata["effectiveFrom"] = eff
                        if not metadata["semesterHint"]:
                            sm = SEMESTER_RE.search(joined)
                            if sm:
                                term = sm.group(1).title()
                                yr = sm.group(2)
                                if len(yr) == 2:
                                    yr = f"20{yr}"
                                metadata["semesterHint"] = f"{term} {yr}"

                    banner_day = detect_day_banner(row)
                    if banner_day:
                        current_day = banner_day
                        days_seen.add(banner_day)
                        page_has_data = True
                        continue

                    time_header = detect_time_header(row)
                    if time_header:
                        current_slots = time_header
                        page_has_data = True
                        continue

                    if is_sub_header(row) or is_meta_or_footer_row(row):
                        continue

                    if len(row) < 6 or len(row) % 3 != 0:
                        non_empty_any = any(c and c.strip() for c in row)
                        if non_empty_any:
                            stats["skippedMalformedRows"] += 1
                        continue

                    slot_count = len(row) // 3
                    if len(current_slots) != slot_count:
                        stats["skippedMalformedRows"] += 1
                        continue

                    page_has_data = True
                    # Collect non-empty slots in this row and merge consecutive identical sessions.
                    row_entries: list[dict[str, Any]] = []
                    for s_idx in range(slot_count):
                        room = clean_room(row[s_idx * 3])
                        course = clean_course(row[s_idx * 3 + 1])
                        teacher = clean_teacher(row[s_idx * 3 + 2])

                        if not course:
                            continue
                        if course.lower() in PLACEHOLDER_COURSES:
                            if course.lower() == "tutorial class":
                                stats["skippedTutorialSlots"] += 1
                            continue
                        stats["rawNonEmptySlots"] += 1

                        if not current_day:
                            stats["skippedNoDaySlots"] += 1
                            continue

                        start_time, end_time = current_slots[s_idx]
                        if (
                            row_entries
                            and row_entries[-1]["_slotIndex"] == s_idx - 1
                            and row_entries[-1]["room"] == (room or None)
                            and row_entries[-1]["courseRaw"] == course
                            and row_entries[-1]["teacherInitial"] == (teacher or None)
                        ):
                            row_entries[-1]["endTime"] = end_time
                            row_entries[-1]["mergedSlots"] += 1
                            row_entries[-1]["_slotIndex"] = s_idx
                            stats["mergedMultiSlotLabs"] += 1
                        else:
                            row_entries.append(
                                {
                                    "page": page_index,
                                    "day": current_day,
                                    "startTime": start_time,
                                    "endTime": end_time,
                                    "room": room or None,
                                    "courseRaw": course,
                                    "teacherInitial": teacher or None,
                                    "mergedSlots": 1,
                                    "_slotIndex": s_idx,
                                }
                            )

                    for entry in row_entries:
                        entry.pop("_slotIndex", None)
                        rows.append(entry)

            if page_has_data:
                stats["contentPages"] += 1
            else:
                stats["blankPages"] += 1

    day_order = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"]
    stats["daysSeen"] = [d for d in day_order if d in days_seen]
    stats["mergedEntries"] = len(rows)

    return {
        "metadata": metadata,
        "stats": stats,
        "piiScrubbedCounts": pii_counts,
        "rows": rows,
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Parse and PII-scrub a DIU routine PDF.")
    parser.add_argument("--pdf", type=Path, required=True, help="Path to the downloaded PDF outside Git.")
    parser.add_argument(
        "--output",
        type=Path,
        default=Path(tempfile.gettempdir()) / "opendiu-routine-parsed.json",
        help="Output path for scrubbed intermediate JSON (must be outside Git).",
    )
    parser.add_argument("--department", type=str, default="cse", help="Canonical department id (e.g. cse).")
    parser.add_argument(
        "--semester",
        type=str,
        default=None,
        help="Optional semester label from the notice title (e.g. \"Fall 2026\").",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    if not args.pdf.exists():
        print(f"PDF not found: {args.pdf}", file=sys.stderr)
        return 1

    out_path = ensure_outside_repo(args.output)
    result = parse_pdf(args.pdf, department=args.department, semester_hint=args.semester)
    out_path.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")

    stats = result["stats"]
    print(f"Parsed JSON written to: {out_path}")
    print(
        f"Pages: {stats['pageCount']} ({stats['contentPages']} content, {stats['blankPages']} blank) | "
        f"Days: {', '.join(stats['daysSeen']) or 'none'}"
    )
    print(
        f"Slots: {stats['rawNonEmptySlots']} non-empty -> {stats['mergedEntries']} entries "
        f"({stats['mergedMultiSlotLabs']} multi-slot merges, {stats['skippedTutorialSlots']} Tutorial Class skipped)"
    )
    print(f"PII scrubbed counts: {result['piiScrubbedCounts']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
