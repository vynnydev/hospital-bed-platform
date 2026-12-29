import "./index.css";

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { product } from "@/config/product";
import { BedMapPage } from "@/features/bed-map/BedMapPage";
import { gatewayBedMap } from "@/features/bed-map/gateway-bed-map";
import { applyTheme, savedTheme } from "@/theme";

document.title = product.name;
// Before the first drawing, so the page does not blink in the other theme.
applyTheme(savedTheme());

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <BedMapPage source={gatewayBedMap} />
  </StrictMode>,
);
