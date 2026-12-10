import { useEffect, useState } from "react";
import {
  App,
  Alert,
  Avatar,
  Button,
  Card,
  Divider,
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
import {
  FolderKanban,
  Clock,
  Archive,
  Plus,
  MoreHorizontal,
  Workflow,
  Cpu,
  Globe,
  Sun,
  Moon,
  ArrowLeft,
  FileStack,
} from "lucide-react";
import { http, user, logout, editor } from "./api/session";
import { blank } from "./model";
import { templateCatalog, templatePages } from "./utils/starterFlow";
import { useTheme } from "./theme/useTheme";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.1c-.22-.66-.35-1.36-.35-2.1s.13-1.44.35-2.1V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l3.66-2.84z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
      />
    </svg>
  );
}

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
        <Button type="text" aria-label="Tài khoản" className="account-btn">
          <Avatar size="small" src={user.avatarUrl}>
            {user.displayName[0]}
          </Avatar>
          <span className="account-name">{user.displayName}</span>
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
          <div className="token-row" key={t.id}>
            <span>{t.name}</span>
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
          </div>
        ))}
        <Space.Compact style={{ width: "100%", marginTop: 10 }}>
          <Input
            placeholder="Tên token (ví dụ: Claude / Cursor MCP)"
            maxLength={100}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Button
            type="primary"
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
          <Alert
            style={{ marginTop: 12 }}
            type="success"
            message="Sao chép token ngay. Giá trị này chỉ hiển thị một lần."
            description={
              <Typography.Text copyable code>
                {secret}
              </Typography.Text>
            }
          />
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
  const [loginTab, setLoginTab] = useState("admin");

  const googlePane = (
    <div className="login-google-pane">
      <Button
        block
        size="large"
        icon={<GoogleIcon />}
        href={
          "/api/auth/google/login?returnUrl=" + encodeURIComponent(destination)
        }
      >
        Tiếp tục với Google
      </Button>
      <p className="login-note">
        Tài khoản và dự án mặc định sẽ được tự động khởi tạo khi đăng nhập lần
        đầu.
      </p>
    </div>
  );

  const adminPane = (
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
        <Input autoComplete="username" placeholder="Nhập tài khoản…" />
      </Form.Item>
      <Form.Item
        name="password"
        label="Mật khẩu"
        rules={[{ required: true }]}
      >
        <Input.Password
          autoComplete="current-password"
          placeholder="Nhập mật khẩu…"
        />
      </Form.Item>
      <Button htmlType="submit" type="primary" size="large" block>
        Đăng nhập
      </Button>
    </Form>
  );

  return (
    <main className="login-screen">
      <Card className="login-card" style={{ width: 430, maxWidth: "94vw" }}>
        <div className="login-brand-head">
          <img width="40" height="40" src="/icon.png" alt="Flow Studio" />
          <div>
            <h1>Flow Studio</h1>
            <span>Automation & API Process Architecture</span>
          </div>
        </div>
        {error && (
          <Alert
            style={{ marginBottom: 14 }}
            type="error"
            showIcon
            message={error}
          />
        )}
        <Tabs
          activeKey={loginTab}
          onChange={setLoginTab}
          items={[
            {
              key: "admin",
              label: "Quản trị viên",
              children: (
                <>
                  {adminPane}
                  <Divider plain>hoặc</Divider>
                  {googlePane}
                </>
              ),
            },
            {
              key: "google",
              label: "Google SSO",
              children: googlePane,
            },
          ]}
        />
      </Card>
    </main>
  );
}

