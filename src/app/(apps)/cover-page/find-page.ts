import type { Corners, Point } from "./scan";

/** Photos are shrunk to this before searching. Ruled lines and writing mostly blur away, and paper edges remain. */
export const SEARCH_SIDE = 320;

const ANGLES = 180;
/** How many lines to consider in each direction. */
const LINES = 12;
/** How much brighter paper must be than what is beside it, from 0 to 255. */
const STEP = 7;

/** A straight line: every point where x * cos + y * sin = distance. */
type Line = { cos: number; sin: number; distance: number };
type Picture = { data: Uint8ClampedArray; width: number; height: number };
type Grey = { pixels: Float32Array; width: number; height: number };

/**
 * Finds a sheet of paper that is brighter than what it lies on. Returns null when unsure,
 * because a wrong crop hides the student's work.
 *
 * 1. Find where brightness changes sharply.
 * 2. Find the straight lines that most of those places agree on (a Hough transform).
 * 3. Try the lines in fours, and keep the shape that is best bounded by bright paper.
 * 4. Nudge each side onto the exact edge.
 */
export function findPage(picture: Picture): Corners | null {
  const grey = blur(toGrey(picture));
  const { upright, level } = findLines(grey);
  let best: Point[] | null = null;
  let bestScore = 0;
  for (const [left, right] of pairs(upright, (line) => (line.distance - (grey.height / 2) * line.sin) / line.cos, grey.width * 0.2)) {
    for (const [top, bottom] of pairs(level, (line) => (line.distance - (grey.width / 2) * line.cos) / line.sin, grey.height * 0.2)) {
      const shape = [cross(left, top), cross(right, top), cross(right, bottom), cross(left, bottom)];
      const score = scoreShape(grey, shape);
      if (score > bestScore) {
        bestScore = score;
        best = shape;
      }
    }
  }
  if (!best) return null;
  const limit = (value: number) => Math.min(1, Math.max(0, value));
  return refine(grey, best).map(({ x, y }) => ({ x: limit((x + 0.5) / grey.width), y: limit((y + 0.5) / grey.height) })) as Corners;
}

function toGrey({ data, width, height }: Picture): Grey {
  const pixels = new Float32Array(width * height);
  for (let i = 0; i < pixels.length; i++) pixels[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return { pixels, width, height };
}

/** Averages each pixel with its neighbours, twice, to hide noise and texture. */
function blur({ pixels, width, height }: Grey): Grey {
  let from = pixels;
  for (let pass = 0; pass < 2; pass++) {
    const across = new Float32Array(from.length);
    const both = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        across[i] = (from[x > 0 ? i - 1 : i] + from[i] + from[x < width - 1 ? i + 1 : i]) / 3;
      }
    }
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        both[i] = (across[y > 0 ? i - width : i] + across[i] + across[y < height - 1 ? i + width : i]) / 3;
      }
    }
    from = both;
  }
  return { pixels: from, width, height };
}

/** Each sharp change votes for the lines that could pass through it. The lines with most votes win. */
function findLines({ pixels, width, height }: Grey) {
  const reach = Math.ceil(Math.hypot(width, height));
  const span = reach * 2 + 1;
  const votes = new Float32Array(ANGLES * span);
  const cos = Float32Array.from({ length: ANGLES }, (_, a) => Math.cos((a * Math.PI) / ANGLES));
  const sin = Float32Array.from({ length: ANGLES }, (_, a) => Math.sin((a * Math.PI) / ANGLES));
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const i = y * width + x;
      const dx = (pixels[i + 1] - pixels[i - 1]) / 2;
      const dy = (pixels[i + width] - pixels[i - width]) / 2;
      const strength = Math.hypot(dx, dy);
      if (strength < 1.5) continue;
      // The change points across the line, which gives the line's angle.
      const angle = Math.round((Math.atan2(dy, dx) / Math.PI) * ANGLES);
      for (let turn = -2; turn <= 2; turn++) {
        const a = (angle + turn + ANGLES * 2) % ANGLES;
        votes[a * span + Math.round(x * cos[a] + y * sin[a]) + reach] += Math.min(strength, 8);
      }
    }
  }

  function strongest(isWanted: (a: number) => boolean) {
    const lines: Line[] = [];
    while (lines.length < LINES) {
      let most = 0, at = -1;
      for (let a = 0; a < ANGLES; a++) {
        if (!isWanted(a)) continue;
        for (let i = a * span; i < (a + 1) * span; i++) if (votes[i] > most) { most = votes[i]; at = i; }
      }
      if (at < 0) break;
      const a = Math.floor(at / span);
      const distance = (at % span) - reach;
      lines.push({ cos: cos[a], sin: sin[a], distance });
      // Clear the votes around it, so the next line is a different one.
      for (let turn = -5; turn <= 5; turn++) {
        const near = (a + turn + ANGLES) % ANGLES;
        const sign = a + turn < 0 || a + turn >= ANGLES ? -1 : 1;
        for (let shift = -4; shift <= 4; shift++) {
          const d = sign * distance + shift + reach;
          if (d >= 0 && d < span) votes[near * span + d] = 0;
        }
      }
    }
    return lines;
  }
  const isUpright = (a: number) => a < ANGLES / 4 || a > (ANGLES * 3) / 4;
  return { upright: strongest(isUpright), level: strongest((a) => !isUpright(a)) };
}

