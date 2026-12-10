import ReactDOM from "react-dom/client";
import { App as AntApp, Result, Button } from "antd";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { ThemeProvider } from "./theme/useTheme";
import App from "./App";
import { read } from "./api/diagramApi";
import { useFlowStore } from "./store/useFlowStore";
import { Login, Projects } from "./Workspace";
import { Admin } from "./Admin";
import { http, identify, user } from "./api/session";
import { connect } from "./api/signalrClient";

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
    try {
      useFlowStore.getState().open(await read(id));
      render(
        <ReactFlowProvider>
          <App />
        </ReactFlowProvider>,
      );
    } catch {
      render(
        <Result
          status="404"
          title="Không thể mở sơ đồ"
          extra={<Button href="/projects">Về dự án</Button>}
        />,
      );
    }
    return;
  }
  const hub = connect();
  void hub.start().catch(() => {});
  if (path === "/admin")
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
  else if (path === "/") location.replace("/projects");
  else if (/^\/projects(?:\/[^/]+)?\/?$/.test(path))
    render(<Projects id={path.split("/")[2]} />);
  else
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
void start();
