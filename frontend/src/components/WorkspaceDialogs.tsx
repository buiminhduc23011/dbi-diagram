import { useState } from "react";
import { Alert, App, Form, Input, Modal, Select } from "antd";
import { Check } from "lucide-react";
import type { Diagram, Project } from "../api/workspace";
import { editor, http } from "../api/session";
import { blank } from "../model";
import { templateCatalog, templatePages } from "../utils/starterFlow";
import { TemplateChooser } from "./TemplateChooser";
import { useI18n } from "../i18n";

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
  const { t } = useI18n();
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
        ? t("Edit project")
        : t("New project")
      : creating
        ? isTemplate
          ? t("Create diagram from template")
          : t("New diagram")
        : isMove
          ? t("Move diagram")
          : t("Rename diagram");
  const okText =
    dialog.kind === "project"
      ? editing
        ? t("Save changes")
        : t("Create project")
      : creating
        ? t("Create diagram")
        : isMove
          ? t("Move")
          : t("Rename");
  const destinations = projects.filter(
    (p) => !p.isArchived && (!isMove || p.id !== dialog.item.projectId),
  );
  const defaultTitle = isTemplate
    ? t(templateCatalog[index].title)
    : t("New diagram");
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
      message.success(
        isMove ? t("Diagram moved") : t("Changes saved"),
      );
      refresh();
      close();
    } catch (e: any) {
      setError(
        e.response?.status === 409
          ? t("The diagram just changed. Review it before renaming.")
          : t(
              "Could not save changes. Check your connection and try again.",
            ),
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
      cancelText={t("Cancel")}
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
              form.setFieldValue("name", t(templateCatalog[next].title));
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
            label={dialog.kind === "project" ? t("Project name") : t("Diagram name")}
            rules={[
              {
                required: true,
                whitespace: true,
                message: t("Please enter a name."),
              },
            ]}
          >
            <Input
              maxLength={dialog.kind === "project" ? 150 : 200}
              placeholder={
                dialog.kind === "project"
                  ? t("For example, Packaging line")
                  : t("Enter diagram name")
              }
            />
          </Form.Item>
        )}
        {dialog.kind === "project" && (
          <>
            <Form.Item name="description" label={t("Description")}>
              <Input.TextArea
                maxLength={500}
                autoSize={{ minRows: 3, maxRows: 6 }}
                placeholder={t("Scope or goal of the project (optional)")}
              />
            </Form.Item>
            <Form.Item label={t("Accent color")}>
              <div className="color-options">
                {colors.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={t("Choose color {color}", { color: c })}
                    aria-pressed={chosenColor?.toLowerCase() === c}
                    style={{ backgroundColor: c }}
                    onClick={() => form.setFieldValue("color", c)}
                  >
                    {chosenColor?.toLowerCase() === c && <Check size={14} />}
                  </button>
                ))}
                <Form.Item name="color" noStyle>
                  <input type="color" aria-label={t("Custom color")} />
                </Form.Item>
              </div>
            </Form.Item>
          </>
        )}
        {(isMove || creating) &&
          (destinations.length ? (
            <Form.Item
              name="projectId"
              label={isMove ? t("Destination project") : t("Project")}
              rules={[
                {
                  validator: (_, value) =>
                    value
                      ? Promise.resolve()
                      : Promise.reject(new Error(t("Please choose a project."))),
                },
              ]}
            >
              <Select
                aria-label={isMove ? t("Destination project") : t("Project")}
                showSearch
                optionFilterProp="label"
                placeholder={t("Choose a project")}
                options={destinations.map((p) => ({
                  value: p.id,
                  label: p.name,
                }))}
              />
            </Form.Item>
          ) : (
            <p className="dialog-note">
              {isMove
                ? t(
                    "There is no destination project yet. Create another project or restore an archived one.",
                  )
                : t("The diagram will be saved in a new personal project.")}
            </p>
          ))}
      </Form>
      {error && <Alert type="error" message={error} showIcon role="alert" />}
    </Modal>
  );
}