export function Bar({ children }: { children?: React.ReactNode }) {
  const { dark, toggle } = useTheme();
  return (
    <header className="workspace-bar">
      <a href="/projects" className="ws-brand-link">
        <img width="30" height="30" src="/icon.png" alt="Flow Studio" />
        <span>Flow Studio</span>
      </a>
      {children}
      <span style={{ flex: 1 }} />
      <Button
        type="text"
        aria-label="Toggle theme"
        icon={dark ? <Sun size={16} /> : <Moon size={16} />}
        onClick={toggle}
      />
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

  function createFromTemplate(tplIndex: number) {
    if (!id) return;
    const tpl = templateCatalog[tplIndex];
    const pgs = templatePages(tplIndex);
    void run(async () => {
      const { data } = await http.post("/diagrams", {
        title: tpl.title,
        pagesJson: JSON.stringify(pgs),
        projectId: id,
      });
      location.assign(editor(data.id));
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
          className="ws-diagram-card"
          title={
            <a href={editor(d.id)} className="ws-card-link">
              <Workflow size={16} />
              <span>{d.title}</span>
            </a>
          }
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
              <Button
                type="text"
                size="small"
                aria-label="Thao tác sơ đồ"
                icon={<MoreHorizontal size={16} />}
              />
            </Dropdown>
          }
        >
          <div className="ws-card-meta">
            {d.pageCount != null && (
              <span className="ws-pill">
                <FileStack size={12} /> {d.pageCount} trang
              </span>
            )}
            <small>Cập nhật {when(d.updatedAt)}</small>
          </div>
        </Card>
      ))
    ) : (
      <div className="ws-empty-wrap">
        <Empty description="Chưa có sơ đồ nào trong mục này" />
      </div>
    );
  }

  return (
    <main className="workspace-screen">
      <Bar>
        <Input.Search
          placeholder="Tìm dự án hoặc sơ đồ…"
          value={q}
          allowClear
          onChange={(e) => search(e.target.value)}
          style={{ maxWidth: 320 }}
        />
        <Button type="primary" onClick={() => openForm(null)}>
          + Dự án mới
        </Button>
      </Bar>
      <div className="workspace-layout">
        <aside className="ws-sidebar">
          <div className="ws-nav-group">
            {[
              ["active", "Tất cả dự án", FolderKanban],
              ["recent", "Gần đây", Clock],
              ["archived", "Đã lưu trữ", Archive],
            ].map(([key, text, NavIcon]) => {
              const IconComp = NavIcon as typeof FolderKanban;
              const isAct = !id && view === key;
              return (
                <Button
                  block
                  className={isAct ? "ws-nav-btn active" : "ws-nav-btn"}
                  type={isAct ? "primary" : "text"}
                  key={String(key)}
                  icon={<IconComp size={15} />}
                  onClick={() => {
                    if (id) location.assign("/projects?view=" + key);
                    else setView(String(key));
                  }}
                >
                  {String(text)}
                </Button>
              );
            })}
          </div>
          <div className="ws-sidebar-kicker">Dự án của bạn</div>
          <div className="ws-project-list">
            {items.map((p) => (
              <Button
                key={p.id}
                block
                type={id === p.id ? "primary" : "text"}
                className="ws-proj-item"
                href={"/projects/" + p.id}
              >
                <span className="ws-proj-dot" style={{ color: p.color }}>
                  ●
                </span>
                <span className="ws-proj-name">{p.name}</span>
                <span className="ws-proj-count">{p.diagramCount}</span>
              </Button>
            ))}
          </div>
        </aside>
        <section className="ws-main">
          {error && (
            <Alert
              style={{ marginBottom: 16 }}
              message={error}
              type="error"
              showIcon
            />
          )}
          {id ? (
            <>
              <div className="ws-project-hero">
                <div>
                  <a href="/projects" className="ws-back-link">
                    <ArrowLeft size={14} /> Dự án
                  </a>
                  <h1>{project?.name}</h1>
                  {project?.description && (
                    <p className="ws-hero-desc">{project.description}</p>
                  )}
                </div>
                <Space wrap>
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
                  <Dropdown
                    menu={{
                      items: templateCatalog.map((t, idx) => ({
                        key: String(idx),
                        icon:
                          idx === 0 ? <Cpu size={14} /> : <Globe size={14} />,
                        label: `${t.title} (${t.category})`,
                      })),
                      onClick: ({ key }) => createFromTemplate(Number(key)),
                    }}
                  >
                    <Button icon={<Plus size={14} />}>
                      Tạo từ mẫu PLC / API
                    </Button>
                  </Dropdown>
                  <Button
                    disabled={!project}
                    onClick={() => openForm(project!)}
                  >
                    Sửa dự án
                  </Button>
                </Space>
              </div>
              <div className="workspace-grid">{diagramCards()}</div>
            </>
          ) : (
            <>
              <div className="ws-project-hero">
                <div>
                  <h1>
                    {view === "recent"
                      ? "Sơ đồ gần đây"
                      : view === "archived"
                        ? "Dự án đã lưu trữ"
                        : "Không gian dự án"}
                  </h1>
                  <p className="ws-hero-desc">
                    Quản lý sơ đồ luồng máy tự động hóa (PLC / SCADA / MES) và
                    kiến trúc API tích hợp đối tác.
                  </p>
                </div>
              </div>
              {view !== "recent" && (
                <div className="workspace-grid">
                  {projects.map((p) => (
                    <Card
                      key={p.id}
                      className="ws-project-card"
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
                          <Button
                            type="text"
                            size="small"
                            aria-label="Thao tác dự án"
                            icon={<MoreHorizontal size={16} />}
                          />
                        </Dropdown>
                      }
                    >
                      {p.description && (
                        <p className="ws-card-desc">{p.description}</p>
                      )}
                      <div className="ws-card-meta">
                        <span className="ws-pill">{p.diagramCount} sơ đồ</span>
                        <small>{when(p.updatedAt)}</small>
                      </div>
                    </Card>
                  ))}
                  {!projects.length && (
                    <div className="ws-empty-wrap">
                      <Empty description="Chưa có dự án" />
                    </div>
                  )}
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
            <Input
              maxLength={150}
              placeholder="Ví dụ: Dây chuyền lắp ráp Line A / Tích hợp SAP API"
            />
          </Form.Item>
          <Form.Item name="description" label="Mô tả">
            <Input.TextArea
              maxLength={500}
              placeholder="Mô tả phạm vi hệ thống, máy móc hoặc đối tác API…"
            />
          </Form.Item>
          <Form.Item name="color" label="Màu nhận diện">
            <Input type="color" style={{ width: 72, height: 34, padding: 2 }} />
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
          placeholder="Chọn dự án đích"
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
