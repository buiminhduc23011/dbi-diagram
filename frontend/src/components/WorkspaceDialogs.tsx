import { useState } from "react";
import { Alert, App, Form, Input, Modal, Select } from "antd";
import { Check } from "lucide-react";
import type { Diagram, Project } from "../api/workspace";
import { editor, http } from "../api/session";
import { blank } from "../model";
import { templateCatalog, templatePages } from "../utils/starterFlow";
import { TemplateChooser } from "./TemplateChooser";

export type Dialog =
  | { kind: "project"; item?: Project }
  | { kind: "diagram"; template?: number }
  | { kind: "rename" | "move"; item: Diagram };

const colors = [
  "#2563eb",
  "#7c3aed",
  "#db2777",
  "#e0572b",
  "#d68b16",
  "#0f9778",
  "#0792b2",
  "#64748b",
];

export function WorkspaceDialogs({
  dialog,
  projects,
  project,
  close,
  refresh,
}: {
  dialog: Dialog;
  projects: Project[];
  project?: Project;
  close: () => void;
  refresh: () => void;
}) {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(
    dialog.kind === "diagram" ? dialog.template : undefined,
  );
  const editing = dialog.kind === "project" ? dialog.item : undefined;
  const creating = dialog.kind === "diagram";
  const isMove = dialog.kind === "move";
  const isTemplate = index !== undefined;
  const title =
    dialog.kind === "project"
      ? editing
        ? "Sửa dự án"
        : "Dự án mới"
      : creating
        ? isTemplate
          ? "Tạo sơ đồ từ mẫu"
          : "Sơ đồ mới"
        : isMove
          ? "Di chuyển sơ đồ"
          : "Đổi tên sơ đồ";
  const okText =
    dialog.kind === "project"
      ? editing
        ? "Lưu thay đổi"
        : "Tạo dự án"
      : creating
        ? "Tạo sơ đồ"
        : isMove
          ? "Di chuyển"
          : "Đổi tên";
  const destinations = projects.filter(
    (p) => !p.isArchived && (!isMove || p.id !== dialog.item.projectId),
  );
  const defaultTitle = isTemplate ? templateCatalog[index].title : "Sơ đồ mới";
  const chosenColor = Form.useWatch("color", form);

  async function submit(values: {
    name: string;
    description: string;
    projectId?: string;
    color: string;
  }) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (dialog.kind === "project") {
        const payload = {
          ...values,
          name: values.name.trim(),
          isArchived: editing?.isArchived ?? false,
        };
        if (editing) await http.put("/projects/" + editing.id, payload);
        else {
          const { data } = await http.post("/projects", payload);
          location.assign("/projects/" + data.id);
          return;
        }
      } else if (dialog.kind === "diagram") {
        const pages = index === undefined ? [blank()] : templatePages(index);
        const { data } = await http.post("/diagrams", {
          projectId: values.projectId,
          title: values.name.trim(),
          pagesJson: JSON.stringify(pages),
        });
        location.assign(editor(data.id));
        return;
      } else {
        const path = "/diagrams/" + dialog.item.id;
        if (dialog.kind === "move") {
          await http.patch(path + "/move", {
            targetProjectId: values.projectId,
          });
        } else {
          const { data } = await http.get(path);
          await http.put(path, {
            title: values.name.trim(),
            updatedAt: data.updatedAt,
            pagesJson: data.pagesJson,
          });
        }
      }
      message.success(isMove ? "Đã di chuyển sơ đồ" : "Đã lưu thay đổi");
      refresh();
      close();
    } catch (e: any) {
      setError(
        e.response?.status === 409
          ? "Sơ đồ vừa thay đổi. Hãy kiểm tra lại trước khi đổi tên."
          : "Không lưu được thay đổi. Vui lòng kiểm tra kết nối và thử lại.",
      );
      setBusy(false);
    }
  }

  return (
    <Modal
      open
      title={title}
      confirmLoading={busy}
      okText={okText}
      cancelText="Hủy"
      onCancel={close}
      onOk={form.submit}
      maskClosable={false}
      closable={!busy}
      keyboard={!busy}
      cancelButtonProps={{ disabled: busy }}
      okButtonProps={{ disabled: isMove && !destinations.length }}
      width={isTemplate ? 870 : 465}
      className={isTemplate ? "template-modal" : "work-dialog"}
      afterOpenChange={(open) => {
        if (open && !isTemplate)
          form.getFieldInstance("name")?.focus({ cursor: "all" });
      }}
    >
      {isTemplate && (
        <TemplateChooser
          index={index}
          choose={(next) => {
            if (form.getFieldValue("name") === defaultTitle)
              form.setFieldValue("name", templateCatalog[next].title);
            setIndex(next);
          }}
        />
      )}
      <Form
        layout="vertical"
        requiredMark={false}
        form={form}
        disabled={busy}
        onFinish={submit}
        className={isTemplate ? "template-fields" : "work-fields"}
        initialValues={{
          name:
            dialog.kind === "rename"
              ? dialog.item.title
              : (editing?.name ?? (creating ? defaultTitle : "")),
          description: editing?.description,
          color: editing?.color ?? colors[0],
          projectId: creating
            ? (project?.id ?? destinations[0]?.id)
            : undefined,
        }}
      >
        {!isMove && (
          <Form.Item
            name="name"
            label={dialog.kind === "project" ? "Tên dự án" : "Tên sơ đồ"}
            rules={[
              {
                required: true,
                whitespace: true,
                message: "Vui lòng nhập tên.",
              },
            ]}
          >
            <Input
              maxLength={dialog.kind === "project" ? 150 : 200}
              placeholder={
                dialog.kind === "project"
                  ? "Ví dụ, Dây chuyền đóng gói"
                  : "Nhập tên sơ đồ"
              }
            />
          </Form.Item>
        )}
        {dialog.kind === "project" && (
          <>
            <Form.Item name="description" label="Mô tả">
              <Input.TextArea
                maxLength={500}
                autoSize={{ minRows: 3, maxRows: 6 }}
                placeholder="Phạm vi hoặc mục tiêu của dự án (tùy chọn)"
              />
            </Form.Item>
            <Form.Item label="Màu nhận diện">
              <div className="color-options">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={"Chọn màu " + c}
                    aria-pressed={chosenColor?.toLowerCase() === c}
                    style={{ backgroundColor: c }}
                    onClick={() => form.setFieldValue("color", c)}
                  >
                    {chosenColor?.toLowerCase() === c && <Check size={14} />}
                  </button>
                ))}
                <Form.Item name="color" noStyle>
                  <input type="color" aria-label="Màu tùy chỉnh" />
                </Form.Item>
              </div>
            </Form.Item>
          </>
        )}
        {(isMove || creating) &&
          (destinations.length ? (
            <Form.Item
              name="projectId"
              label={isMove ? "Dự án đích" : "Dự án"}
              rules={[
                {
                  validator: (_, value) =>
                    value
                      ? Promise.resolve()
                      : Promise.reject(new Error("Vui lòng chọn dự án.")),
                },
              ]}
            >
              <Select
                aria-label={isMove ? "Dự án đích" : "Dự án"}
                showSearch
                optionFilterProp="label"
                placeholder="Chọn dự án"
                options={destinations.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              />
            </Form.Item>
          ) : (
            <p className="dialog-note">
              {isMove
                ? "Chưa có dự án đích. Hãy tạo thêm một dự án hoặc khôi phục dự án đã lưu trữ."
                : "Sơ đồ sẽ được lưu trong dự án cá nhân mới."}
            </p>
          ))}
      </Form>
      {error && <Alert type="error" message={error} showIcon role="alert" />}
    </Modal>
  );
}
