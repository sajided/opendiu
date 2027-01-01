"use client";

import Link from "next/link";
import { useRef } from "react";
import { describeClass, type Profile } from "@/lib/profile";
import { coverFields, coverTypes, groupsFor, MAX_EXPERIMENTS, noExperiment, type Cover, type CoverType, type Experiment } from "./covers";

const plain = "min-h-11 rounded-md bg-white/60 px-5 font-medium hover:bg-white disabled:opacity-50";

/** The details for a cover. `profile` is null until the browser has loaded it. */
export function CoverForm({ cover, profile, onChange }: {
  cover: Cover;
  profile: Profile | null;
  onChange: (change: Partial<Cover>) => void;
}) {
  const addButton = useRef<HTMLButtonElement>(null);
  const { experiments } = cover;

  function changeExperiment(index: number, change: Partial<Experiment>) {
    onChange({ experiments: experiments.map((row, i) => (i === index ? { ...row, ...change } : row)) });
  }

  return (
    <fieldset disabled={!profile} className="min-w-0">
      <legend className="sr-only">Cover details</legend>
      <div role="radiogroup" aria-label="Cover type" className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(coverTypes) as CoverType[]).map((type) => (
          <Choice key={type} name={coverTypes[type].name} checked={cover.include && cover.type === type} onChoose={() => onChange({ include: true, type })} />
        ))}
        <Choice name="No cover" checked={!cover.include} onChoose={() => onChange({ include: false })} />
      </div>

      {!cover.include ? (
        <p className="mt-4">Your PDF will only have the pages you add below.</p>
      ) : cover.type === "labIndex" ? (
        <>
          <ol className="mt-5 divide-y divide-line border-y border-line">
            {experiments.map((row, i) => (
              <li key={i} className="py-5">
                <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
                  <legend className="mb-3 font-medium">Experiment {i + 1}</legend>
                  <div className="sm:col-span-2">
                    <label htmlFor={`experiment-${i}-name`}>Name</label>
                    <input id={`experiment-${i}-name`} value={row.name} autoComplete="off" onChange={(event) => changeExperiment(i, { name: event.target.value })} className="field mt-1" />
                  </div>
                  <div>
                    <label htmlFor={`experiment-${i}-date`}>Date</label>
                    <input id={`experiment-${i}-date`} type="date" value={row.date} onChange={(event) => changeExperiment(i, { date: event.target.value })} className="field mt-1" />
                  </div>
                  <div>
                    <label htmlFor={`experiment-${i}-pages`}>Page numbers</label>
                    <input id={`experiment-${i}-pages`} value={row.pages} autoComplete="off" placeholder="1-2" onChange={(event) => changeExperiment(i, { pages: event.target.value })} className="field mt-1" />
                  </div>
                </fieldset>
                {experiments.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove experiment ${i + 1}`}
                    onClick={() => { onChange({ experiments: experiments.filter((_, other) => other !== i) }); addButton.current?.focus(); }}
                    className="mt-2 -ml-3 min-h-11 rounded-md px-3 hover:bg-white/60"
                  >
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ol>
          <button ref={addButton} type="button" aria-disabled={experiments.length >= MAX_EXPERIMENTS} onClick={() => experiments.length < MAX_EXPERIMENTS && onChange({ experiments: [...experiments, noExperiment] })} className={`mt-5 aria-disabled:opacity-50 ${plain}`}>
            Add an experiment
          </button>
          <p className="mt-2 text-sm text-muted">Up to {MAX_EXPERIMENTS}. Anything you leave empty can be written by hand.</p>
        </>
      ) : (
        <>
          {groupsFor(cover.type).map((group) => (
            <fieldset key={group.name} className="mt-8 min-w-0">
              <legend className="font-medium">{group.name}</legend>
              <div className="mt-2 grid gap-x-5 gap-y-4 sm:grid-cols-2">
                {group.fields.map((field) => {
                  const info = coverFields[field];
                  const hint = "hint" in info ? info.hint : "";
                  return (
                    <div key={field}>
                      <label htmlFor={`cover-${field}`}>{"short" in info ? info.short : info.label}</label>
                      <input
                        id={`cover-${field}`}
                        type={field === "date" ? "date" : "text"}
                        value={cover[field]}
                        autoComplete="off"
                        aria-describedby={hint ? `cover-${field}-hint` : undefined}
                        onChange={(event) => onChange({ [field]: event.target.value })}
                        className="field mt-1"
                      />
                      {hint && <p id={`cover-${field}-hint`} className="mt-1 text-sm text-muted">{hint}</p>}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ))}
          <h3 className="mt-8 font-medium">You</h3>
          <div className="flex flex-wrap items-center justify-between gap-x-4">
            <p className="min-w-0 break-words">
              {profile && ([profile.name, profile.studentId, describeClass(profile)].filter(Boolean).join(", ") || "Add your name and student ID once, and every cover uses them.")}
            </p>
            <Link href="/settings#profile" className="inline-flex min-h-11 items-center font-medium underline underline-offset-4">
              {profile?.name && profile.studentId ? "Edit profile" : "Add your details"}
            </Link>
          </div>
        </>
      )}
    </fieldset>
  );
}

function Choice({ name, checked, onChoose }: { name: string; checked: boolean; onChoose: () => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-md bg-white/60 px-3 leading-tight hover:bg-white has-checked:bg-white has-checked:font-medium has-checked:outline-2 has-checked:outline-ink">
      <input type="radio" name="cover-type" checked={checked} onChange={onChoose} className="size-5 shrink-0 accent-ink" />
      {name}
    </label>
  );
}
