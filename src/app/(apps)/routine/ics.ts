import { scheduleSlot } from "./schedule";
import type { RoutineEntry } from "./types";

const CRLF = "\r\n";
const DAY_MS = 24 * 60 * 60 * 1000;
/** Asia/Dhaka is UTC+06:00 all year and has no daylight saving time. */
const DHAKA_OFFSET_MINUTES = 6 * 60;
const encoder = new TextEncoder();

type CivilDate = { year: number; month: number; day: number };

export type RoutineIcsOptions = {
  /** First date to include, as YYYY-MM-DD. Required; never guessed. */
  startDate: string;
  /** Last date to include, as YYYY-MM-DD. Required; never guessed. */
  endDate: string;
  /** Semester label used in event UIDs so exports remain stable. */
  semester?: string;
  /** Canonical department id used in event UIDs so exports remain stable. */
  department?: string;
  /** Calendar name shown by calendar apps. Defaults to "Class routine". */
  calendarName?: string;
  /** Timestamp for DTSTAMP. Defaults to the current time when called. */
  generatedAt?: Date;
};

export type RoutineIcsResult = {
  ics: string;
  exportedCount: number;
  skippedCount: number;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function parseIsoDate(value: string): CivilDate | null {
  const trimmed = value.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;
  const year = Number(trimmed.slice(0, 4));
  const month = Number(trimmed.slice(5, 7));
  const day = Number(trimmed.slice(8, 10));
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function dateToUtcMs(date: CivilDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

function utcMsToDate(ms: number): CivilDate {
  const date = new Date(ms);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

function formatLocalDateTime(date: CivilDate, minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${date.year}${pad2(date.month)}${pad2(date.day)}T${pad2(hours)}${pad2(mins)}00`;
}

/** Converts an Asia/Dhaka local date and time to an RFC 5545 UTC timestamp. */
function formatUtcFromDhaka(date: CivilDate, minutes: number): string {
  const localMs = Date.UTC(date.year, date.month - 1, date.day, Math.floor(minutes / 60), minutes % 60);
  const utc = new Date(localMs - DHAKA_OFFSET_MINUTES * 60_000);
  return `${utc.getUTCFullYear()}${pad2(utc.getUTCMonth() + 1)}${pad2(utc.getUTCDate())}T${pad2(utc.getUTCHours())}${pad2(utc.getUTCMinutes())}${pad2(utc.getUTCSeconds())}Z`;
}

function formatUtcStamp(date: Date): string {
  if (Number.isNaN(date.getTime())) throw new Error("generatedAt must be a valid date.");
  return `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`;
}

/** Escapes text values for RFC 5545 content lines. */
function escapeText(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Folds a content line to at most 75 octets without splitting UTF-8 characters. */
function foldLine(line: string): string {
  const chunks: string[] = [];
  let current = "";
  let currentBytes = 0;
  let limit = 75;

  for (const character of line) {
    const bytes = encoder.encode(character).length;
    if (current && currentBytes + bytes > limit) {
      chunks.push(current);
      current = character;
      currentBytes = bytes;
      limit = 74;
    } else {
      current += character;
      currentBytes += bytes;
    }
  }
  chunks.push(current);
  return chunks.join(`${CRLF} `);
}

function normalizeUidPart(value: string | null | undefined): string {
  return (value ?? "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function buildBaseUid(
  entry: RoutineEntry,
  options: { semester?: string; department?: string },
): string {
  return [
    "routine",
    normalizeUidPart(options.semester) || "semester",
    normalizeUidPart(options.department) || "dept",
    normalizeUidPart(entry.courseCode) || "class",
    normalizeUidPart(entry.day) || "day",
    normalizeUidPart(entry.startTime) || "start",
    normalizeUidPart(entry.endTime) || "end",
    normalizeUidPart(entry.room) || "noroom",
    normalizeUidPart(entry.teacherInitial) || "noteacher",
    normalizeUidPart(entry.batch) || "nobatch",
    normalizeUidPart(entry.section) || "nosection",
    normalizeUidPart(entry.labGroup) || "all",
  ].join("-");
}

function buildUid(baseUid: string, occurrence: number): string {
  return occurrence === 1 ? `${baseUid}@opendiu.local` : `${baseUid}-${occurrence}@opendiu.local`;
}

/**
 * Builds an RFC 5545 VCALENDAR for weekly recurring classes in Asia/Dhaka.
 *
 * Both dates are required so the caller must supply real semester dates from
 * the routine file rather than guessing. Unreadable entries, entries with
 * missing day or time fields, and entries whose first matching weekday falls
 * after endDate are skipped and counted.
 */
export function buildRoutineIcs(
  entries: RoutineEntry[],
  options: RoutineIcsOptions,
): RoutineIcsResult {
  const start = parseIsoDate(options.startDate);
  const end = parseIsoDate(options.endDate);
  if (!start || !end) {
    throw new Error("Start and end dates must be valid dates in YYYY-MM-DD format.");
  }
  const startUtc = dateToUtcMs(start);
  const endUtc = dateToUtcMs(end);
  if (startUtc > endUtc) {
    throw new Error("The end date must be on or after the start date.");
  }

  const dtstamp = formatUtcStamp(options.generatedAt ?? new Date());
  const calendarName = options.calendarName?.trim() || "Class routine";

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//OpenDIU//Routine//EN",
    "CALSCALE:GREGORIAN",
    "X-WR-TIMEZONE:Asia/Dhaka",
    `X-WR-CALNAME:${escapeText(calendarName)}`,
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Dhaka",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0600",
    "TZOFFSETTO:+0600",
    "TZNAME:+06",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  let exportedCount = 0;
  let skippedCount = 0;
  const startWeekday = new Date(startUtc).getUTCDay();
  const seenBaseUids = new Map<string, number>();

  for (const entry of entries) {
    const slot = scheduleSlot(entry);
    if (!slot) {
      skippedCount += 1;
      continue;
    }

    const firstOffsetDays = (slot.dayIndex - startWeekday + 7) % 7;
    const firstUtc = startUtc + firstOffsetDays * DAY_MS;
    if (firstUtc > endUtc) {
      skippedCount += 1;
      continue;
    }

    const firstDate = utcMsToDate(firstUtc);
    const weekCount = Math.floor((endUtc - firstUtc) / (7 * DAY_MS));
    const lastDate = utcMsToDate(firstUtc + weekCount * 7 * DAY_MS);

    const code = entry.courseCode?.trim() ?? "";
    const title = entry.courseTitle?.trim() ?? "";
    const summary = [code, title].filter(Boolean).join(" ") || "Class";
    const room = entry.room?.trim() ?? "";
    const teacher = entry.teacherInitial?.trim() ?? "";
    const batch = entry.batch?.trim() ?? "";
    const section = entry.section?.trim() ?? "";
    const labGroup = entry.labGroup?.trim() ?? "";
    const details = [
      teacher ? `Teacher: ${teacher}` : "",
      batch ? `Batch: ${batch}` : "",
      section ? `Section: ${section}` : "",
      labGroup ? `Lab group: ${labGroup}` : "",
    ].filter(Boolean);

    const baseUid = buildBaseUid(entry, {
      semester: options.semester,
      department: options.department,
    });
    const occurrence = (seenBaseUids.get(baseUid) ?? 0) + 1;
    seenBaseUids.set(baseUid, occurrence);

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${buildUid(baseUid, occurrence)}`);
    lines.push(`DTSTAMP:${dtstamp}`);
    lines.push(`DTSTART;TZID=Asia/Dhaka:${formatLocalDateTime(firstDate, slot.start)}`);
    lines.push(`DTEND;TZID=Asia/Dhaka:${formatLocalDateTime(firstDate, slot.end)}`);
    lines.push(`RRULE:FREQ=WEEKLY;UNTIL=${formatUtcFromDhaka(lastDate, slot.end)}`);
    lines.push(`SUMMARY:${escapeText(summary)}`);
    if (room) lines.push(`LOCATION:${escapeText(room)}`);
    if (details.length > 0) lines.push(`DESCRIPTION:${escapeText(details.join("\n"))}`);
    lines.push("END:VEVENT");
    exportedCount += 1;
  }

  lines.push("END:VCALENDAR");

  const ics = `${lines.map(foldLine).join(CRLF)}${CRLF}`;
  return { ics, exportedCount, skippedCount };
}
