"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { describeClass, profileFields, useProfile, type Profile } from "@/lib/profile";
import { createStored } from "@/lib/storage";
import { useNow } from "@/lib/use-now";
import { routineFiles } from "./data";
import { buildRoutineIcs, type RoutineIcsResult } from "./ics";
import {
  DAY_LABELS,
  availableSemesters,
  dayFromDate,
  entryTimeLabel,
  filterStudentClasses,
  findTeacherClasses,
  formatTime,
  formatTimeRange,
  freeRoomsNow,
  minutesFromDate,
  normalizeSemester,
  pickDefaultSemester,
  routinesForDepartment,
  routinesForSemester,
  scheduleForDay,
  splitSchedule,
  weekSchedule,
  type WeekScheduleDay,
} from "./schedule";
import { ROUTINE_DAYS, type RoutineDay, type RoutineEntry, type RoutineFile } from "./types";

const plain = "min-h-11 rounded-md bg-white/60 px-5 font-medium hover:bg-white disabled:opacity-50";
const labGroupStore = createStored("opendiu:routine:lab-group");
const semesterStore = createStored("opendiu:routine:semester");

const SHORT_DAY_LABELS: Record<RoutineDay, string> = {
  sun: "Sun",
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
};

const TABS = [
  { id: "classes", label: "My classes" },
  { id: "teachers", label: "Teachers" },
  { id: "rooms", label: "Free rooms" },
] as const;

type TabId = (typeof TABS)[number]["id"];
type ClassesView = "today" | "week";

function text(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function joinWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? "";
  return `${words.slice(0, -1).join(", ")} and ${words[words.length - 1]}`;
}

function labGroupsIn(entries: RoutineEntry[]): string[] {
  const groups = new Map<string, string>();
  for (const entry of entries) {
    const group = text(entry.labGroup);
    if (!group) continue;
    const key = group.toLowerCase();
    if (!groups.has(key)) groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.localeCompare(b));
}

function commonRoutineDate(routines: RoutineFile[], field: "semesterStart" | "semesterEnd"): string | null {
  let value = "";
  for (const routine of routines) {
    const current = text(routine[field]);
    if (!current) return null;
    if (value && value !== current) return null;
    value = current;
  }
  return value || null;
}

function allWeekDays(entries: RoutineEntry[]): WeekScheduleDay[] {
  const scheduled = weekSchedule(entries);
  const byDay = new Map(scheduled.map((day) => [day.day, day]));
  return ROUTINE_DAYS.map((day) => byDay.get(day) ?? { day, dayLabel: DAY_LABELS[day], classes: [] });
}

function courseLabel(entry: RoutineEntry): string {
  const code = text(entry.courseCode);
  const title = text(entry.courseTitle);
  if (code && title) return `${code} ${title}`;
  return code || title || "Course not listed";
}

function classDetails(entry: RoutineEntry): string {
  const room = text(entry.room);
  const teacher = text(entry.teacherInitial);
  const batch = text(entry.batch);
  const section = text(entry.section);
  const labGroup = text(entry.labGroup);
  const parts = [
    room ? `Room ${room}` : "Room not listed",
    teacher ? `Teacher ${teacher}` : "Teacher not listed",
  ];
  if (batch || section) {
    parts.push([batch && `Batch ${batch}`, section && `Section ${section}`].filter(Boolean).join(", "));
  }
  if (labGroup) parts.push(`Lab group ${labGroup}`);
  return parts.join(", ");
}

function LoadingRows({ label }: { label: string }) {
  return (
    <div role="status" className="mt-6">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="divide-y divide-line border-y border-line">
        {[0, 1, 2].map((row) => (
          <div key={row} className="py-3">
            <div className="h-5 w-2/3 rounded-md bg-white/60" />
            <div className="mt-2 h-4 w-1/2 rounded-md bg-white/60" />
            <div className="mt-2 h-4 w-3/4 rounded-md bg-white/60" />
          </div>
        ))}
      </div>
    </div>
  );
}

