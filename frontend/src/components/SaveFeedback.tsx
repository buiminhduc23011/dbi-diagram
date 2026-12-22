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

export default function SaveFeedback({
  status,
  retry,
}: {
  status: SaveStatus;
  retry: () => Promise<boolean>;
}) {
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
        active.title.slice(0, 185) + " (khôi phục)",
        active.pages,
        doc.projectId,
      );
      if (doc === useFlowStore.getState().doc) {
        discardDraft(active);
        setRecovery(undefined);
        useFlowStore.getState().open(fresh);
      }
      message.success("Đã tạo bản sao trong dự án. Sơ đồ gốc được giữ nguyên.");
    } catch {
      message.error("Chưa thể tạo bản sao. Hãy tải tệp JSON để giữ bản sửa.");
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
      Tải JSON
    </Button>
  );
  if (recovery)
    return (
      <Modal
        open
        title="Có bản nháp chưa đồng bộ"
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
              Bỏ bản nháp
            </Button>
            <Button
              type="primary"
              loading={busy}
              onClick={() => void saveCopy()}
            >
              Khôi phục thành bản sao
            </Button>
          </div>
        }
      >
        <p>
          Bản sửa của “{recovery.title}” trên thiết bị này khác với bản trên máy
          chủ. Bạn có thể mở bản nháp trong một sơ đồ mới và giữ nguyên bản gốc.
        </p>
      </Modal>
    );
  if (status === "Saved" || status === "Saving") return null;
  const note = {
    "Save conflict":
      "Có thay đổi trùng nhau. Lưu bản sao để giữ cả hai phiên bản.",
    "Storage full":
      "Chưa lưu được trên máy và máy chủ. Hãy tải JSON trước khi rời trang.",
    "Saved locally": "Chưa kết nối được máy chủ. Sẽ tự đồng bộ khi có kết nối.",
    Rejected: "Máy chủ từ chối thay đổi. Bản nháp được giữ trên máy.",
  }[status];
  return (
    <div role="alert" className="sync-warning">
      <CloudOff size={16} />
      <span>{note}</span>
      {json}
      {status === "Save conflict" || status === "Rejected" ? (
        <Button size="small" loading={busy} onClick={() => void saveCopy()}>
          Lưu bản sao
        </Button>
      ) : (
        <Button size="small" onClick={() => void retry()}>
          Thử lại
        </Button>
      )}
    </div>
  );
}
