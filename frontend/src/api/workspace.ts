import { useEffect, useState } from "react";
import { http } from "./session";
import type { Preview } from "../components/DiagramPreview";
import { t } from "../i18n";

export type Project = {
  id: string;
  name: string;
  color: string;
  description?: string;
  isArchived: boolean;
  isStarred: boolean;
  diagramCount: number;
  updatedAt: string;
};

export type Diagram = {
  id: string;
  title: string;
  description?: string;
  projectId: string;
  updatedAt: string;
  isStarred: boolean;
  pageCount?: number;
};

type Workspace = {
  projects: Project[];
  project?: Project;
  diagrams: Diagram[];
};

export function useWorkspace(id: string | undefined, archived: boolean) {
  const [data, setData] = useState<Workspace>({ projects: [], diagrams: [] });
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    setError("");
    async function load() {
      const [projects, detail, docs] = await Promise.all([
        http.get<Project[]>("/projects", { params: { archived }, signal }),
        id
          ? http.get<Project & { diagrams: Diagram[] }>("/projects/" + id, {
              signal,
            })
          : null,
        id || archived
          ? null
          : http.get<Diagram[]>("/diagrams", {
              params: { archived: false },
              signal,
            }),
      ]);
      if (!signal.aborted) {
        const project = detail?.data;
        setData({
          projects: projects.data,
          project: project
            ? { ...project, diagramCount: project.diagrams.length }
            : undefined,
          diagrams: project?.diagrams ?? docs?.data ?? [],
        });
      }
    }
    void load()
      .catch((e) => {
        if (!signal.aborted)
          setError(
            e.response?.status === 404
              ? t("This project does not exist or you do not have access to it.")
              : t("Could not load data. Check your connection and try again."),
          );
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, archived, revision]);

  async function star(item: Project | Diagram) {
    const path = "title" in item ? "/diagrams/" : "/projects/";
    const isStarred = !item.isStarred;
    await http.patch(path + item.id + "/star", { isStarred });
    const update = <T extends Project | Diagram>(row: T) =>
      row.id === item.id ? { ...row, isStarred } : row;
    setData((old) => ({
      ...old,
      ...(path === "/projects/"
        ? {
            projects: old.projects.map(update),
            project: old.project && update(old.project),
          }
        : { diagrams: old.diagrams.map(update) }),
    }));
  }
  return {
    ...data,
    loading,
    error,
    star,
    refresh: () => setRevision((n) => n + 1),
  };
}

export type CardPreview = Preview & { id: string; pageCount: number };

export function usePreviews(documents: Diagram[]) {
  const [cache, setCache] = useState(new Map<string, CardPreview>());
  const keyOf = (d: Diagram) => d.id + "@" + d.updatedAt;
  const missing = documents
    .filter((d) => !cache.has(keyOf(d)))
    .slice(0, 12)
    .map(keyOf)
    .join(",");
  useEffect(() => {
    if (!missing) return;
    const controller = new AbortController();
    const keys = missing.split(",");
    const params = new URLSearchParams();
    for (const key of keys) params.append("ids", key.split("@")[0]);
    // Batch only the visible cards. Filtering the list never needs the full documents.
    const timer = window.setTimeout(async () => {
      try {
        const { data } = await http.get<CardPreview[]>("/diagrams/previews", {
          params,
          signal: controller.signal,
        });
        if (!controller.signal.aborted)
          setCache((old) => {
            const next = new Map(old);
            for (const card of data) {
              const key = keys.find((k) => k.startsWith(card.id + "@"));
              if (key) next.set(key, card);
            }
            return next;
          });
      } catch {
        /* The title and actions stay usable if a thumbnail fails. */
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [missing]);
  return (d: Diagram) => cache.get(keyOf(d));
}
