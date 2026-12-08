import { create } from "zustand";
import { blank, example, parsePages, type Doc, type Page } from "../model";
function initial() {
  try {
    const d = JSON.parse(localStorage.getItem("flow.current") || "null") as Doc;
    parsePages(d.pages);
    return d;
  } catch {
    return example();
  }
}
const doc = initial();
type State = {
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
  checkpoint: () => void;
};
export const useFlowStore = create<State>((set, get) => ({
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
  open: (d) =>
    set({
      doc: d,
      pageId: d.pages[0].id,
      past: [],
      future: [],
      selected: [],
      edgeId: null,
      revision: 0,
    }),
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
}));
export const current = () => {
  const s = useFlowStore.getState();
  return s.doc.pages.find((p) => p.id === s.pageId)!;
};
export function removeSelection() {
  const s = useFlowStore.getState(),
    ids = s.selected.filter(
      (id) =>
        !current().layers.find(
          (l) => l.id === current().nodes.find((n) => n.id === id)?.data.layer,
        )?.locked,
    );
  s.pageEdit((p) => {
    p.nodes = p.nodes.filter((n) => !ids.includes(n.id));
    p.edges = p.edges.filter(
      (e) =>
        e.id !== s.edgeId && !ids.includes(e.source) && !ids.includes(e.target),
    );
  });
  s.select([]);
}
