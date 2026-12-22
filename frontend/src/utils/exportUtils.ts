import { toPng, toSvg } from "html-to-image";
import { getNodesBounds, getViewportForBounds } from "@xyflow/react";
import type { Doc, Page } from "../model";
import { toMermaid } from "./mermaidConverter";
export async function download(format: string, d: Doc, p: Page) {
  const transparent = format.endsWith("-transparent");
  format = format.split("-")[0];
  let href: string;
  let blob = false;
  if (format === "json" || format === "mmd") {
    href = URL.createObjectURL(
      new Blob(
        [
          format === "json"
            ? JSON.stringify({ ...d, schemaVersion: "1.0" }, null, 2)
            : toMermaid(p),
        ],
        { type: format === "json" ? "application/json" : "text/plain" },
      ),
    );
    blob = true;
  } else {
    const element = document.querySelector<HTMLElement>(
      ".react-flow__viewport",
    );
    if (!element) throw Error("Hãy mở trang sơ đồ trước khi xuất ảnh.");
    const visible = new Set(p.layers.filter((l) => l.visible).map((l) => l.id));
    const nodes = p.nodes.filter((n) => visible.has(n.data.layer));
    if (!nodes.length) throw Error("Trang chưa có khối hiển thị để xuất ảnh.");
    const bounds = getNodesBounds(nodes),
      width = Math.max(200, bounds.width + 96),
      height = Math.max(100, bounds.height + 96),
      v = getViewportForBounds(bounds, width, height, 1, 1, 0);
    href = await (format === "svg" ? toSvg : toPng)(element, {
      width,
      height,
      backgroundColor: transparent
        ? undefined
        : getComputedStyle(document.documentElement)
            .getPropertyValue("--bg-canvas")
            .trim(),
      style: {
        width: width + "px",
        height: height + "px",
        transform: "translate(" + v.x + "px," + v.y + "px) scale(1)",
      },
      filter: (n) =>
        !(
          n instanceof Element &&
          n.matches(
            ".quick,.selection-box,.node-resize-line,.node-resize-handle,.react-flow__handle,.react-flow__resize-control,.remote-cursor",
          )
        ),
    });
  }
  const a = document.createElement("a");
  a.href = href;
  a.download = d.title + "." + format;
  a.click();
  if (blob) setTimeout(() => URL.revokeObjectURL(href), 500);
}
