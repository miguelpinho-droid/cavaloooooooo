import type { ReactNode } from "react";
import { CloudFog, CloudRain, Gauge, Monitor, Settings as SettingsIcon, SteeringWheel, Sun, Video, X } from "lucide-react";
import type { Settings } from "../game/types";
import { cn } from "../utils/cn";

interface SettingsModalProps {
  settings: Settings;
  onChange: (s: Settings) => void;
  onClose: () => void;
  inRace?: boolean;
}

type Opt<K extends keyof Settings> = Array<[Settings[K], string]>;

export function SettingsModal({ settings, onChange, onClose, inRace }: SettingsModalProps) {
  const row = <K extends keyof Settings>(key: K, icon: ReactNode, label: string, opts: Opt<K>, hint?: string) => (
    <div className="py-3">
      <div className="mb-2 flex items-center gap-2 text-[13px] font-bold text-white/85">
        <span className="text-orange-300">{icon}</span>
        {label}
        {hint && <span className="ml-auto text-[11px] font-semibold text-white/40">{hint}</span>}
      </div>
      <div className="grid gap-1.5 rounded-xl bg-black/30 p-1" style={{ gridTemplateColumns: `repeat(${opts.length}, minmax(0, 1fr))` }}>
        {opts.map(([v, l]) => (
          <button
            key={String(v)}
            type="button"
            onClick={() => onChange({ ...settings, [key]: v })}
            className={cn(
              "rounded-lg px-2 py-2 text-xs font-black tracking-wide transition",
              settings[key] === v ? "bg-orange-500 text-[#21130e] shadow" : "text-white/60 hover:bg-white/10 hover:text-white",
            )}
          >
            {l}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="anim-fade-in absolute inset-0 z-40 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="anim-pop nice-scroll max-h-full w-full max-w-md overflow-y-auto rounded-2xl bg-[#0b1022] p-5 ring-1 ring-white/15 md:p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-display text-sm font-black tracking-[0.25em] text-white">
            <SettingsIcon className="h-4 w-4 text-orange-300" /> CONFIGURAÇÕES
          </div>
          <button type="button" onClick={onClose} aria-label="Fechar" className="text-white/60 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        {inRace && <p className="mt-2 rounded-lg bg-amber-400/10 px-3 py-2 text-[11.5px] font-semibold text-amber-200/90">Horário, clima, neblina e qualidade valem a partir da próxima corrida.</p>}
        <div className="mt-1 divide-y divide-white/8">
          <div className="pb-1 pt-3 text-[10px] font-black tracking-[0.3em] text-white/40">AMBIENTE</div>
          {row("time", <Sun className="h-4 w-4" />, "Horário", [["auto", "Da pista"], ["day", "Dia"], ["night", "Noite"]])}
          {row("weather", <CloudRain className="h-4 w-4" />, "Clima", [["clear", "Limpo"], ["rain", "Chuva"]], "chuva reduz a aderência")}
          {row("fog", <CloudFog className="h-4 w-4" />, "Neblina", [["off", "Sem"], ["light", "Leve"], ["dense", "Densa"]])}
          <div className="pb-1 pt-4 text-[10px] font-black tracking-[0.3em] text-white/40">DIREÇÃO</div>
          {row("camera", <Video className="h-4 w-4" />, "Câmera", [["chase", "3ª pessoa"], ["cockpit", "1ª pessoa"]], "tecla C")}
          {row("gearbox", <Gauge className="h-4 w-4" />, "Câmbio", [["auto", "Automático"], ["manual", "Manual"]], "manual: E / Q")}
          {row("steering", <SteeringWheel className="h-4 w-4" />, "Sensibilidade da direção", [["soft", "Suave"], ["normal", "Normal"], ["fast", "Rápida"]])}
          {row("countersteer", <SteeringWheel className="h-4 w-4" />, "Assistência de contravolante", [["assist", "Assistido"], ["off", "Manual"]])}
          {row("tractionControl", <Gauge className="h-4 w-4" />, "Controle de tração", [["off", "Desligado"], ["sport", "Sport"], ["street", "Rua"]])}
          <div className="pb-1 pt-4 text-[10px] font-black tracking-[0.3em] text-white/40">VÍDEO</div>
          {row("quality", <Monitor className="h-4 w-4" />, "Qualidade gráfica", [["low", "Desempenho"], ["high", "Alta"]])}
        </div>
        <button type="button" onClick={onClose} className="btn-primary mt-4 w-full">PRONTO</button>
      </div>
    </div>
  );
}
