import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Tauri가 정한 포트를 쓴다 (tauri.conf.json devUrl)
export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: { port: 1420, strictPort: true, watch: { ignored: ["**/src-tauri/**"] } },
});
