import ReactDOM from "react-dom/client";
import { App as AntApp } from "antd";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { ThemeProvider } from "./theme/useTheme";
import App from "./App";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <ThemeProvider>
    <AntApp>
      <ReactFlowProvider>
        <App />
      </ReactFlowProvider>
    </AntApp>
  </ThemeProvider>,
);
