import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// 화면은 web/ 에서 만들고 dist/ 로 빌드해요. Worker가 dist/ 를 화면 파일로 내줘요.
export default defineConfig({
  root: "web",
  plugins: [react()],
  build: { outDir: "../dist", emptyOutDir: true },
  server: {
    // 로컬: `npm run dev:worker` (8787) 를 같이 켜 두면 /api 를 거기로 넘겨요.
    proxy: { "/api": "http://localhost:8787" },
  },
});
