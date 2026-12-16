import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Settings,
  Crown,
  Flag,
  Home,
  Pause,
  Play,
  RotateCcw,
  Smartphone,
  Timer,
  Trophy,
  Wrench,
  Zap,
} from "lucide-react";
import { formatTime, getTrack } from "../game/tracks";
import type { RaceResults, Rank } from "../game/types";
import { cn } from "../utils/cn";

/* --------------------------------- pause ---------------------------------- */

interface PauseOverlayProps {
  onResume: () => void;
  onRestart: () => void;
  onMenu: () => void;
  onEndSession?: () => void;
  onSettings?: () => void;
}

export function PauseOverlay({ onResume, onRestart, onMenu, onEndSession, onSettings }: PauseOverlayProps) {
  return (
    <div className="anim-fade-in absolute inset-0 z-30 flex items-center justify-center bg-[#04060f]/72 p-4 backdrop-blur-sm">
      <div className="anim-pop w-full max-w-md rounded-[2rem] border border-white/12 bg-gradient-to-b from-[#121a36]/96 to-[#0a0e1e]/96 p-7 text-center shadow-2xl">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-orange-400/15 text-orange-300 shadow-[0_0_36px_rgba(249,115,22,0.25)]">
          <Pause className="h-8 w-8" />
        </div>
        <h2 className="font-display text-3xl font-black tracking-wide text-white">JOGO PAUSADO</h2>
        <p className="mt-1.5 text-sm font-semibold text-white/55">
          Respire fundo... o asfalto continua esperando.
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button type="button" onClick={onResume} className="btn-primary">
            <Play className="h-5 w-5 fill-current" />
            CONTINUAR
          </button>
          {onEndSession && (
            <button type="button" onClick={onEndSession} className="btn-ghost !border-emerald-400/40 !text-emerald-200">
              <Flag className="h-5 w-5" />
              ENCERRAR SESSÃO (GANHAR CRÉDITOS)
            </button>
          )}
          <button type="button" onClick={onRestart} className="btn-ghost">
            <RotateCcw className="h-5 w-5" />
            {onEndSession ? "REINICIAR SESSÃO" : "REINICIAR CORRIDA"}
          </button>
          {onSettings && (
            <button type="button" onClick={onSettings} className="btn-ghost">
              <Settings className="h-5 w-5" />
              CONFIGURAÇÕES
            </button>
          )}
          <button type="button" onClick={onMenu} className="btn-ghost">
            <Home className="h-5 w-5" />
            VOLTAR AO MENU
          </button>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-2 text-[11px] font-bold text-white/60">
          <div className="rounded-xl border border-white/8 bg-white/[0.04] px-2 py-2.5">
            <span className="mb-1.5 flex justify-center gap-1">
              <span className="key-cap !h-7 !min-w-7 text-[10px]">W</span>
              <span className="key-cap !h-7 !min-w-7 text-[10px]">A</span>
              <span className="key-cap !h-7 !min-w-7 text-[10px]">S</span>
              <span className="key-cap !h-7 !min-w-7 text-[10px]">D</span>
            </span>
            Dirigir
          </div>
          <div className="rounded-xl border border-white/8 bg-white/[0.04] px-2 py-2.5">
            <span className="key-cap mb-1.5 !h-7 px-3 text-[10px]">ESPAÇO</span>
            <br />
            Iniciar drift · <b>R</b> reset<br /><b>L</b> faróis · <b>H</b> pisca
          </div>
          <div className="rounded-xl border border-white/8 bg-white/[0.04] px-2 py-2.5">
            <span className="key-cap mb-1.5 !h-7 !min-w-7 text-[10px]">P</span>
            <br />
            Pausar
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------- results --------------------------------- */

const RANK_META: Record<Rank, { text: string; ring: string; glow: string; label: string }> = {
  S: {
    text: "text-amber-300",
    ring: "border-amber-300/60",
    glow: "drop-shadow-[0_0_38px_rgba(251,191,36,0.7)]",
    label: "LENDÁRIO DO DRIFT!",
  },
  A: {
    text: "text-fuchsia-400",
    ring: "border-fuchsia-400/60",
    glow: "drop-shadow-[0_0_32px_rgba(232,121,249,0.6)]",
    label: "DRIFT INSANO!",
  },
  B: {
    text: "text-orange-300",
    ring: "border-orange-300/50",
    glow: "drop-shadow-[0_0_28px_rgba(34,211,238,0.55)]",
    label: "MUITO BOM!",
  },
  C: {
    text: "text-emerald-300",
    ring: "border-emerald-300/50",
    glow: "drop-shadow-[0_0_22px_rgba(110,231,183,0.4)]",
    label: "MANDOU BEM!",
  },
  D: {
    text: "text-slate-300",
    ring: "border-slate-400/40",
    glow: "",
    label: "CAPRICHE NOS DRIFTS!",
  },
};

interface ResultsOverlayProps {
  results: RaceResults;
  isNewBest: boolean;
  earned: { prize: number; style: number };
  onRestart: () => void;
  onMenu: () => void;
  onGarage: () => void;
}

export function ResultsOverlay({ results, isNewBest, earned, onRestart, onMenu, onGarage }: ResultsOverlayProps) {
  const track = getTrack(results.trackId);
  const meta = RANK_META[results.rank];

  const confetti = useMemo(() => {
    if (results.rank !== "S" && results.rank !== "A") return [];
    const colors = ["#22d3ee", "#f472b6", "#fbbf24", "#a3e635", "#a855f7"];
    return Array.from({ length: 42 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 2.6,
      duration: 2.7 + Math.random() * 2.6,
      color: colors[i % colors.length],
      size: 7 + Math.random() * 8,
      round: Math.random() > 0.6,
    }));
  }, [results.rank]);

  return (
    <div className="anim-fade-in nice-scroll absolute inset-0 z-30 overflow-y-auto bg-[#04060f]/80 backdrop-blur-md">
      {confetti.map((c, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            left: `${c.left}%`,
            width: c.size,
            height: c.round ? c.size : c.size * 0.48,
            background: c.color,
            borderRadius: c.round ? "50%" : "2px",
            animationDelay: `${c.delay}s`,
            animationDuration: `${c.duration}s`,
          }}
        />
      ))}

      <div className="flex min-h-full items-center justify-center p-4 py-8">
        <div className="anim-pop relative w-full max-w-lg rounded-[2rem] border border-white/12 bg-gradient-to-b from-[#151d3d]/97 to-[#0a0e1e]/97 p-6 text-center shadow-2xl md:p-9">
          {isNewBest && (
            <div className="anim-float absolute -top-4 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-gradient-to-r from-amber-300 to-orange-500 px-4 py-1.5 font-display text-[11px] font-black tracking-[0.2em] text-[#2a1500] shadow-[0_10px_30px_rgba(251,191,36,0.5)]">
              <Crown className="h-4 w-4" />
              NOVO RECORDE!
            </div>
          )}

          <div className="text-[11px] font-black tracking-[0.42em] text-white/50">
            {track.name.toUpperCase()} · {results.mode === "free" ? "SESSÃO LIVRE" : "RESULTADO"}
          </div>

          <div className="mt-3 text-[10px] font-black tracking-[0.35em] text-white/45">RANK DE ESTILO</div>
          <div
            className={cn(
              "anim-rank mx-auto mt-2 flex h-28 w-28 items-center justify-center rounded-[1.9rem] border-4 bg-white/[0.05] font-display text-8xl font-black md:h-32 md:w-32 md:text-9xl",
              meta.text,
              meta.ring,
              meta.glow,
            )}
          >
            {results.rank}
          </div>
          <div className={cn("mt-2.5 font-display text-base font-black tracking-[0.32em] md:text-lg", meta.text)}>
            {meta.label}
          </div>

          {results.mode !== "free" && <div className="mt-4 rounded-2xl border border-white/10 bg-black/25 p-3 text-left">
            <div className="mb-2 flex items-end justify-between">
              <span className="text-[10px] font-black tracking-[0.3em] text-white/50">CHEGADA</span>
              <span className={cn("font-display text-2xl font-black italic", results.position === 1 ? "text-amber-300" : "text-white")}>
                {results.position}º<span className="text-base text-white/40">/{results.racers}</span>
              </span>
            </div>
            {results.standings.map((s, i) => (
              <div
                key={s.name}
                className={cn("anim-fade-up flex items-center gap-2 rounded-lg px-2 py-1 text-sm font-bold", s.isPlayer ? "bg-orange-500/25 text-white" : "text-white/70")}
                style={{ animationDelay: `${i * 0.07}s` }}
              >
                <span className="w-5 font-display text-xs text-white/50">{i + 1}º</span>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />
                {s.name}
              </div>
            ))}
          </div>}

          <div className="anim-fade-up mt-3 rounded-2xl border border-amber-300/30 bg-gradient-to-r from-amber-400/15 to-transparent p-3 text-left" style={{ animationDelay: "0.25s" }}>
            {results.mode !== "free" && <div className="flex justify-between text-sm font-bold text-white/70"><span>Prêmio da posição</span><span className="font-num">$ {earned.prize.toLocaleString("pt-BR")}</span></div>}
            <div className="flex justify-between text-sm font-bold text-white/70"><span>Bônus de estilo (drift)</span><span className="font-num">$ {earned.style.toLocaleString("pt-BR")}</span></div>
            <div className="mt-1 flex justify-between border-t border-white/10 pt-1 font-display text-lg font-black text-amber-300"><span>CRÉDITOS</span><span className="font-num">+$ {(earned.prize + earned.style).toLocaleString("pt-BR")}</span></div>
          </div>

          <div className="anim-fade-up mt-5 grid grid-cols-2 gap-2.5 md:gap-3" style={{ animationDelay: "0.35s" }}>
            <Stat
              icon={<Zap className="h-4 w-4 text-orange-300" />}
              label="ESTILO"
              value={results.score.toLocaleString("pt-BR")}
              valueClass="text-orange-300"
            />
            <Stat
              icon={<Trophy className="h-4 w-4 text-amber-300" />}
              label="MAIOR DRIFT"
              value={`+${results.bestChain.toLocaleString("pt-BR")}`}
              valueClass="text-amber-300"
            />
            <Stat
              icon={<Timer className="h-4 w-4 text-fuchsia-300" />}
              label="MELHOR VOLTA"
              value={formatTime(results.bestLap)}
              valueClass="text-fuchsia-300"
            />
            <Stat
              icon={<Flag className="h-4 w-4 text-emerald-300" />}
              label="TEMPO TOTAL"
              value={formatTime(results.totalTime)}
              valueClass="text-emerald-300"
            />
          </div>

          <div className="mt-3 space-y-1.5 rounded-2xl border border-white/8 bg-black/25 p-3">
            {results.laps.map((l) => (
              <div key={l.lap} className="flex items-center justify-between text-sm font-semibold">
                <span className="flex items-center gap-2 text-white/65">
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-white/10 font-display text-[10px] font-black text-white/85">
                    {l.lap}
                  </span>
                  Volta {l.lap}
                </span>
                <span className="font-num font-bold text-white/90">{formatTime(l.time)}</span>
              </div>
            ))}
          </div>

          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={onRestart} className="btn-primary flex-1">
              <RotateCcw className="h-5 w-5" />
              JOGAR DE NOVO
            </button>
            <button type="button" onClick={onGarage} className="btn-ghost flex-1">
              <Wrench className="h-5 w-5" />
              GARAGEM
            </button>
            <button type="button" onClick={onMenu} className="btn-ghost flex-1">
              <Home className="h-5 w-5" />
              MENU
            </button>
          </div>
          <div className="mt-3 text-[12px] font-semibold text-white/40">
            Pressione <span className="key-cap mx-1 !h-6 !min-w-6 text-[10px]">ENTER</span> para correr de novo
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  valueClass,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/8 bg-white/[0.04] px-3 py-3 text-left">
      <div className="flex items-center gap-1.5 text-[10px] font-black tracking-[0.24em] text-white/50">
        {icon}
        {label}
      </div>
      <div className={cn("font-num mt-1 truncate font-display text-xl font-black md:text-2xl", valueClass)}>
        {value}
      </div>
    </div>
  );
}

/* ------------------------------ rotate hint ------------------------------ */

export function RotateHint() {
  const [show, setShow] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setShow(false), 5600);
    return () => window.clearTimeout(t);
  }, []);
  if (!show) return null;
  return (
    <div className="rotate-hint pointer-events-none absolute inset-x-0 bottom-[11.5rem] z-20 justify-center px-6">
      <div className="anim-fade-in flex items-center gap-2.5 rounded-full border border-white/15 bg-[#0a0e1e]/88 px-5 py-2.5 text-center text-sm font-bold text-white/85 shadow-xl backdrop-blur-md">
        <Smartphone className="h-5 w-5 shrink-0 text-orange-300" />
        Gire o celular para a melhor visão da pista
      </div>
    </div>
  );
}
