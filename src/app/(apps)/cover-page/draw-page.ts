import type { Corners, ScanSettings } from "./scan";

// Import only types from scan.ts. It starts the worker that uses this file, so anything more makes a loop that never finishes building.

/** An A4 page at 200 dots per inch. */
const MAX_PAGE_SIDE = 2339;

export function makeCanvas(width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("The browser couldn't create a canvas.");
  return { canvas, context };
}

/**
 * The numbers that map a place on the flat page (u and v, 0 to 1) to a place in the photo:
 * x = (a*u + b*v + c) / (g*u + h*v + 1) and y = (d*u + e*v + f) / (g*u + h*v + 1).
 * This is the standard "square to quadrilateral" perspective transform.
 */
function perspective([p0, p1, p2, p3]: Corners) {
  const dx1 = p1.x - p2.x, dx2 = p3.x - p2.x, sx = p0.x - p1.x + p2.x - p3.x;
  const dy1 = p1.y - p2.y, dy2 = p3.y - p2.y, sy = p0.y - p1.y + p2.y - p3.y;
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / det;
  const h = (dx1 * sy - sx * dy1) / det;
  return {
    a: p1.x - p0.x + g * p1.x, b: p3.x - p0.x + h * p3.x, c: p0.x,
    d: p1.y - p0.y + g * p1.y, e: p3.y - p0.y + h * p3.y, f: p0.y,
    g, h,
  };
}

/** Copies the area inside the corners (in pixels) onto a flat page. */
function straighten(photo: ImageData, corners: Corners) {
  const side = (from: number, to: number) => Math.hypot(corners[to].x - corners[from].x, corners[to].y - corners[from].y);
  const fullWidth = Math.max(side(0, 1), side(3, 2));
  const fullHeight = Math.max(side(0, 3), side(1, 2));
  const scale = Math.min(1, MAX_PAGE_SIDE / Math.max(fullWidth, fullHeight));
  const width = Math.max(1, Math.round(fullWidth * scale));
  const height = Math.max(1, Math.round(fullHeight * scale));

  const page = new ImageData(width, height);
  const from = photo.data;
  const to = page.data;
  const stride = photo.width * 4;
  const lastX = photo.width - 1, lastY = photo.height - 1;
  const { a, b, c, d, e, f, g, h } = perspective(corners);
  let out = 0;
  // This runs millions of times, so it avoids creating objects or calling our own functions.
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const w = g * u + h * v + 1;
      const px = Math.min(Math.max((a * u + b * v + c) / w - 0.5, 0), lastX);
      const py = Math.min(Math.max((d * u + e * v + f) / w - 0.5, 0), lastY);
      // Blend the four nearest pixels, so that lines stay smooth.
      const left = Math.floor(px), top = Math.floor(py);
      const fx = px - left, fy = py - top;
      const i = top * stride + left * 4;
      const right = left < lastX ? 4 : 0;
      const down = top < lastY ? stride : 0;
      const w1 = (1 - fx) * (1 - fy), w2 = fx * (1 - fy), w3 = (1 - fx) * fy, w4 = fx * fy;
      to[out] = from[i] * w1 + from[i + right] * w2 + from[i + down] * w3 + from[i + down + right] * w4;
      to[out + 1] = from[i + 1] * w1 + from[i + right + 1] * w2 + from[i + down + 1] * w3 + from[i + down + right + 1] * w4;
      to[out + 2] = from[i + 2] * w1 + from[i + right + 2] * w2 + from[i + down + 2] * w3 + from[i + down + right + 2] * w4;
      to[out + 3] = 255;
      out += 4;
    }
  }
  return page;
}

/** Replaces each value with the highest (or lowest) one within reach, first along rows and then along columns. */
function spread(values: Uint8Array, columns: number, rows: number, reach: number, pick: (a: number, b: number) => number) {
  const across = new Uint8Array(values.length);
  const both = new Uint8Array(values.length);
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let value = values[y * columns + x];
      for (let n = Math.max(0, x - reach); n <= Math.min(columns - 1, x + reach); n++) value = pick(value, values[y * columns + n]);
      across[y * columns + x] = value;
    }
  }
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      let value = across[y * columns + x];
      for (let n = Math.max(0, y - reach); n <= Math.min(rows - 1, y + reach); n++) value = pick(value, across[n * columns + x]);
      both[y * columns + x] = value;
    }
  }
  return both;
}