/** Every two lines that are far enough apart, in order of position. */
function pairs(lines: Line[], position: (line: Line) => number, gap: number) {
  const sorted = lines.map((line) => ({ line, at: position(line) })).sort((a, b) => a.at - b.at);
  return sorted.flatMap((first, i) => sorted.slice(i + 1).filter((second) => second.at - first.at > gap).map((second) => [first.line, second.line]));
}

function cross(a: Line, b: Line): Point {
  const det = a.cos * b.sin - a.sin * b.cos;
  return { x: (a.distance * b.sin - b.distance * a.sin) / det, y: (b.distance * a.cos - a.distance * b.cos) / det };
}

/** The brightness between pixels, or null outside the photo. */
function sample({ pixels, width, height }: Grey, x: number, y: number) {
  if (!(x >= 0 && y >= 0 && x <= width - 1 && y <= height - 1)) return null;
  const left = Math.min(Math.floor(x), width - 2), top = Math.min(Math.floor(y), height - 2);
  const fx = x - left, fy = y - top, i = top * width + left;
  return (pixels[i] * (1 - fx) + pixels[i + 1] * fx) * (1 - fy) + (pixels[i + width] * (1 - fx) + pixels[i + width + 1] * fx) * fy;
}

/** 0 if the shape can't be a page. Higher when bright paper meets a darker background all the way round. */
function scoreShape(grey: Grey, shape: Point[]) {
  const { width, height } = grey;
  const edge = 0.03;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = shape[i], b = shape[(i + 1) % 4], c = shape[(i + 2) % 4];
    if (!(a.x > -width * edge && a.x < width * (1 + edge) && a.y > -height * edge && a.y < height * (1 + edge))) return 0;
    const abx = b.x - a.x, aby = b.y - a.y, bcx = c.x - b.x, bcy = c.y - b.y;
    // Corners of a sheet seen at an angle stay roughly square.
    if (abx * bcy - aby * bcx < 0.7 * Math.hypot(abx, aby) * Math.hypot(bcx, bcy)) return 0;
    area += (a.x * b.y - b.x * a.y) / 2;
  }
  const size = area / (width * height);
  if (size < 0.12) return 0;

  let total = 0, strength = 0;
  for (let i = 0; i < 4; i++) {
    const a = shape[i], b = shape[(i + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const inX = -(b.y - a.y) / length, inY = (b.x - a.x) / length;
    const count = 24;
    let good = 0;
    for (let s = 0; s < count; s++) {
      const t = 0.04 + (0.92 * s) / (count - 1);
      const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const inside = sample(grey, x + inX * 3, y + inY * 3);
      const outside = sample(grey, x - inX * 3, y - inY * 3);
      if (inside === null || outside === null) continue;
      if (inside - outside > STEP) good++;
      strength += Math.min(Math.max(inside - outside, 0), 40) / 40 / count / 4;
    }
    if (good / count < 0.55) return 0;
    total += good / count / 4;
  }
  return total < 0.75 ? 0 : total + strength * 0.3 + size * 0.25;
}

/** Moves each side onto the sharpest change near it, so the crop is accurate on the full-size photo. */
function refine(grey: Grey, shape: Point[]) {
  const sides = shape.map((a, i): Line => {
    const b = shape[(i + 1) % 4];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const alongX = (b.x - a.x) / length, alongY = (b.y - a.y) / length;
    const inX = -alongY, inY = alongX;
    let places: { t: number; shift: number }[] = [];
    for (let t = length * 0.05; t < length * 0.95; t += length / 40) {
      let most = 3, shift = NaN;
      for (let s = -4; s <= 4; s += 0.25) {
        const x = a.x + alongX * t + inX * s, y = a.y + alongY * t + inY * s;
        const inside = sample(grey, x + inX, y + inY), outside = sample(grey, x - inX, y - inY);
        if (inside !== null && outside !== null && inside - outside > most) { most = inside - outside; shift = s; }
      }
      if (!Number.isNaN(shift)) places.push({ t, shift });
    }
    // Fit a straight line, then again without the places that don't agree with it.
    let start = 0, slope = 0;
    for (const allowed of [1.5, 0.75, 0]) {
      if (places.length < 8) break;
      const meanT = places.reduce((sum, p) => sum + p.t, 0) / places.length;
      const meanShift = places.reduce((sum, p) => sum + p.shift, 0) / places.length;
      const spread = places.reduce((sum, p) => sum + (p.t - meanT) ** 2, 0);
      slope = places.reduce((sum, p) => sum + (p.t - meanT) * (p.shift - meanShift), 0) / spread;
      start = meanShift - slope * meanT;
      if (allowed) places = places.filter((p) => Math.abs(p.shift - start - slope * p.t) < allowed);
    }
    const x = a.x + inX * start, y = a.y + inY * start;
    const size = Math.hypot(1, slope);
    const cos = (inX - alongX * slope) / size, sin = (inY - alongY * slope) / size;
    return { cos, sin, distance: x * cos + y * sin };
  });
  const moved = shape.map((_, i) => cross(sides[(i + 3) % 4], sides[i]));
  return moved.every((point, i) => Math.hypot(point.x - shape[i].x, point.y - shape[i].y) < 12) ? moved : shape;
}
