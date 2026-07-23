import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // GitHub Pages는 https://<id>.github.io/gagyebu/ 하위 경로라 base 필요.
  // 빌드(배포)에만 적용하고, 로컬 dev 에서는 "/" 유지.
  base: process.env.NODE_ENV === "production" ? "/gagyebu/" : "/",
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
  test: {
    environment: "node",
  },
});
