import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Car as CarIcon,
  Check,
  CircleDot,
  Cog,
  Disc3,
  Feather,
  Flame,
  GitMerge,
  Gauge,
  MoveDiagonal,
  Coins,
  Flag,
  Lightbulb,
  Lock,
  Paintbrush,
  Shapes,
  Sparkles,
  Wind,
  Wrench,
} from "lucide-react";
import { CATEGORIES, PAINTS, PARTS, computeStats, getPart, specs, statBars, withPart, type PartDef, type StatBars } from "../game/parts";
import type { CarBuild, PaintFinish, PartCategory, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";

type Tab = PartCategory | "paint" | "cars";

/** Builds prontos de um clique — equipa o que já é seu e lista o que falta. */
const PRESETS: Array<{ id: string; name: string; desc: string; color: string; parts: Partial<CarBuild> }> = [
  {
    id: "drift", name: "DRIFT SPEC", desc: "LSD, ângulo 50°, asa swan, escape backfire", color: "#e879f9",
    parts: { engine: "engine:turbo", gearbox: "gearbox:close", diff: "diff:lsd", angle: "angle:50", brakes: "brakes:hydro", tires: "tires:drift", suspension: "suspension:drift", exhaust: "exhaust:race", spoiler: "spoiler:drift", bodykit: "bodykit:drift" },
  },
  {
    id: "attack", name: "TIME ATTACK", desc: "V8, semi-slick, asa time attack, freios esportivos", color: "#38bdf8",
    parts: { engine: "engine:v8", gearbox: "gearbox:seq", diff: "diff:lsd", weight: "weight:stage2", tires: "tires:racing", suspension: "suspension:lowered", brakes: "brakes:sport", exhaust: "exhaust:titanium", spoiler: "spoiler:ta", bodykit: "bodykit:street" },
  },
  {
    id: "street", name: "STREET CLEAN", desc: "Turbo, street kit, neon ciano — rolê noturno", color: "#22d3ee",
    parts: { engine: "engine:street", gearbox: "gearbox:close", diff: "diff:lsd", suspension: "suspension:lowered", brakes: "brakes:sport", exhaust: "exhaust:sport", spoiler: "spoiler:lip", bodykit: "bodykit:street", neon: "neon:cyan" },
  },
  {
    id: "rally", name: "RALLY OFF-ROAD", desc: "Kit rally, pneus A/T, suspensão levantada", color: "#fb923c",
    parts: { engine: "engine:turbo", gearbox: "gearbox:close", tires: "tires:offroad", suspension: "suspension:offroad", angle: "angle:50", brakes: "brakes:hydro", exhaust: "exhaust:sport", bodykit: "bodykit:offroad" },
  },
];

const FINISHES: Array<{ id: PaintFinish; label: string; hint: string }> = [
  { id: "gloss", label: "Brilhante", hint: "Fábrica" },
  { id: "matte", label: "Fosco", hint: "Sem reflexo" },
  { id: "metallic", label: "Metálico", hint: "Granulado" },
  { id: "pearl", label: "Pérola", hint: "Muda de ângulo" },
  { id: "chrome", label: "Cromado", hint: "Espelho" },
];


interface GarageProps {
  save: SaveData;
  onSave: (s: SaveData) => void;
  onBack: () => void;
  onRace: () => void;
  onClick: () => void;
  onBuy: () => void;
}

const TAB_ICONS: Record<Tab, typeof Cog> = {
  cars: CarIcon,
  engine: Cog,
  gearbox: Gauge,
  diff: GitMerge,
  weight: Feather,
  angle: MoveDiagonal,
  brakes: Disc3,
  tires: CircleDot,
  suspension: Wrench,
  exhaust: Flame,
  spoiler: Wind,
  bodykit: Shapes,
  rims: Sparkles,
  neon: Lightbulb,
  paint: Paintbrush,
};

const STAT_LABELS: Array<{ key: keyof StatBars; label: string; color: string }> = [
  { key: "speed", label: "Velocidade", color: "from-sky-400 to-cyan-300" },
  { key: "accel", label: "Aceleração", color: "from-sky-400 to-cyan-300" },
  { key: "grip", label: "Grip", color: "from-sky-400 to-cyan-300" },
  { key: "drift", label: "Drift", color: "from-fuchsia-500 to-pink-400" },
  { key: "offroad", label: "Off-Road", color: "from-amber-500 to-orange-400" },
];

const TAG_STYLE: Record<string, string> = {
  DRIFT: "bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-400/30",
  "OFF-ROAD": "bg-amber-500/20 text-amber-300 border-amber-400/30",
  GRIP: "bg-sky-500/20 text-sky-300 border-sky-400/30",
  POTÊNCIA: "bg-red-500/20 text-red-300 border-red-400/30",
  VISUAL: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
};

const money = (n: number) => `$ ${n.toLocaleString("pt-BR")}`;

export function Garage({ save, onSave, onBack, onRace, onClick, onBuy }: GarageProps) {
  const [tab, setTab] = useState<Tab>("cars");
  const [previewId, setPreviewId] = useState<string | null>(null);

  const previewPart = previewId ? PARTS.find((p) => p.id === previewId) ?? null : null;
  const shownBuild: CarBuild = previewPart ? withPart(save.build, previewPart) : save.build;

  const curBars = useMemo(() => statBars(computeStats(save.build)), [save.build]);
  const newBars = useMemo(() => statBars(computeStats(shownBuild)), [shownBuild]);
  const curSpecs = useMemo(() => specs(computeStats(save.build)), [save.build]);
  const newSpecs = useMemo(() => specs(computeStats(shownBuild)), [shownBuild]);

  const list = tab === "paint" ? [] : PARTS.filter((p) => p.category === tab);

  const equip = (p: PartDef) => {
    onClick();
    onSave({ ...save, build: withPart(save.build, p) });
    setPreviewId(null);
  };
  const buy = (p: PartDef) => {
    if (save.credits < p.price) return;
    onBuy();
    onSave({ ...save, credits: save.credits - p.price, owned: [...save.owned, p.id], build: withPart(save.build, p) });
    setPreviewId(null);
  };

  const isOwned = (id: string) => save.owned.includes(id) || getPart(id).price === 0;
  const presetMissing = (pr: (typeof PRESETS)[number]) =>
    Object.values(pr.parts).filter((id): id is string => typeof id === "string" && !isOwned(id));
  /** Equipa de graça o que já é seu; devolve a lista do que falta. */
  const applyPreset = (pr: (typeof PRESETS)[number]) => {
    onClick();
    const next = { ...save.build };
    for (const [cat, id] of Object.entries(pr.parts)) {
      if (isOwned(id as string)) next[cat as keyof CarBuild] = id as never;
    }
    onSave({ ...save, build: next });
    setPreviewId(null);
  };
  /** Compra e equipa tudo que falta do preset (se a grana fechar). */
  const buyPreset = (pr: (typeof PRESETS)[number]) => {
    const missing = presetMissing(pr);
    const cost = missing.reduce((s, id) => s + getPart(id).price, 0);
    if (missing.length === 0 || save.credits < cost) return;
    onBuy();
    onSave({
      ...save,
      credits: save.credits - cost,
      owned: [...save.owned, ...missing],
      build: { ...save.build, ...pr.parts },
    });
    setPreviewId(null);
  };

  const deltaChips = (p: PartDef) => {
    const after = statBars(computeStats(withPart(save.build, p)));
    return STAT_LABELS.map((s) => ({ label: s.label, d: Math.round((after[s.key] - curBars[s.key]) * 100) }))
      .filter((c) => c.d !== 0)
      .sort((a, b) => Math.abs(b.d) - Math.abs(a.d))
      .slice(0, 3);
  };

  return (
    <div className="flex h-full flex-col bg-[radial-gradient(ellipse_at_top,#14203f_0%,#070912_60%)]">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#070912]/70 px-3 py-2.5 backdrop-blur md:px-6 md:py-3">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-display text-xs font-bold tracking-widest text-white/85 transition hover:bg-white/10 active:scale-95">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">MENU</span>
        </button>
        <div className="text-center">
          <div className="font-display text-base font-black tracking-[0.25em] text-white md:text-xl">GARAGEM</div>
          <div className="hidden text-[10px] font-bold tracking-[0.35em] text-sky-300/70 sm:block">KAZE R32 · OFICINA DE TUNING</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 font-num font-display text-sm font-black text-amber-300">
            <Coins className="h-4 w-4" />
            {money(save.credits)}
          </div>
          <button type="button" onClick={onRace} className="btn-start btn-shine !w-auto !px-4 !py-2 !text-sm">
            <Flag className="relative h-4 w-4" />
            <span className="relative hidden sm:inline">CORRER</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Preview */}
        <section className="relative h-[38vh] shrink-0 md:h-auto md:flex-1">
          <CarPreview build={shownBuild} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
          {previewPart && !save.owned.includes(previewPart.id) && (
            <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-sky-300/40 bg-[#050a18]/80 px-4 py-1.5 text-xs font-black tracking-[0.2em] text-sky-200 backdrop-blur">
              PRÉVIA · {previewPart.name.toUpperCase()}
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 left-3 w-[min(70vw,300px)] [@media(max-height:520px)]:hidden rounded-2xl border border-white/10 bg-[#050a18]/70 p-3 backdrop-blur md:bottom-5 md:left-5 md:p-4">
            <div className="mb-2.5 grid grid-cols-4 gap-1.5 border-b border-white/10 pb-2.5 text-center">
              {([
                ["cv", curSpecs.hp, newSpecs.hp, false],
                ["km/h", curSpecs.topKmh, newSpecs.topKmh, false],
                ["ângulo", curSpecs.angleDeg, newSpecs.angleDeg, false],
                ["kg", curSpecs.kg, newSpecs.kg, true],
              ] as Array<[string, number, number, boolean]>).map(([label, a, b, lowerBetter]) => (
                <div key={label}>
                  <div className={cn("font-num font-display text-sm font-black", b === a ? "text-white" : (b > a) !== lowerBetter ? "text-emerald-400" : "text-red-400")}>
                    {b}{label === "ângulo" ? "°" : ""}
                  </div>
                  <div className="text-[9px] font-bold uppercase tracking-wider text-white/45">{label}</div>
                </div>
              ))}
            </div>
            {STAT_LABELS.map((s) => {
              const a = curBars[s.key];
              const b = newBars[s.key];
              const lo = Math.min(a, b);
              return (
                <div key={s.key} className="mb-1.5 last:mb-0">
                  <div className="flex justify-between text-[11px] font-bold tracking-wide text-white/70">
                    <span>{s.label}</span>
                    {b !== a && <span className={b > a ? "text-emerald-400" : "text-red-400"}>{b > a ? "+" : ""}{Math.round((b - a) * 100)}</span>}
                  </div>
                  <div className="relative mt-0.5 h-2 overflow-hidden rounded-full bg-white/10">
                    <div className={cn("absolute inset-y-0 left-0 rounded-full bg-gradient-to-r transition-all duration-300", s.color)} style={{ width: `${lo * 100}%` }} />
                    {b !== a && (
                      <div className={cn("absolute inset-y-0 rounded-full transition-all duration-300", b > a ? "bg-emerald-400" : "bg-red-500/80")} style={{ left: `${lo * 100}%`, width: `${Math.abs(b - a) * 100}%` }} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="pointer-events-none absolute bottom-3 right-3 hidden text-[11px] font-bold tracking-wider text-white/40 md:block">Arraste para girar</div>
        </section>

        {/* Parts panel */}
        <section className="flex min-h-0 flex-1 flex-col border-t border-white/10 bg-[#080c1a]/92 md:w-[470px] md:flex-none md:flex-row md:border-l md:border-t-0 lg:w-[560px]">
          <nav className="nice-scroll flex flex-wrap justify-center gap-1 border-b border-white/10 p-2 md:w-[132px] md:shrink-0 md:flex-col md:flex-nowrap md:justify-start md:overflow-y-auto md:border-b-0 md:border-r md:bg-black/20 md:py-3">
            {[{ id: "cars" as Tab, label: "Carros", group: "cars" as const }, ...CATEGORIES.map((c) => ({ id: c.id as Tab, label: c.short, group: c.group as "perf" | "visual" | "cars" })), { id: "paint" as Tab, label: "Pintura", group: "visual" as const }].map((t) => {
              const Icon = TAB_ICONS[t.id];
              const active = tab === t.id;
                            return (
                <div key={t.id} className="flex shrink-0 flex-col md:w-full">
                  {(t.id === "cars" || t.id === "engine" || t.id === "spoiler") && (
                    <span className="hidden px-2 pb-1 pt-2 text-[9px] font-black tracking-[0.25em] text-white/35 md:block">
                      {t.id === "cars" ? "CARRO" : t.id === "engine" ? "DESEMPENHO" : "VISUAL"}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onClick();
                      setTab(t.id);
                      setPreviewId(null);
                    }}
                    className={cn(
                      cn("flex w-[50px] flex-col items-center gap-1 rounded-lg px-0.5 py-1.5 text-[10px] font-bold tracking-wide transition md:w-full md:flex-row md:gap-2.5 md:border-b-0 md:px-3 md:py-2 md:text-[12.5px]", t.group === "perf" ? "border-b-2 border-red-400/40" : t.group === "cars" ? "border-b-2 border-sky-400/50" : "border-b-2 border-emerald-400/30"),
                      active ? "bg-sky-500/20 text-sky-200 shadow-[inset_0_0_0_1px_rgba(56,189,248,0.5)]" : "text-white/55 hover:bg-white/5 hover:text-white/85",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    <span className="truncate">{t.label}</span>
                  </button>
                </div>
              );
            })}
          </nav>

          <div key={tab} className="nice-scroll anim-fade-up min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
            <div className="px-1 font-display text-xs font-black tracking-[0.3em] text-white/60">
              {tab === "paint" ? "PINTURA" : tab === "cars" ? "CARROS" : CATEGORIES.find((c) => c.id === tab)?.label.toUpperCase()}
            </div>

            {tab === "cars" ? (
              <div className="space-y-3">
                <div className="px-1 font-display text-xs font-black tracking-[0.3em] text-white/60">PRESETS RÁPIDOS</div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {PRESETS.map((pr, i) => {
                    const missing = presetMissing(pr);
                    const cost = missing.reduce((s, id) => s + getPart(id).price, 0);
                    const afford = save.credits >= cost;
                    return (
                      <div key={pr.id} className="anim-fade-up overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]" style={{ animationDelay: `${i * 0.05}s` }}>
                        <div className="flex items-start gap-3 p-3">
                          <span className="mt-1 h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-black/40" style={{ background: pr.color }} />
                          <div className="min-w-0 flex-1">
                            <div className="font-display text-[13px] font-black tracking-wider text-white">{pr.name}</div>
                            <p className="mt-0.5 text-[11.5px] font-semibold leading-snug text-white/50">{pr.desc}</p>
                          </div>
                        </div>
                        <div className="flex gap-1.5 border-t border-white/8 px-3 py-2">
                          <button type="button" onClick={() => applyPreset(pr)} className="flex-1 rounded-lg bg-sky-500/85 px-2 py-1.5 text-[11px] font-black tracking-wider text-[#04222b] transition hover:brightness-110 active:scale-95">
                            APLICAR
                          </button>
                          {missing.length > 0 && (
                            <button
                              type="button"
                              disabled={!afford}
                              onClick={() => buyPreset(pr)}
                              className={cn("flex-1 rounded-lg px-2 py-1.5 text-[11px] font-black tracking-wider transition active:scale-95", afford ? "bg-amber-400 text-[#2a1500] hover:brightness-110" : "cursor-not-allowed bg-white/10 text-white/40")}
                            >
                              COMPRAR {missing.length > 0 ? `(${money(cost)})` : ""}
                            </button>
                          )}
                        </div>
                        {missing.length > 0 && (
                          <div className="border-t border-white/8 bg-black/20 px-3 py-1.5 text-[10.5px] font-semibold text-amber-200/70">
                            Faltam {missing.length}: {missing.map((id) => getPart(id).name).join(", ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                <div className="flex flex-col items-center justify-center rounded-2xl border border-amber-300/25 bg-gradient-to-b from-amber-400/10 to-transparent px-6 py-10 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-400/15 text-amber-300">
                    <CarIcon className="h-8 w-8" />
                  </div>
                  <div className="mt-3 font-display text-xl font-black tracking-[0.25em] text-amber-300">EM BREVE</div>
                  <p className="mt-1.5 max-w-xs text-xs font-semibold text-white/55">Novos carros estão sendo modelados um por um e chegam nas próximas atualizações.</p>
                </div>
              </div>
            ) : tab === "paint" ? (
              <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="grid grid-cols-5 gap-3">
                  {PAINTS.map((p) => {
                    const active = save.build.color.toLowerCase() === p.value.toLowerCase();
                    return (
                      <button
                        key={p.value}
                        type="button"
                        title={p.name}
                        aria-label={p.name}
                        onClick={() => {
                          onClick();
                          onSave({ ...save, build: { ...save.build, color: p.value } });
                        }}
                        className={cn("relative aspect-square rounded-full transition-transform active:scale-90", active ? "scale-110" : "hover:scale-105")}
                        style={{
                          background: `radial-gradient(circle at 32% 28%, #ffffffaa, ${p.value} 40%, #000000aa)`,
                          boxShadow: active ? `0 0 0 3px #080c1a, 0 0 0 5px ${p.value}` : "0 4px 10px rgba(0,0,0,0.5)",
                        }}
                      >
                        {active && <Check className="absolute inset-0 m-auto h-5 w-5 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
                <label className="mt-4 flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2.5 text-sm font-bold text-white/80">
                  Cor personalizada
                  <input
                    type="color"
                    value={save.build.color}
                    onChange={(e) => onSave({ ...save, build: { ...save.build, color: e.target.value } })}
                    className="h-9 w-14 cursor-pointer rounded-lg border border-white/20 bg-transparent"
                  />
                </label>
                {/* Acabamento da pintura */}
                <div className="mt-4">
                  <div className="mb-2 text-[10px] font-black tracking-[0.3em] text-white/45">ACABAMENTO</div>
                  <div className="grid grid-cols-5 gap-2">
                    {FINISHES.map((f) => {
                      const active = (save.build.finish ?? "gloss") === f.id;
                      return (
                        <button
                          key={f.id}
                          type="button"
                          title={f.hint}
                          onClick={() => {
                            onClick();
                            onSave({ ...save, build: { ...save.build, finish: f.id } });
                          }}
                          className={cn(
                            "flex flex-col items-center gap-1.5 rounded-xl border px-1 py-2 transition active:scale-95",
                            active ? "border-sky-400/70 bg-sky-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/30",
                          )}
                        >
                          {/* esfera de amostra com o acabamento */}
                          <span
                            className="h-7 w-7 rounded-full"
                            style={{
                              background:
                                f.id === "matte"
                                  ? `radial-gradient(circle at 35% 30%, #ffffff55, ${save.build.color} 65%, #00000066)`
                                  : f.id === "chrome"
                                    ? "linear-gradient(135deg, #ffffff 0%, #9aa4b2 35%, #e8edf4 50%, #5c6675 75%, #cfd6e0 100%)"
                                    : f.id === "pearl"
                                      ? `radial-gradient(circle at 30% 25%, #ffffffcc, ${save.build.color} 55%, #a5f3fc 120%)`
                                      : f.id === "metallic"
                                        ? `radial-gradient(circle at 32% 28%, #ffffffaa, ${save.build.color} 55%, #00000088)`
                                        : `radial-gradient(circle at 32% 28%, #ffffffcc, ${save.build.color} 55%, #000000aa)`,
                              boxShadow: active ? "0 0 0 2px #080c1a, 0 0 0 4px #38bdf8" : "0 2px 6px rgba(0,0,0,0.5)",
                            }}
                          />
                          <span className={cn("text-[9.5px] font-black tracking-wide", active ? "text-sky-200" : "text-white/55")}>{f.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <p className="mt-3 text-xs font-semibold text-white/45">A pintura é grátis — capriche no visual!</p>
              </div>
            ) : (
              list.map((p) => {
                const owned = save.owned.includes(p.id);
                const equipped = save.build[p.category] === p.id;
                const afford = save.credits >= p.price;
                const selected = previewId === p.id;
                const chips = deltaChips(p);
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setPreviewId(equipped ? null : p.id)}
                    onKeyDown={(e) => e.key === "Enter" && setPreviewId(p.id)}
                    className={cn(
                      "cursor-pointer rounded-2xl border p-3 transition",
                      equipped ? "border-emerald-400/50 bg-emerald-500/[0.07]" : selected ? "border-sky-400/60 bg-sky-500/[0.08]" : "border-white/10 bg-white/[0.03] hover:border-white/25",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-sm font-black text-white">{p.name}</span>
                          {p.tag && <span className={cn("rounded border px-1.5 py-px text-[9px] font-black tracking-wider", TAG_STYLE[p.tag])}>{p.tag}</span>}
                        </div>
                        <p className="mt-0.5 text-[12.5px] font-semibold leading-snug text-white/55">{p.desc}</p>
                      </div>
                      {p.price > 0 && !owned && <span className="shrink-0 font-num font-display text-sm font-black text-amber-300">{money(p.price)}</span>}
                    </div>
                    {chips.length > 0 && !equipped && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {chips.map((c) => (
                          <span key={c.label} className={cn("rounded-md px-1.5 py-0.5 text-[11px] font-bold", c.d > 0 ? "bg-emerald-500/15 text-emerald-300" : "bg-red-500/15 text-red-300")}>
                            {c.d > 0 ? "+" : ""}{c.d} {c.label}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="mt-2.5 flex justify-end">
                      {equipped ? (
                        <span className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-black tracking-wider text-emerald-300">
                          <Check className="h-3.5 w-3.5" /> EQUIPADO
                        </span>
                      ) : owned ? (
                        <button type="button" onClick={(e) => { e.stopPropagation(); equip(p); }} className="rounded-lg bg-sky-500 px-4 py-1.5 text-xs font-black tracking-wider text-[#04222b] transition hover:brightness-110 active:scale-95">
                          EQUIPAR
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={!afford}
                          onClick={(e) => { e.stopPropagation(); buy(p); }}
                          className={cn(
                            "flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-black tracking-wider transition active:scale-95",
                            afford ? "bg-amber-400 text-[#2a1500] hover:brightness-110" : "cursor-not-allowed bg-white/10 text-white/40",
                          )}
                        >
                          {afford ? <Coins className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                          {afford ? "COMPRAR" : "SEM GRANA"}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
            <p className="px-1 pb-2 pt-1 text-center text-[11.5px] font-semibold text-white/40">
              Ganhe créditos correndo: posição final + pontos de drift viram dinheiro.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
