import { makeCanvas } from "./draw-page";
import { SEARCH_SIDE } from "./find-page";

/** A position in the photo, from 0 to 1 across and down. */
export type Point = { x: number; y: number };
/** Top left, top right, bottom right, bottom left. */
export type Corners = [Point, Point, Point, Point];
export type Filter = "clean" | "original";

/** How a photo becomes a page. */
export type ScanSettings = {
  corners: Corners;
  filter: Filter;
  /** Quarter turns clockwise, from 0 to 3. */
  turns: number;
};

const MAX_PHOTO_SIDE = 2400;

export const wholePhoto: Corners = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }];

/** Looks for a page in photos or camera pictures, one at a time. Call stop() when finished, to free its memory. */
export function startFinder() {
  const worker = new Worker(new URL("./find-worker.ts", import.meta.url), { type: "module" });
  return {
    find(picture: CanvasImageSource, width: number, height: number) {
      const scale = Math.min(1, SEARCH_SIDE / Math.max(width, height));
      const { canvas, context } = makeCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
      context.imageSmoothingQuality = "high";
      context.drawImage(picture, 0, 0, canvas.width, canvas.height);
      const small = context.getImageData(0, 0, canvas.width, canvas.height);
      return new Promise<Corners | null>((resolve) => {
        worker.onmessage = (event: MessageEvent<Corners | null>) => resolve(event.data);
        // Not finding the page is fine: the student can still crop by hand.
        worker.onerror = () => resolve(null);
        worker.postMessage(small);
      });
    },
    stop: () => worker.terminate(),
  };
}

/** Shrinks a photo so that many of them fit in a phone's memory, and looks for the page in it. Throws if it isn't an image. */
export async function shrinkPhoto(file: Blob) {
  const image = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const { canvas, context } = makeCanvas(width, height);
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(image, 0, 0, width, height);
    const finder = startFinder();
    const found = await finder.find(canvas, width, height).finally(finder.stop);
    const corners = found && canStraighten(found) ? found : null;
    return { photo: await canvas.convertToBlob({ type: "image/jpeg", quality: 0.9 }), width, height, corners };
  } finally {
    image.close();
  }
}

/** True if the corners make a shape that can be flattened: no crossed sides, and not tiny. */
export function canStraighten(corners: Corners) {
  return corners.every((corner, i) => {
    const next = corners[(i + 1) % 4];
    const after = corners[(i + 2) % 4];
    const turn = (next.x - corner.x) * (after.y - next.y) - (next.y - corner.y) * (after.x - next.x);
    return turn > 0.005;
  });
}

/** Crops, straightens, turns and filters a photo. Returns the finished page as a JPEG. */
export function makePage(photo: Blob, settings: ScanSettings) {
  // A new worker each time gives the memory back as soon as the page is done.
  const worker = new Worker(new URL("./scan-worker.ts", import.meta.url), { type: "module" });
  return new Promise<Blob>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<Blob | null>) => (event.data ? resolve(event.data) : reject(new Error("The page couldn't be drawn.")));
    worker.onerror = () => reject(new Error("The scanner couldn't start."));
    worker.postMessage({ photo, settings });
  }).finally(() => worker.terminate());
}
