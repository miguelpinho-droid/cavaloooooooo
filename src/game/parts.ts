import { G, topSpeed } from "./physics";
import type { CarBuild, CarStats, PartCategory } from "./types";

export interface PartDef {
  id: string;
  category: PartCategory;
  name: string;
  desc: string;
  price: number;
  tag?: "DRIFT" | "OFF-ROAD" | "GRIP" | "POTÊNCIA" | "VISUAL";
  apply?: (s: CarStats) => void;
  visual?: Record<string, number | string | boolean>;
}

export const BASE_STATS: CarStats = {
  power: 21000,
  torque: 70,
  drag: 1.9e-4,
  brake: 150,
  gripF: 2.45,
  gripR: 2.6,
  steerLock: 0.61,
  weight: 1,
  handbrake: 0.26,
  diffSlide: 0.6,
  transfer: 1,
  downforce: 0,
  dirtGrip: 0.55,
  dirtDrag: 0.5,
  driftBonus: 1,
};

export const CATEGORIES: Array<{ id: PartCategory; label: string; short: string; group: "perf" | "visual" }> = [
  { id: "engine", label: "Motor", short: "Motor", group: "perf" },
  { id: "gearbox", label: "Câmbio", short: "Câmbio", group: "perf" },
  { id: "diff", label: "Diferencial", short: "Difer.", group: "perf" },
  { id: "weight", label: "Redução de Peso", short: "Peso", group: "perf" },
  { id: "tires", label: "Pneus", short: "Pneus", group: "perf" },
  { id: "suspension", label: "Suspensão", short: "Susp.", group: "perf" },
  { id: "angle", label: "Kit de Ângulo", short: "Ângulo", group: "perf" },
  { id: "brakes", label: "Freios", short: "Freios", group: "perf" },
  { id: "exhaust", label: "Escapamento", short: "Escape", group: "perf" },
  { id: "spoiler", label: "Aerofólio", short: "Asa", group: "visual" },
  { id: "hood", label: "Capô e Decoração", short: "Capô", group: "visual" },
  { id: "bodykit", label: "Kit de Carroceria", short: "Kit", group: "visual" },
  { id: "rims", label: "Rodas", short: "Rodas", group: "visual" },
  { id: "neon", label: "Neon", short: "Neon", group: "visual" },
];

