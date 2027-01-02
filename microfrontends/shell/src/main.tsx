import "./index.css";

import { lazy, StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { product } from "./design/product";
import { applyTheme, savedTheme } from "./design/theme";
import { RemoteApp } from "./RemoteApp";

const pages = {
  map: { title: "Mapa de leitos", App: lazy(() => import("beds/BedMap")) },
  cleaning: { title: "Limpeza", App: lazy(() => import("housekeeping/CleaningQueue")) },
};
// Each address has its own HTML file, which already asks for the same app. See vite.config.ts.
const { title, App } = location.pathname === "/limpeza" ? pages.cleaning : pages.map;

document.title = product.name;
// Before the first drawing, so the page does not blink in the other theme.
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <RemoteApp title={title}>
      <App />
    </RemoteApp>
  </StrictMode>,
);
