import type { Profile } from "@/lib/profile";

/** What the student types for a cover. Their own details come from the shared profile. */
export const coverFields = {
  courseCode: { label: "Course code", printed: "Course Code", hint: "For example, CSE114" },
  courseTitle: { label: "Course title", printed: "Course Title" },
  topic: { label: "Topic name", printed: "Topic Name" },
  experimentNo: { label: "Experiment number", printed: "Experiment No" },
  experimentName: { label: "Experiment name", printed: "Experiment Name" },
  teacherName: { label: "Teacher's name", short: "Name", printed: "Name" },
  designation: { label: "Teacher's designation", short: "Designation", printed: "Designation", hint: "For example, Lecturer" },
  teacherDepartment: { label: "Teacher's department", short: "Department", printed: "Department of", hint: "For example, CSE" },
  semester: { label: "Semester", printed: "Semester", hint: "For example, Fall26" },
  date: { label: "Date of submission", printed: "Date of Submission" },
} as const;

export type CoverField = keyof typeof coverFields;

/**
 * The covers we can make. Wording and order are copied from the examples in README.md.
 * `about` is the block under the title.
 */
export const coverTypes = {
  assignment: { name: "Assignment", title: "ASSIGNMENT", file: "Assignment", about: ["courseCode", "courseTitle", "topic"] },
  labReport: { name: "Lab report", title: "LAB REPORT", file: "Lab_Report", about: ["experimentNo", "experimentName", "courseCode", "courseTitle"] },
  finalLabReport: { name: "Final lab report", title: "FINAL LAB REPORT", file: "Final_Lab_Report", about: ["courseCode", "courseTitle"] },
  labIndex: { name: "Lab report index", title: "LAB REPORT INDEX", file: "Lab_Index", about: [] },
} as const satisfies Record<string, { name: string; title: string; file: string; about: readonly CoverField[] }>;

export type CoverType = keyof typeof coverTypes;
export type Experiment = { name: string; date: string; pages: string };
export const MAX_EXPERIMENTS = 15;

export type Cover = { include: boolean; type: CoverType; experiments: Experiment[] } & Record<CoverField, string>;

export const noExperiment: Experiment = { name: "", date: "", pages: "" };

const blankFields = Object.fromEntries(Object.keys(coverFields).map((field) => [field, ""])) as Record<CoverField, string>;
export const blankCover: Cover = { include: true, type: "assignment", experiments: [noExperiment], ...blankFields };

/** Reads a saved cover, and ignores anything that isn't what we expect. */
export function parseCover(raw: string): Cover {
  try {
    const saved = JSON.parse(raw);
    const text = (value: unknown) => (typeof value === "string" ? value : "");
    const cover = { ...blankCover };
    for (const field of Object.keys(coverFields) as CoverField[]) cover[field] = text(saved[field]);
    if (Object.hasOwn(coverTypes, saved.type)) cover.type = saved.type;
    cover.include = saved.include !== false;
    if (Array.isArray(saved.experiments) && saved.experiments.length) {
      cover.experiments = saved.experiments.slice(0, MAX_EXPERIMENTS).map((row: Partial<Experiment> | null) => ({
        name: text(row?.name), date: text(row?.date), pages: text(row?.pages),
      }));
    }
    return cover;
  } catch {
    return blankCover;
  }
}

/** The fields to ask for, in groups. Inside a group, a field uses its `short` label if it has one. */
export function groupsFor(type: CoverType): { name: string; fields: readonly CoverField[] }[] {
  if (type === "labIndex") return [];
  return [
    { name: type === "labReport" ? "Experiment and course" : "Course", fields: coverTypes[type].about },
    { name: "Teacher", fields: ["teacherName", "designation", "teacherDepartment"] },
    { name: "Submission", fields: ["semester", "date"] },
  ];
}

export function fieldsFor(type: CoverType): CoverField[] {
  return groupsFor(type).flatMap(({ fields }) => fields);
}

/** Everything that will be printed, with a name for each part that messages can use. */
export function printedValues(cover: Cover, profile: Profile): { label: string; value: string }[] {
  if (cover.type === "labIndex") {
    return cover.experiments.flatMap((row, i) => [
      { label: `Experiment ${i + 1} name`, value: row.name },
      { label: `Experiment ${i + 1} date`, value: row.date },
      { label: `Experiment ${i + 1} pages`, value: row.pages },
    ]);
  }
  return [
    ...fieldsFor(cover.type).map((field) => ({ label: coverFields[field].label, value: cover[field] })),
    { label: "Your name", value: profile.name },
    { label: "Your student ID", value: profile.studentId },
    { label: "Your batch", value: profile.batch },
    { label: "Your section", value: profile.section },
    { label: "Your department", value: profile.department },
  ];
}