export const PARTS: PartDef[] = [
  /* -------------------------------- engine ------------------------------- */
  { id: "engine:stock", category: "engine", name: "Motor Original 130cv", desc: "4 cilindros aspirado. Dá pra derrapar, mas precisa embalar.", price: 0 },
  {
    id: "engine:street", category: "engine", name: "Admissão + Escape (155cv)", tag: "POTÊNCIA",
    desc: "Mais fôlego em alta e um ronco encorpado.", price: 3000,
    apply: (s) => { s.power *= 1.2; s.torque *= 1.05; },
  },
  {
    id: "engine:turbo", category: "engine", name: "Kit Turbo (200cv)", tag: "POTÊNCIA",
    desc: "Torque de sobra: a traseira destraciona no pé e o drift vai mais longe.", price: 8000,
    apply: (s) => { s.power *= 1.55; s.torque *= 1.17; },
  },
  {
    id: "engine:v8", category: "engine", name: "Swap V8 Biturbo (350cv)", tag: "POTÊNCIA",
    desc: "Fumaça infinita. Qualquer toque no acelerador vira drift.", price: 16000,
    apply: (s) => { s.power *= 2.7; s.torque *= 1.38; },
  },

  /* ------------------------------- gearbox ------------------------------- */
  { id: "gearbox:stock", category: "gearbox", name: "Câmbio Original", desc: "Relações longas, pensadas para economia.", price: 0 },
  {
    id: "gearbox:close", category: "gearbox", name: "Relação Curta", tag: "POTÊNCIA",
    desc: "Mais força nas rodas: acelera melhor e segura o drift no giro.", price: 3000,
    apply: (s) => { s.torque *= 1.06; },
  },
  {
    id: "gearbox:seq", category: "gearbox", name: "Câmbio Sequencial", tag: "POTÊNCIA",
    desc: "Trocas instantâneas, sem perder giro no meio da curva.", price: 6500,
    apply: (s) => { s.torque *= 1.04; s.power *= 1.06; s.drag *= 0.97; },
  },

  /* --------------------------------- diff -------------------------------- */
  { id: "diff:open", category: "diff", name: "Diferencial Aberto", desc: "A roda de dentro patina e o drift morre no meio.", price: 0 },
  {
    id: "diff:lsd", category: "diff", name: "Blocante LSD 2-Way", tag: "DRIFT",
    desc: "As duas rodas empurram: drifts longos e previsíveis.", price: 4000,
    apply: (s) => { s.diffSlide = 0.9; s.gripR *= 0.97; s.driftBonus += 0.1; },
  },
  {
    id: "diff:welded", category: "diff", name: "Diferencial Soldado", tag: "DRIFT",
    desc: "Raiz do drift: tração total travada, a traseira solta com facilidade.", price: 2500,
    apply: (s) => { s.diffSlide = 1; s.gripR *= 0.95; s.gripF *= 0.98; s.driftBonus += 0.15; },
  },

  /* -------------------------------- weight ------------------------------- */
  { id: "weight:stock", category: "weight", name: "Peso Original (1200kg)", desc: "Com banco traseiro, som e ar-condicionado.", price: 0 },
  {
    id: "weight:stage1", category: "weight", name: "Estágio 1 (1100kg)", tag: "POTÊNCIA",
    desc: "Arranca o interior e o estepe. Mais ágil em tudo.", price: 3000,
    apply: (s) => { s.weight = 0.92; },
  },
  {
    id: "weight:stage2", category: "weight", name: "Estágio 2 Carbono (980kg)", tag: "POTÊNCIA",
    desc: "Capô, portas e vidros leves. Reage ao volante na hora.", price: 7500,
    apply: (s) => { s.weight = 0.82; },
  },

  /* -------------------------------- tires -------------------------------- */
  { id: "tires:stock", category: "tires", name: "Pneu Original", desc: "Uso misto, aderência mediana em tudo.", price: 0, visual: { radius: 0.33, width: 0.24 } },
  {
    id: "tires:racing", category: "tires", name: "Semi-Slick de Corrida", tag: "GRIP",
    desc: "Gruda no asfalto: mais velocidade de curva, mas é difícil soltar a traseira.", price: 4000,
    apply: (s) => { s.gripF *= 1.15; s.gripR *= 1.15; s.dirtGrip *= 0.75; },
    visual: { radius: 0.33, width: 0.29, slick: true },
  },
  {
    id: "tires:drift", category: "tires", name: "Pneu de Drift", tag: "DRIFT",
    desc: "Dianteira com mordida e traseira de composto duro que desliza fácil.", price: 3500,
    apply: (s) => { s.gripF *= 1.02; s.gripR *= 0.93; s.driftBonus += 0.2; },
    visual: { radius: 0.32, width: 0.27, stretched: true },
  },
  {
    id: "tires:offroad", category: "tires", name: "Pneu Off-Road A/T", tag: "OFF-ROAD",
    desc: "Cravos agressivos. Terra, cascalho e grama viram pista.", price: 4500,
    apply: (s) => { s.gripF *= 0.93; s.gripR *= 0.93; s.dirtGrip *= 1.7; s.dirtDrag *= 0.45; },
    visual: { radius: 0.41, width: 0.33, knobby: true },
  },

  /* ------------------------------ suspension ----------------------------- */
  { id: "suspension:stock", category: "suspension", name: "Suspensão Original", desc: "Mole: joga muito peso nas freadas.", price: 0, visual: { height: 0, camber: 0 } },
  {
    id: "suspension:lowered", category: "suspension", name: "Coilover Rebaixada", tag: "GRIP",
    desc: "Baixa e firme: mais aderência e respostas rápidas.", price: 3000,
    apply: (s) => { s.gripF *= 1.05; s.gripR *= 1.05; s.transfer *= 0.8; s.dirtDrag *= 1.2; },
    visual: { height: -0.07, camber: 0.04 },
  },
  {
    id: "suspension:drift", category: "suspension", name: "Coilover Drift Spec", tag: "DRIFT",
    desc: "Dianteira firme e cambagem negativa: controle total no meio do drift.", price: 5000,
    apply: (s) => { s.gripF *= 1.04; s.gripR *= 1.0; s.transfer *= 0.9; s.driftBonus += 0.1; },
    visual: { height: -0.09, camber: 0.12 },
  },
  {
    id: "suspension:offroad", category: "suspension", name: "Suspensão Elevada 4x4", tag: "OFF-ROAD",
    desc: "Lift de 3 polegadas e amortecedores de longo curso.", price: 5500,
    apply: (s) => { s.dirtGrip *= 1.25; s.dirtDrag *= 0.6; s.gripF *= 0.96; s.gripR *= 0.96; s.transfer *= 1.25; },
    visual: { height: 0.3, camber: 0 },
  },

  /* ------------------------------ angle kit ------------------------------ */
  { id: "angle:stock", category: "angle", name: "Esterço Original (35°)", desc: "Pouco ângulo: drifts fechados viram rodada.", price: 0 },
  {
    id: "angle:50", category: "angle", name: "Kit de Ângulo 50°", tag: "DRIFT",
    desc: "Mangas modificadas: segura drifts bem mais abertos.", price: 3500,
    apply: (s) => { s.steerLock = 0.87; s.driftBonus += 0.05; },
  },
  {
    id: "angle:65", category: "angle", name: "Kit Wisefab 65°", tag: "DRIFT",
    desc: "Ângulo de competição. Dá pra andar quase de lado.", price: 7000,
    apply: (s) => { s.steerLock = 1.13; s.driftBonus += 0.15; },
  },

  /* -------------------------------- brakes ------------------------------- */
  { id: "brakes:stock", category: "brakes", name: "Freios Originais", desc: "Disco na frente, tambor atrás.", price: 0 },
  {
    id: "brakes:sport", category: "brakes", name: "Freios Esportivos", tag: "GRIP",
    desc: "Pinças de 4 pistões: freia mais tarde e transfere peso pra frente.", price: 2000,
    apply: (s) => { s.brake *= 1.3; },
  },
  {
    id: "brakes:hydro", category: "brakes", name: "Freio de Mão Hidráulico", tag: "DRIFT",
    desc: "Trava a traseira na hora: entradas de drift agressivas.", price: 3500,
    apply: (s) => { s.handbrake = 0.14; s.brake *= 1.1; s.driftBonus += 0.05; },
  },

  /* ------------------------------- exhaust ------------------------------- */
  { id: "exhaust:stock", category: "exhaust", name: "Escape Original", desc: "Túnel de fábrica, silencioso e pesado.", price: 0, visual: { type: "stock" } },
  {
    id: "exhaust:sport", category: "exhaust", name: "Escape Esportivo Inox", tag: "POTÊNCIA",
    desc: "Tubo direto em aço inox: resposta mais rápida e ronco encorpado.", price: 1800,
    apply: (s) => { s.torque *= 1.04; s.power *= 1.02; },
    visual: { type: "sport" },
  },
  {
    id: "exhaust:race", category: "exhaust", name: "Escape Corrida 3\" (Backfire)", tag: "POTÊNCIA",
    desc: "Sem catalisador e sem silenciador: solta chama nas trocas e no corte.", price: 4200,
    apply: (s) => { s.torque *= 1.06; s.power *= 1.04; s.drag *= 0.99; },
    visual: { type: "race" },
  },
  {
    id: "exhaust:titanium", category: "exhaust", name: "Escape Titânio Quad Ponteiras", tag: "POTÊNCIA",
    desc: "Fluxo máximo, queima azul no titânio. O mais leve e o mais barulhento.", price: 7800,
    apply: (s) => { s.torque *= 1.08; s.power *= 1.06; s.drag *= 0.98; s.weight *= 0.985; },
    visual: { type: "titanium" },
  },

  /* ------------------------------- spoiler ------------------------------- */
  { id: "spoiler:none", category: "spoiler", name: "Asa de Fábrica GT-R", desc: "A asa original sobre o porta-malas, igual à do R32.", price: 0, visual: { type: "none" } },
  {
    id: "spoiler:ducktail", category: "spoiler", name: "Ducktail", tag: "VISUAL",
    desc: "Rabinho de pato discreto. Estilo old-school.", price: 1500,
    apply: (s) => { s.downforce += 0.03; },
    visual: { type: "ducktail" },
  },
  {
    id: "spoiler:lip", category: "spoiler", name: "Lip Traseiro", tag: "VISUAL",
    desc: "Pequeno lip colado no porta-malas. Discreto, quase sem arrasto.", price: 1100,
    apply: (s) => { s.downforce += 0.02; },
    visual: { type: "lip" },
  },
  {
    id: "spoiler:gt", category: "spoiler", name: "Asa GT de Carbono", tag: "GRIP",
    desc: "Downforce em alta: mais grip traseiro, porém mais arrasto.", price: 3500,
    apply: (s) => { s.downforce += 0.12; s.drag *= 1.04; },
    visual: { type: "gt" },
  },
  {
    id: "spoiler:gt2", category: "spoiler", name: "Asa GT Biplano", tag: "GRIP",
    desc: "Dois planos empilhados: downforce pesado pra alta velocidade.", price: 5200,
    apply: (s) => { s.downforce += 0.17; s.drag *= 1.07; },
    visual: { type: "gt2" },
  },
  {
    id: "spoiler:drift", category: "spoiler", name: "Asa Drift Swan-Neck", tag: "DRIFT",
    desc: "Asa gigante: estabiliza a traseira e impressiona os jurados.", price: 4500,
    apply: (s) => { s.downforce += 0.07; s.driftBonus += 0.1; },
    visual: { type: "swan" },
  },
  {
    id: "spoiler:ta", category: "spoiler", name: "Asa Time Attack", tag: "GRIP",
    desc: "Asa alta com flipes gigantes e montantes duplos: pressão máxima.", price: 6400,
    apply: (s) => { s.downforce += 0.15; s.drag *= 1.05; s.driftBonus += 0.05; },
    visual: { type: "ta" },
  },
  {
    id: "spoiler:aero", category: "spoiler", name: "Aero GT-R Completo", tag: "GRIP",
    desc: "Asa traseira, splitter dianteiro e canards para deixar o GT-R com visual de pista.", price: 7200,
    apply: (s) => { s.downforce += 0.13; s.drag *= 1.035; },
    visual: { type: "aero" },
  },

  /* ---------------------------- hood & graphics -------------------------- */
  { id: "hood:stock", category: "hood", name: "Capô Original GT-R", desc: "Capô de fábrica com linhas esculpidas.", price: 0, visual: { type: "stock" } },
  { id: "hood:vented", category: "hood", name: "Capô Ventilado", tag: "VISUAL", desc: "Duas saídas de ar esportivas para um visual de pista.", price: 1900, visual: { type: "vented" } },
  { id: "hood:bulge", category: "hood", name: "Capô Power Bulge", tag: "VISUAL", desc: "Domínio central elevado inspirado nos GT-R preparados.", price: 2300, visual: { type: "bulge" } },
  { id: "hood:carbon", category: "hood", name: "Capô de Fibra de Carbono", tag: "VISUAL", desc: "Painel escuro de carbono com extratores laterais.", price: 3200, visual: { type: "carbon" } },
  { id: "hood:graphic", category: "hood", name: "Capô com Grafismo", tag: "VISUAL", desc: "Faixas de competição discretas sobre o capô.", price: 1200, visual: { type: "graphic" } },

  /* ------------------------------- bodykit ------------------------------- */
  { id: "bodykit:stock", category: "bodykit", name: "Carroceria Original", desc: "Visual original de fábrica.", price: 0, visual: { type: "stock" } },
  {
    id: "bodykit:street", category: "bodykit", name: "Kit Street", tag: "VISUAL",
    desc: "Lip dianteiro, saias e difusor. Menos arrasto.", price: 2500,
    apply: (s) => { s.drag *= 0.95; },
    visual: { type: "street" },
  },
  {
    id: "bodykit:drift", category: "bodykit", name: "Wide Body Drift", tag: "DRIFT",
    desc: "Para-lamas alargados e bitola larga: mais estável de lado.", price: 6000,
    apply: (s) => { s.gripF *= 1.03; s.gripR *= 1.03; s.driftBonus += 0.15; },
    visual: { type: "wide" },
  },
  {
    id: "bodykit:offroad", category: "bodykit", name: "Kit Rally Off-Road", tag: "OFF-ROAD",
    desc: "Quebra-mato, barra de LED no teto, rack e para-barro.", price: 5000,
    apply: (s) => { s.dirtGrip *= 1.15; s.dirtDrag *= 0.85; },
    visual: { type: "offroad" },
  },

  /* --------------------------------- rims -------------------------------- */
  { id: "rims:stock", category: "rims", name: "Calota Original", desc: "Prata simples.", price: 0, visual: { color: "#b8bec8", style: "disc" } },
  { id: "rims:mesh", category: "rims", name: "Rodas Mesh Douradas", tag: "VISUAL", desc: "Clássicas BBS em dourado.", price: 900, visual: { color: "#d6a73c", style: "mesh" } },
  { id: "rims:black", category: "rims", name: "Rodas Black Piano", tag: "VISUAL", desc: "5 raios pretas brilhantes.", price: 1100, visual: { color: "#1b1d22", style: "spoke" } },
  { id: "rims:bronze", category: "rims", name: "Rodas Bronze Deep Dish", tag: "VISUAL", desc: "Tala funda estilo JDM.", price: 1400, visual: { color: "#a0683a", style: "deep" } },
  { id: "rims:neon", category: "rims", name: "Rodas Cromadas", tag: "VISUAL", desc: "Espelhadas, brilham na noite.", price: 1800, visual: { color: "#eef2f7", style: "spoke" } },

  /* --------------------------------- neon -------------------------------- */
  { id: "neon:none", category: "neon", name: "Sem Neon", desc: "Discreto.", price: 0, visual: { color: "" } },
  { id: "neon:cyan", category: "neon", name: "Neon Ciano", tag: "VISUAL", desc: "Underglow azul gelo.", price: 700, visual: { color: "#22d3ee" } },
  { id: "neon:pink", category: "neon", name: "Neon Rosa", tag: "VISUAL", desc: "Underglow magenta.", price: 700, visual: { color: "#f472b6" } },
  { id: "neon:green", category: "neon", name: "Neon Verde Tóxico", tag: "VISUAL", desc: "Underglow verde-limão.", price: 700, visual: { color: "#84ff3a" } },
  { id: "neon:purple", category: "neon", name: "Neon Roxo", tag: "VISUAL", desc: "Underglow violeta.", price: 700, visual: { color: "#a855f7" } },
  { id: "neon:red", category: "neon", name: "Neon Vermelho", tag: "VISUAL", desc: "Brilho vermelho de pista.", price: 700, visual: { color: "#ff3038" } },
  { id: "neon:blue", category: "neon", name: "Neon Azul Elétrico", tag: "VISUAL", desc: "Azul intenso para a noite.", price: 700, visual: { color: "#2875ff" } },
  { id: "neon:orange", category: "neon", name: "Neon Laranja", tag: "VISUAL", desc: "Laranja quente combinando com DRIFT KING.", price: 700, visual: { color: "#ff7a18" } },
  { id: "neon:yellow", category: "neon", name: "Neon Amarelo", tag: "VISUAL", desc: "Amarelo vibrante sob o chassi.", price: 700, visual: { color: "#ffe53b" } },
  { id: "neon:white", category: "neon", name: "Neon Branco", tag: "VISUAL", desc: "Luz branca limpa e moderna.", price: 700, visual: { color: "#f4f7ff" } },
];

