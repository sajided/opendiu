/**
 * Proposed routine data schema.
 *
 * docs/data.md still lists the exact JSON fields for routines as undecided.
 * This shape is a proposal for the Routine app until that format is agreed.
 * When real routine files are added under data/routines/<dept>/<semester>.json,
 * keep them in line with docs/data.md and never add made-up campus data.
 */

export const ROUTINE_DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"] as const;

export type RoutineDay = (typeof ROUTINE_DAYS)[number];

/**
 * One class row.
 *
 * A double or multi-slot lab is one entry whose startTime and endTime cover
 * the whole session. For a split lab, add one entry per lab group. Any field
 * that couldn't be read is null (or unreadable is true) instead of guessed.
 */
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
  /**
   * Lab group for a split lab (for example "B1" or "B2"). Use one entry per
   * group. Omit or set null for a class that includes every group.
   */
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
  /** Optional full department name, such as "Computer Science and Engineering". */
  name?: string;
  /** Optional alternative names or abbreviations for matching profile input. */
  aliases?: string[];
  /** Semester label from the source, such as "Fall '26". */
  semester: string;
  /** When the source routine was last updated, as an ISO date. Optional. */
  sourceUpdatedAt?: string;
  /** First teaching day of the semester, as "YYYY-MM-DD". Optional; needed for calendar export without guessing dates. */
  semesterStart?: string;
  /** Last teaching day of the semester, as "YYYY-MM-DD". Optional; needed for calendar export without guessing dates. */
  semesterEnd?: string;
  entries: RoutineEntry[];
};
