import ReactDOM from "react-dom/client";
import { ConfigProvider, App as AntApp } from "antd";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./style.css";
import { antdTheme } from "./theme/antdTheme";
import App from "./App";
ReactDOM.createRoot(document.getElementById("root")!).render(
  <ConfigProvider theme={antdTheme}>
    <AntApp>
      <ReactFlowProvider>
        <App />
      </ReactFlowProvider>
    </AntApp>
  </ConfigProvider>,
);
