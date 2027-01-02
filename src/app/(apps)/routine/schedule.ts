import { ROUTINE_DAYS, type RoutineDay, type RoutineEntry, type RoutineFile } from "./types";

export const DAY_LABELS: Record<RoutineDay, string> = {
  sun: "Sunday",
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
};

export type ScheduleSlot = {
  day: RoutineDay;
  dayIndex: number;
  start: number;
  end: number;
};

export type TimeRange = { start: number; end: number };

export type SplitSchedule = {
  readable: RoutineEntry[];
  unreadable: RoutineEntry[];
};

export type StudentFilter = {
  department: string;
  batch: string;
  section: string;
  /** Optional lab group. Leave out to include every group. */
  labGroup?: string;
};

export type DaySchedule = {
  day: RoutineDay;
  dayLabel: string;
  classes: RoutineEntry[];
  /** Class in progress at the given time, if any. */
  current: RoutineEntry | null;
  /** Next class that starts after the given time, if any. */
  next: RoutineEntry | null;
  /** Room of the next class, or null when unknown or there is no next class. */
  nextRoom: string | null;
  /** Free gaps between today's classes, in minutes after midnight. */
  gaps: TimeRange[];
};

export type WeekScheduleDay = {
  day: RoutineDay;
  dayLabel: string;
  classes: RoutineEntry[];
};

export type FreeRoomsResult = {
  /** Departments whose routine files were included in this calculation. */
  checkedDepartments: string[];
  freeRooms: string[];
  occupiedRooms: string[];
  /** Rooms left out because a related routine entry was unreadable. */
  uncertainRooms: string[];
  /** Number of currently ongoing classes whose room is unknown (null or blank). */
  unknownRoomCount: number;
};

const DEPARTMENT_ALIASES: Record<string, string[]> = {
  cse: ["computer science and engineering"],
  swe: ["software engineering"],
  eee: ["electrical and electronic engineering"],
  bba: ["business administration", "bachelor of business administration"],
  ce: ["civil engineering"],
  eng: ["english"],
  law: ["law"],
  pharma: ["pharmacy"],
};

const TERM_ORDER: Record<string, number> = {
  spring: 1,
  summer: 2,
  fall: 3,
  autumn: 3,
};

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

export function normalizeSemester(value: string | null | undefined): string {
  return normalize(value).replace(/\s+/g, " ");
}

/** Normalizes free-text department input (case, punctuation, spacing, and "&"). */
export function normalizeDepartment(value: string | null | undefined): string {
  return normalize(value)
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:department|dept) of /, "");
}

function compactKey(value: string): string {
  return value.replace(/\s+/g, "");
}

function departmentMatches(routine: RoutineFile, query: string): boolean {
  const wanted = normalizeDepartment(query);
  if (!wanted) return false;
  const wantedCompact = compactKey(wanted);

  const deptKey = normalizeDepartment(routine.department);
  const candidates = [
    routine.department,
    routine.name,
    ...(routine.aliases ?? []),
    ...(DEPARTMENT_ALIASES[deptKey] ?? []),
    ...(DEPARTMENT_ALIASES[compactKey(deptKey)] ?? []),
  ];

  for (const candidate of candidates) {
    const normalized = normalizeDepartment(candidate);
    if (!normalized) continue;
    if (normalized === wanted || compactKey(normalized) === wantedCompact) {
      return true;
    }
  }
  return false;
}

function parseSemesterRank(label: string): { year: number; term: number } | null {
  const cleaned = normalizeSemester(label);
  const match = /\b(spring|summer|fall|autumn)\b[^0-9]*'?(\d{2}|\d{4})\b/.exec(cleaned);
  if (!match) return null;
  const term = TERM_ORDER[match[1]] ?? 0;
  const rawYear = Number(match[2]);
  const year = match[2].length === 2 ? 2000 + rawYear : rawYear;
  return { year, term };
}

function isoDateFromDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function isIsoDate(value: string | undefined): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim());
}

type SemesterGroup = {
  key: string;
  label: string;
  files: RoutineFile[];
  latestStart: string;
  latestEnd: string;
  latestUpdated: string;
  rank: { year: number; term: number } | null;
};

function groupBySemester(routines: RoutineFile[]): SemesterGroup[] {
  const groups = new Map<string, SemesterGroup>();
  for (const routine of routines) {
    const label = clean(routine.semester);
    if (!label) continue;
    const key = normalizeSemester(label);
    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        label,
        files: [],
        latestStart: "",
        latestEnd: "",
        latestUpdated: "",
        rank: parseSemesterRank(label),
      };
      groups.set(key, group);
    }
    group.files.push(routine);
    const start = isIsoDate(routine.semesterStart) ? routine.semesterStart.trim() : "";
    const end = isIsoDate(routine.semesterEnd) ? routine.semesterEnd.trim() : "";
    const updated = clean(routine.sourceUpdatedAt) ?? "";
    if (start && start > group.latestStart) group.latestStart = start;
    if (end && end > group.latestEnd) group.latestEnd = end;
    if (updated && updated > group.latestUpdated) group.latestUpdated = updated;
  }

  return [...groups.values()].sort((a, b) => {
    if (a.latestStart && b.latestStart && a.latestStart !== b.latestStart) {
      return b.latestStart.localeCompare(a.latestStart);
    }
    if (a.latestEnd && b.latestEnd && a.latestEnd !== b.latestEnd) {
      return b.latestEnd.localeCompare(a.latestEnd);
    }
    if (a.latestUpdated && b.latestUpdated && a.latestUpdated !== b.latestUpdated) {
      return b.latestUpdated.localeCompare(a.latestUpdated);
    }
    if (a.rank && b.rank) {
      if (a.rank.year !== b.rank.year) return b.rank.year - a.rank.year;
      if (a.rank.term !== b.rank.term) return b.rank.term - a.rank.term;
    }
    return b.label.localeCompare(a.label);
  });
}

