import { create } from "zustand";
import {
  uid,
  type FNode,
  blank,
  example,
  fitNodeSize,
  isEdgeLocked,
  type Doc,
  type Page,
} from "../model";
const doc = example();
type State = {
  clipboard: { nodes: FNode[]; edges: Page["edges"] };
  doc: Doc;
  pageId: string;
  selected: string[];
  edgeId: string | null;
  past: Doc[];
  future: Doc[];
  revision: number;
  edit: (fn: (d: Doc) => void, history?: boolean) => void;
  pageEdit: (fn: (p: Page) => void, history?: boolean) => void;
  open: (d: Doc) => void;
  undo: (redo?: boolean) => void;
  select: (ids: string[], edge?: string | null) => void;
  switchPage: (id: string) => void;
  setViewport: (v: Doc["pages"][number]["viewport"]) => void;
  checkpoint: () => void;
};
export const useFlowStore = create<State>((set, get) => ({
  clipboard: { nodes: [], edges: [] },
  doc,
  pageId: doc.pages[0].id,
  selected: doc.pages[0].nodes.some((n) => n.id === "review") ? ["review"] : [],
  edgeId: null,
  past: [],
  future: [],
  revision: 0,
  edit: (fn, history = true) => {
    const s = get(),
      d = structuredClone(s.doc);
    fn(d);
    if (!d.pages.length) d.pages.push(blank());
    set({
      doc: d,
      revision: s.revision + 1,
      pageId: d.pages.some((p) => p.id === s.pageId) ? s.pageId : d.pages[0].id,
      ...(history ? { past: [...s.past.slice(-59), s.doc], future: [] } : {}),
    });
  },
  pageEdit: (fn, h = true) =>
    get().edit((d) => fn(d.pages.find((p) => p.id === get().pageId)!), h),
  checkpoint: () =>
    set((s) => ({ past: [...s.past.slice(-59), s.doc], future: [] })),
  open: (d) => {
    // Older documents and templates were stored with dimensions that did not
    // account for a wrapped label plus its endpoint chip, so the text was
    // clipped by the block outline. Grow any block that cannot fit its content.
    for (const page of d.pages) for (const n of page.nodes) fitNodeSize(n);
    set({
      doc: d,
      pageId: d.pages[0].id,
      past: [],
      future: [],
      selected: [],
      edgeId: null,
      revision: 0,
    });
  },
  undo: (redo = false) => {
    const s = get(),
      from = redo ? s.future : s.past,
      to = redo ? s.past : s.future,
      d = from.at(-1);
    if (d)
      set({
        doc: d,
        pageId: d.pages.some((p) => p.id === s.pageId)
          ? s.pageId
          : d.pages[0].id,
        selected: [],
        edgeId: null,
        revision: s.revision + 1,
        ...(redo
          ? { future: from.slice(0, -1), past: [...to, s.doc] }
          : { past: from.slice(0, -1), future: [...to, s.doc] }),
      });
  },
  select: (selected, edgeId = null) => set({ selected, edgeId }),
  switchPage: (pageId) => {
    if (get().doc.pages.some((p) => p.id === pageId))
      set({ pageId, selected: [], edgeId: null });
  },
  // Viewport changes are frequent and must not clone every node/edge, so this
  // patches just the active page instead of going through `edit`.
  setViewport: (viewport) => {
    const s = get();
    set({
      doc: {
        ...s.doc,
        pages: s.doc.pages.map((p) =>
          p.id === s.pageId ? { ...p, viewport } : p,
        ),
      },
      revision: s.revision + 1,
    });
  },
}));
export const current = () => {
  const s = useFlowStore.getState();
  return s.doc.pages.find((p) => p.id === s.pageId)!;
};
export function removeSelection() {
  const s = useFlowStore.getState();
  const page = current();
  const line = page.edges.find((e) => e.id === s.edgeId);
  if (line && isEdgeLocked(page, line)) return;
  const editable = new Set(
    page.layers.filter((l) => l.visible && !l.locked).map((l) => l.id),
  );
  const selected = new Set(s.selected);
  const ids = new Set(
    page.nodes
      .filter((n) => selected.has(n.id) && editable.has(n.data.layer))
      .map((n) => n.id),
  );
  if (!line && !ids.size) return;
  s.pageEdit((p) => {
    p.nodes = p.nodes.filter((n) => !ids.has(n.id));
    p.edges = p.edges.filter(
      (e) => e.id !== s.edgeId && !ids.has(e.source) && !ids.has(e.target),
    );
  });
  s.select([]);
}

export function selectAll() {
  const p = current();
  const visible = new Set(p.layers.filter((l) => l.visible).map((l) => l.id));
  useFlowStore
    .getState()
    .select(p.nodes.filter((n) => visible.has(n.data.layer)).map((n) => n.id));
}

export function copySelection(cut = false) {
  const s = useFlowStore.getState(),
    p = current();
  const nodes = p.nodes.filter(
    (n) =>
      s.selected.includes(n.id) &&
      (!cut || !p.layers.find((l) => l.id === n.data.layer)?.locked),
  );
  if (!nodes.length) return;
  const ids = new Set(nodes.map((n) => n.id));
  const edges = p.edges.filter((e) => ids.has(e.source) && ids.has(e.target));
  useFlowStore.setState({ clipboard: structuredClone({ nodes, edges }) });
  if (cut) removeSelection();
}

export function pasteSelection(at?: { x: number; y: number }) {
  const s = useFlowStore.getState(),
    p = current();
  const { nodes, edges } = structuredClone(s.clipboard);
  const layers = p.layers.filter((l) => l.visible && !l.locked);
  if (!nodes.length || !layers.length) return;
  const dx = at ? at.x - Math.min(...nodes.map((n) => n.position.x)) : 32;
  const dy = at ? at.y - Math.min(...nodes.map((n) => n.position.y)) : 32;
  const ids = new Map(nodes.map((n) => [n.id, uid()]));
  for (const n of nodes) {
    n.id = ids.get(n.id)!;
    n.position.x += dx;
    n.position.y += dy;
    if (!layers.some((l) => l.id === n.data.layer)) n.data.layer = layers[0].id;
  }
  s.pageEdit((pg) => {
    pg.nodes.push(...nodes);
    pg.edges.push(
      ...edges.map((e) => ({
        ...e,
        id: uid(),
        source: ids.get(e.source)!,
        target: ids.get(e.target)!,
      })),
    );
  });
  s.select([...ids.values()]);
}
