"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { ProfileForm } from "@/components/profile-form";
import { greetingPosition } from "@/components/movable";
import { setReframing } from "@/lib/reframing";
import { chooseWallpaper, removePhoto, uploadPhoto, useWallpaper } from "@/lib/wallpaper";

const plain = "min-h-11 rounded-md bg-white/60 px-5 font-medium hover:bg-white disabled:opacity-50";

export function SettingsPanel({ campus }: { campus: ReactNode }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const { ready, photo, uploaded } = useWallpaper();
  const greetingMoved = Boolean(greetingPosition.useValue());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const chosen = event.target.files?.[0];
    event.target.value = "";
    if (!chosen) return;
    setBusy(true);
    setMessage("Preparing your photo…");
    setMessage((await uploadPhoto(chosen)) || "Your photo is now the wallpaper.");
    setBusy(false);
  }

  const card = "block w-full overflow-hidden rounded-xl text-left outline-offset-4 aria-pressed:outline-3 aria-pressed:outline-ink";
  const picture = "block aspect-[16/10] w-full overflow-hidden";

  return (
    <div className="space-y-14">
      <section id="profile" className="scroll-mt-8">
        <h2 className="text-xl font-medium">Profile</h2>
        <p className="mt-2 mb-5">Fill this in once and every app uses it. It stays in this browser and is never uploaded.</p>
        <ProfileForm />
      </section>

      <section>
        <h2 className="text-xl font-medium">Wallpaper</h2>
        <input ref={file} id="wallpaper-file" type="file" accept="image/*" aria-label="Wallpaper photo" onChange={onFile} className="hidden" />
        <div className="mt-5 grid max-w-3xl gap-6 sm:grid-cols-2">
          <div>
            <button type="button" aria-label="Use the campus drawing" aria-pressed={ready && !photo} onClick={() => chooseWallpaper("campus")} className={card}>
              <span className={`${picture} bg-[#ebe9e6]`}>{campus}</span>
            </button>
            <p className="mt-3">Campus drawing{ready && !photo && <span className="text-muted">, in use</span>}</p>
          </div>
          <div>
            {uploaded ? (
              <button type="button" aria-label="Use your photo" aria-pressed={Boolean(photo)} onClick={() => chooseWallpaper("photo")} className={card}>
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob, nothing to optimise */}
                <img src={uploaded.url} alt="" className={`${picture} object-cover`} />
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => file.current?.click()} className={`${picture} rounded-xl border-2 border-dashed border-[#85827e] font-medium hover:bg-white/50`}>
                Upload a photo
              </button>
            )}
            <p className="mt-3">Your photo{photo && <span className="text-muted">, in use</span>}</p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button type="button" onClick={() => { setReframing(true); router.push("/"); }} className="btn">Move and zoom</button>
          {uploaded && (
            <>
              <button type="button" disabled={busy} onClick={() => file.current?.click()} className={plain}>Upload another</button>
              <button type="button" disabled={busy} onClick={async () => setMessage((await removePhoto()) || "Photo removed.")} className={plain}>Remove photo</button>
            </>
          )}
        </div>
        <p role="status" className="mt-4 min-h-6">{message}</p>
        <p className="text-sm text-muted">Your photo stays in this browser and is never uploaded to a server.</p>
      </section>

      <section>
        <h2 className="text-xl font-medium">Greeting</h2>
        <p className="mt-2">Drag the greeting on the home screen to move it.</p>
        <button type="button" disabled={!greetingMoved} onClick={() => greetingPosition.save("")} className={`mt-4 ${plain}`}>Reset greeting position</button>
      </section>
    </div>
  );
}
