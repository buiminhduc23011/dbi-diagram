import { useEffect, useState } from "react";
import {
  App,
  Alert,
  Avatar,
  Button,
  Card,
  Dropdown,
  Empty,
  Form,
  Input,
  Modal,
  Select,
  Space,
  Tabs,
  Typography,
} from "antd";
import { GoogleOutlined } from "@ant-design/icons";
import { http, user, logout, editor } from "./api/session";
import { blank } from "./model";
import { useTheme } from "./theme/useTheme";

export type Project = {
  id: string;
  name: string;
  description?: string;
  color: string;
  isArchived: boolean;
  diagramCount: number;
  updatedAt: string;
  diagrams?: Diagram[];
};
type Diagram = {
  id: string;
  title: string;
  updatedAt: string;
  projectId?: string;
  pageCount?: number;
};
export const when = (s?: string) => (s ? new Date(s).toLocaleString() : "—");
export function Account() {
  const { toggle } = useTheme();
  const [settings, show] = useState(false),
    [tokens, setTokens] = useState<{ id: string; name: string }[]>([]),
    [name, setName] = useState(""),
    [secret, setSecret] = useState("");
  const { message } = App.useApp();
  async function load() {
    setTokens((await http.get("/auth/tokens")).data);
  }

  return (
    <>
      <Dropdown
        menu={{
          items: [
            {
              key: "profile",
              disabled: true,
              label: user.email || user.username,
            },
            { key: "projects", label: "Dự án" },
            { key: "tokens", label: "Token MCP cá nhân" },
            { key: "theme", label: "Đổi giao diện sáng / tối" },
            { key: "logout", label: "Đăng xuất" },
          ],
          onClick: ({ key }) => {
            if (key === "tokens") {
              show(true);
              void load().catch(() => message.error("Không tải được token"));
            }
            if (key === "theme") toggle();
            if (key === "logout") void logout();
            if (key === "projects") location.assign("/projects");
          },
        }}
      >
        <Button type="text" aria-label="Tài khoản">
          <Avatar size="small" src={user.avatarUrl}>
            {user.displayName[0]}
          </Avatar>
          {user.displayName}
        </Button>
      </Dropdown>
      <Modal
        title="Token MCP cá nhân"
        open={settings}
        footer={null}
        onCancel={() => {
          show(false);
          setSecret("");
        }}
      >
        {tokens.map((t) => (
          <p key={t.id}>
            {t.name}{" "}
            <Button
              danger
              size="small"
              onClick={async () => {
                try {
                  await http.delete("/auth/tokens/" + t.id);
                  await load();
                } catch {
                  message.error("Không thu hồi được token");
                }
              }}
            >
              Thu hồi
            </Button>
          </p>
        ))}
        <Space.Compact>
          <Input
            placeholder="Tên token"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            disabled={!name.trim()}
            onClick={async () => {
              try {
                setSecret(
                  (await http.post("/auth/tokens", { name })).data.token,
                );
                setName("");
                await load();
              } catch {
                message.error("Không tạo được token");
              }
            }}
          >
            Tạo token
          </Button>
        </Space.Compact>
        {secret && (
          <p>
            Sao chép token ngay. Giá trị này chỉ hiển thị một lần.
            <br />
            <Typography.Text copyable code>
              {secret}
            </Typography.Text>
          </p>
        )}
      </Modal>
    </>
  );
}
export function Login() {
  const params = new URLSearchParams(location.search);
  const path = params.get("returnUrl") || "/projects";
  const destination =
    path.startsWith("/") &&
    !Array.from(path).some((ch) => ch.charCodeAt(0) < 32) &&
    !/[\\]/.test(path) &&
    !path.startsWith("//")
      ? path
      : "/projects";
  const errors: Record<string, string> = {
    email_blocked: "Email này đã bị chặn đăng ký.",
    account_blocked: "Tài khoản của bạn đã bị quản trị viên tạm khóa.",
    google_failed: "Google chưa xác nhận đăng nhập.",
    google_unconfigured: "Máy chủ chưa cấu hình đăng nhập Google.",
    session_expired: "Phiên đăng nhập đã kết thúc.",
  };
  const [error, setError] = useState(errors[params.get("error") || ""]);
  return (
    <main className="login-screen">
      <Card style={{ width: 410, maxWidth: "95vw" }}>
        <h1>
          <img width="36" src="/icon.png" /> Flow Studio
        </h1>
        {error && <Alert type="error" message={error} />}
        <Tabs
          items={[
            {
              key: "google",
              label: "Người dùng",
              children: (
                <>
                  <Button
                    type="primary"
                    block
                    size="large"
                    icon={<GoogleOutlined />}
                    href={
                      "/api/auth/google/login?returnUrl=" +
                      encodeURIComponent(destination)
                    }
                  >
                    Tiếp tục với Google
                  </Button>
                  <p>
                    Tài khoản sẽ được tự động tạo khi bạn đăng nhập lần đầu.
                  </p>
                </>
              ),
            },
            {
              key: "admin",
              label: "Quản trị viên",
              children: (
                <Form
                  layout="vertical"
                  onFinish={async (values) => {
                    try {
                      await http.post("/auth/admin/login", values);
                      location.replace(destination);
                    } catch (e: any) {
                      setError(
                        e.response?.status === 429
                          ? "Quá nhiều lần đăng nhập sai. Thử lại sau 15 phút."
                          : "Đăng nhập thất bại.",
                      );
                    }
                  }}
                >
                  <Form.Item
                    name="username"
                    label="Tên đăng nhập"
                    rules={[{ required: true }]}
                  >
                    <Input autoComplete="username" />
                  </Form.Item>
                  <Form.Item
                    name="password"
                    label="Mật khẩu"
                    rules={[{ required: true }]}
                  >
                    <Input.Password autoComplete="current-password" />
                  </Form.Item>
                  <Button htmlType="submit" type="primary" block>
                    Đăng nhập
                  </Button>
                </Form>
              ),
            },
          ]}
        />
      </Card>
    </main>
  );
}
export function Bar({ children }: { children?: React.ReactNode }) {
  return (
    <header className="workspace-bar">
      <a href="/projects">
        <img width="32" src="/icon.png" /> Flow Studio
      </a>
      {children}
      <span style={{ flex: 1 }} />
      {user.role === "Admin" && <Button href="/admin">Quản trị</Button>}
      <Account />
    </header>
  );
}
export function Projects({ id }: { id?: string }) {
  const { message, modal } = App.useApp();
  const [items, setItems] = useState<Project[]>([]),
    [project, setProject] = useState<Project>(),
    [docs, setDocs] = useState<Diagram[]>([]);
  const [view, setView] = useState(
      new URLSearchParams(location.search).get("view") || "active",
    ),
    [q, search] = useState(""),
    [revision, reload] = useState(0),
    [error, setError] = useState("");
  const [edit, setEdit] = useState<Project | null | undefined>(),
    [moving, setMoving] = useState<Diagram>(),
    [target, setTarget] = useState<string>(),
    [rename, setRename] = useState<Diagram>(),
    [name, setName] = useState("");
  const [form] = Form.useForm();
  const refresh = () => reload((n) => n + 1);
  async function run(action: () => Promise<unknown>) {
    try {
      await action();
      refresh();
    } catch (e: any) {
      message.error(e.response?.data?.detail || "Thao tác thất bại.");
    }
  }
  useEffect(() => {
    let live = true;
    Promise.all([
      http.get<Project[]>("/projects", {
        params: { archived: view === "archived" },
      }),
      id ? http.get<Project>("/projects/" + id) : null,
      !id ? http.get<Diagram[]>("/diagrams", { params: { q } }) : null,
    ])
      .then(([p, d, r]) => {
        if (live) {
          setItems(p.data);
          setProject(d?.data);
          setDocs(r?.data || []);
          setError("");
        }
      })
      .catch(() => {
        if (live) setError("Không thể tải dự án.");
      });
    return () => {
      live = false;
    };
  }, [id, view, q, revision]);
  function openForm(p: Project | null) {
    form.setFieldsValue(p || { name: "", description: "", color: "#2563eb" });
    setEdit(p);
  }
  function remove(path: string, title: string) {
    modal.confirm({
      title,
      content: "Dữ liệu và lịch sử phiên bản sẽ bị xóa vĩnh viễn.",
      okText: "Xóa",
      okButtonProps: { danger: true },
      onOk: () =>
        run(async () => {
          await http.delete(path);
          if (path === "/projects/" + id) location.assign("/projects");
        }),
    });
  }
  const projects = items.filter((p) =>
    (p.name + " " + (p.description || ""))
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const diagrams = (project?.diagrams || docs).filter((d) =>
    d.title.toLowerCase().includes(q.toLowerCase()),
  );
  function diagramCards() {
    return diagrams.length ? (
      diagrams.map((d) => (
        <Card
          key={d.id}
          title={<a href={editor(d.id)}>{d.title}</a>}
          extra={
            <Dropdown
              menu={{
                items: [
                  { key: "rename", label: "Đổi tên" },
                  { key: "move", label: "Di chuyển" },
                  { key: "copy", label: "Nhân bản" },
                  { key: "delete", label: "Xóa", danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === "rename") {
                    setRename(d);
                    setName(d.title);
                  }
                  if (key === "move") {
                    setMoving(d);
                    setTarget(undefined);
                  }
                  if (key === "delete")
                    remove("/diagrams/" + d.id, "Xóa " + d.title + "?");
                  if (key === "copy")
                    void run(async () => {
                      const { data } = await http.get("/diagrams/" + d.id);
                      await http.post("/diagrams", {
                        title: (d.title + " (bản sao)").slice(0, 200),
                        description: data.description,
                        pagesJson: data.pagesJson,
                        projectId: data.projectId,
                      });
                    });
                },
              }}
            >
              <Button aria-label="Thao tác sơ đồ">···</Button>
            </Dropdown>
          }
        >
          {d.pageCount != null && <p>{d.pageCount} trang</p>}
          {when(d.updatedAt)}
        </Card>
      ))
    ) : (
      <Empty description="Chưa có sơ đồ" />
    );
  }
  return (
    <main className="workspace-screen">
      <Bar>
        <Input.Search
          placeholder="Tìm dự án hoặc sơ đồ"
          value={q}
          onChange={(e) => search(e.target.value)}
          style={{ maxWidth: 300 }}
        />
        <Button type="primary" onClick={() => openForm(null)}>
          + Dự án mới
        </Button>
      </Bar>
      <div className="workspace-layout">
        <aside>
          {[
            ["active", "Tất cả dự án"],
            ["recent", "Gần đây"],
            ["archived", "Đã lưu trữ"],
          ].map(([key, text]) => (
            <Button
              block
              type={!id && view === key ? "primary" : "text"}
              key={key}
              onClick={() => {
                if (id) location.assign("/projects?view=" + key);
                else setView(key);
              }}
            >
              {text}
            </Button>
          ))}
          <hr />
          {items.map((p) => (
            <Button key={p.id} block type="text" href={"/projects/" + p.id}>
              <span style={{ color: p.color }}>●</span> {p.name} (
              {p.diagramCount})
            </Button>
          ))}
        </aside>
        <section>
          {error && <Alert message={error} type="error" />}
          {id ? (
            <>
              <a href="/projects">Dự án</a>
              <h1>{project?.name}</h1>
              <p>{project?.description}</p>
              <Space>
                <Button
                  type="primary"
                  onClick={() =>
                    void run(async () => {
                      const { data } = await http.post("/diagrams", {
                        title: "Sơ đồ mới",
                        pagesJson: JSON.stringify([blank()]),
                        projectId: id,
                      });
                      location.assign(editor(data.id));
                    })
                  }
                >
                  + Tạo diagram mới
                </Button>
                <Button disabled={!project} onClick={() => openForm(project!)}>
                  Sửa dự án
                </Button>
              </Space>
              <div className="workspace-grid">{diagramCards()}</div>
            </>
          ) : (
            <>
              <h1>
                {view === "recent"
                  ? "Sơ đồ gần đây"
                  : view === "archived"
                    ? "Dự án đã lưu trữ"
                    : "Tất cả dự án"}
              </h1>
              {view !== "recent" && (
                <div className="workspace-grid">
                  {projects.map((p) => (
                    <Card
                      key={p.id}
                      style={{ borderTop: "3px solid " + p.color }}
                      title={<a href={"/projects/" + p.id}>{p.name}</a>}
                      extra={
                        <Dropdown
                          menu={{
                            items: [
                              { key: "edit", label: "Sửa thông tin" },
                              {
                                key: "archive",
                                label: p.isArchived ? "Khôi phục" : "Lưu trữ",
                              },
                              {
                                key: "delete",
                                label: "Xóa dự án",
                                danger: true,
                              },
                            ],
                            onClick: ({ key }) => {
                              if (key === "edit") openForm(p);
                              if (key === "archive")
                                void run(() =>
                                  http.put("/projects/" + p.id, {
                                    ...p,
                                    isArchived: !p.isArchived,
                                  }),
                                );
                              if (key === "delete")
                                remove(
                                  "/projects/" + p.id,
                                  "Xóa " + p.name + "?",
                                );
                            },
                          }}
                        >
                          <Button aria-label="Thao tác dự án">···</Button>
                        </Dropdown>
                      }
                    >
                      <p>{p.description}</p>
                      <Typography.Text type="secondary">
                        {p.diagramCount} sơ đồ · {when(p.updatedAt)}
                      </Typography.Text>
                    </Card>
                  ))}
                  {!projects.length && <Empty description="Chưa có dự án" />}
                </div>
              )}
              {(view === "recent" || q) && (
                <div className="workspace-grid">{diagramCards()}</div>
              )}
            </>
          )}
        </section>
      </div>
      <Modal
        title={edit ? "Sửa dự án" : "Dự án mới"}
        open={edit !== undefined}
        onCancel={() => setEdit(undefined)}
        onOk={() => form.submit()}
      >
        <Form
          layout="vertical"
          form={form}
          onFinish={(values) =>
            void run(async () => {
              if (edit)
                await http.put("/projects/" + edit.id, { ...edit, ...values });
              else await http.post("/projects", values);
              setEdit(undefined);
            })
          }
        >
          <Form.Item
            name="name"
            label="Tên dự án"
            rules={[{ required: true, whitespace: true }]}
          >
            <Input maxLength={150} />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea maxLength={500} />
          </Form.Item>
          <Form.Item name="color" label="Màu">
            <Input type="color" />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title="Di chuyển sơ đồ"
        open={!!moving}
        okButtonProps={{ disabled: !target }}
        onCancel={() => setMoving(undefined)}
        onOk={() =>
          void run(async () => {
            await http.patch("/diagrams/" + moving!.id + "/move", {
              targetProjectId: target,
            });
            setMoving(undefined);
          })
        }
      >
        <Select
          style={{ width: "100%" }}
          value={target}
          onChange={setTarget}
          placeholder="Chọn dự án"
          options={items
            .filter((p) => p.id !== (id || moving?.projectId))
            .map((p) => ({ label: p.name, value: p.id }))}
        />
      </Modal>
      <Modal
        title="Đổi tên sơ đồ"
        open={!!rename}
        okButtonProps={{ disabled: !name.trim() }}
        onCancel={() => setRename(undefined)}
        onOk={() =>
          void run(async () => {
            const path = "/diagrams/" + rename!.id;
            const { data } = await http.get(path);
            await http.put(path, { ...data, title: name });
            setRename(undefined);
          })
        }
      >
        <Input
          value={name}
          maxLength={200}
          onChange={(e) => setName(e.target.value)}
        />
      </Modal>
    </main>
  );
}
