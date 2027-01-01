"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";
import { describeClass, profileFields, useProfile, type Profile } from "@/lib/profile";
import { useNow } from "@/lib/use-now";
import {
  dayFromDate,
  entryTimeLabel,
  filterStudentClasses,
  findTeacherClasses,
  formatTime,
  formatTimeRange,
  freeRoomsNow,
  minutesFromDate,
  routinesForDepartment,
  scheduleForDay,
  splitSchedule,
  weekSchedule,
  type WeekScheduleDay,
} from "./schedule";
import type { RoutineDay, RoutineEntry, RoutineFile } from "./types";

const plain = "min-h-11 rounded-md bg-white/60 px-5 font-medium hover:bg-white disabled:opacity-50";

// No routine JSON files exist in the repository yet. When real files are added
// under data/routines/<dept>/, import them here or pass them from page.tsx once
// the schema in docs/data.md is agreed. Never add made-up campus data.
const noRoutines: RoutineFile[] = [];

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
  const days = weekSchedule(entries);
  if (days.length === 0) {
    return <p className="mt-8">No readable classes are scheduled for this week.</p>;
  }
  return <WeekGroups days={days} today={today} />;
}

function MyClassesPanel({ profile, now, routines }: { profile: Profile | null; now: Date | null; routines: RoutineFile[] }) {
  const [view, setView] = useState<ClassesView>("today");

  if (profile === null || now === null) {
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
  if (routinesForDepartment(routines, department).length === 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2">
          {routines.length === 0 ? "No routine data is loaded yet." : `No routine is loaded for ${department} yet.`}
        </p>
        <p className="mt-1 text-sm text-muted">Routines are added from department source files.</p>
      </section>
    );
  }

  const filtered = filterStudentClasses(routines, {
    department,
    batch: profile.batch,
    section: profile.section,
  });
  if (filtered.length === 0) {
    return (
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2 text-sm text-muted">{describeClass(profile)}</p>
        <p className="mt-6">No classes match your batch and section in the loaded {department} routine.</p>
      </section>
    );
  }

  const { readable, unreadable } = splitSchedule(filtered);

  return (
    <div className="space-y-14">
      <section>
        <h2 className="text-xl font-medium">My classes</h2>
        <p className="mt-2 text-sm text-muted">{describeClass(profile)}</p>
        <ViewToggle view={view} onChange={setView} />
        {view === "today" ? <TodayView entries={readable} now={now} /> : <WeekView entries={readable} today={dayFromDate(now)} />}
      </section>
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
          <p>No routine data is loaded yet, so there are no teachers to search.</p>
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
        <p className="mt-2">No routine data is loaded yet, so free rooms can&apos;t be checked.</p>
        <p className="mt-1 text-sm text-muted">Free rooms are worked out from the department routines added to OpenDIU.</p>
      </section>
    );
  }

  const result = freeRoomsNow(routines, now);
  const departments = result.checkedDepartments.length > 0 ? result.checkedDepartments.join(", ") : "None";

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

export function RoutinePanel({ routines = noRoutines }: { routines?: RoutineFile[] }) {
  const profile = useProfile();
  const now = useNow();
  const [tab, setTab] = useState<TabId>("classes");
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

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
        {tab === "classes" && <MyClassesPanel profile={profile} now={now} routines={routines} />}
        {tab === "teachers" && <TeachersPanel routines={routines} />}
        {tab === "rooms" && <FreeRoomsPanel routines={routines} now={now} />}
      </div>
    </div>
  );
}
