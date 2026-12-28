import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { App } from "@/App";
import { product } from "@/config/product";
import { gatewaySystemStatus } from "@/features/system-status/gateway-system-status";
import { applyTheme, savedTheme } from "@/theme";

document.title = product.name;
// Before the first drawing, so the page does not blink in the other theme.
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <App systemStatus={gatewaySystemStatus} />
  </StrictMode>,
);
