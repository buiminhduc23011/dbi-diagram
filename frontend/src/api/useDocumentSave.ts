import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "antd";
import axios from "axios";
import type { Doc } from "../model";
import { useFlowStore } from "../store/useFlowStore";
import {
  accept,
  cache,
  confirmWrite,
  conflict,
  decode,
  discardDraft,
  isSynced,
  mergeChanges,
  save,
  savedRevision,
  type Remote,
} from "./diagramApi";

import { t } from "../i18n";

export const statusLabels = {
  Saved: "Saved",
  Saving: "Saving…",
  "Saved locally": "Saved locally",
  "Save conflict": "Conflict",
  "Storage full": "Not saved",
  Rejected: "Sync error",
};
export type SaveStatus = keyof typeof statusLabels;

// Both transports use .NET's UTC ISO timestamps. Keep the sub-millisecond
// digits and compare the fraction without its trailing zone suffix.
const newer = (a: string, b?: string) =>
  !b || a.replace(/Z$/, "") > b.replace(/Z$/, "");

function showDocument(next: Doc) {
  const state = useFlowStore.getState();
  if (JSON.stringify(next) === JSON.stringify(state.doc)) return;
  useFlowStore.setState({
    doc: next,
    pageId: next.pages.some((p) => p.id === state.pageId)
      ? state.pageId
      : next.pages[0].id,
    past: [],
    future: [],
    selected: [],
    edgeId: null,
  });
}

export function useDocumentSave(doc: Doc) {
  const { message } = App.useApp();
  const [status, setStatus] = useState<SaveStatus>("Saved");
  const chain = useRef(Promise.resolve(true));
  const writing = useRef<string>();
  const pending = useRef<Remote>();
  const uncertain = useRef<Doc>();
  const lastDraft = useRef<Doc>();
  const [retry, setRetry] = useState(0);

  const receive = useCallback((update: Remote) => {
    const current = useFlowStore.getState().doc;
    if (
      update.id !== current.id ||
      !newer(update.updatedAt, savedRevision(current.id))
    )
      return;
    const queued = pending.current;
    if (queued?.id === current.id && newer(queued.updatedAt, update.updatedAt))
      return;
    if (
      writing.current === current.id ||
      uncertain.current?.id === current.id ||
      !isSynced(current)
    ) {
      pending.current = update;
      return;
    }
    pending.current = undefined;
    showDocument(accept(update));
  }, []);

  const sync = useCallback(async (current: Doc) => {
    // Keep an unconfirmed request across a full outage. A later undo can
    // match our old baseline while the server already has the sent content.
    const prior = uncertain.current;
    if (prior?.id === current.id) {
      const result = await confirmWrite(prior);
      uncertain.current = undefined;
      if (result) return { sent: prior, result };
    }
    try {
      return { sent: current, result: await save(current) };
    } catch (error) {
      if (
        !axios.isAxiosError(error) ||
        !["put", "post"].includes(error.config?.method ?? "") ||
        (error.response && error.response.status < 500)
      )
        throw error;
      uncertain.current = current;
      const result = await confirmWrite(current);
      uncertain.current = undefined;
      if (!result) throw error;
      return { sent: current, result };
    }
  }, []);

  const flush = useCallback(
    (refresh = false) => {
      const id = useFlowStore.getState().doc.id;
      chain.current = chain.current
        .catch(() => false)
        .then(async () => {
          const current = useFlowStore.getState().doc;
          if (current.id !== id) return false;
          if (!refresh && uncertain.current?.id !== id && isSynced(current)) {
            setStatus("Saved");
            return true;
          }
          setStatus("Saving");
          writing.current = id;
          try {
            const { sent, result } = await sync(current);
            const state = useFlowStore.getState();
            if (state.doc.id !== id) return false;
            // A later commit can reach SignalR before this HTTP response.
            // Ignore the echo of our own save and keep the newest revision.
            const queued = pending.current;
            const response =
              queued?.id === id && newer(queued.updatedAt, result.updatedAt)
                ? queued
                : result;
            pending.current = undefined;
            const fresh = decode(response);
            // Typing can continue while a request is in flight. Rebase those extra edits
            // before accepting the new baseline, or the next PUT can undo a peer's work.
            const changed = sent !== state.doc;
            const next = changed ? mergeChanges(sent, state.doc, fresh) : fresh;
            accept(response, fresh);
            discardDraft(sent);
            showDocument(next);
            if (changed && !isSynced(next)) {
              cache(next);
              setRetry((n) => n + 1);
              return false;
            }
            if (changed) discardDraft(state.doc);
            setStatus("Saved");
            return true;
          } catch (error) {
            const latest = useFlowStore.getState().doc;
            if (latest.id !== id) return false;
            if (
              !conflict(error) &&
              uncertain.current?.id !== id &&
              isSynced(latest)
            ) {
              discardDraft(latest);
              setStatus("Saved");
              return true;
            }
            const persisted = cache(latest);
            if (conflict(error)) {
              setStatus("Save conflict");
              message.warning({
                key: "conflict",
                content: t(
                  "The server has changes that overlap your edits. Save a copy or download the JSON.",
                ),
              });
            } else if (!persisted) setStatus("Storage full");
            else if (
              axios.isAxiosError(error) &&
              error.response &&
              error.response.status < 500
            )
              setStatus("Rejected");
            else setStatus("Saved locally");
            return false;
          } finally {
            writing.current = undefined;
          }
        });
      return chain.current;
    },
    [message, sync],
  );

  useEffect(() => {
    if (
      writing.current !== doc.id &&
      uncertain.current?.id !== doc.id &&
      isSynced(doc)
    ) {
      // Undo may bring a pending change back to its saved state.
      if (lastDraft.current?.id === doc.id) discardDraft(lastDraft.current);
      lastDraft.current = undefined;
      setStatus("Saved");
      if (pending.current?.id === doc.id) receive(pending.current);
      return;
    }
    lastDraft.current = doc;
    cache(doc);
    setStatus("Saving");
    const timer = window.setTimeout(() => void flush(), 650);
    return () => clearTimeout(timer);
  }, [doc, retry, flush, receive]);

  useEffect(() => {
    const reconnect = () => setRetry((n) => n + 1);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const current = useFlowStore.getState().doc;
      if (
        writing.current !== current.id &&
        uncertain.current?.id !== current.id &&
        isSynced(current)
      )
        return;
      cache(current);
      event.preventDefault();
      event.returnValue = true;
    };
    const saveOnHide = () => {
      if (
        document.visibilityState === "hidden" &&
        !isSynced(useFlowStore.getState().doc)
      )
        void flush();
    };
    window.addEventListener("online", reconnect);
    window.addEventListener("beforeunload", beforeUnload);
    document.addEventListener("visibilitychange", saveOnHide);
    return () => {
      window.removeEventListener("online", reconnect);
      window.removeEventListener("beforeunload", beforeUnload);
      document.removeEventListener("visibilitychange", saveOnHide);
    };
  }, [flush]);

  useEffect(() => {
    if (status !== "Saved locally" && status !== "Storage full") return;
    const timer = window.setTimeout(() => {
      if (navigator.onLine) void flush();
    }, 15000);
    return () => clearTimeout(timer);
  }, [flush, status]);

  return { status, flush, receive };
}
