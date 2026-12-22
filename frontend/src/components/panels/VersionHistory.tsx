import { useEffect, useState } from "react";
import { Alert, App, Button, Drawer, Empty, Input, Modal, Spin } from "antd";
import { History, Eye } from "lucide-react";
import { api, conflict, savedRevision } from "../../api/diagramApi";
import { parsePages, fitNodeSize, type Page } from "../../model";
import { useFlowStore } from "../../store/useFlowStore";
import { PreviewCanvas } from "../DiagramPreview";
import { when } from "../../Workspace";
import "../templates.css";

type Version = {
  id: string;
  commitMessage: string;
  versionNumber: number;
  createdAt: string;
};

export function VersionHistory({
  close,
  save,
}: {
  close: () => void;
  save: () => Promise<boolean>;
}) {
  const id = useFlowStore((s) => s.doc.id);
  const { message } = App.useApp();
  const [versions, setVersions] = useState<Version[]>([]);
  const [attempt, retry] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const [preview, setPreview] = useState<Version & { pages: Page[] }>();
  const [pageIndex, selectPage] = useState(0);
  const path = "/" + id + "/versions";

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    void api
      .get<Version[]>(path, {
        params: { summary: true },
        signal: controller.signal,
      })
      .then(({ data }) => {
        if (!controller.signal.aborted) setVersions(data);
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, attempt]);

  async function view(item: Version) {
    setBusy(item.id);
    try {
      const { data } = await api.get<{ pagesJson: string }>(
        path + "/" + item.id,
      );
      const pages = parsePages(JSON.parse(data.pagesJson));
      for (const p of pages) for (const n of p.nodes) fitNodeSize(n);
      selectPage(0);
      setPreview({ ...item, pages });
    } catch {
      message.error("Không thể mở phiên bản này. Hãy tải lại lịch sử.");
    } finally {
      setBusy("");
    }
  }

  async function snapshot(restore = false) {
    if (busy || (restore ? !preview : !note.trim())) return;
    setBusy(restore ? "restore" : "create");
    try {
      if (!(await save())) {
        message.warning("Hãy đồng bộ sơ đồ trước khi lưu phiên bản.");
        return;
      }
      const current = useFlowStore.getState().doc;
      if (current.id !== id) return;
      const commitMessage = restore
        ? "Trước khi khôi phục v" + preview!.versionNumber
        : note.trim();
      await api.post(path, {
        commitMessage,
        expectedUpdatedAt: savedRevision(id),
      });
      retry((n) => n + 1);
      if (restore && preview) {
        const state = useFlowStore.getState();
        if (state.doc !== current) {
          message.warning(
            "Sơ đồ vừa thay đổi. Hãy kiểm tra lại trước khi khôi phục.",
          );
          return;
        }
        state.edit((doc) => {
          doc.pages = preview.pages;
        });
        state.switchPage(preview.pages[0].id);
        void save();
        setPreview(undefined);
        close();
        message.success(
          "Đã khôi phục v" + preview.versionNumber + ". Bạn có thể hoàn tác.",
        );
      } else {
        setNote("");
        message.success("Đã lưu phiên bản");
      }
    } catch (error) {
      message.error(
        conflict(error)
          ? "Sơ đồ vừa thay đổi trên máy chủ. Hãy tải lại trước khi tiếp tục."
          : "Không lưu được phiên bản. Sơ đồ được giữ nguyên.",
      );
    } finally {
      setBusy("");
    }
  }

  return (
    <Drawer
      open
      title="Lịch sử phiên bản"
      width={398}
      onClose={close}
      closable={!busy}
      keyboard={!busy}
      maskClosable={!busy}
    >
      <label className="drawer-field-label" htmlFor="version-note">
        Ghi chú phiên bản
      </label>
      <form
        className="panel-actions"
        onSubmit={(e) => {
          e.preventDefault();
          void snapshot();
        }}
      >
        <Input
          id="version-note"
          maxLength={300}
          placeholder="Mô tả thay đổi"
          value={note}
          disabled={!!busy}
          onChange={(e) => setNote(e.target.value)}
        />
        <Button
          type="primary"
          icon={<History size={15} />}
          htmlType="submit"
          loading={busy === "create"}
          disabled={!note.trim() || !!busy || loading}
        >
          Lưu
        </Button>
      </form>
      {failed ? (
        <Alert
          type="warning"
          showIcon
          message="Chưa tải được lịch sử"
          action={
            <Button size="small" onClick={() => retry((n) => n + 1)}>
              Thử lại
            </Button>
          }
        />
      ) : loading ? (
        <Spin />
      ) : versions.length ? (
        versions.map((item) => (
          <div className="doc-item version-row" key={item.id}>
            <div>
              <strong>{item.commitMessage}</strong>
              <small>
                v{item.versionNumber} · {when(item.createdAt)}
              </small>
            </div>
            <Button
              size="small"
              icon={<Eye size={14} />}
              loading={busy === item.id}
              disabled={!!busy}
              onClick={() => void view(item)}
            >
              Xem
            </Button>
          </div>
        ))
      ) : (
        <Empty
          image={Empty.PRESENTED_IMAGE_SIMPLE}
          description="Chưa có phiên bản. Lưu một mốc để có thể quay lại sau."
        />
      )}
      {preview && (
        <Modal
          open
          className="template-modal version-modal"
          width={780}
          title={"Phiên bản " + preview.versionNumber}
          okText={"Khôi phục v" + preview.versionNumber}
          onOk={() => void snapshot(true)}
          confirmLoading={!!busy}
          cancelText="Đóng"
          cancelButtonProps={{ disabled: !!busy }}
          onCancel={() => {
            if (!busy) setPreview(undefined);
          }}
        >
          <p>
            {preview.commitMessage} · {when(preview.createdAt)}
          </p>
          <PreviewCanvas key={pageIndex} page={preview.pages[pageIndex]} />
          <div className="template-tabs">
            {preview.pages.map((page, i) => (
              <button
                key={page.id}
                type="button"
                aria-pressed={i === pageIndex}
                onClick={() => selectPage(i)}
              >
                {page.name}
              </button>
            ))}
          </div>
          <Alert
            type="info"
            showIcon
            message="Flow Studio sẽ lưu phiên bản hiện tại trước khi thay thế tất cả các trang."
          />
        </Modal>
      )}
    </Drawer>
  );
}
