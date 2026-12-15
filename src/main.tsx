import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css";
import "./styles/tokens.css";
import "./styles/ui.css";
import "./styles/shell.css";
import "./styles/orders.css";
import "./styles/permission.css";
import "./styles/choices.css";
import { applyTheme, loadTheme } from "./lib/theme";
import App from "./App";

// 첫 그림 전에 저장된 화면 색을 적용한다
applyTheme(loadTheme());

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
