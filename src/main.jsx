import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import { installVitePreloadRecovery } from "./utils/vitePreloadRecovery.js";

if (typeof window !== "undefined") {
  installVitePreloadRecovery(window);
}

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
