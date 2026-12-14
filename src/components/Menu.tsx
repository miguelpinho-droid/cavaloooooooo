import { useMemo, useState, type ReactNode } from "react";
import { Check, ChevronRight, Coins, Gamepad2, Gauge, HelpCircle, Infinity as InfinityIcon, MoveVertical, Route, Settings as SettingsIcon, Target, Trophy, Wrench, X } from "lucide-react";
import canyonImg from "../assets/tracks/canyon.jpg";
import driftparkImg from "../assets/tracks/driftpark.jpg";
import serraImg from "../assets/tracks/serra.jpg";
import tougeImg from "../assets/tracks/touge.jpg";
import { computeStats, specs } from "../game/parts";
import { TRACKS, buildTrack } from "../game/tracks";
import type { GameMode, SaveData } from "../game/types";
import { cn } from "../utils/cn";
import { CarPreview } from "./CarPreview";

const TRACK_IMG: Record<string, string> = {
  "monte-akina": tougeImg,
  "porto-noite": driftparkImg,
  "serra-vento": serraImg,
  "canion-terra": canyonImg,
};

interface MenuProps {
  trackId: string;
  save: SaveData;
  onSelectTrack: (id: string) => void;
  onGarage: () => void;
  onStart: (mode: GameMode) => void;
  onMultiplayer: () => void;
  onSettings: () => void;
}

const glass = "rounded-3xl bg-[#070a14]/70 ring-1 ring-white/10 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)] backdrop-blur-xl";

