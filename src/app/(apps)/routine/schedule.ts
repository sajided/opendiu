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
};

function normalize(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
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
  const wanted = normalize(department);
  if (!wanted) return [];
  return routines.filter((routine) => normalize(routine.department) === wanted);
}

function labGroupMatches(entryGroup: string | null | undefined, wanted: string): boolean {
  const group = normalize(entryGroup);
  return !group || group === wanted;
}

/** Filters entries for one student, or returns an empty list if details are missing. */
export function filterStudentClasses(routines: RoutineFile[], filter: StudentFilter): RoutineEntry[] {
  const batch = normalize(filter.batch);
  const section = normalize(filter.section);
  if (!normalize(filter.department) || !batch || !section) return [];

  const group = normalize(filter.labGroup);
  const entries = routinesForDepartment(routines, filter.department).flatMap((routine) => routine.entries);

  return entries.filter((entry) => {
    if (entry.unreadable) {
      const entryBatch = normalize(entry.batch);
      const entrySection = normalize(entry.section);
      if (entryBatch && entryBatch !== batch) return false;
      if (entrySection && entrySection !== section) return false;
    } else {
      if (normalize(entry.batch) !== batch || normalize(entry.section) !== section) return false;
    }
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
  for (let index = 1; index < classes.length; index += 1) {
    const previous = scheduleSlot(classes[index - 1]);
    const upcoming = scheduleSlot(classes[index]);
    if (previous && upcoming && upcoming.start > previous.end) {
      gaps.push({ start: previous.end, end: upcoming.start });
    }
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

  for (const routine of routines) {
    for (const entry of routine.entries) {
      const room = clean(entry.room);
      if (!room) continue;
      const roomKey = normalize(room);
      if (!rooms.has(roomKey)) rooms.set(roomKey, room);

      const slot = scheduleSlot(entry);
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
  };
}