function ClassList({ entries, current }: { entries: RoutineEntry[]; current?: RoutineEntry | null }) {
  return (
    <ul className="mt-4 divide-y divide-line border-y border-line">
      {entries.map((entry, index) => (
        <li
          key={`${entry.day ?? "day"}-${entry.startTime ?? "time"}-${text(entry.courseCode)}-${index}`}
          className="py-3"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="min-w-0 font-medium break-words">{courseLabel(entry)}</p>
            {current === entry && <p className="text-sm text-muted">In class now</p>}
          </div>
          <p className="mt-1 text-sm text-muted">{entryTimeLabel(entry) ?? "Time not listed"}</p>
          <p className="mt-1 text-sm break-words">{classDetails(entry)}</p>
        </li>
      ))}
    </ul>
  );
}

function WeekGroups({ days, today }: { days: WeekScheduleDay[]; today?: RoutineDay }) {
  return (
    <div className="mt-6 space-y-8">
      {days.map((day) => (
        <section key={day.day}>
          <h3 className="font-medium">
            {day.dayLabel}
            {today === day.day && <span className="text-muted"> (today)</span>}
          </h3>
          <ClassList entries={day.classes} />
        </section>
      ))}
    </div>
  );
}

function UnreadableList({ entries }: { entries: RoutineEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <section>
      <h3 className="font-medium">Entries that couldn&apos;t be read</h3>
      <p className="mt-1 text-sm text-muted">
        These rows are left out of the timetable. Check the original routine for them.
      </p>
      <ul className="mt-4 divide-y divide-line border-y border-line">
        {entries.map((entry, index) => {
          const label = text(entry.courseCode) || text(entry.courseTitle) || "Unknown class";
          const room = text(entry.room);
          const teacher = text(entry.teacherInitial);
          const known = [room && `Room ${room}`, teacher && `Teacher ${teacher}`].filter(Boolean).join(", ");
          return (
            <li key={`${label}-${index}`} className="py-3 break-words">
              <p>{label}</p>
              <p className="mt-1 text-sm text-muted">{known || "Details couldn't be read."}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function ViewToggle({ view, onChange }: { view: ClassesView; onChange: (view: ClassesView) => void }) {
  return (
    <div role="group" aria-label="Schedule view" className="mt-6 flex flex-wrap gap-2">
      <button type="button" aria-pressed={view === "today"} onClick={() => onChange("today")} className={view === "today" ? "btn" : plain}>
        Today
      </button>
      <button type="button" aria-pressed={view === "week"} onClick={() => onChange("week")} className={view === "week" ? "btn" : plain}>
        Week
      </button>
    </div>
  );
}

function TodayView({ entries, now }: { entries: RoutineEntry[]; now: Date }) {
  const schedule = scheduleForDay(entries, now);
  if (schedule.classes.length === 0) {
    return <p className="mt-8">No classes are scheduled for {schedule.dayLabel}.</p>;
  }

  const nextRoom = schedule.next
    ? text(schedule.next.room) || "Room not listed for the next class"
    : schedule.current
      ? "No later class today"
      : "No more classes today";
  const gaps =
    schedule.gaps.length > 0
      ? schedule.gaps.map((gap) => formatTimeRange(gap.start, gap.end)).join(", ")
      : "No gaps between classes today";

  return (
    <div className="mt-8 space-y-8">
      <div>
        <h3 className="font-medium">Today&apos;s classes</h3>
        <ClassList entries={schedule.classes} current={schedule.current} />
      </div>
      <dl className="divide-y divide-line border-y border-line">
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-muted">Next room</dt>
          <dd className="min-w-0 text-right break-words">{nextRoom}</dd>
        </div>
        <div className="flex justify-between gap-4 py-3">
          <dt className="text-muted">Free gaps</dt>
          <dd className="min-w-0 text-right break-words">{gaps}</dd>
        </div>
      </dl>
    </div>
  );
}

function WeekView({ entries, today }: { entries: RoutineEntry[]; today: RoutineDay }) {
  const days = allWeekDays(entries);
  const firstClassDay = days.find((day) => day.classes.length > 0);
  const todayHasClasses = days.some((day) => day.day === today && day.classes.length > 0);
  const initialDay = todayHasClasses ? today : (firstClassDay?.day ?? today);
  const [selectedDay, setSelectedDay] = useState<RoutineDay>(initialDay);

  if (!firstClassDay) {
    return <p className="mt-8">No readable classes are scheduled for this week.</p>;
  }

  const activeDay = days.find((day) => day.day === selectedDay) ?? days[0];

  return (
    <div className="mt-6">
      <div className="md:hidden">
        <div role="group" aria-label="Day of week" className="flex flex-wrap gap-2">
          {days.map((day) => (
            <button
              key={day.day}
              type="button"
              aria-label={day.dayLabel}
              aria-pressed={activeDay.day === day.day}
              onClick={() => setSelectedDay(day.day)}
              className={activeDay.day === day.day ? "btn" : plain}
            >
              {SHORT_DAY_LABELS[day.day]}
            </button>
          ))}
        </div>
        <div className="mt-6">
          <h3 className="font-medium">
            {activeDay.dayLabel}
            {activeDay.day === today && <span className="text-muted"> (today)</span>}
          </h3>
          {activeDay.classes.length > 0 ? (
            <ClassList entries={activeDay.classes} />
          ) : (
            <p className="mt-4 text-sm text-muted">No classes are scheduled for {activeDay.dayLabel}.</p>
          )}
        </div>
      </div>
      <div className="hidden gap-x-6 gap-y-10 md:grid md:grid-cols-2 lg:grid-cols-3">
        {days.map((day) => (
          <section key={day.day} className="min-w-0">
            <h3 className="font-medium">
              {day.dayLabel}
              {day.day === today && <span className="text-muted"> (today)</span>}
            </h3>
            {day.classes.length > 0 ? (
              <ClassList entries={day.classes} />
            ) : (
              <p className="mt-4 text-sm text-muted">No classes</p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}

function calendarMessage({ exportedCount, skippedCount }: RoutineIcsResult): string {
  const skipped =
    skippedCount === 0
      ? "0 entries skipped."
      : `${skippedCount} ${skippedCount === 1 ? "entry was" : "entries were"} skipped because the day or time couldn't be read or the class fell outside the semester dates.`;
  if (exportedCount === 0) {
    return `No classes were added. ${skipped}`;
  }
  return `Calendar file downloaded with ${exportedCount} ${exportedCount === 1 ? "class" : "classes"}. ${skipped}`;
}

function CalendarExport({
  entries,
  routines,
  department,
  semester,
}: {
  entries: RoutineEntry[];
  routines: RoutineFile[];
  department: string;
  semester: string;
}) {
  const departmentRoutines = routinesForDepartment(routines, department);
  const canonicalDepartment = departmentRoutines[0]?.department ?? department;
  const routineStart = commonRoutineDate(departmentRoutines, "semesterStart");
  const routineEnd = commonRoutineDate(departmentRoutines, "semesterEnd");
  const hasRoutineDates = Boolean(routineStart && routineEnd);
  const [startDate, setStartDate] = useState(routineStart ?? "");
  const [endDate, setEndDate] = useState(routineEnd ?? "");
  const [message, setMessage] = useState("");

  function onDownload() {
    setMessage("");
    const start = hasRoutineDates ? routineStart : startDate;
    const end = hasRoutineDates ? routineEnd : endDate;
    if (!start || !end) {
      setMessage("Enter both a start date and an end date before downloading.");
      return;
    }

    let result: RoutineIcsResult;
    try {
      result = buildRoutineIcs(entries, {
        startDate: start,
        endDate: end,
        semester,
        department: canonicalDepartment,
      });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Check the dates and try again.");
      return;
    }

    let url = "";
    try {
      const blob = new Blob([result.ics], { type: "text/calendar;charset=utf-8" });
      url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "class-routine.ics";
      document.body.append(link);
      link.click();
      link.remove();
    } catch {
      if (url) URL.revokeObjectURL(url);
      setMessage("The calendar file couldn't be downloaded in this browser. Try again.");
      return;
    }
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setMessage(calendarMessage(result));
  }

  return (
    <section>
      <h2 className="text-xl font-medium">Calendar export</h2>
      <p className="mt-2">Download your filtered classes as a weekly calendar file for Asia/Dhaka time.</p>
      {hasRoutineDates ? (
        <p className="mt-2 text-sm text-muted">
          Using semester dates {routineStart} to {routineEnd} from the loaded routine.
        </p>
      ) : (
        <>
          <p id="calendar-dates-hint" className="mt-2 text-sm text-muted">
            Semester dates are missing from the loaded routine. Enter the first and last teaching days.
          </p>
          <div className="mt-4 grid max-w-xl gap-4 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="calendar-start" className="font-medium">
                Start date
              </label>
              <input
                id="calendar-start"
                type="date"
                value={startDate}
                aria-describedby="calendar-dates-hint"
                onChange={(event) => setStartDate(event.target.value)}
                className="field mt-1"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="calendar-end" className="font-medium">
                End date
              </label>
              <input
                id="calendar-end"
                type="date"
                value={endDate}
                aria-describedby="calendar-dates-hint"
                onChange={(event) => setEndDate(event.target.value)}
                className="field mt-1"
              />
            </div>
          </div>
        </>
      )}
      <div className="mt-5 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
        <button type="button" onClick={onDownload} className="btn shrink-0">
          Download .ics
        </button>
        <p role="status" className="min-h-6 min-w-0 text-sm break-words text-muted">
          {message}
        </p>
      </div>
    </section>
  );
}

function MyClassesPanel({
  profile,
  now,
  routines,
  semester,
}: {
  profile: Profile | null;
  now: Date | null;
  routines: RoutineFile[];
  semester: string;
}) {
  const [view, setView] = useState<ClassesView>("today");
  const savedLabGroup = labGroupStore.useValue();
  const [labGroupMessage, setLabGroupMessage] = useState("");

  if (profile === null || now === null || savedLabGroup === null) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <LoadingRows label="Loading your classes." />
      </section>
    );
  }

  const missing = [
    profile.department.trim() ? "" : profileFields.department.toLowerCase(),
    profile.batch.trim() ? "" : profileFields.batch.toLowerCase(),
    profile.section.trim() ? "" : profileFields.section.toLowerCase(),
  ].filter(Boolean);

  if (missing.length > 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2">Add your {joinWords(missing)} in Settings to see your classes.</p>
        <Link href="/settings#profile" className="btn mt-6">
          Edit profile
        </Link>
      </section>
    );
  }

  const department = profile.department.trim();
  const departmentRoutines = routinesForDepartment(routines, department);
  if (departmentRoutines.length === 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2">
          {routines.length === 0 ? "No department routine files are loaded yet." : `No routine is loaded for ${department} yet.`}
        </p>
        <p className="mt-1 text-sm text-muted">Routines are added from department source files.</p>
      </section>
    );
  }

  const matched = filterStudentClasses(routines, {
    department,
    batch: profile.batch,
    section: profile.section,
  });
  if (matched.length === 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2 text-sm text-muted">{describeClass(profile)}</p>
        <p className="mt-6">No classes match your batch and section in the loaded {department} routine.</p>
      </section>
    );
  }

  const groups = labGroupsIn(matched);
  const activeGroup =
    groups.find((group) => group.toLowerCase() === savedLabGroup.trim().toLowerCase()) ?? "";
  const filtered = activeGroup
    ? filterStudentClasses(routines, {
        department,
        batch: profile.batch,
        section: profile.section,
        labGroup: activeGroup,
      })
    : matched;
  const { readable, unreadable } = splitSchedule(filtered);

  return (
    <div className="space-y-14">
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2 text-sm text-muted">{describeClass(profile)}</p>
        {groups.length > 0 && (
          <div className="mt-6 max-w-xs">
            <label htmlFor="lab-group" className="font-medium">
              Lab group
            </label>
            <select
              id="lab-group"
              value={activeGroup}
              aria-describedby="lab-group-hint"
              onChange={(event) => {
                setLabGroupMessage("");
                if (!labGroupStore.save(event.target.value)) {
                  setLabGroupMessage(
                    "Your browser didn't save this lab group. Check browser storage settings and try again.",
                  );
                }
              }}
              className="field mt-1"
            >
              <option value="">All groups</option>
              {groups.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
            <p id="lab-group-hint" className="mt-1 text-sm text-muted">
              Classes without a lab group are always shown.
            </p>
            <p role="status" className="mt-2 min-h-6 text-sm text-muted">
              {labGroupMessage}
            </p>
          </div>
        )}
        <ViewToggle view={view} onChange={setView} />
        {view === "today" ? <TodayView entries={readable} now={now} /> : <WeekView entries={readable} today={dayFromDate(now)} />}
      </section>
      <CalendarExport key={semester} entries={filtered} routines={routines} department={department} semester={semester} />
      <UnreadableList entries={unreadable} />
    </div>
  );
}

function TeachersPanel({ routines }: { routines: RoutineFile[] }) {
  const [query, setQuery] = useState("");
  const trimmed = query.trim();
  const matches = trimmed ? findTeacherClasses(routines, trimmed) : [];
  const { readable, unreadable } = splitSchedule(matches);
  const days = weekSchedule(readable);
  const status = !trimmed
    ? ""
    : matches.length === 0
      ? `No classes were found for ${trimmed}.`
      : `${matches.length} ${matches.length === 1 ? "class" : "classes"} found for ${trimmed}.`;

  return (
    <div className="space-y-14">
      <section>
        <h2 className="text-xl font-medium">Teachers</h2>
        <div className="mt-4 max-w-md">
          <label htmlFor="teacher-initial" className="font-medium">
            Teacher initial
          </label>
          <input
            id="teacher-initial"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            aria-describedby="teacher-initial-hint"
            className="field mt-1"
          />
          <p id="teacher-initial-hint" className="mt-1 text-sm text-muted">
            Use the initials from the routine. Case does not matter.
          </p>
        </div>
      </section>
      <section aria-label="Teacher search results">
        <h2 className="sr-only">Teacher schedule</h2>
        {routines.length === 0 ? (
          <p>No department routine files are loaded yet, so there are no teachers to search.</p>
        ) : (
          <>
            <p role="status" className="min-h-6">
              {status}
            </p>
            {!trimmed ? (
              <p className="mt-2 text-muted">Enter a teacher initial to see their schedule.</p>
            ) : matches.length > 0 ? (
              <>
                {days.length > 0 && <WeekGroups days={days} />}
                {unreadable.length > 0 && (
                  <div className="mt-10">
                    <UnreadableList entries={unreadable} />
                  </div>
                )}
              </>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}

function FreeRoomsPanel({ routines, now }: { routines: RoutineFile[]; now: Date | null }) {
  if (now === null) {
    return (
      <section>
        <h2 className="text-xl font-medium">Free rooms</h2>
        <LoadingRows label="Loading free rooms." />
      </section>
    );
  }

  if (routines.length === 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">Free rooms</h2>
        <p className="mt-2">No department routine files are loaded yet, so free rooms can&apos;t be checked.</p>
        <p className="mt-1 text-sm text-muted">Free rooms are worked out from the department routine files added to OpenDIU.</p>
      </section>
    );
  }

  const result = freeRoomsNow(routines, now);
  const departments = joinWords(result.checkedDepartments) || "None";

  return (
    <div className="space-y-14">
      <section>
        <h2 className="text-xl font-medium">Free rooms</h2>
        <p className="mt-2 text-sm text-muted">Checked at {formatTime(minutesFromDate(now))}.</p>
        <dl className="mt-6 divide-y divide-line border-y border-line">
          <div className="flex justify-between gap-4 py-3">
            <dt className="text-muted">Departments checked</dt>
            <dd className="min-w-0 text-right break-words">{departments}</dd>
          </div>
        </dl>
        <p className="mt-2 text-sm text-muted">
          A room is only known to be free if every department using it is included. Other departments are not checked.
        </p>
      </section>
      <section>
        <h2 className="text-xl font-medium">Free right now</h2>
        {result.unknownRoomCount > 0 && (
          <p role="status" className="mt-3 border-l-2 border-ink pl-3 text-sm">
            <span className="font-medium">
              {result.unknownRoomCount}{" "}
              {result.unknownRoomCount === 1
                ? "class running right now has an unknown room."
                : "classes running right now have an unknown room."}
            </span>{" "}
            This free-room list may be incomplete.
          </p>
        )}
        {result.freeRooms.length === 0 ? (
          <p className="mt-2">No rooms are known to be free right now in the checked departments.</p>
        ) : (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {result.freeRooms.map((room) => (
              <li key={room} className="py-3 break-words">
                {room}
              </li>
            ))}
          </ul>
        )}
        {result.uncertainRooms.length > 0 && (
          <p className="mt-4 text-sm text-muted">
            These rooms couldn&apos;t be checked because a routine entry was unreadable: {result.uncertainRooms.join(", ")}.
          </p>
        )}
      </section>
    </div>
  );
}

export function RoutinePanel({ routines = routineFiles }: { routines?: RoutineFile[] }) {
  const profile = useProfile();
  const now = useNow();
  const savedSemester = semesterStore.useValue();
  const [fallbackSemester, setFallbackSemester] = useState<string | null>(null);
  const [semesterMessage, setSemesterMessage] = useState("");
  const [tab, setTab] = useState<TabId>("classes");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const semesters = availableSemesters(routines);
  const preferredSemester = fallbackSemester ?? savedSemester ?? "";
  const matchedSavedSemester = semesters.find(
    (semester) => normalizeSemester(semester) === normalizeSemester(preferredSemester),
  );
  const activeSemester = matchedSavedSemester ?? pickDefaultSemester(routines, now);
  const semesterReady = semesters.length <= 1 || (savedSemester !== null && now !== null);
  const semesterRoutines = activeSemester ? routinesForSemester(routines, activeSemester) : [];

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % TABS.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + TABS.length) % TABS.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = TABS.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = TABS[nextIndex];
    if (!nextTab) return;
    setTab(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  }

  return (
    <div>
      {semesters.length > 1 && (
        <div className="mb-6 max-w-xs">
          <label htmlFor="routine-semester" className="font-medium">
            Semester
          </label>
          <select
            id="routine-semester"
            value={semesterReady ? activeSemester : ""}
            disabled={!semesterReady}
            onChange={(event) => {
              const next = event.target.value;
              setSemesterMessage("");
              if (semesterStore.save(next)) {
                setFallbackSemester(null);
              } else {
                setFallbackSemester(next);
                setSemesterMessage(
                  "Your browser didn't save this semester. Check browser storage settings and try again.",
                );
              }
            }}
            className="field mt-1"
          >
            {!semesterReady && <option value="">Loading…</option>}
            {semesters.map((semester) => (
              <option key={semester} value={semester}>
                {semester}
              </option>
            ))}
          </select>
          <p role="status" className="mt-1 min-h-6 text-sm text-muted">
            {semesterMessage}
          </p>
        </div>
      )}
      {semesters.length === 1 && (
        <p className="mb-4 text-sm text-muted">Semester: {activeSemester}</p>
      )}
      <div role="tablist" aria-label="Routine sections" className="flex flex-wrap gap-2 border-b border-line pb-4">
        {TABS.map((item, index) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              ref={(node) => {
                tabRefs.current[index] = node;
              }}
              id={`routine-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`routine-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setTab(item.id)}
              onKeyDown={(event) => onTabKeyDown(event, index)}
              className={active ? "btn" : plain}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <div
        id={`routine-panel-${tab}`}
        role="tabpanel"
        aria-labelledby={`routine-tab-${tab}`}
        tabIndex={0}
        className="mt-8"
      >
        {!semesterReady ? (
          <LoadingRows label="Loading semester routines." />
        ) : (
          <>
            {tab === "classes" && (
              <MyClassesPanel
                profile={profile}
                now={now}
                routines={semesterRoutines}
                semester={activeSemester}
              />
            )}
            {tab === "teachers" && <TeachersPanel routines={semesterRoutines} />}
            {tab === "rooms" && <FreeRoomsPanel routines={semesterRoutines} now={now} />}
          </>
        )}
      </div>
    </div>
  );
}
