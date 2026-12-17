import { useState } from "react";
import {
  ArrowLeft,
  Car as CarIcon,
  Check,
  CircleDot,
  Cog,
  Disc3,
  Download,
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
import { CATEGORIES, PAINTS, PARTS, getPart, withPart, type PartDef } from "../game/parts";
import type { CarBuild, PaintFinish, PartCategory, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";
import { exportCarGlb } from "../game/exportCar";

type Tab = PartCategory | "paint" | "cars";
type GarageGroup = "presets" | "performance" | "aero" | "style";

/** Builds prontos de um clique — equipa o que já é seu e lista o que falta. */
const PRESETS: Array<{ id: string; name: string; desc: string; color: string; parts: Partial<CarBuild> }> = [
  {
    id: "drift", name: "DRIFT SPEC", desc: "Mais fácil de derrapar: traseira solta e direção com mais ângulo.", color: "#e879f9",
    parts: { engine: "engine:turbo", gearbox: "gearbox:close", diff: "diff:lsd", angle: "angle:50", brakes: "brakes:hydro", tires: "tires:drift", suspension: "suspension:drift", exhaust: "exhaust:race", spoiler: "spoiler:drift", hood: "hood:vented", bodykit: "bodykit:drift" },
  },
  {
    id: "attack", name: "TIME ATTACK", desc: "Feito para voltas rápidas e curvas com bastante aderência.", color: "#38bdf8",
    parts: { engine: "engine:v8", gearbox: "gearbox:seq", diff: "diff:lsd", weight: "weight:stage2", tires: "tires:racing", suspension: "suspension:lowered", brakes: "brakes:sport", exhaust: "exhaust:titanium", spoiler: "spoiler:ta", bodykit: "bodykit:street" },
  },
  {
    id: "street", name: "STREET CLEAN", desc: "Acerto equilibrado para dirigir na rua e personalizar.", color: "#22d3ee",
    parts: { engine: "engine:street", gearbox: "gearbox:close", diff: "diff:lsd", suspension: "suspension:lowered", brakes: "brakes:sport", exhaust: "exhaust:sport", spoiler: "spoiler:lip", bodykit: "bodykit:street", neon: "neon:cyan" },
  },
  {
    id: "rally", name: "RALLY OFF-ROAD", desc: "Mais controle em terra, com pneus e suspensão para trilha.", color: "#fb923c",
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
  hood: Paintbrush,
  rims: Sparkles,
  neon: Lightbulb,
  paint: Paintbrush,
};

const TAG_STYLE: Record<string, string> = {
  DRIFT: "bg-orange-500/20 text-orange-300 border-orange-400/30",
  "OFF-ROAD": "bg-amber-500/20 text-amber-300 border-amber-400/30",
  GRIP: "bg-orange-500/20 text-orange-300 border-orange-400/30",
  POTÊNCIA: "bg-red-500/20 text-red-300 border-red-400/30",
  VISUAL: "bg-emerald-500/20 text-emerald-300 border-emerald-400/30",
};

const money = (n: number) => `$ ${n.toLocaleString("pt-BR")}`;

export function Garage({ save, onSave, onBack, onRace, onClick, onBuy }: GarageProps) {
  const [tab, setTab] = useState<Tab>("cars");
  const [garageGroup, setGarageGroup] = useState<GarageGroup>("presets");
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const previewPart = previewId ? PARTS.find((p) => p.id === previewId) ?? null : null;
  const shownBuild: CarBuild = previewPart ? withPart(save.build, previewPart) : save.build;


  const list = tab === "paint" ? [] : PARTS.filter((p) => p.category === tab);
  const groupTabs: Array<{ id: GarageGroup; label: string }> = [
    { id: "presets", label: "ACERTOS PRONTOS" },
    { id: "performance", label: "MOTOR E CONTROLE" },
    { id: "aero", label: "CARROCERIA E AERO" },
    { id: "style", label: "VISUAL E LUZES" },
  ];
  const groupItems: Array<{ id: Tab; label: string }> = garageGroup === "presets"
    ? [{ id: "cars", label: "Presets" }]
    : garageGroup === "performance"
      ? CATEGORIES.filter((c) => c.group === "perf").map((c) => ({ id: c.id, label: c.label }))
      : garageGroup === "aero"
        ? CATEGORIES.filter((c) => ["spoiler", "hood", "bodykit"].includes(c.id)).map((c) => ({ id: c.id, label: c.label }))
        : [...CATEGORIES.filter((c) => ["rims", "neon"].includes(c.id)).map((c) => ({ id: c.id, label: c.label })), { id: "paint", label: "Pintura" }];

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



  return (
    <div className="flex h-full flex-col bg-[radial-gradient(ellipse_at_top,#3a1b0d_0%,#101010_48%,#070707_100%)]">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#0d0b09]/90 px-3 py-2.5 backdrop-blur md:px-6 md:py-3">
        <button type="button" onClick={onBack} className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 font-display text-xs font-bold tracking-widest text-white/85 transition hover:bg-white/10 active:scale-95">
          <ArrowLeft className="h-4 w-4" />
          <span className="hidden sm:inline">MENU</span>
        </button>
        <div className="text-center">
          <div className="font-display text-base font-black tracking-[0.25em] text-white md:text-xl">GARAGEM</div>
          <div className="hidden text-[10px] font-bold tracking-[0.35em] text-amber-300/70 sm:block">DRIFT KING · OFICINA DE TUNING</div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-2 font-num font-display text-sm font-black text-amber-300">
            <Coins className="h-4 w-4" />
            {money(save.credits)}
          </div>
          <button type="button" disabled={exporting} onClick={async () => { setExporting(true); try { await exportCarGlb(save.build); } catch (error) { console.error("Falha ao exportar GLB", error); } finally { setExporting(false); } }} className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-[10px] font-black tracking-wider text-white/80 transition hover:border-orange-400/60 hover:text-orange-200 disabled:opacity-50" title="Baixar carro montado em GLB com peças separadas">
            <Download className="h-4 w-4" /> <span className="hidden sm:inline">{exporting ? "EXPORTANDO" : "EXPORTAR GLB"}</span>
          </button>
          <button type="button" onClick={onRace} className="btn-start btn-shine !w-auto !px-4 !py-2 !text-sm">
            <Flag className="relative h-4 w-4" />
            <span className="relative hidden sm:inline">DIRIGIR</span>
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* Preview */}
        <section className="relative h-[38vh] shrink-0 overflow-hidden border-b border-white/5 bg-[radial-gradient(ellipse_at_52%_55%,#382319_0%,#171411_46%,#0b0a09_100%)] md:h-auto md:flex-1 md:border-b-0">
          <CarPreview build={shownBuild} className="absolute inset-0 cursor-grab active:cursor-grabbing" />
          <div className="pointer-events-none absolute left-4 top-4 rounded-xl border border-white/10 bg-black/45 px-4 py-3 backdrop-blur-md md:left-6 md:top-6">
            <div className="text-[9px] font-black tracking-[0.28em] text-orange-300">DRIFT KING / GARAGEM</div>
            <div className="mt-1 font-display text-lg font-black italic tracking-wide text-white md:text-2xl">MEU GT-R</div>
            <div className="mt-1 text-[10px] font-semibold text-white/55">Escolha uma peça para ver a mudança no carro.</div>
          </div>
          {previewPart && !save.owned.includes(previewPart.id) && (
            <div className="pointer-events-none absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-orange-300/40 bg-[#100d0b]/90 px-4 py-1.5 text-xs font-black tracking-[0.2em] text-orange-200 backdrop-blur">
              PRÉVIA · {previewPart.name.toUpperCase()}
            </div>
          )}
          <div className="pointer-events-none absolute bottom-3 right-3 hidden text-[11px] font-bold tracking-wider text-white/40 md:block">Arraste para girar</div>
        </section>

        {/* Parts panel */}
        <section className="flex min-h-0 flex-1 flex-col border-t border-white/10 bg-[#11100f]/95 md:w-[500px] md:flex-none md:border-l md:border-t-0 lg:w-[590px]">
          <nav className="shrink-0 border-b border-white/10 bg-[#0e0d0b]/95 p-3 md:p-4">
            <div className="mb-2 grid grid-cols-2 gap-1.5 lg:grid-cols-4">
              {groupTabs.map((group) => (
                <button key={group.id} type="button" onClick={() => { setGarageGroup(group.id); setPreviewId(null); setTab(group.id === "presets" ? "cars" : group.id === "performance" ? "engine" : group.id === "aero" ? "spoiler" : "rims"); }}
                  className={cn("rounded-lg border px-2 py-2 text-[9px] font-black tracking-[0.12em] transition sm:text-[10px]", garageGroup === group.id ? "border-orange-400/60 bg-orange-500/15 text-orange-200" : "border-white/10 bg-white/[0.025] text-white/50 hover:border-white/25 hover:text-white/80")}>{group.label}</button>
              ))}
            </div>
            {garageGroup !== "presets" && <div className="nice-scroll flex gap-1.5 overflow-x-auto pb-1">
              {groupItems.map((item) => {
                const Icon = TAB_ICONS[item.id];
                return <button key={item.id} type="button" onClick={() => { onClick(); setTab(item.id); setPreviewId(null); }}
                  className={cn("flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[10px] font-bold transition", tab === item.id ? "border-orange-400/50 bg-orange-500/15 text-orange-100" : "border-white/8 bg-black/20 text-white/55 hover:text-white/85")}>
                  <Icon className="h-3.5 w-3.5" />{item.label}
                </button>;
              })}
            </div>}
          </nav>

          <div key={tab} className="nice-scroll anim-fade-up min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 md:p-4">
            <div className="px-1 font-display text-xs font-black tracking-[0.3em] text-white/60">
              {tab === "paint" ? "ESCOLHA A COR" : tab === "cars" ? "ESCOLHA UM ACERTO" : CATEGORIES.find((c) => c.id === tab)?.label.toUpperCase()}
            </div>

            {tab === "cars" ? (
              <div className="space-y-3">
                <div className="px-1 text-[11px] font-semibold text-white/45">Aplique um pacote completo. Você pode trocar qualquer peça depois.</div>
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
                          <button type="button" onClick={() => applyPreset(pr)} className="flex-1 rounded-lg bg-orange-500 px-2 py-1.5 text-[11px] font-black tracking-wider text-[#21130e] transition hover:brightness-110 active:scale-95">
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
                            active ? "border-orange-400/70 bg-orange-500/15" : "border-white/10 bg-white/[0.03] hover:border-white/30",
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
                              boxShadow: active ? "0 0 0 2px #080c1a, 0 0 0 4px #f97316" : "0 2px 6px rgba(0,0,0,0.5)",
                            }}
                          />
                          <span className={cn("text-[9.5px] font-black tracking-wide", active ? "text-orange-200" : "text-white/55")}>{f.label}</span>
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
                return (
                  <div
                    key={p.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setPreviewId(equipped ? null : p.id)}
                    onKeyDown={(e) => e.key === "Enter" && setPreviewId(p.id)}
                    className={cn(
                      "cursor-pointer rounded-2xl border p-3 transition",
                      equipped ? "border-emerald-400/50 bg-emerald-500/[0.07]" : selected ? "border-orange-400/60 bg-orange-500/[0.08]" : "border-white/10 bg-white/[0.03] hover:border-white/25",
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-display text-sm font-black text-white">{p.name}</span>
                          {p.tag && <span className={cn("rounded border px-1.5 py-px text-[9px] font-black tracking-wider", TAG_STYLE[p.tag])}>{p.tag}</span>}
                        </div>
                        <span className="mt-1 block text-[10px] font-semibold leading-snug text-white/45">{p.desc.split(/[.!?]/)[0]}.</span>
                      </div>
                      {p.price > 0 && !owned && <span className="shrink-0 font-num font-display text-sm font-black text-amber-300">{money(p.price)}</span>}
                    </div>
                    <div className="mt-2.5 flex justify-end">
                      {equipped ? (
                        <span className="flex items-center gap-1 rounded-lg bg-emerald-500/20 px-3 py-1.5 text-xs font-black tracking-wider text-emerald-300">
                          <Check className="h-3.5 w-3.5" /> EQUIPADO
                        </span>
                      ) : owned ? (
                        <button type="button" onClick={(e) => { e.stopPropagation(); equip(p); }} className="rounded-lg bg-orange-500 px-4 py-1.5 text-xs font-black tracking-wider text-[#21130e] transition hover:brightness-110 active:scale-95">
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
