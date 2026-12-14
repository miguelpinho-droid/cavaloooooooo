# 🏁 Drift King 3D · Racha, Drift e Tuning

Porte do jogo **Drift King 3D** (pista *Monte Kazé Touge*) direto da fonte — jogo de drift em 3D feito com **React + Three.js + Vite + Tailwind**, com garage/tuning, HUD, controle de toque e áudio procedural.

## 🎮 Rodar localmente

```bash
npm install
npm run dev      # servidor de dev
```

## 📦 Build

```bash
npm run build    # gera dist/index.html (single-file, ~1.6 MB)
npm run preview  # serve o build
```

## 🗂️ Estrutura

```
index.html            # entrada do Vite
src/
  main.tsx            # bootstrap React
  App.tsx             # roteamento de telas
  DriftGame.tsx       # loop principal do jogo
  components/         # Menu, Garage, HUD, Overlays, TouchControls, TrackMap...
  game/               # física, mundo, pistas, carro, áudio, texturas, settings
  assets/tracks/      # imagens das pistas (touge, canyon, driftpark, serra)
```

## ⌨️ Controles

| Ação | Teclado | Toque |
| --- | --- | --- |
| Acelerar / Frear | `W` / `S` ou ↑ / ↓ | Pedais na tela |
| Estrear | `A` / `D` ou ← / → | Volante / setas |
| Freio de mão (drift) | `Espaço` | Botão DRIFT |
| Câmera | `C` | Botão de câmera |
| Reiniciar | `R` | — |
| Pausa | `Esc` | — |
