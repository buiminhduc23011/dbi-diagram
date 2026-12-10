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
    process: "M9 2H151Q158 2 158 9V51Q158 58 151 58H9Q2 58 2 51V9Q2 2 9 2Z",
    decision: "M80 2L158 30 80 58 2 30Z",
    delay: "M8 2H118A38 28 0 0 1 118 58H8Q2 58 2 52V8Q2 2 8 2Z M15 2V58",
    machine:
      "M11 2H149L158 11V49L149 58H11L2 49V11Z M2 13H10 M150 13H158 M2 47H10 M150 47H158",
    io: "M20 2H158L140 58H2Z",
    api: "M9 2H151Q158 2 158 9V51Q158 58 151 58H9Q2 58 2 51V9Q2 2 9 2Z",
    event: "M18 2H142L158 30L142 58H18L2 30Z",
    queue:
      "M16 2H144C152 2 158 14 158 30C158 46 152 58 144 58H16C8 58 2 46 2 30C2 14 8 2 16 2Z M144 2C136 2 130 14 130 30C130 46 136 58 144 58",
    database:
      "M2 12C2 -1 158 -1 158 12V48C158 62 2 62 2 48Z M2 12C2 26 158 26 158 12",
    external:
      "M9 2H151Q158 2 158 9V51Q158 58 151 58H9Q2 58 2 51V9Q2 2 9 2Z",
    module: "M5 2H155Q158 2 158 5V55Q158 58 155 58H5Q2 58 2 55V5Q2 2 5 2Z M14 2V58 M146 2V58",
    group: "M8 2H152Q158 2 158 8V52Q158 58 152 58H8Q2 58 2 52V8Q2 2 8 2Z",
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
        strokeWidth={mini ? 1.55 : 1.7}
        strokeLinejoin="round"
        strokeDasharray={
          dashed || shape === "group" || shape === "external" ? "5 3" : undefined
        }
        vectorEffect="non-scaling-stroke"
      />
      {shape === "api" && (
        <path
          d="M9 2H13V58H9Q2 58 2 51V9Q2 2 9 2Z"
          fill={stroke}
          opacity={0.85}
        />
      )}
      {shape === "machine" && (
        <path
          d="M11 2H149L154 7H6Z"
          fill={stroke}
          opacity={0.22}
        />
      )}
    </svg>
  );
}
