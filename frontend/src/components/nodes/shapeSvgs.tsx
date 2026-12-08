import type { Shape } from "../../model";
export function ShapeSvg({
  shape,
  fill,
  stroke,
  dashed = false,
  mini = false,
}: {
  shape: Shape;
  fill: string;
  stroke: string;
  dashed?: boolean;
  mini?: boolean;
}) {
  const w = 160,
    h = 60;
  const d: Record<Shape, string> = {
    terminal: "M30 2H130a28 28 0 0 1 0 56H30a28 28 0 0 1 0-56Z",
    process: "M8 2H152Q158 2 158 8V52Q158 58 152 58H8Q2 58 2 52V8Q2 2 8 2Z",
    decision: "M80 2L158 30 80 58 2 30Z",
    io: "M22 2H158L138 58H2Z",
    module: "M2 2H158V58H2Z M13 2V58 M147 2V58",
    database:
      "M2 12C2 -1 158 -1 158 12V48C158 62 2 62 2 48Z M2 12C2 26 158 26 158 12",
    group: "M2 2H158V58H2Z",
  };
  return (
    <svg
      className={mini ? "shape-mini" : "shape-body"}
      viewBox={"0 0 " + w + " " + h}
      preserveAspectRatio="none"
      aria-hidden
    >
      <path
        d={d[shape]}
        fill={fill}
        stroke={stroke}
        strokeWidth={mini ? 1.5 : 1.65}
        strokeLinejoin="round"
        strokeDasharray={dashed || shape === "group" ? "5 3" : undefined}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
