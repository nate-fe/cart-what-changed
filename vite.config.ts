import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// GitHub Pages 는 https://<아이디>.github.io/<레포 이름>/ 에서 열린다.
// base 는 레포 이름과 같아야 하고, 빌드 결과는 docs/ 에 만든다(Pages 를 main 의 /docs 로 켠다).
export default defineConfig({
  base: "/cart-what-changed/",
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  build: { outDir: "docs", emptyOutDir: true },
});