export const PAINTS: Array<{ name: string; value: string }> = [
  { name: "Gunmetal R32", value: "#4b5059" },
  { name: "Branco Pérola", value: "#eef1f6" },
  { name: "Vermelho Drift", value: "#e3242b" },
  { name: "Azul Midnight", value: "#1e4fd8" },
  { name: "Amarelo Spoon", value: "#f5c400" },
  { name: "Verde Kawasaki", value: "#3fbf3f" },
  { name: "Laranja Lava", value: "#ff6a13" },
  { name: "Roxo Royale", value: "#7c3aed" },
  { name: "Preto Fosco", value: "#17181c" },
  { name: "Prata Lunar", value: "#9aa3ae" },
  { name: "Rosa Choque", value: "#ff3e9a" },
];

export const DEFAULT_BUILD: CarBuild = {
  engine: "engine:stock",
  gearbox: "gearbox:stock",
  diff: "diff:open",
  weight: "weight:stock",
  angle: "angle:stock",
  brakes: "brakes:stock",
  tires: "tires:stock",
  suspension: "suspension:stock",
  spoiler: "spoiler:none",
  hood: "hood:stock",
  bodykit: "bodykit:stock",
  rims: "rims:stock",
  neon: "neon:none",
  color: "#4b5059",
  exhaust: "exhaust:stock",
};

