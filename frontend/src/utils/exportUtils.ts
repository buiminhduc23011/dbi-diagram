import type { Doc, Page } from "../model";
import { toMermaid } from "./mermaidConverter";
import { renderDrawing, renderPng } from "./drawing";

export async function download(format: string, doc: Doc, page: Page) {
  const transparent = format.endsWith("-transparent");
  const extension = format.split("-")[0];
  let data: Blob;
  if (extension === "json") {
    data = new Blob(
      [JSON.stringify({ ...doc, schemaVersion: "1.0" }, null, 2)],
      { type: "application/json" },
    );
  } else if (extension === "mmd") {
    data = new Blob([toMermaid(page)], { type: "text/plain;charset=utf-8" });
  } else {
    const drawing = renderDrawing(page, transparent);
    data = extension === "svg" ? drawing.svg : await renderPng(drawing);
  }
  const a = document.createElement("a");
  const url = URL.createObjectURL(data);
  a.download =
    doc.title.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_") + "." + extension;
  a.href = url;
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
