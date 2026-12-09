import ReactDOM from "react-dom/client";
import { App as AntApp } from "antd";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { ThemeProvider } from "./theme/useTheme";
import App from "./App";
import { read } from "./api/diagramApi";
import { useFlowStore } from "./store/useFlowStore";

const root = ReactDOM.createRoot(document.getElementById("root")!);
async function start() {
  const id = new URL(window.location.href).searchParams.get("diagram");
  if (id) {
    root.render(<p role="status">Opening diagram…</p>);
    try {
      useFlowStore.getState().open(await read(id));
    } catch {
      root.render(
        <main style={{ padding: 32 }}>
          <h1>Could not open diagram</h1>
          <p>The diagram may be unavailable or the server is offline.</p>
          <button onClick={() => void start()}>Try again</button>{" "}
          <a href={window.location.pathname}>Open workspace home</a>
        </main>,
      );
      return;
    }
  }
  root.render(
    <ThemeProvider>
      <AntApp>
        <ReactFlowProvider>
          <App />
        </ReactFlowProvider>
      </AntApp>
    </ThemeProvider>,
  );
}
void start();