export const STOCK_PARTS = PARTS.filter((p) => p.price === 0).map((p) => p.id);

const CATS = CATEGORIES.map((c) => c.id);

export function getPart(id: string): PartDef {
  return PARTS.find((p) => p.id === id) ?? PARTS[0];
}

/** Id da peça original de cada categoria (fallback p/ saves antigos sem a categoria). */
const STOCK_ID: Record<PartCategory, string> = {
  engine: "engine:stock", gearbox: "gearbox:stock", diff: "diff:open", weight: "weight:stock",
  tires: "tires:stock", suspension: "suspension:stock", angle: "angle:stock", brakes: "brakes:stock",
  exhaust: "exhaust:stock", spoiler: "spoiler:none", hood: "hood:stock", bodykit: "bodykit:stock", rims: "rims:stock", neon: "neon:none",
};

export function partsFor(build: CarBuild): PartDef[] {
  return CATS.map((c) => getPart(build[c] ?? STOCK_ID[c]));
}

export function computeStats(build: CarBuild): CarStats {
  const s: CarStats = { ...BASE_STATS };
  for (const p of partsFor(build)) p.apply?.(s);
  return s;
}

export interface StatBars {
  speed: number;
  accel: number;
  grip: number;
  drift: number;
  offroad: number;
}