/** Unique semester labels from the loaded routine files, sorted latest first. */
export function availableSemesters(routines: RoutineFile[]): string[] {
  return groupBySemester(routines).map((group) => group.label);
}

/** Filters routine files to a single semester label. */
export function routinesForSemester(routines: RoutineFile[], semester: string): RoutineFile[] {
  const wanted = normalizeSemester(semester);
  if (!wanted) return [];
  return routines.filter((routine) => normalizeSemester(routine.semester) === wanted);
}

/** Picks the active semester for the given date, or the latest semester available. */
export function pickDefaultSemester(routines: RoutineFile[], now?: Date | null): string {
  const groups = groupBySemester(routines);
  if (groups.length === 0) return "";

  if (now) {
    const today = isoDateFromDate(now);
    const active = groups.find((group) =>
      group.files.some((file) => {
        const start = isIsoDate(file.semesterStart) ? file.semesterStart.trim() : "";
        const end = isIsoDate(file.semesterEnd) ? file.semesterEnd.trim() : "";
        return Boolean(start && end && start <= today && today <= end);
      }),
    );
    if (active) return active.label;
  }

  return groups[0].label;
}

function normalizeInitial(value: string | null | undefined): string {
  return normalize(value).replace(/[.\s-]+/g, "");
}

function clean(value: string | null | undefined): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed || null;
}

export function isRoutineDay(value: unknown): value is RoutineDay {
  return typeof value === "string" && (ROUTINE_DAYS as readonly string[]).includes(value);
}

