import type { RefObject } from "react";
import { ChevronDown, ChevronUp, Eye, Lightbulb, Pause, RotateCcw, Settings as SettingsIcon, TriangleAlert, Video, Volume2, VolumeX } from "lucide-react";
import { formatTime } from "../game/tracks";
import type { HudState } from "../game/types";
import { cn } from "../utils/cn";

interface HUDProps {
  hud: HudState;
  muted: boolean;
  isTouch: boolean;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  onPause: () => void;
  onToggleMute: () => void;
  onReset: () => void;
  onLights: () => void;
  onHazard: () => void;
  onCamera: () => void;
  onShift: (dir: 1 | -1) => void;
  onSettings: () => void;
}

const panel = "rounded-xl border border-white/10 bg-[#100c0a]/62 shadow-[0_8px_30px_rgba(0,0,0,0.35)] backdrop-blur-[3px]";

function Tacho({ rpm, gear, speed }: { rpm: number; gear: string; speed: number }) {
  const start = -225;
  const sweep = 270;
  const cx = 90;
  const cy = 90;
  const ticks = Array.from({ length: 10 }, (_, i) => i);
  const toXY = (deg: number, r: number) => {
    const a = (deg * Math.PI) / 180;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
  };
  const arc = (from: number, to: number, r: number) => {
    const [x1, y1] = toXY(from, r);
    const [x2, y2] = toXY(to, r);
    return `M ${x1} ${y1} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x2} ${y2}`;
  };
  const needle = start + Math.min(1, Math.max(0, rpm)) * sweep;
  const [nx, ny] = toXY(needle, 62);
  return (
    <svg viewBox="0 0 180 180" className="h-full w-full drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]">
      <defs>
        <radialGradient id="tachoBg" cx="50%" cy="45%" r="60%">
          <stop offset="0%" stopColor="#24130b" />
          <stop offset="100%" stopColor="#100c0a" />
        </radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r="86" fill="url(#tachoBg)" stroke="rgba(125,211,252,0.45)" strokeWidth="2" />
      <path d={arc(start, start + sweep * 0.8, 74)} stroke="rgba(125,211,252,0.35)" strokeWidth="3" fill="none" />
      <path d={arc(start + sweep * 0.8, start + sweep, 74)} stroke="#ef4444" strokeWidth="6" fill="none" />
      <path d={arc(start, needle, 79)} stroke="#fb923c" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.9" />
      {ticks.map((t) => {
        const deg = start + (t / 9) * sweep;
        const [x1, y1] = toXY(deg, 72);
        const [x2, y2] = toXY(deg, 62);
        const [tx, ty] = toXY(deg, 51);
        return (
          <g key={t}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={t >= 8 ? "#ef4444" : "#e2e8f0"} strokeWidth="2.5" />
            <text x={tx} y={ty + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill={t >= 8 ? "#f87171" : "#cbd5e1"} fontFamily="Rajdhani, sans-serif">
              {t}
            </text>
          </g>
        );
      })}
      <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#f8fafc" strokeWidth="3.5" strokeLinecap="round" />
      <circle cx={cx} cy={cy} r="7" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
      <text x="128" y="138" textAnchor="middle" fontSize="38" fontWeight="900" fontStyle="italic" fill="#fb923c" fontFamily="Orbitron, sans-serif">
        {gear}
      </text>
      <text x="76" y="150" textAnchor="middle" fontSize="22" fontWeight="800" fill="#e0f2fe" fontFamily="Orbitron, sans-serif">
        {speed}
      </text>
      <text x="76" y="164" textAnchor="middle" fontSize="9" fontWeight="700" fill="#fdba74" letterSpacing="2" fontFamily="Rajdhani, sans-serif">
        KM/H
      </text>
      <text x={cx} y="122" textAnchor="middle" fontSize="7" fill="#64748b" letterSpacing="1.5" fontFamily="Rajdhani, sans-serif">
        RPM x1000
      </text>
    </svg>
  );
}

export function HUD({ hud, muted, isTouch, minimapRef, onPause, onToggleMute, onReset, onLights, onHazard, onCamera, onShift, onSettings }: HUDProps) {
  const cockpit = hud.camera === "cockpit";
  const free = hud.mode === "free";
  const ordinal = `${hud.position}º`;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* Speed lines — riscos radiais que intensificam com a velocidade */}
      {hud.speedKmh > 115 && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ opacity: Math.min(0.75, (hud.speedKmh - 115) / 90) }}
          aria-hidden
        >
          <div className="speed-lines absolute inset-[-50%]" />
        </div>
      )}

      {/* Laps panel (top-left) */}
      <div className={cn(panel, "absolute left-3 top-3 w-[min(46vw,230px)] px-3 py-2 md:left-5 md:top-5 md:px-4 md:py-3 [@media(max-height:520px)]:w-[190px] [@media(max-height:520px)]:py-1.5")}>
        <div className="flex items-end gap-1.5">
          <span key={hud.lap} className="anim-pop font-num font-display text-4xl font-black italic leading-none text-white md:text-5xl">{hud.lap}</span>
          {!free && <span className="font-display text-xl font-black italic text-orange-300 md:text-2xl">/{hud.totalLaps}</span>}
          <span className="mb-1 ml-1 font-display text-xs font-bold italic tracking-wider text-orange-200 md:text-sm">{free ? "Volta · Livre" : "Voltas"}</span>
        </div>
        <div className="mt-1.5 space-y-0.5 text-[13px] font-bold md:text-sm">
          <div className="flex justify-between gap-3">
            <span className="text-orange-200/80">Atual:</span>
            <span className="font-num text-white">{formatTime(hud.lapTime)}</span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-orange-200/80">Melhor:</span>
            <span className="font-num text-white/85">{formatTime(hud.bestLap)}</span>
          </div>
        </div>
      </div>

      {free ? (
        <div className={cn(panel, "absolute right-3 top-3 w-[min(44vw,230px)] px-3 py-2 text-right md:right-5 md:top-5 md:px-4 md:py-3 [@media(max-height:520px)]:w-[170px] [@media(max-height:520px)]:py-1.5")}>
          <div className="font-display text-sm font-black italic tracking-[0.2em] text-emerald-300 md:text-base">MODO LIVRE</div>
          <div className="mt-1 text-[11px] font-bold italic tracking-wide text-orange-200/85 md:text-xs">Pontos de Estilo</div>
          <div className="font-num font-display text-2xl font-black text-white md:text-3xl">{hud.score.toLocaleString("pt-BR")}</div>
          <div className="mt-1 flex justify-between gap-2 border-t border-white/10 pt-1 text-[12px] font-bold">
            <span className="text-orange-200/75">Melhor combo</span>
            <span className="font-num text-amber-300">{hud.bestChain.toLocaleString("pt-BR")}</span>
          </div>
          <div className="flex justify-between gap-2 text-[12px] font-bold">
            <span className="text-orange-200/75">Sessão</span>
            <span className="font-num text-white/85">{formatTime(hud.sessionTime)}</span>
          </div>
        </div>
      ) : (
      <div className={cn(panel, "absolute right-3 top-3 w-[min(44vw,230px)] px-3 py-2 md:right-5 md:top-5 md:px-4 md:py-3 [@media(max-height:520px)]:w-[170px] [@media(max-height:520px)]:py-1.5")}>
        <div className="flex items-end justify-end gap-1">
          <span key={hud.position} className="anim-pop font-display text-4xl font-black italic leading-none text-white md:text-5xl">{ordinal}</span>
          <span className="font-display text-lg font-black italic text-orange-300 md:text-xl">/{hud.racers}</span>
        </div>
        <div className="mt-1.5 hidden space-y-0.5 sm:block [@media(max-height:520px)]:!hidden">
          {hud.standings.map((s, i) => (
            <div
              key={s.name}
              className={cn(
                "flex items-center justify-between gap-2 rounded px-1.5 py-0.5 text-[12px] font-bold md:text-[13px]",
                s.isPlayer ? "bg-orange-500/35 text-white" : "text-white/80",
              )}
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="w-3 text-white/55">{i + 1}:</span>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: s.color }} />
                <span className="truncate">{s.name}</span>
              </span>
              <span className="font-num text-white/70">{s.gap == null ? "" : `+ ${s.gap.toFixed(2)}`}</span>
            </div>
          ))}
        </div>
        <div className="mt-1.5 border-t border-white/10 pt-1.5 text-right">
          <div className="text-[11px] font-bold italic tracking-wide text-orange-200/85 md:text-xs">Pontos de Estilo</div>
          <div className="font-num font-display text-xl font-black text-white md:text-2xl">{hud.score.toLocaleString("pt-BR")}</div>
        </div>
      </div>

      )}

      {/* System buttons (top-center) */}
      <div className="pointer-events-auto absolute left-1/2 top-3 flex -translate-x-1/2 gap-1.5 max-sm:top-[7.4rem] md:top-5 md:gap-2">
        <button type="button" onClick={onToggleMute} aria-label={muted ? "Ativar som" : "Silenciar"} className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#100c0a]/60 text-white/85 transition hover:bg-white/15 active:scale-95">
          {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={onLights}
          aria-label="Faróis (L)"
          title="Faróis (L)"
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg border transition active:scale-95",
            hud.lights ? "border-amber-200/60 bg-amber-200/20 text-amber-100 shadow-[0_0_18px_rgba(253,230,138,0.45)]" : "border-white/15 bg-[#100c0a]/60 text-white/60 hover:bg-white/15",
          )}
        >
          <Lightbulb className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={onHazard}
          aria-label="Pisca-alerta (H)"
          title="Pisca-alerta (H)"
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-lg border transition active:scale-95",
            hud.hazard ? "anim-glow border-orange-400/70 bg-orange-500/30 text-orange-200 shadow-[0_0_18px_rgba(251,146,60,0.6)]" : "border-white/15 bg-[#100c0a]/60 text-white/60 hover:bg-white/15",
          )}
        >
          <TriangleAlert className="h-5 w-5" />
        </button>
        <button type="button" onClick={onCamera} aria-label="Câmera (C)" title="Câmera (C)" className={cn("flex h-10 w-10 items-center justify-center rounded-lg border transition active:scale-95", cockpit ? "border-orange-300/60 bg-orange-400/20 text-orange-100" : "border-white/15 bg-[#100c0a]/60 text-white/70 hover:bg-white/15")}>
          {cockpit ? <Eye className="h-5 w-5" /> : <Video className="h-5 w-5" />}
        </button>
        <button type="button" onClick={onSettings} aria-label="Configurações" title="Configurações" className="hidden h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#100c0a]/60 text-white/70 transition hover:bg-white/15 active:scale-95 sm:flex">
          <SettingsIcon className="h-5 w-5" />
        </button>
        <button type="button" onClick={onReset} aria-label="Resetar carro (R)" title="Resetar carro (R)" className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#100c0a]/60 text-white/85 transition hover:bg-white/15 active:scale-95">
          <RotateCcw className="h-5 w-5" />
        </button>
        <button type="button" onClick={onPause} aria-label="Pausar jogo" className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/15 bg-[#100c0a]/60 text-white/85 transition hover:bg-white/15 active:scale-95">
          <Pause className="h-5 w-5" />
        </button>
      </div>

      {/* Drift chain */}
      {hud.drifting && hud.chainScore > 0 && (
        <div className="absolute left-1/2 top-[22%] -translate-x-1/2 md:top-[17%]">
          <div className="anim-pop min-w-[210px] rounded-2xl border border-orange-300/40 bg-[#100c0a]/75 px-5 py-2 text-center shadow-[0_0_34px_rgba(56,189,248,0.3)] backdrop-blur">
            <div className="text-[10px] font-black tracking-[0.35em] text-orange-200/80">DRIFT</div>
            <div className="flex items-baseline justify-center gap-2">
              <span className="font-num font-display text-3xl font-black text-amber-300">+{hud.chainScore.toLocaleString("pt-BR")}</span>
              <span className="rounded-md bg-fuchsia-500/90 px-1.5 py-0.5 font-display text-xs font-black text-white">×{hud.chainMult.toFixed(1)}</span>
            </div>
            <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full bg-gradient-to-r from-orange-400 to-fuchsia-500" style={{ width: `${Math.round(hud.chainCharge * 100)}%` }} />
            </div>
            <div className="mt-0.5 text-[10px] font-black tracking-[0.25em] text-orange-200/80">ÂNGULO {hud.driftAngle}°</div>
            {hud.zone && (
              <div className={cn("anim-glow mt-1 rounded-md px-2 py-0.5 text-[11px] font-black tracking-[0.2em]", hud.zone === "outer" ? "bg-amber-400/25 text-amber-300" : "bg-cyan-400/25 text-cyan-200")}>
                {hud.zone === "outer" ? "NA ZONA EXTERNA ×2" : "NO CLIP ×2"}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Countdown */}
      {hud.countdown >= 0 && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            key={hud.countdown}
            className={cn(
              "anim-rank font-display text-[7rem] font-black italic leading-none drop-shadow-[0_0_40px_rgba(56,189,248,0.8)] md:text-[10rem]",
              hud.countdown === 0 ? "text-emerald-400" : "text-white",
            )}
            style={{ WebkitTextStroke: "3px rgba(5,10,24,0.9)" }}
          >
            {hud.countdown === 0 ? "GO!" : hud.countdown}
          </div>
        </div>
      )}

      {/* Toast messages */}
      {hud.toast && (
        <div key={hud.toast.id} className="toast-anim absolute left-1/2 top-[34%] -translate-x-1/2 whitespace-nowrap">
          <div className="font-display text-xl font-black italic sm:text-2xl md:text-3xl" style={{ color: hud.toast.color, WebkitTextStroke: "2px rgba(5,10,24,0.85)", textShadow: `0 0 28px ${hud.toast.color}` }}>
            {hud.toast.text}
          </div>
        </div>
      )}

      {/* Warnings */}
      {hud.wrongWay && (
        <div className="absolute left-1/2 top-[44%] -translate-x-1/2">
          <div className="anim-glow whitespace-nowrap rounded-2xl border-2 border-red-500/70 bg-red-950/75 px-6 py-2 font-display text-2xl font-black tracking-[0.18em] text-red-400 md:text-4xl">NA CONTRAMÃO!</div>
        </div>
      )}
      {hud.offRoad && !hud.wrongWay && (
        <div className="absolute left-1/2 top-[44%] -translate-x-1/2">
          <div className="whitespace-nowrap rounded-full border border-amber-300/50 bg-amber-950/65 px-5 py-1 font-display text-xs font-black tracking-[0.3em] text-amber-300 md:text-sm">FORA DA PISTA</div>
        </div>
      )}

      {/* Radar minimap (bottom-left) */}
      <div className={isTouch ? "absolute bottom-[6.4rem] left-3 h-[92px] w-[92px] landscape:bottom-3 landscape:left-[11.5rem]" : "absolute bottom-4 left-4 h-[118px] w-[118px] md:bottom-6 md:left-6 md:h-[150px] md:w-[150px]"}>
        <canvas ref={minimapRef} className="h-full w-full" />
      </div>

      {/* Tachometer (bottom-right) */}
      <div className={isTouch ? "absolute bottom-[10.4rem] right-3 h-[112px] w-[112px] landscape:bottom-2 landscape:right-[12.5rem] landscape:h-[118px] landscape:w-[118px]" : "absolute bottom-3 right-3 h-[150px] w-[150px] md:bottom-5 md:right-5 md:h-[190px] md:w-[190px]"}>
        {!cockpit && <Tacho rpm={hud.rpm} gear={hud.gear} speed={hud.speedKmh} />}
        {hud.manual && (
          <div className={cn("absolute -top-7 right-2 rounded-md px-2 py-0.5 font-display text-[10px] font-black tracking-widest", hud.shifting ? "bg-amber-400 text-black" : "bg-black/60 text-white/70")}>
            MANUAL {cockpit ? hud.gear : ""}
          </div>
        )}
      </div>
      {hud.manual && isTouch && (
        <div className="pointer-events-auto absolute right-3 top-[45%] flex flex-col gap-2">
          <button type="button" onPointerDown={() => onShift(1)} aria-label="Subir marcha" className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-black/50 text-white active:bg-orange-500/40"><ChevronUp className="h-6 w-6" /></button>
          <button type="button" onPointerDown={() => onShift(-1)} aria-label="Reduzir marcha" className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/20 bg-black/50 text-white active:bg-orange-500/40"><ChevronDown className="h-6 w-6" /></button>
        </div>
      )}
    </div>
  );
}
