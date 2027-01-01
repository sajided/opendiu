/**
 * Proposed routine data schema.
 *
 * docs/data.md still lists the exact JSON fields for routines as undecided.
 * This shape is a proposal for the Routine app until that format is agreed.
 * When real routine files are added under data/routines/<dept>/, keep them in
 * line with docs/data.md and never add made-up campus data.
 */

export const ROUTINE_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export type RoutineDay = (typeof ROUTINE_DAYS)[number];

export type RoutineEntry = {
  /** Day of the week, or null when the source row couldn't be read. */
  day: RoutineDay | null;
  /** 24-hour time as "HH:MM", or null when unreadable. */
  startTime: string | null;
  /** 24-hour time as "HH:MM", or null when unreadable. */
  endTime: string | null;
  courseCode: string | null;
  courseTitle: string | null;
  room: string | null;
  teacherInitial: string | null;
  batch: string | null;
  section: string | null;
  /** Only for classes split into lab groups, such as "A" or "B". */
  labGroup?: string | null;
  /**
   * Set when the source couldn't be read for this row. Helpers leave these
   * rows out of timing and free-room results and show them as unreadable
   * instead of guessing.
   */
  unreadable?: boolean;
};

export type RoutineFile = {
  /** Department id as used in the file path, such as "cse". */
  department: string;
  /** Semester label from the source, such as "Fall '26". */
  semester: string;
  /** When the source routine was last updated, as an ISO date. Optional. */
  sourceUpdatedAt?: string;
  entries: RoutineEntry[];
};