/**
 * Makes the paper white and keeps the ink, with smooth greys in between.
 *
 * It works out how bright the blank paper is at every place, then divides by it, so shadows disappear.
 * Taking the brightest nearby value removes the writing from that estimate. Taking the darkest
 * nearby value afterwards puts the edges of shadows back where they were.
 */
export function cleanUp({ data, width, height }: Pick<ImageData, "data" | "width" | "height">) {
  const grey = new Uint8Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;

  // The paper changes slowly, so one value for each small block is enough.
  const block = Math.max(4, Math.round(Math.max(width, height) / 300));
  const columns = Math.ceil(width / block), rows = Math.ceil(height / block);
  const bright = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const values: number[] = [];
      for (let y = row * block; y < Math.min(height, (row + 1) * block); y++) {
        for (let x = column * block; x < Math.min(width, (column + 1) * block); x++) values.push(grey[y * width + x]);
      }
      values.sort((a, b) => a - b);
      bright[row * columns + column] = values[Math.floor(values.length * 0.5)];
    }
  }
  const reach = 10;
  const paper = spread(spread(bright, columns, rows, reach, Math.max), columns, rows, reach, Math.min);

  const black = 0.4, white = 0.88;
  for (let y = 0; y < height; y++) {
    const gy = Math.min(Math.max((y + 0.5) / block - 0.5, 0), rows - 1);
    const top = Math.floor(gy) * columns, bottom = Math.min(Math.floor(gy) + 1, rows - 1) * columns;
    const fy = gy % 1;
    for (let x = 0; x < width; x++) {
      const gx = Math.min(Math.max((x + 0.5) / block - 0.5, 0), columns - 1);
      const left = Math.floor(gx), right = Math.min(left + 1, columns - 1);
      const fx = gx - left;
      const here = (paper[top + left] * (1 - fx) + paper[top + right] * fx) * (1 - fy) + (paper[bottom + left] * (1 - fx) + paper[bottom + right] * fx) * fy;
      const i = y * width + x;
      // Use the average of the nine nearest pixels on blank paper, to hide grain, and the exact pixel on ink, to keep it sharp.
      const up = y > 0 ? i - width : i, down = y < height - 1 ? i + width : i;
      const back = x > 0 ? 1 : 0, next = x < width - 1 ? 1 : 0;
      const average = (grey[up - back] + grey[up] + grey[up + next] + grey[i - back] + grey[i] + grey[i + next] + grey[down - back] + grey[down] + grey[down + next]) / 9;
      const blank = Math.min(1, Math.max(0, (average / Math.max(here, 1) - 0.65) / 0.2));
      const brightness = (average * blank + grey[i] * (1 - blank)) / Math.max(here, 1);
      const level = Math.min(1, Math.max(0, (brightness - black) / (white - black)));
      // Squaring darkens pencil and pen without making their edges jagged.
      data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = 255 * level * level;
    }
  }
}

/** Does the work of makePage(). It is slow, so scan-worker.ts runs it in the background. */
export async function drawPage(photo: Blob, { corners, filter, turns }: ScanSettings) {
  const image = await createImageBitmap(photo);
  let pixels: ImageData;
  try {
    const { context } = makeCanvas(image.width, image.height);
    context.drawImage(image, 0, 0);
    pixels = context.getImageData(0, 0, image.width, image.height);
  } finally {
    image.close();
  }
  // Starting from a different corner turns the page.
  const turned = corners.map((_, i) => {
    const corner = corners[(i - turns + 4) % 4];
    return { x: corner.x * pixels.width, y: corner.y * pixels.height };
  }) as Corners;

  const page = straighten(pixels, turned);
  if (filter === "clean") cleanUp(page);
  const { canvas, context } = makeCanvas(page.width, page.height);
  context.putImageData(page, 0, 0);
  return canvas.convertToBlob({ type: "image/jpeg", quality: 0.82 });
}