/** Parses a 24-hour "HH:MM" time into minutes after midnight, or null if unreadable. */
export function parseTime(value: string | null | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function formatTime(minutes: number): string {
  const total = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const hours24 = Math.floor(total / 60);
  const mins = total % 60;
  const suffix = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 || 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${suffix}`;
}

export function formatTimeRange(start: number, end: number): string {
  return `${formatTime(start)} to ${formatTime(end)}`;
}

export function dayFromDate(date: Date): RoutineDay {
  return ROUTINE_DAYS[date.getDay()] ?? "sun";
}

export function minutesFromDate(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

/**
 * Turns an entry's day and times into a usable slot. Returns null for rows
 * marked unreadable or with missing or invalid times, so callers never guess.
 */
export function scheduleSlot(entry: RoutineEntry): ScheduleSlot | null {
  if (entry.unreadable) return null;
  if (!isRoutineDay(entry.day)) return null;
  const start = parseTime(entry.startTime);
  const end = parseTime(entry.endTime);
  if (start === null || end === null || end <= start) return null;
  return { day: entry.day, dayIndex: ROUTINE_DAYS.indexOf(entry.day), start, end };
}

/** A time label such as "9:50 AM to 11:20 AM", or null when unreadable. */
export function entryTimeLabel(entry: RoutineEntry): string | null {
  const slot = scheduleSlot(entry);
  return slot ? formatTimeRange(slot.start, slot.end) : null;
}

function compareReadable(a: RoutineEntry, b: RoutineEntry): number {
  const slotA = scheduleSlot(a);
  const slotB = scheduleSlot(b);
  if (!slotA || !slotB) return 0;
  return (
    slotA.dayIndex - slotB.dayIndex ||
    slotA.start - slotB.start ||
    slotA.end - slotB.end ||
    normalize(a.courseCode).localeCompare(normalize(b.courseCode)) ||
    normalize(a.room).localeCompare(normalize(b.room))
  );
}

/** Splits entries into readable slots sorted by week, and unreadable rows. */
export function splitSchedule(entries: RoutineEntry[]): SplitSchedule {
  const readable: RoutineEntry[] = [];
  const unreadable: RoutineEntry[] = [];
  for (const entry of entries) {
    if (scheduleSlot(entry)) readable.push(entry);
    else unreadable.push(entry);
  }
  readable.sort(compareReadable);
  return { readable, unreadable };
}

export function routinesForDepartment(routines: RoutineFile[], department: string): RoutineFile[] {
  if (!normalizeDepartment(department)) return [];
  return routines.filter((routine) => departmentMatches(routine, department));
}

function labGroupMatches(entryGroup: string | null | undefined, wanted: string): boolean {
  const group = normalize(entryGroup);
  return !group || group === wanted;
}

/** Filters entries strictly matching one student's profile, or returns empty if details are missing. */
export function filterStudentClasses(routines: RoutineFile[], filter: StudentFilter): RoutineEntry[] {
  const batch = normalize(filter.batch);
  const section = normalize(filter.section);
  if (!normalizeDepartment(filter.department) || !batch || !section) return [];

  const group = normalize(filter.labGroup);
  const entries = routinesForDepartment(routines, filter.department).flatMap((routine) => routine.entries);

  return entries.filter((entry) => {
    if (normalize(entry.batch) !== batch || normalize(entry.section) !== section) return false;
    return !group || labGroupMatches(entry.labGroup, group);
  });
}

/** Today's classes, current and next class, next room and free gaps. */
export function scheduleForDay(entries: RoutineEntry[], date: Date): DaySchedule {
  const day = dayFromDate(date);
  const nowMinutes = minutesFromDate(date);
  const classes = splitSchedule(entries).readable.filter((entry) => scheduleSlot(entry)?.day === day);

  let current: RoutineEntry | null = null;
  let next: RoutineEntry | null = null;
  for (const entry of classes) {
    const slot = scheduleSlot(entry);
    if (!slot) continue;
    if (slot.start <= nowMinutes && nowMinutes < slot.end && current === null) current = entry;
    if (slot.start > nowMinutes && next === null) next = entry;
  }

  const gaps: TimeRange[] = [];
  let latestEnd: number | null = null;
  for (const entry of classes) {
    const slot = scheduleSlot(entry);
    if (!slot) continue;
    if (latestEnd !== null && slot.start > latestEnd) {
      gaps.push({ start: latestEnd, end: slot.start });
    }
    latestEnd = latestEnd === null ? slot.end : Math.max(latestEnd, slot.end);
  }

  return {
    day,
    dayLabel: DAY_LABELS[day],
    classes,
    current,
    next,
    nextRoom: next ? clean(next.room) : null,
    gaps,
  };
}

/** Readable entries grouped by day in week order. Days with no classes are left out. */
export function weekSchedule(entries: RoutineEntry[]): WeekScheduleDay[] {
  const { readable } = splitSchedule(entries);
  const days: WeekScheduleDay[] = [];
  for (const day of ROUTINE_DAYS) {
    const classes = readable.filter((entry) => scheduleSlot(entry)?.day === day);
    if (classes.length > 0) days.push({ day, dayLabel: DAY_LABELS[day], classes });
  }
  return days;
}

/** All classes matching a teacher initial across the loaded routines. */
export function findTeacherClasses(routines: RoutineFile[], initial: string): RoutineEntry[] {
  const query = normalizeInitial(initial);
  if (!query) return [];
  const matches = routines
    .flatMap((routine) => routine.entries)
    .filter((entry) => {
      const entryInitial = normalizeInitial(entry.teacherInitial);
      return entryInitial.length > 0 && entryInitial.startsWith(query);
    });
  const { readable, unreadable } = splitSchedule(matches);
  return [...readable, ...unreadable];
}

/**
 * Rooms with no class right now across the loaded routines. Returns the
 * departments whose routine files were included, so the page can say which
 * departments were checked. Rooms in unreadable entries are marked uncertain.
 */
export function freeRoomsNow(routines: RoutineFile[], now: Date): FreeRoomsResult {
  const departments = new Map<string, string>();
  for (const routine of routines) {
    const name = clean(routine.department);
    if (!name) continue;
    const key = normalize(name);
    if (!departments.has(key)) departments.set(key, name);
  }

  const day = dayFromDate(now);
  const nowMinutes = minutesFromDate(now);
  const rooms = new Map<string, string>();
  const occupied = new Set<string>();
  const uncertain = new Set<string>();
  let unknownRoomCount = 0;

  for (const routine of routines) {
    for (const entry of routine.entries) {
      const room = clean(entry.room);
      const slot = scheduleSlot(entry);

      if (!room) {
        if (slot && slot.day === day && slot.start <= nowMinutes && nowMinutes < slot.end) {
          unknownRoomCount += 1;
        }
        continue;
      }

      const roomKey = normalize(room);
      if (!rooms.has(roomKey)) rooms.set(roomKey, room);

      if (!slot) {
        uncertain.add(roomKey);
        continue;
      }
      if (slot.day === day && slot.start <= nowMinutes && nowMinutes < slot.end) {
        occupied.add(roomKey);
      }
    }
  }

  const freeRooms: string[] = [];
  const occupiedRooms: string[] = [];
  const uncertainRooms: string[] = [];
  for (const [key, room] of rooms) {
    if (occupied.has(key)) occupiedRooms.push(room);
    else if (uncertain.has(key)) uncertainRooms.push(room);
    else freeRooms.push(room);
  }

  const byName = (a: string, b: string) => a.localeCompare(b);
  return {
    checkedDepartments: [...departments.values()].sort(byName),
    freeRooms: freeRooms.sort(byName),
    occupiedRooms: occupiedRooms.sort(byName),
    uncertainRooms: uncertainRooms.sort(byName),
    unknownRoomCount,
  };
}
