import { useEffect, useState } from "react";
import { App, Button, Modal } from "antd";
import { CloudOff, FileDown } from "lucide-react";
import {
  createDiagram,
  discardDraft,
  getDraft,
  isSynced,
} from "../api/diagramApi";
import type { SaveStatus } from "../api/useDocumentSave";
import type { Doc } from "../model";
import { download } from "../utils/exportUtils";
import { useFlowStore } from "../store/useFlowStore";
import { useI18n } from "../i18n";

export default function SaveFeedback({
  status,
  retry,
}: {
  status: SaveStatus;
  retry: () => Promise<boolean>;
}) {
  const { t } = useI18n();
  const doc = useFlowStore((s) => s.doc);
  const [recovery, setRecovery] = useState<Doc>();
  const [busy, setBusy] = useState(false);
  const { message } = App.useApp();
  useEffect(() => {
    // Only check on open. Never replace a live canvas with an earlier draft.
    const loaded = useFlowStore.getState().doc;
    setRecovery(isSynced(loaded) ? getDraft(loaded.id) : undefined);
  }, [doc.id]);
  const active = recovery || doc;

  async function saveCopy() {
    setBusy(true);
    try {
      const fresh = await createDiagram(
        active.title.slice(0, 185) + t(" (recovered)"),
        active.pages,
        doc.projectId,
      );
      if (doc === useFlowStore.getState().doc) {
        discardDraft(active);
        setRecovery(undefined);
        useFlowStore.getState().open(fresh);
      }
      message.success(
        t("A copy was created in the project. The original diagram is unchanged."),
      );
    } catch {
      message.error(
        t("Could not create a copy yet. Download the JSON file to keep your edits."),
      );
    } finally {
      setBusy(false);
    }
  }

  const json = (
    <Button
      size="small"
      icon={<FileDown size={14} />}
      onClick={() => void download("json", active, active.pages[0])}
    >
      {t("Download JSON")}
    </Button>
  );
  if (recovery)
    return (
      <Modal
        open
        title={t("An unsynced draft is available")}
        keyboard={false}
        maskClosable={false}
        closable={false}
        footer={
          <div className="recovery-actions">
            {json}
            <Button
              disabled={busy}
              onClick={() => {
                discardDraft(recovery);
                setRecovery(undefined);
              }}
            >
              {t("Discard draft")}
            </Button>
            <Button
              type="primary"
              loading={busy}
              onClick={() => void saveCopy()}
            >
              {t("Recover as copy")}
            </Button>
          </div>
        }
      >
        <p>
          {t(
            "The edits to “{title}” on this device differ from the server version. You can open the draft in a new diagram and keep the original unchanged.",
            { title: recovery.title },
          )}
        </p>
      </Modal>
    );
  if (status === "Saved" || status === "Saving") return null;
  const note = {
    "Save conflict": t(
      "There are overlapping changes. Save a copy to keep both versions.",
    ),
    "Storage full": t(
      "Could not save on this device or the server. Download the JSON before leaving.",
    ),
    "Saved locally": t(
      "Cannot reach the server. It will sync automatically once connected.",
    ),
    Rejected: t(
      "The server rejected the change. The draft is kept on this device.",
    ),
  }[status];
  return (
    <div role="alert" className="sync-warning">
      <CloudOff size={16} />
      <span>{note}</span>
      {json}
      {status === "Save conflict" || status === "Rejected" ? (
        <Button size="small" loading={busy} onClick={() => void saveCopy()}>
          {t("Save copy")}
        </Button>
      ) : (
        <Button size="small" onClick={() => void retry()}>
          {t("Retry")}
        </Button>
      )}
    </div>
  );
}
