import { prefix, protect } from "./session";
import axios from "axios";
import { fitNodeSize, parsePages, type Doc } from "../model";
import { persist, stored, storageKeys } from "./storage";
export const api = axios.create({
  baseURL: "/api/diagrams",
  headers: { "X-Requested-With": "XMLHttpRequest" },
  timeout: 15000,
});
protect(api);
export type Remote = {
  projectId: string;
  projectName?: string;
  id: string;
  title: string;
  pagesJson: string;
  updatedAt: string;
};
export function decode(r: Remote): Doc {
  const pages = parsePages(JSON.parse(r.pagesJson));
  // Normalize before recording the baseline. Opening older files is read-only.
  for (const page of pages) for (const n of page.nodes) fitNodeSize(n);
  return {
    id: r.id,
    projectId: r.projectId,
    projectName: r.projectName,
    title: r.title,
    pages,
  };
}
const serverIds = new Set<string>();
const key = (id: string) => prefix() + "draft." + id;
const revisions = new Map<string, { time: string; base: Doc }>();

function parseCache(value: string | null): Doc | undefined {
  if (!value) return;
  try {
    const d = JSON.parse(value);
    if (typeof d?.id !== "string" || typeof d.title !== "string") return;
    parsePages(d.pages);
    return d;
  } catch {
    return;
  }
}

export function getDraft(id: string) {
  return parseCache(stored(key(id)));
}
export function discardDraft(d: Doc) {
  // Do not delete newer edits made during this request, including in another tab.
  if (stored(key(d.id)) === JSON.stringify(d)) persist(key(d.id), null);
}

export function cache(d: Doc) {
  return persist(key(d.id), JSON.stringify(d));
}
function localDocs(onlyNew: boolean): Doc[] {
  const docs = new Map<string, Doc>();
  const keys = storageKeys();
  const scope = prefix();
  for (const kind of onlyNew
    ? ["doc.", "draft."]
    : ["synced.", "doc.", "draft."]) {
    const start = scope + kind;
    for (const name of keys.filter((k) => k.startsWith(start))) {
      if (onlyNew && stored(scope + "rev." + name.slice(start.length)))
        continue;
      const d = parseCache(stored(name));
      if (d) docs.set(d.id, d);
    }
  }
  return [...docs.values()];
}
export async function list(projectId?: string) {
  // Most switches are online. Avoid parsing every cached diagram on that path.
  const local = (onlyNew = false) =>
    localDocs(onlyNew)
      .filter((d) => !projectId || d.projectId === projectId)
      .map(({ id, title }) => ({ id, title }));
  try {
    const remote = (
      await api.get<{ id: string; title: string }[]>("", {
        params: { projectId },
      })
    ).data;
    remote.forEach((d) => serverIds.add(d.id));
    return [
      ...remote,
      ...local(true).filter(
        (d) =>
          !stored(prefix() + "rev." + d.id) &&
          !remote.some((r) => r.id === d.id),
      ),
    ];
  } catch {
    return local();
  }
}
export async function read(id: string) {
  try {
    const r = (await api.get<Remote>("/" + encodeURIComponent(id))).data;
    const legacyKey = prefix() + "doc." + r.id;
    const legacy = stored(legacyKey);
    const prior = stored(prefix() + "synced." + r.id);
    if (
      legacy &&
      (legacy === prior || (!stored(key(r.id)) && persist(key(r.id), legacy)))
    )
      persist(legacyKey, null);
    const fresh = accept(r);
    discardDraft(fresh);
    return structuredClone(fresh);
  } catch (e) {
    if (
      axios.isAxiosError(e) &&
      e.response?.status === 404 &&
      !stored(prefix() + "rev." + id)
    ) {
      const unsaved = getDraft(id);
      if (unsaved && unsaved.id === id) return unsaved;
    }
    if (!axios.isAxiosError(e) || e.response) throw e;
    const offline =
      getDraft(id) ??
      parseCache(stored(prefix() + "doc." + id)) ??
      parseCache(stored(prefix() + "synced." + id));
    if (!offline) throw e;
    return offline;
  }
}
export function isSynced(d: Doc) {
  const r = revisions.get(d.id);
  return !!r && (r.base === d || JSON.stringify(d) === JSON.stringify(r.base));
}
export function savedRevision(id: string) {
  return revisions.get(id)?.time;
}
export async function createDiagram(
  title: string,
  pages: Doc["pages"],
  projectId?: string,
) {
  const { data } = await api.post<Remote>("", {
    title,
    projectId,
    pagesJson: JSON.stringify(pages),
  });
  return accept(data);
}
export function accept(r: Remote, base = decode(r)) {
  serverIds.add(r.id);
  revisions.set(r.id, { time: r.updatedAt, base });
  if (persist(prefix() + "synced." + r.id, JSON.stringify(base)))
    persist(prefix() + "rev." + r.id, r.updatedAt);
  return base;
}