export interface Specs {
  hp: number;
  topKmh: number;
  angleDeg: number;
  kg: number;
}

const clamp01 = (v: number) => Math.max(0.04, Math.min(1, v));

export function specs(s: CarStats): Specs {
  return {
    hp: Math.round(s.power / 200),
    topKmh: Math.round(topSpeed(s) * 0.36),
    angleDeg: Math.round((s.steerLock * 180) / Math.PI),
    kg: Math.round(1200 * s.weight),
  };
}

export function statBars(s: CarStats): StatBars {
  const pw = s.power / s.weight;
  const tq = s.torque / s.weight;
  const rearCap = s.gripR * G * 0.5;
  return {
    speed: clamp01((topSpeed(s) * 0.36 - 160) / 140),
    accel: clamp01(((tq - 70) / 90) * 0.5 + ((pw - 20000) / 70000) * 0.5),
    grip: clamp01(((s.gripF + s.gripR) / 2 * (1 + s.downforce * 0.6) - 1.85) / 0.9),
    drift: clamp01(
      ((s.steerLock - 0.5) / 0.65) * 0.3 +
      ((s.diffSlide - 0.55) / 0.45) * 0.2 +
      ((tq / rearCap - 0.6) / 0.9) * 0.25 +
      ((s.driftBonus - 1) / 0.9) * 0.25,
    ),
    offroad: clamp01(((s.dirtGrip - 0.4) / 0.9) * 0.6 + ((0.6 - s.dirtDrag) / 0.5) * 0.4),
  };
}

export function withPart(build: CarBuild, part: PartDef): CarBuild {
  return { ...build, [part.category]: part.id };
}

export function visualOf(id: string): Record<string, number | string | boolean> {
  return getPart(id).visual ?? {};
}

export function randomRivalBuild(rnd: () => number): CarBuild {
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)];
  const byCat = (c: PartCategory) => PARTS.filter((p) => p.category === c).map((p) => p.id);
  return {
    ...DEFAULT_BUILD,
    tires: pick(["tires:stock", "tires:drift", "tires:racing"]),
    suspension: pick(["suspension:lowered", "suspension:drift", "suspension:stock"]),
    spoiler: pick(byCat("spoiler")),
    bodykit: pick(["bodykit:street", "bodykit:drift", "bodykit:stock"]),
    rims: pick(byCat("rims")),
    neon: pick(byCat("neon")),
    exhaust: pick(byCat("exhaust")),
    color: pick(PAINTS).value,
  };
}