export function Menu({ trackId, save, onSelectTrack, onGarage, onStart, onMultiplayer, onSettings }: MenuProps) {
  const [help, setHelp] = useState(false);
  const selected = TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
  const meta = useMemo(() => {
    const b = buildTrack(selected);
    const hs = b.samples.map((p) => p.h);
    return { km: (b.length * 0.1) / 1000, zones: b.zones.length, climb: Math.round(Math.max(...hs) - Math.min(...hs)), width: selected.width / 10 };
  }, [selected]);
  const best = save.bests[selected.id];
  const sp = useMemo(() => specs(computeStats(save.build)), [save.build]);

  return (
    <div className="relative h-full overflow-hidden bg-[#05070f]">
      {/* Background art with slow zoom */}
      <img key={selected.id} src={TRACK_IMG[selected.id]} alt="" className="kenburns absolute inset-0 h-full w-full object-cover opacity-70" />
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,rgba(5,7,15,0.55)_60%,rgba(5,7,15,0.95)_100%)]" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#05070f] via-transparent to-[#05070f]/70" />

      <div className="nice-scroll relative z-10 mx-auto flex h-full max-w-7xl flex-col overflow-y-auto px-4 py-4 md:px-8 md:py-6">
        {/* Top bar */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 shadow-[0_8px_24px_rgba(56,189,248,0.4)]">
              <Gauge className="h-5 w-5 text-white" />
            </div>
            <div className="font-display text-base font-black tracking-[0.16em] text-white md:text-lg">
              DRIFT<span className="text-sky-400">KING</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 whitespace-nowrap rounded-full bg-black/45 px-3.5 py-2 font-num font-display text-sm font-black text-amber-300 ring-1 ring-amber-300/30 backdrop-blur">
              <Coins className="h-4 w-4" /> {save.credits.toLocaleString("pt-BR")}
            </div>
            <IconBtn label="Configurações" onClick={onSettings}><SettingsIcon className="h-5 w-5" /></IconBtn>
            <IconBtn label="Controles" onClick={() => setHelp(true)}><HelpCircle className="h-5 w-5" /></IconBtn>
          </div>
        </header>

        <main className="grid flex-1 grid-cols-1 content-center gap-4 py-5 lg:grid-cols-[1fr_400px] lg:gap-6">
          {/* LEFT: track */}
          <section className={cn(glass, "anim-fade-up flex flex-col p-5 md:p-7")}>
            <div key={selected.id} className="anim-fade-in">
              <div className="flex items-center gap-2 text-[11px] font-black tracking-[0.3em] text-sky-300">
                {selected.featured && <span className="rounded bg-amber-400 px-1.5 py-0.5 text-[9px] tracking-wider text-black">OFICIAL</span>}
                {selected.place.toUpperCase()}
              </div>
              <h1 className="mt-2 font-display text-3xl font-black italic leading-tight text-white md:text-5xl">{selected.name}</h1>
              <p className="mt-2 text-sm font-semibold text-white/65 md:text-base">{selected.tagline}</p>
              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Stat icon={<Route className="h-4 w-4 text-sky-300" />} label="Volta" value={`${meta.km.toFixed(2)} km`} />
                <Stat icon={<MoveVertical className="h-4 w-4 text-sky-300" />} label="Desnível" value={meta.climb > 2 ? `${meta.climb} m` : "Plana"} />
                <Stat icon={<Target className="h-4 w-4 text-amber-300" />} label="Zonas" value={String(meta.zones)} />
                <Stat icon={<Trophy className="h-4 w-4 text-fuchsia-300" />} label="Recorde" value={best ? best.score.toLocaleString("pt-BR") : "—"} />
              </div>
            </div>

            <div className="mt-6 mb-2.5 text-[10px] font-black tracking-[0.3em] text-white/40">ESCOLHA A PISTA</div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {TRACKS.map((t) => {
                const active = t.id === selected.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onSelectTrack(t.id)}
                    className={cn(
                      "group flex items-center gap-3 rounded-2xl p-2 text-left transition",
                      active ? "bg-sky-500/15 ring-1 ring-sky-400/70" : "bg-white/[0.03] ring-1 ring-white/8 hover:bg-white/[0.07]",
                    )}
                  >
                    <img src={TRACK_IMG[t.id]} alt="" className={cn("h-12 w-16 shrink-0 rounded-xl object-cover", !active && "opacity-70 group-hover:opacity-100")} />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-display text-[13px] font-black text-white">{t.name}</div>
                      <div className="truncate text-[11px] font-semibold text-white/45">{t.place}</div>
                    </div>
                    {active && (
                      <span className="mr-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-sky-400 text-[#04222b]">
                        <Check className="h-4 w-4" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* RIGHT: car + actions */}
          <aside className="flex flex-col gap-4">
            <div className={cn(glass, "anim-fade-up overflow-hidden")} style={{ animationDelay: "0.06s" }}>
              <div className="relative h-36 md:h-40">
                <CarPreview build={save.build} className="absolute inset-0" />
                <div className="pointer-events-none absolute left-4 top-3">
                  <div className="text-[9px] font-black tracking-[0.3em] text-white/45">SEU CARRO</div>
                  <div className="font-display text-lg font-black italic text-white">KAZE R32</div>
                </div>
              </div>
              <div className="grid grid-cols-4 border-t border-white/8 text-center">
                {([[sp.hp, "cv"], [sp.topKmh, "km/h"], [`${sp.angleDeg}°`, "ângulo"], [sp.kg, "kg"]] as Array<[string | number, string]>).map(([v, l], i) => (
                  <div key={l} className={cn("py-2.5", i > 0 && "border-l border-white/8")}>
                    <div className="font-num font-display text-sm font-black text-white">{v}</div>
                    <div className="text-[9px] font-bold uppercase tracking-wider text-white/40">{l}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="anim-fade-up flex flex-col gap-2.5" style={{ animationDelay: "0.12s" }}>
              <Action onClick={() => onStart("race")} primary icon={<Trophy className="h-6 w-6" />} title="CORRIDA" sub="3 rivais · 3 voltas · prêmio em créditos" />
              <Action onClick={onMultiplayer} online icon={<Gamepad2 className="h-5 w-5" />} title="MULTIPLAYER" sub="Sala grátis com código · até 8" compact />
              <div className="grid grid-cols-2 gap-2.5">
                <Action onClick={() => onStart("free")} compact icon={<InfinityIcon className="h-5 w-5" />} title="MODO LIVRE" sub="Treino sem limite" />
                <Action onClick={onGarage} compact icon={<Wrench className="h-5 w-5" />} title="GARAGEM" sub="Peças e pintura" />
              </div>
            </div>
            <div className="hidden text-center text-[11px] font-semibold text-white/35 lg:block">
              <span className="key-cap mx-1 !h-6 text-[10px]">ENTER</span> corrida rápida
            </div>
          </aside>
        </main>
      </div>

      {help && (
        <div className="anim-fade-in absolute inset-0 z-30 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setHelp(false)}>
          <div className="anim-pop w-full max-w-sm rounded-2xl bg-[#0b1022] p-6 ring-1 ring-white/15" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <div className="font-display text-sm font-black tracking-[0.25em] text-white">CONTROLES</div>
              <button type="button" onClick={() => setHelp(false)} aria-label="Fechar" className="text-white/60 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2.5 text-sm font-semibold text-white/75">
              {([
                ["W / ↑", "Acelerar"],
                ["S / ↓", "Frear / ré"],
                ["A D / ← →", "Virar"],
                ["ESPAÇO", "Freio de mão — inicia o drift"],
                ["C", "Câmera 1ª / 3ª pessoa"],
                ["E / Q", "Trocar marcha (manual)"],
                ["L", "Faróis"],
                ["H", "Pisca-alerta"],
                ["R", "Voltar para a pista"],
                ["P / ESC", "Pausar"],
              ] as Array<[string, string]>).map(([k, d]) => (
                <div key={k} className="flex items-center justify-between gap-3">
                  <span className="key-cap px-2.5">{k}</span>
                  <span className="text-right">{d}</span>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs font-semibold leading-relaxed text-white/45">
              Dica: na entrada da curva, vire e toque no espaço. Depois dose o acelerador — o carro contra-esterça sozinho.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="flex h-9 w-9 items-center justify-center rounded-full bg-black/45 text-white/80 ring-1 ring-white/15 backdrop-blur transition hover:bg-white/15">
      {children}
    </button>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: string }) {
  return (
    <div className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/8">
      <div className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.2em] text-white/45">{icon}{label}</div>
      <div className="font-num mt-0.5 font-display text-sm font-black text-white">{value}</div>
    </div>
  );
}

function Action({ onClick, icon, title, sub, primary, online, compact }: { onClick: () => void; icon: ReactNode; title: string; sub: string; primary?: boolean; online?: boolean; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex items-center overflow-hidden rounded-2xl text-left transition active:scale-[0.98]",
        compact ? "gap-3 px-4 py-3.5" : "gap-4 px-5 py-4",
        primary
          ? "btn-shine bg-gradient-to-r from-rose-500 to-orange-500 text-white shadow-[0_14px_40px_-12px_rgba(244,63,94,0.8)] hover:brightness-110"
          : online
            ? "bg-gradient-to-r from-emerald-500/15 to-cyan-500/10 text-white ring-1 ring-emerald-400/40 backdrop-blur-xl hover:ring-emerald-300/70 hover:from-emerald-500/25"
            : "bg-[#070a14]/70 text-white ring-1 ring-white/12 backdrop-blur-xl hover:bg-white/10 hover:ring-white/25",
      )}
    >
      <span className={cn("relative flex shrink-0 items-center justify-center rounded-xl", compact ? "h-9 w-9" : "h-11 w-11", primary ? "bg-white/20" : online ? "bg-emerald-400/20 text-emerald-300" : "bg-white/10 text-sky-300")}>{icon}</span>
      <span className="relative min-w-0 flex-1">
        <span className={cn("block font-display font-black tracking-[0.12em]", compact ? "text-[13px]" : "text-base")}>{title}</span>
        <span className={cn("block truncate text-xs font-semibold", primary ? "text-white/85" : online ? "text-emerald-100/70" : "text-white/50")}>{sub}</span>
      </span>
      {!compact && <ChevronRight className="relative h-5 w-5 shrink-0 opacity-70 transition group-hover:translate-x-0.5" />}
      {online && compact && <span className="relative h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-400" />}
    </button>
  );
}
