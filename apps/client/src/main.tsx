import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { FPS_ENABLED, FpsMeter } from "./fps";
import "./fonts";
import "./styles.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
    {FPS_ENABLED && <FpsMeter />}
  </StrictMode>
);