// A connection can fail after SQLite commits. Confirm that the server has
// the attempted changes before retrying or rebasing a subsequent undo.
export async function confirmWrite(sent: Doc) {
  const { data: latest } = await api.get<Remote>(
    "/" + encodeURIComponent(sent.id),
  );
  const known = revisions.get(sent.id);
  if (known && latest.updatedAt === known.time) return;
  const remote = decode(latest);
  const combined = known ? mergeChanges(known.base, sent, remote) : sent;
  if (
    combined.title === remote.title &&
    JSON.stringify(combined.pages) === JSON.stringify(remote.pages)
  )
    return latest;
}

export async function save(d: Doc) {
  const rev = revisions.get(d.id);
  const updatedAt = rev?.time ?? stored(prefix() + "rev." + d.id);
  const base = rev?.base ?? parseCache(stored(prefix() + "synced." + d.id));
  const body = {
    id: d.id,
    title: d.title,
    projectId: updatedAt ? undefined : d.projectId,
    pagesJson: JSON.stringify(d.pages),
    updatedAt,
  };
  if (updatedAt && JSON.stringify(base) === JSON.stringify(d)) {
    return (await api.get<Remote>("/" + d.id)).data;
  }
  let r;
  try {
    r = updatedAt
      ? await api.put<Remote>("/" + d.id, body)
      : await api.post<Remote>("", body);
  } catch (e) {
    if (!conflict(e) || !base) throw e;
    const latest = (await api.get<Remote>("/" + d.id)).data;
    const remote = decode(latest);
    const merged = mergeChanges(base, d, remote);
    if (JSON.stringify(merged) === JSON.stringify(remote)) return latest;
    r = await api.put<Remote>("/" + d.id, {
      ...body,
      title: merged.title,
      pagesJson: JSON.stringify(merged.pages),
      updatedAt: latest.updatedAt,
    });
  }
  return r.data;
}
export async function destroy(id: string) {
  if (serverIds.has(id) || stored(prefix() + "rev." + id)) {
    try {
      await api.delete("/" + id);
    } catch (e) {
      if (!axios.isAxiosError(e) || e.response?.status !== 404) throw e;
    }
  }
  serverIds.delete(id);
  revisions.delete(id);
  for (const k of [
    key(id),
    prefix() + "doc." + id,
    prefix() + "rev." + id,
    prefix() + "synced." + id,
  ])
    persist(k, null);
}
class EditConflict extends Error {}
export const conflict = (e: unknown) =>
  e instanceof EditConflict ||
  (axios.isAxiosError(e) && e.response?.status === 409);
export function mergeChanges(base: Doc, local: Doc, remote: Doc) {
  const merged = merge(base, local, remote, () => {
    throw new EditConflict();
  }) as Doc;
  // Two independent edits can together produce a dangling wire or remove all pages.
  try {
    parsePages(merged.pages);
  } catch {
    throw new EditConflict();
  }
  return merged;
}
// Merge disjoint edits against the revision the editor actually loaded.
function merge(
  base: unknown,
  local: unknown,
  remote: unknown,
  fail: () => never,
): unknown {
  const same = (a: unknown, b: unknown) =>
    JSON.stringify(a) === JSON.stringify(b);
  if (same(local, remote) || same(base, remote)) return local;
  if (same(base, local)) return remote;
  if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)) {
    if (
      ![...base, ...local, ...remote].every(
        (v) => v && typeof v.id === "string",
      )
    )
      return fail();
    const index = (items: { id: string }[]) =>
      new Map(items.map((item) => [item.id, item]));
    const original = index(base),
      mine = index(local),
      theirs = index(remote);
    const common = (rows: typeof original) =>
      [...rows.keys()].filter(
        (id) => original.has(id) && mine.has(id) && theirs.has(id),
      );
    const ourOrder = common(mine),
      theirOrder = common(theirs);
    const moved = !same(common(original), ourOrder);
    if (
      moved &&
      !same(common(original), theirOrder) &&
      !same(ourOrder, theirOrder)
    )
      return fail();
    const ids = moved
      ? new Set([...mine.keys(), ...theirs.keys()])
      : new Set([...theirs.keys(), ...mine.keys()]);
    return [...ids]
      .map((id) => merge(original.get(id), mine.get(id), theirs.get(id), fail))
      .filter((v) => v !== undefined);
  }
  const obj = (v: unknown): v is Record<string, unknown> =>
    !!v && typeof v === "object" && !Array.isArray(v);
  if (obj(base) && obj(local) && obj(remote))
    return Object.fromEntries(
      [...new Set([...Object.keys(local), ...Object.keys(remote)])].map((k) => [
        k,
        merge(base[k], local[k], remote[k], fail),
      ]),
    );
  return fail();
}
