import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { GenetiGram } from "@/components/geneti/GenetiGram";
import "./styles.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("GenetiGram could not find its root element.");
}

createRoot(root).render(
  <StrictMode>
    <GenetiGram />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch((error: unknown) => {
      console.warn("GenetiGram offline cache could not be registered.", error);
    });
  });
}
