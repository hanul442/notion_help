import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "@fontsource/doto/latin-700.css";
import "./styles.css";
import { installDemo } from "./demo";
import { store as ls } from "./storage";

if (import.meta.env.MODE === "demo") {
  installDemo();
  ls.remove("hangeoreum:snapshot");
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.MODE !== "demo" && "serviceWorker" in navigator && location.hostname !== "localhost") {
  navigator.serviceWorker.register("/sw.js").catch(() => undefined);
}
