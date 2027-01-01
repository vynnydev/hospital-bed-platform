// Only for working on this app alone, with "npm run dev -w microfrontends/beds". The shell uses BedMap.tsx.
import "web-shared/base.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { product } from "web-shared/product";
import { applyTheme, savedTheme } from "web-shared/theme";

import BedMap from "./BedMap";

document.title = product.name;
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <BedMap />
  </StrictMode>,
);
