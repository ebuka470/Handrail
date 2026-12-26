import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  // GitHub Pages hosts this project at /Handrail/; Vercel keeps the root path.
  base: process.env.GITHUB_ACTIONS === "true" ? "/Handrail/" : "/",
  plugins: [react(), tailwindcss()],
});
