/**
 * An original drawing of the campus main building, standing in the right-hand corner of the lawn.
 * Units run left to right across the building; the ground line is y = 455.
 */
type Point = [number, number];
type Surface = (u: number, v: number) => Point;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const at = ([x, y]: Point) => `${x.toFixed(1)} ${y.toFixed(1)}`;

/** A flat wall between two vertical edges, each given as [x, top]. */
const wall = (left: Point, right: Point, base = 455): Surface => (u, v) => [
  mix(left[0], right[0], u),
  mix(mix(left[1], right[1], u), base, v),
];

/** The round front, seen from below: higher floors bow upwards. */
const drum: Surface = (u, v) => {
  const side = Math.sin(((u - 0.5) * 164 * Math.PI) / 180);
  return [475 + 99 * side, mix(330 - 16 * (1 - side * side), 452, v)];
};

/** One path holding a pane for every floor and column; `from` and `to` are fractions of a floor. */
function panes(surface: Surface, floors: number, columns: number, from: number, to: number, inset = 0.1) {
  let path = "";
  for (let floor = 0; floor < floors; floor++) {
    for (let column = 0; column < columns; column++) {
      const [left, right] = [(column + inset) / columns, (column + 1 - inset) / columns];
      const [top, bottom] = [(floor + from) / floors, (floor + to) / floors];
      path += `M${at(surface(left, top))}L${at(surface(right, top))}L${at(surface(right, bottom))}L${at(surface(left, bottom))}Z`;
    }
  }
  return path;
}

function outline(surface: Surface) {
  const steps = Array.from({ length: 17 }, (_, i) => i / 16);
  return `M${[...steps.map((u) => at(surface(u, 0))), ...steps.toReversed().map((u) => at(surface(u, 1)))].join("L")}Z`;
}

function Facade({ surface, floors, columns, fill }: { surface: Surface; floors: number; columns: number; fill: string }) {
  return (
    <>
      <path d={outline(surface)} fill={fill} />
      <path d={panes(surface, floors, columns, 0.2, 0.86)} fill="#7f8b93" />
      <path d={panes(surface, floors, columns, 0.62, 0.86)} fill="#b4bcc0" />
    </>
  );
}

const leftWing = wall([215, 217], [294, 224]);
const rightWing = wall([420, 247], [600, 233]);

export function CampusArt({ viewBox = "165 200 460 260", className = "" }: { viewBox?: string; className?: string }) {
  return (
      <svg viewBox={viewBox} preserveAspectRatio="xMidYMid slice" aria-hidden className={className}>
        {/* Right wing, its shaded end wall, and the rooftop banner */}
        <path d="M600 232l14 9v214h-14Z" fill="#cfccc7" />
        <path d={panes(wall([600, 233], [614, 242]), 10, 1, 0.25, 0.8, 0.25)} fill="#8d979d" />
        <Facade surface={rightWing} floors={10} columns={8} fill="#f6f4f1" />
        <path d="M462 241v-8M498 238v-8M534 235v-8M570 232v-8" stroke="#7f8b93" strokeWidth="2" />
        <path d="M414 243 604 228v7L414 250Z" fill="#fff" />
        <path d="M450 221.500 592 210.300v14L450 235.500Z" fill="#56626a" />
        <text transform="translate(455 231.400) skewY(-4.500)" fill="#fff" fontSize="8.800" fontWeight="600" textLength="132" lengthAdjust="spacingAndGlyphs">
          Daffodil International University
        </text>

        {/* Link between the wings */}
        <Facade surface={wall([366, 246], [466, 262])} floors={9} columns={5} fill="#e9e6e2" />
        <path d="M362 241 470 259v6L362 248Z" fill="#fff" />

        {/* Left wing, stair tower and roof frame */}
        <Facade surface={wall([183, 236], [215, 217])} floors={10} columns={1} fill="#d6d3ce" />
        <Facade surface={leftWing} floors={10} columns={3} fill="#f6f4f1" />
        <Facade surface={wall([326, 229], [368, 235])} floors={10} columns={2} fill="#f6f4f1" />
        <path d="M174 235 214 211l82 8v7l-81-7-32 20Z" fill="#fff" />
        <path d="M254 222v-14M290 226v-12M340 232v-9M362 236v-8" stroke="#e9e6e2" strokeWidth="4" />
        <path d="M250 204 368 225v7L250 211Z" fill="#fff" />
        <path d="M294 219q16-8 33 0v236h-33Z" fill="#9aa5ab" />
        <path d="M294 219q8-5 14-5v241h-14Z" fill="#b9c1c5" />
        <path d={Array.from({ length: 10 }, (_, i) => `M294 ${238 + i * 22}q16-6 33 0`).join("")} fill="none" stroke="#f6f4f1" strokeWidth="2.500" />

        {/* Round front with its brown roof, canopy and steps */}
        <Facade surface={drum} floors={5} columns={9} fill="#fbfaf8" />
        <path d={`M${at(drum(0.8, 0))}L${at(drum(0.9, 0))}L${at(drum(1, 0))}L${at(drum(1, 1))}L${at(drum(0.8, 1))}Z`} fill="#4b4a48" opacity=".13" />
        <path d="M369 320q106-34 210 0-4 9-20 13-84-26-170 0-16-4-20-13Z" fill="#8f4f3a" />
        <path d="M369 320q106-34 210 0-106-22-210 0Z" fill="#b96a4e" />
        <path d="M468 412h76v41h-76Z" fill="#5f6a71" />
        <path d="M493 412v41M518 412v41" stroke="#fbfaf8" strokeWidth="3" />
        <path d="M460 406l102-4v7l-102 5Z" fill="#b96a4e" />
        <path d="M466 412v40M556 409v43" stroke="#8f4f3a" strokeWidth="2.500" />
        <path d="M474 446h76l12 14h-100Z" fill="#efece8" />
        <path d="M471 450h82M467 455h91" stroke="#c4c0ba" strokeWidth="1.200" />

        {/* Lawn. It runs far past the edges so reframing never shows where it stops. */}
        <path d="M-8000 456H8000v4000H-8000Z" fill="#c2caab" />
        <path d="M-8000 456H8000v5H-8000Z" fill="#a5b08e" />
        <path d="M-8000 496Q-3000 470 400 476T8000 484v18Q3000 500 400 491T-8000 514Z" fill="#ccd3b7" />
      </svg>
  );
}
