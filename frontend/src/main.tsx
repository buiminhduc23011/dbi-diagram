import ReactDOM from "react-dom/client";
import { App as AntApp, Result, Button } from "antd";
import "@fontsource-variable/inter/wght.css";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { ThemeProvider } from "./theme/useTheme";
import { http, identify, user } from "./api/session";

const root = ReactDOM.createRoot(document.getElementById("root")!);
function render(view: React.ReactNode) {
  root.render(
    <ThemeProvider>
      <AntApp>{view}</AntApp>
    </ThemeProvider>,
  );
}
async function start() {
  const path = location.pathname;
  if (path === "/login") {
    const { Login } = await import("./Login");
    render(<Login />);
    return;
  }
  try {
    identify((await http.get("/auth/me")).data);
  } catch (e: any) {
    if (e.response?.status === 401)
      location.replace(
        "/login?returnUrl=" + encodeURIComponent(path + location.search),
      );
    else
      render(
        <Result
          title="Không thể kết nối máy chủ"
          extra={<Button onClick={() => location.reload()}>Thử lại</Button>}
        />,
      );
    return;
  }
  const id =
    new URLSearchParams(location.search).get("diagram") ||
    path.match(/^\/editor\/([^/]+)$/)?.[1];
  if (id) {
    const [
      { ReactFlowProvider },
      { default: App },
      { useFlowStore },
      { read },
    ] = await Promise.all([
      import("@xyflow/react"),
      import("./App"),
      import("./store/useFlowStore"),
      import("./api/diagramApi"),
    ]);
    try {
      useFlowStore.getState().open(await read(id));
      const page = new URLSearchParams(location.search).get("page");
      if (page) useFlowStore.getState().switchPage(page);
      render(
        <ReactFlowProvider>
          <App />
        </ReactFlowProvider>,
      );
    } catch (e: any) {
      render(
        <Result
          status={e.response?.status === 404 ? "404" : "warning"}
          title="Không thể mở sơ đồ"
          subTitle={
            e.response?.status === 404
              ? "Sơ đồ không tồn tại hoặc bạn không có quyền truy cập."
              : "Kiểm tra kết nối và thử lại. Dữ liệu chưa bị thay đổi."
          }
          extra={[
            <Button
              key="retry"
              type="primary"
              onClick={() => location.reload()}
            >
              Thử lại
            </Button>,
            <Button key="back" href="/projects">
              Về dự án
            </Button>,
          ]}
        />,
      );
    }
    return;
  }
  if (path === "/") {
    location.replace("/projects");
    return;
  }
  const { connect } = await import("./api/signalrClient");
  const hub = connect();
  void hub.start().catch(() => {});
  if (path === "/admin") {
    const { Admin } = await import("./Admin");
    render(
      user.role === "Admin" ? (
        <Admin />
      ) : (
        <Result
          status="403"
          title="Bạn không có quyền quản trị"
          extra={<Button href="/projects">Về dự án</Button>}
        />
      ),
    );
  } else if (/^\/projects(?:\/[^/]+)?\/?$/.test(path)) {
    const { Projects } = await import("./Projects");
    render(<Projects id={path.split("/")[2]} />);
  } else
    render(
      <Result
        status="404"
        title="Không tìm thấy trang"
        extra={<Button href="/projects">Về dự án</Button>}
      />,
    );
}
window.addEventListener("pageshow", (event) => {
  if (event.persisted) location.reload();
});
void start().catch(() =>
  render(
    <Result
      status="warning"
      title="Không tải được ứng dụng"
      subTitle="Kiểm tra kết nối hoặc tải lại để mở phiên bản mới nhất."
      extra={
        <Button type="primary" onClick={() => location.reload()}>
          Tải lại
        </Button>
      }
    />,
  ),
);
