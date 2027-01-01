// Only for working on this app alone, with "npm run dev". The shell uses BedMap.tsx.
import "./design/base.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import BedMap from "./BedMap";
import { product } from "./design/product";
import { applyTheme, savedTheme } from "./design/theme";

document.title = product.name;
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <BedMap />
  </StrictMode>,
);
