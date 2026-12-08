import axios from "axios";
import { parsePages, type Doc } from "../model";
export const api = axios.create({ baseURL: "/api/diagrams", timeout: 5000 });
export type Remote = {
  id: string;
  title: string;
  pagesJson: string;
  updatedAt: string;
};
export const decode = (r: Remote): Doc => ({
  id: r.id,
  title: r.title,
  pages: parsePages(JSON.parse(r.pagesJson)),
});
const serverIds = new Set<string>();
const key = (id: string) => "flow.doc." + id;
export function cache(d: Doc) {
  localStorage.setItem(key(d.id), JSON.stringify(d));
  localStorage.setItem("flow.current", JSON.stringify(d));
}
export function localDocs(): Doc[] {
  return Object.keys(localStorage)
    .filter((k) => k.startsWith("flow.doc."))
    .map((k) => JSON.parse(localStorage.getItem(k)!));
}
export async function list() {
  const local = localDocs().map(({ id, title }) => ({ id, title }));
  try {
    const remote = (await api.get<{ id: string; title: string }[]>("")).data;
    remote.forEach((d) => serverIds.add(d.id));
    return [
      ...remote,
      ...local.filter((d) => !remote.some((r) => r.id === d.id)),
    ];
  } catch {
    return local;
  }
}
export async function read(id: string) {
  try {
    const r = (await api.get<Remote>("/" + id)).data;
    accept(r);
    return decode(r);
  } catch (e) {
    if (axios.isAxiosError(e) && e.response) throw e;
    const v = localStorage.getItem(key(id));
    if (!v) throw e;
    return JSON.parse(v) as Doc;
  }
}
const revisions = new Map<string, { time: string; base: Doc }>();
export function isSynced(d: Doc) {
  const r = revisions.get(d.id);
  return (
    JSON.stringify(d) ===
    (r ? JSON.stringify(r.base) : localStorage.getItem("flow.synced." + d.id))
  );
}
export function accept(r: Remote) {
  serverIds.add(r.id);
  revisions.set(r.id, { time: r.updatedAt, base: decode(r) });
  localStorage.setItem("flow.rev." + r.id, r.updatedAt);
  localStorage.setItem("flow.synced." + r.id, JSON.stringify(decode(r)));
}
export async function save(d: Doc) {
  cache(d);
  const rev = revisions.get(d.id);
  const updatedAt = rev?.time ?? localStorage.getItem("flow.rev." + d.id);
  const base =
    rev?.base ??
    JSON.parse(localStorage.getItem("flow.synced." + d.id) ?? "null");
  const body = {
    id: d.id,
    title: d.title,
    pagesJson: JSON.stringify(d.pages),
    updatedAt,
  };
  if (updatedAt && JSON.stringify(base) === JSON.stringify(d)) {
    const r = (await api.get<Remote>("/" + d.id)).data;
    accept(r);
    return decode(r);
  }
  let r;
  try {
    r = updatedAt
      ? await api.put<Remote>("/" + d.id, body)
      : await api.post<Remote>("", body);
  } catch (e) {
    if (!conflict(e) || !base) throw e;
    const latest = (await api.get<Remote>("/" + d.id)).data;
    const merged = merge(base, d, decode(latest), () => {
      throw e;
    }) as Doc;
    r = await api.put<Remote>("/" + d.id, {
      ...body,
      title: merged.title,
      pagesJson: JSON.stringify(merged.pages),
      updatedAt: latest.updatedAt,
    });
  }
  accept(r.data);
  return decode(r.data);
}
export async function destroy(id: string) {
  if (serverIds.has(id) || localStorage.getItem("flow.rev." + id)) {
    try {
      await api.delete("/" + id);
    } catch (e) {
      if (!axios.isAxiosError(e) || e.response?.status !== 404) throw e;
    }
  }
  serverIds.delete(id);
  revisions.delete(id);
  for (const k of [key(id), "flow.rev." + id, "flow.synced." + id])
    localStorage.removeItem(k);
}
export const conflict = (e: unknown) =>
  axios.isAxiosError(e) && e.response?.status === 409;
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
    const ids = new Set([...remote, ...local].map((v) => v.id));
    return [...ids]
      .map((id) =>
        merge(
          base.find((v) => v.id === id),
          local.find((v) => v.id === id),
          remote.find((v) => v.id === id),
          fail,
        ),
      )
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
