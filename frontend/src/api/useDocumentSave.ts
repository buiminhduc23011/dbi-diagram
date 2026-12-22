import { useCallback, useEffect, useRef, useState } from "react";
import { App } from "antd";
import axios from "axios";
import type { Doc } from "../model";
import { useFlowStore } from "../store/useFlowStore";
import {
  accept,
  cache,
  conflict,
  decode,
  discardDraft,
  isSynced,
  mergeChanges,
  save,
} from "./diagramApi";

export const statusLabels = {
  Saved: "Đã lưu",
  Saving: "Đang lưu…",
  "Saved locally": "Đã lưu trên máy",
  "Save conflict": "Xung đột",
  "Storage full": "Chưa lưu được",
  Rejected: "Lỗi đồng bộ",
};
export type SaveStatus = keyof typeof statusLabels;

export function useDocumentSave(doc: Doc) {
  const { message } = App.useApp();
  const [status, setStatus] = useState<SaveStatus>("Saved");
  const chain = useRef(Promise.resolve(true));
  const writing = useRef(false);
  const lastDraft = useRef<Doc>();
  const [retry, setRetry] = useState(0);

  const flush = useCallback(
    (refresh = false) => {
      const id = useFlowStore.getState().doc.id;
      chain.current = chain.current
        .catch(() => false)
        .then(async () => {
          const current = useFlowStore.getState().doc;
          if (current.id !== id) return false;
          if (!refresh && isSynced(current)) {
            setStatus("Saved");
            return true;
          }
          setStatus("Saving");
          writing.current = true;
          try {
            const response = await save(current);
            const state = useFlowStore.getState();
            if (state.doc.id !== id) return false;
            const fresh = decode(response);
            // Typing can continue while a request is in flight. Rebase those extra edits
            // before accepting the new baseline, or the next PUT can undo a peer's work.
            const changed = current !== state.doc;
            const next = changed
              ? mergeChanges(current, state.doc, fresh)
              : fresh;
            accept(response, fresh);
            discardDraft(current);
            if (JSON.stringify(next) !== JSON.stringify(state.doc)) {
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
            if (changed && !isSynced(next)) {
              setRetry((n) => n + 1);
              return false;
            }
            setStatus("Saved");
            return true;
          } catch (error) {
            const latest = useFlowStore.getState().doc;
            if (latest.id !== id) return false;
            if (!conflict(error) && isSynced(latest)) {
              setStatus("Saved");
              return true;
            }
            const persisted = cache(latest);
            if (conflict(error)) {
              setStatus("Save conflict");
              message.warning({
                key: "conflict",
                content:
                  "Máy chủ có thay đổi trùng với bản sửa của bạn. Hãy lưu bản sao hoặc tải JSON.",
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
            writing.current = false;
          }
        });
      return chain.current;
    },
    [message],
  );

  useEffect(() => {
    if (isSynced(doc)) {
      // Undo may bring a pending change back to its saved state.
      if (lastDraft.current?.id === doc.id) discardDraft(lastDraft.current);
      lastDraft.current = undefined;
      setStatus("Saved");
      return;
    }
    lastDraft.current = doc;
    cache(doc);
    setStatus("Saving");
    const timer = window.setTimeout(() => void flush(), 650);
    return () => clearTimeout(timer);
  }, [doc, retry, flush]);

  useEffect(() => {
    const reconnect = () => setRetry((n) => n + 1);
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const current = useFlowStore.getState().doc;
      if (isSynced(current)) return;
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

  return { status, flush, writing };
}
