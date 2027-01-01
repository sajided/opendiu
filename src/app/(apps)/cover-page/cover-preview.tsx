import { PAGE, type Shape } from "./cover-layout";
import { logos } from "./logos";
import { textWidth } from "./text-widths";

/** Shows the cover as it will look in the PDF. */
export function CoverPreview({ shapes, label }: { shapes: Shape[]; label: string }) {
  return (
    <svg viewBox={`0 0 ${PAGE.width} ${PAGE.height}`} role="img" aria-label={label} className="w-full bg-white">
      {shapes.map((shape, i) => {
        if (shape.kind === "logo") {
          const { logo, x, y, width, height, opacity } = shape;
          return <image key={i} href={logos[logo].src} x={x} y={y} width={width} height={height} opacity={opacity} />;
        }
        if (shape.kind === "line") {
          return <line key={i} x1={shape.x1} y1={shape.y1} x2={shape.x2} y2={shape.y2} stroke={shape.color} strokeWidth={shape.width} />;
        }
        if (shape.kind === "box") {
          const { x, y, width, height, radius, line, color, fill } = shape;
          return <rect key={i} x={x} y={y} width={width} height={height} rx={radius} fill={fill ?? "none"} stroke={color} strokeWidth={line} />;
        }
        if (!shape.text.trim()) return null;
        // textLength keeps the width right on phones that don't have Helvetica or Arial.
        return (
          <text key={i} x={shape.x} y={shape.y} fontSize={shape.size} fontWeight={shape.bold ? 700 : 400} fill={shape.color} textLength={textWidth(shape.text, shape.size, shape.bold)} style={{ fontFamily: "Helvetica, Arial, sans-serif", whiteSpace: "pre" }}>
            {shape.text}
          </text>
        );
      })}
    </svg>
  );
}
