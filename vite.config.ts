import path from "path";
import { fileURLToPath } from "url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Em dev, "/" serve o entry (app.html).
 * O index.html da raiz é o build publicado no GitHub Pages,
 * gerado automaticamente por `npm run build` (scripts/publish.mjs).
 */
function serveEntryAtRoot(): Plugin {
  return {
    name: "serve-entry-at-root",
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const url = req.url ?? "";
        if (url === "/" || url.startsWith("/?")) {
          req.url = "/app.html" + url.slice(1);
        }
        next();
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  base: "./",
  plugins: [react(), tailwindcss(), viteSingleFile(), serveEntryAtRoot()],
  // Dev server atrás do proxy de preview do Arena (host dinâmico *.e2b.app).
  server: {
    allowedHosts: true,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
  build: {
    rollupOptions: {
      input: path.resolve(__dirname, "app.html"),
    },
  },
});
