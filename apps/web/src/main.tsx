import "./index.css";

import { lazy, StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { product } from "web-shared/product";
import { applyTheme, savedTheme } from "web-shared/theme";

import { RemoteApp } from "./RemoteApp";

const BedMap = lazy(() => import("beds/BedMap"));

document.title = product.name;
// Before the first drawing, so the page does not blink in the other theme.
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <RemoteApp title="Leitos">
      <BedMap />
    </RemoteApp>
  </StrictMode>,
);
