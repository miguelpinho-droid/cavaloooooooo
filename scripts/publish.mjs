// Publica o build single-file na raiz do repositório.
// O GitHub Pages (modo legado, branch main + "/") serve o index.html da raiz,
// então `npm run build` copia dist/app.html para lá antes de cada push.
import { copyFileSync, existsSync } from "node:fs";

const builds = [
  ["dist/app.html", "index.html"], // artefato publicado no GitHub Pages
  ["dist/app.html", "dist/index.html"], // para `npm run preview` abrir em "/"
];

for (const [src, dest] of builds) {
  if (!existsSync(src)) {
    console.error(`✗ ${src} não encontrado — rode \`vite build\` primeiro.`);
    process.exit(1);
  }
  copyFileSync(src, dest);
  console.log(`✓ ${src} → ${dest}`);
}
