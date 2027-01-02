import { availableSemesters } from "./schedule";
import type { RoutineFile } from "./types";

/**
 * Routine JSON files loaded at build time. Keep this array empty until real
 * routine files are added to the repository. Do not add made-up data.
 *
 * Files live outside src/, at data/routines/<dept>/<semester>.json.
 * tsconfig.json maps "@/" to "./src/*", so "@/..." cannot reach data/.
 * tsconfig.json also sets "resolveJsonModule": true, so import a JSON file
 * from this folder with a relative path:
 *
 *   import file from "../../../../data/routines/cse/fall-2026.json";
 *
 * Then add the imported value to routineFiles once the real file exists and
 * matches RoutineFile.
 */
export const routineFiles: RoutineFile[] = [];

export type RoutineSummary = {
  department: string;
  semester: string;
};

/** Department and semester pairs that have a loaded routine file. */
export const includedRoutines: RoutineSummary[] = routineFiles.map(({ department, semester }) => ({
  department,
  semester,
}));

function unique(values: string[]): string[] {
  return [...new Set(values.map((value) => value.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** Department ids included in the loaded routine files. */
export const includedDepartments: string[] = unique(
  routineFiles.map((routine) => routine.department),
);

/** Semester labels included in the loaded routine files, latest first. */
export const includedSemesters: string[] = availableSemesters(routineFiles);
