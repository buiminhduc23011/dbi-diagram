import { useMemo, useRef, useState } from "react";
import type { Page, Shape } from "../model";
import { colors } from "../model";
import { Maximize, Minus, Plus, Workflow } from "lucide-react";
import { useI18n } from "../i18n";
import { shapePaths } from "./nodes/shapeSvgs";

type Block = {
  x: number;
  y: number;
  w: number;
  h: number;
  shape: Shape;
  label?: string;
};
export type Preview = {
  nodes: Block[];
  edges: { from: number; to: number; side?: "left" | "right" }[];
};

export function PreviewCanvas({ page }: { page: Page }) {
  const { t } = useI18n();
  const data = useMemo(() => pagePreview(page), [page]);
  const [zoom, setZoom] = useState(1);
  const viewport = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number }>();
  const scale = (next: number) => {
    const box = viewport.current;
    if (!box || next === zoom) return;
    const x = (box.scrollLeft + box.clientWidth / 2) / zoom;
    const y = (box.scrollTop + box.clientHeight / 2) / zoom;
    setZoom(next);
    requestAnimationFrame(() =>
      box.scrollTo(
        x * next - box.clientWidth / 2,
        y * next - box.clientHeight / 2,
      ),
    );
  };
  return (
    <div className="template-canvas preview-bg">
      <div
        className={"preview-scroll" + (zoom > 1 ? " zoomed" : "")}
        ref={viewport}
        role="region"
        aria-label={t("Preview {page}, {count} blocks", {
          page: page.name,
          count: data.nodes.length,
        })}
        tabIndex={zoom > 1 ? 0 : -1}
        onPointerDown={(e) => {
          if (zoom === 1 || e.pointerType === "touch" || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {
            id: e.pointerId,
            x: e.clientX + e.currentTarget.scrollLeft,
            y: e.clientY + e.currentTarget.scrollTop,
          };
        }}
        onPointerMove={(e) => {
          if (drag.current?.id === e.pointerId)
            e.currentTarget.scrollTo(
              drag.current.x - e.clientX,
              drag.current.y - e.clientY,
            );
        }}
        onLostPointerCapture={() => {
          drag.current = undefined;
        }}
      >
        {data.nodes.length ? (
          <div style={{ width: zoom * 100 + "%", height: zoom * 100 + "%" }}>
            <DiagramPreview detailed data={data} />
          </div>
        ) : (
          <span>{t("This page has no visible blocks")}</span>
        )}
      </div>
      {!!data.nodes.length && (
        <div
          role="group"
          className="preview-tools"
          aria-label={t("Zoom preview")}
        >
          <button
            type="button"
            disabled={zoom === 1}
            aria-label={t("Zoom out preview")}
            onClick={() => scale(zoom - 1)}
          >
            <Minus size={15} />
          </button>
          <button
            type="button"
            disabled={zoom === 4}
            aria-label={t("Zoom in preview")}
            onClick={() => scale(zoom + 1)}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            disabled={zoom === 1}
            aria-label={t("Fit preview to frame")}
            onClick={() => scale(1)}
          >
            <Maximize size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

export function pagePreview(page: Page): Preview {
  const visible = new Set(
    page.layers.filter((x) => x.visible).map((x) => x.id),
  );
  const nodes = page.nodes.filter((n) => visible.has(n.data.layer));
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  return {
    nodes: nodes.map((n) => ({
      ...n.position,
      w: n.width ?? 176,
      h: n.height ?? 56,
      shape: n.data.shape,
      label: n.data.label,
    })),
    edges: page.edges
      .filter((e) => index.has(e.source) && index.has(e.target))
      .map((edge) => ({
        from: index.get(edge.source)!,
        to: index.get(edge.target)!,
        side:
          edge.sourceHandle === edge.targetHandle &&
          (edge.sourceHandle === "left" || edge.sourceHandle === "right")
            ? edge.sourceHandle
            : undefined,
      })),
  };
}

function wire(a: Block, b: Block, side?: "left" | "right") {
  const x = a.x + a.w / 2,
    y = a.y + a.h / 2,
    xx = b.x + b.w / 2,
    yy = b.y + b.h / 2;
  if (side) {
    const outside =
      side === "right"
        ? Math.max(a.x + a.w, b.x + b.w) + 36
        : Math.min(a.x, b.x) - 30;
    return `M${x} ${y} H${outside} V${yy} H${xx}`;
  }
  if (Math.abs(xx - x) < 12 || Math.abs(yy - y) < 12)
    return `M${x} ${y} L${xx} ${yy}`;
  if (a.shape === "decision") return `M${x} ${y} H${xx} V${yy}`;
  return Math.abs(xx - x) > Math.abs(yy - y)
    ? `M${x} ${y} H${(x + xx) / 2} V${yy} H${xx}`
    : `M${x} ${y} V${(y + yy) / 2} H${xx} V${yy}`;
}

export function DiagramPreview({
  data,
  detailed = false,
}: {
  data?: Preview;
  detailed?: boolean;
}) {
  if (!data || !data.nodes.length)
    return <Workflow className="no-preview" size={32} aria-hidden />;
  const { nodes, edges } = data;
  const minX = Math.min(...nodes.map((n) => n.x));
  const minY = Math.min(...nodes.map((n) => n.y));
  const width = Math.max(1, ...nodes.map((n) => n.x + n.w - minX));
  const height = Math.max(1, ...nodes.map((n) => n.y + n.h - minY));
  // Do not turn a single node into a card-sized rectangle.
  const padding = Math.max(
    edges.some((edge) => edge.side) ? 40 : 12,
    Math.min(width, height) < 160 && !detailed ? 70 : 0,
  );
  function block(n: Block, i: number) {
    const shape = Object.hasOwn(colors, n.shape) ? n.shape : "process";
    const [fill, stroke] = colors[shape];
    const labelWidth =
      shape === "queue"
        ? n.w * 0.71
        : shape === "decision"
          ? n.w * 0.78
          : n.w - 28;
    return (
      <g key={i} transform={`translate(${n.x},${n.y})`}>
        <path
          transform={`scale(${n.w / 160} ${n.h / 60})`}
          d={shapePaths[shape]}
          stroke={stroke}
          fill={fill}
          strokeWidth={detailed ? 1.3 : 1}
          vectorEffect="non-scaling-stroke"
          strokeDasharray={n.shape === "group" ? "4 3" : undefined}
        />
        {detailed && n.label && (
          <text
            x={shape === "queue" ? n.w * 0.435 : n.w / 2}
            y={
              shape === "group"
                ? 25
                : shape === "database"
                  ? n.h * 0.65
                  : n.h / 2 + 4
            }
            fontSize={Math.max(
              1,
              Math.min(17, labelWidth / (n.label.length * 0.58)),
            )}
            fill="#25395b"
            textAnchor="middle"
            fontWeight="580"
          >
            {n.label}
          </text>
        )}
      </g>
    );
  }
  return (
    <svg
      className="diagram-preview"
      aria-hidden="true"
      viewBox={[
        minX - padding,
        minY - padding,
        width + padding * 2,
        height + padding * 2,
      ].join(" ")}
    >
      {nodes.map((n, i) => n.shape === "group" && block(n, i))}
      {edges.map(({ from, to, side }, i) => (
        <path
          key={i}
          d={wire(nodes[from], nodes[to], side)}
          fill="none"
          stroke="#8096b5"
          strokeWidth={detailed ? 1.4 : 1.15}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {nodes.map((n, i) => n.shape !== "group" && block(n, i))}
    </svg>
  );
}
