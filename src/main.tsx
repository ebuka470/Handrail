import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import "./index.css";

// Remove any service worker left by earlier offline-shell prototypes.
if ("serviceWorker" in navigator) {
  void navigator.serviceWorker.getRegistrations().then(registrations =>
    Promise.all(registrations.filter(registration =>
      new URL(registration.active?.scriptURL ?? window.location.href).pathname === "/sw.js"
    ).map(registration => registration.unregister()))
  ).catch(() => {});
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>
);