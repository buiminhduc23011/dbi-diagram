import { colors, EDGE_SEMANTICS, type EdgeMeta, type Page } from "../model";
import { t } from "../i18n";

const namespace = "http://www.w3.org/2000/svg";
type Box = { x: number; y: number; width: number; height: number };
type Attributes = Record<string, number | string | undefined>;
type Drawing = { svg: Blob; width: number; height: number };

function add<K extends keyof SVGElementTagNameMap>(
  parent: SVGElement,
  tag: K,
  attrs: Attributes,
) {
  const element = document.createElementNS(namespace, tag);
  for (const [name, value] of Object.entries(attrs)) {
    if (value !== undefined) element.setAttribute(name, String(value));
  }
  parent.append(element);
  return element;
}

// Use only flat paint colors. A diagram imported from JSON must not add URLs,
// arbitrary markup, or scripts to a downloaded SVG.
function paint(value: unknown, fallback = "none") {
  return typeof value === "string" &&
    /^(?:#[\da-f]{3,8}|[a-z]+|(?:rgb|hsl)a?\([\d.,% /+-]+\))$/i.test(value) &&
    CSS.supports("color", value)
    ? value
    : fallback;
}

function plain(value: string) {
  return value.replace(
    /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
    "",
  );
}

function centeredText(
  parent: SVGElement,
  box: Box,
  value: string,
  style: CSSStyleDeclaration,
  width?: number,
) {
  if (!value.trim() || box.width <= 0 || box.height <= 0) return;
  const mono = style.fontFamily.includes("monospace");
  const fontSize = parseFloat(style.fontSize);
  const length = width && width > 0 ? width : undefined;
  const text = add(parent, "text", {
    x: box.x + box.width / 2,
    y: box.y + box.height / 2 + fontSize * 0.345,
    "font-size": fontSize,
    "font-weight": style.fontWeight,
    "font-family": mono ? "Consolas, monospace" : undefined,
    "text-anchor": "middle",
    fill: paint(style.color, "#1e293b"),
    textLength: length,
    lengthAdjust: length ? "spacingAndGlyphs" : undefined,
  });
  text.textContent = plain(value);
}

// Read the actual wrap points so multi-line titles stay aligned with the
// canvas. Search for line breaks only when a paragraph actually wraps.
function drawLabel(
  parent: SVGElement,
  label: HTMLElement,
  local: (r: DOMRect) => Box,
) {
  const value = label.textContent ?? "";
  const node = label.firstChild;
  if (!node || node.nodeType !== Node.TEXT_NODE || !value) return;
  const style = getComputedStyle(label);
  const range = document.createRange();
  const rect = (from: number, to: number) => {
    range.setStart(node, from);
    range.setEnd(node, to);
    return local(range.getBoundingClientRect());
  };
  const box = local(label.getBoundingClientRect());
  const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.3;
  let start = 0;
  while (start < value.length) {
    if (value[start] === "\n") {
      start++;
      continue;
    }
    let end = value.indexOf("\n", start);
    if (end < 0) end = value.length;
    const first = rect(start, start + 1);
    if (first.y >= box.y + box.height) break;
    if (rect(start, end).height > line * 1.35) {
      let low = start + 1,
        high = end;
      while (low < high) {
        const mid = Math.ceil((low + high) / 2);
        if (rect(start, mid).height > line * 1.35) high = mid - 1;
        else low = mid;
      }
      end = low;
    }
    const span = rect(start, end);
    const width = Math.min(span.width, box.width);
    centeredText(
      parent,
      { ...span, width },
      value.slice(start, end),
      style,
      width,
    );
    start = end;
  }
}

function drawBadge(parent: SVGElement, label: HTMLElement, box: Box) {
  const style = getComputedStyle(label);
  const radius = Math.min(
    box.height / 2,
    parseFloat(style.borderTopLeftRadius) || 0,
  );
  add(parent, "rect", {
    ...box,
    rx: radius,
    fill: paint(style.backgroundColor),
    stroke:
      style.borderTopStyle === "none" ? "none" : paint(style.borderTopColor),
    "stroke-width": parseFloat(style.borderTopWidth) || 0,
  });
  const value = label.innerText.trim();
  const maxWidth = Math.max(1, box.width - 9);
  const clipped = label.scrollWidth > label.clientWidth + 1;
  const visible = clipped
    ? Array.from(value)
        .slice(
          0,
          Math.max(
            1,
            Math.floor((value.length * maxWidth) / label.scrollWidth) - 1,
          ),
        )
        .join("") + "…"
    : value;
  const size = parseFloat(style.fontSize);
  const fits = visible.length * size * 0.58 < maxWidth;
  centeredText(parent, box, visible, style, fits ? undefined : maxWidth);
}

export function renderDrawing(page: Page, transparent: boolean): Drawing {
  const viewport = document.querySelector<HTMLElement>(".react-flow__viewport");
  if (!viewport) throw Error(t("Open a diagram page before exporting an image."));
  const layers = new Set(page.layers.filter((l) => l.visible).map((l) => l.id));
  const nodes = new Map(
    page.nodes.filter((n) => layers.has(n.data.layer)).map((n) => [n.id, n]),
  );
  if (!nodes.size) throw Error(t("This page has no visible blocks to export."));
  const start = viewport.getBoundingClientRect();
  const zoom =
    new DOMMatrixReadOnly(getComputedStyle(viewport).transform).a || 1;
  const local = (r: DOMRect) => ({
    x: (r.x - start.x) / zoom,
    y: (r.y - start.y) / zoom,
    width: r.width / zoom,
    height: r.height / zoom,
  });
  const boxOf = (el: Element) => local(el.getBoundingClientRect());
  const svg = document.createElementNS(namespace, "svg");
  svg.setAttribute("font-family", "Inter, Segoe UI, Arial, sans-serif");
  add(svg, "title", {}).textContent = plain(page.name);
  const background = add(svg, "rect", {
    fill: transparent
      ? "none"
      : paint(
          getComputedStyle(document.documentElement)
            .getPropertyValue("--bg-canvas")
            .trim(),
          "#ffffff",
        ),
  });
  const groups = add(svg, "g", {});
  const wires = add(svg, "g", {});
  const labels = add(svg, "g", {});
  const blocks = add(svg, "g", {});
  let left = Infinity,
    top = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  function include(box: Box) {
    left = Math.min(left, box.x);
    top = Math.min(top, box.y);
    right = Math.max(right, box.x + box.width);
    bottom = Math.max(bottom, box.y + box.height);
  }
  const seen = new Set<string>();
  for (const node of viewport.querySelectorAll<HTMLElement>(
    ".react-flow__node",
  )) {
    const model = nodes.get(node.dataset.id ?? "");
    if (!model) continue;
    const body = node.querySelector<SVGSVGElement>(".shape-body");
    if (!body) continue;
    const box = boxOf(body);
    if (!box.width || !box.height) continue;
    include(box);
    seen.add(model.id);
    const { shape } = model.data;
    const group = add(shape === "group" ? groups : blocks, "g", {});
    const header = node.querySelector<HTMLElement>(".zone-header");
    if (header) {
      // A stretched 160×60 path makes dashes many pixels thick in viewers
      // which ignore non-scaling-stroke. Draw zones at their final dimensions.
      const style = getComputedStyle(body.querySelector("path")!);
      const stroke = paint(style.stroke, colors.group[1]);
      const fill = paint(style.fill, colors.group[0]);
      add(group, "rect", {
        ...box,
        rx: 8,
        fill,
        stroke,
        "stroke-width": 1.6,
        "stroke-dasharray": "5 3",
      });
      const topBand = boxOf(header);
      add(group, "rect", { ...topBand, rx: 7, fill });
      add(group, "rect", {
        ...topBand,
        rx: 7,
        fill: stroke,
        "fill-opacity": 0.095,
      });
      add(group, "line", {
        x1: box.x,
        y1: box.y + topBand.height,
        x2: box.x + box.width,
        y2: box.y + topBand.height,
        stroke,
        "stroke-opacity": 0.48,
        "stroke-dasharray": "4 3",
      });
    } else {
      const outline = add(group, "g", {
        transform: `translate(${box.x} ${box.y}) scale(${box.width / 160} ${box.height / 60})`,
      });
      for (const path of body.querySelectorAll("path")) {
        const style = getComputedStyle(path);
        add(outline, "path", {
          d: path.getAttribute("d") ?? "",
          fill: paint(style.fill, colors[shape][0]),
          stroke: paint(style.stroke),
          opacity: style.opacity,
          "stroke-width": parseFloat(style.strokeWidth),
          "stroke-linejoin": "round",
          "stroke-dasharray":
            path.getAttribute("stroke-dasharray") ?? undefined,
          "vector-effect": "non-scaling-stroke",
        });
      }
    }
    for (const label of node.querySelectorAll<HTMLElement>(
      ".node-label-main > span, .zone-title-wrap strong",
    )) {
      drawLabel(group, label, local);
    }
    for (const icon of node.querySelectorAll<SVGSVGElement>(
      ".node-label-main > svg,.zone-title-wrap > svg",
    )) {
      // Icons are bundled Lucide drawings. Copy primitives only, never HTML.
      const picture = add(group, "svg", {
        ...boxOf(icon),
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: paint(getComputedStyle(icon).stroke),
        "stroke-width": 1.9,
        "stroke-linecap": "round",
        "stroke-linejoin": "round",
      });
      for (const part of icon.children) {
        if (
          [
            "path",
            "line",
            "polyline",
            "polygon",
            "circle",
            "rect",
            "ellipse",
          ].includes(part.localName)
        )
          picture.append(part.cloneNode(false));
      }
    }
    for (const badge of node.querySelectorAll<HTMLElement>(
      ".node-endpoint,.node-proto,.node-status,.node-owner,.node-payload-chip,.drill,.zone-meta",
    )) {
      const box = boxOf(badge);
      if (!box.width || !box.height) continue;
      include(box);
      drawBadge(group, badge, box);
    }
  }
  if (seen.size !== nodes.size)
    throw Error(t("The diagram is still rendering. Please try again shortly."));

  const edges = new Map(
    page.edges
      .filter((e) => nodes.has(e.source) && nodes.has(e.target))
      .map((e) => [e.id, e]),
  );
  let wireCount = 0;
  for (const line of viewport.querySelectorAll<SVGGElement>(
    ".react-flow__edge",
  )) {
    const model = edges.get(line.dataset.id ?? "");
    const path = line.querySelector<SVGPathElement>(".react-flow__edge-path");
    if (!model || !path) continue;
    wireCount++;
    include(boxOf(path));
    const meta = model.data as EdgeMeta | undefined;
    const color = paint(
      (meta?.semantic && EDGE_SEMANTICS[meta.semantic]?.color) ||
        model.style?.stroke,
      "#778398",
    );
    add(wires, "path", {
      d: path.getAttribute("d") ?? "",
      fill: "none",
      stroke: color,
      "stroke-width": 1.7,
      "stroke-dasharray":
        model.style?.strokeDasharray || model.animated ? "5 4" : undefined,
    });
    const length = path.getTotalLength();
    if (length > 1) {
      // Use geometry for arrow heads, avoiding external resources and marker IDs.
      const arrow = (atEnd: boolean) => {
        const a = path.getPointAtLength(atEnd ? length : 0);
        const b = path.getPointAtLength(atEnd ? length - 1 : 1);
        const angle = (Math.atan2(a.y - b.y, a.x - b.x) * 180) / Math.PI;
        add(wires, "path", {
          d: "M0 0L-8 -5V5Z",
          fill: color,
          transform: `translate(${a.x} ${a.y}) rotate(${angle})`,
        });
      };
      arrow(true);
      if (meta?.bidirectional || model.markerStart) arrow(false);
    }
    const label = line.querySelector<SVGTextElement>(".react-flow__edge-text");
    const rect = line.querySelector<SVGRectElement>(".react-flow__edge-textbg");
    if (label && model.label) {
      const box = boxOf(rect ?? label);
      include(box);
      const style = getComputedStyle(label);
      if (rect)
        add(labels, "rect", {
          ...box,
          rx: 4,
          fill: paint(getComputedStyle(rect).fill, "#fff"),
          "fill-opacity": 0.95,
        });
      const text = add(labels, "text", {
        x: box.x + box.width / 2,
        y: box.y + box.height / 2 + parseFloat(style.fontSize) * 0.35,
        "font-size": parseFloat(style.fontSize),
        "font-weight": style.fontWeight,
        "text-anchor": "middle",
        fill: paint(style.fill, "#334155"),
        textLength: boxOf(label).width,
        lengthAdjust: "spacingAndGlyphs",
      });
      text.textContent = plain(String(model.label));
    }
  }
  if (wireCount !== edges.size)
    throw Error(t("Some connections are not visible. Check the diagram and try again."));
  const x = Math.floor(left) - 32,
    y = Math.floor(top) - 32;
  const width = Math.ceil(right) - x + 32,
    height = Math.ceil(bottom) - y + 32;
  if (!Number.isFinite(width + height) || width < 1 || height < 1)
    throw Error(t("Invalid diagram dimensions."));
  svg.setAttribute("viewBox", [x, y, width, height].join(" "));
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(height));
  for (const [key, v] of Object.entries({ x, y, width, height }))
    background.setAttribute(key, String(v));
  const xml = new XMLSerializer().serializeToString(svg);
  return {
    svg: new Blob([xml], { type: "image/svg+xml;charset=utf-8" }),
    width,
    height,
  };
}

export async function renderPng(drawing: Drawing): Promise<Blob> {
  // Keep large canvases inside browser limits, even on high-DPI devices.
  const { width, height } = drawing;
  const ratio = Math.min(
    2,
    8192 / Math.max(width, height),
    Math.sqrt(16_000_000 / (width * height)),
  );
  if (ratio < 0.2)
    throw Error(t("The page is too large for PNG export. Export SVG to keep it sharp."));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const url = URL.createObjectURL(drawing.svg);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(Error(t("Could not read the drawing. Try exporting SVG.")));
      image.src = url;
    });
    const context = canvas.getContext("2d");
    if (!context) throw Error(t("This device does not support PNG export. Try SVG."));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(Error(t("Could not create the PNG image.")))),
        "image/png",
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
    canvas.width = canvas.height = 0;
  }
}
