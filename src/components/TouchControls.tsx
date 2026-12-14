import { ChevronLeft, ChevronRight, ChevronsUp } from "lucide-react";
import type { InputState } from "../game/types";

type ControlKey = keyof InputState;

interface TouchControlsProps {
  onControl: (key: ControlKey, value: boolean) => void;
}

/** On-screen steering + pedals, rendered only for coarse-pointer devices. */
export function TouchControls({ onControl }: TouchControlsProps) {
  const bind = (key: ControlKey) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* noop */
      }
      onControl(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      onControl(key, false);
    },
    onPointerCancel: () => onControl(key, false),
    onLostPointerCapture: () => onControl(key, false),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <div className="touch-only pointer-events-none absolute inset-x-0 bottom-0 z-20">
      {/* Steering — bottom left */}
      <div className="pointer-events-auto absolute bottom-[max(1.1rem,env(safe-area-inset-bottom))] left-3 flex gap-2.5 min-[380px]:left-4 min-[380px]:gap-3">
        <button
          type="button"
          aria-label="Virar à esquerda"
          className="flex h-14 w-14 touch-none items-center justify-center rounded-2xl border border-white/20 bg-[#0a0e1e]/60 text-white shadow-xl backdrop-blur-md transition-colors active:border-cyan-300/60 active:bg-cyan-400/30 min-[380px]:h-[4.25rem] min-[380px]:w-[4.25rem]"
          {...bind("left")}
        >
          <ChevronLeft className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9" />
        </button>
        <button
          type="button"
          aria-label="Virar à direita"
          className="flex h-14 w-14 touch-none items-center justify-center rounded-2xl border border-white/20 bg-[#0a0e1e]/60 text-white shadow-xl backdrop-blur-md transition-colors active:border-cyan-300/60 active:bg-cyan-400/30 min-[380px]:h-[4.25rem] min-[380px]:w-[4.25rem]"
          {...bind("right")}
        >
          <ChevronRight className="h-8 w-8 min-[380px]:h-9 min-[380px]:w-9" />
        </button>
      </div>

      {/* Pedals — bottom right: handbrake pill on top, brake + gas below */}
      <div className="pointer-events-auto absolute bottom-[max(1.1rem,env(safe-area-inset-bottom))] right-3 flex w-40 flex-col items-stretch gap-2 min-[380px]:right-4 min-[380px]:w-[10.75rem] min-[380px]:gap-2.5">
        <button
          type="button"
          aria-label="Freio de mão para drift"
          className="flex h-11 w-full touch-none items-center justify-center rounded-2xl border border-cyan-200/40 bg-cyan-500/85 font-display text-[13px] font-black tracking-[0.22em] text-[#04222b] shadow-[0_10px_30px_-6px_rgba(34,211,238,0.7)] transition-transform active:scale-95 active:bg-cyan-400 min-[380px]:h-12 min-[380px]:text-sm"
          {...bind("handbrake")}
        >
          DRIFT
        </button>
        <div className="flex items-end justify-end gap-2 min-[380px]:gap-2.5">
          <button
            type="button"
            aria-label="Frear e dar ré"
            className="flex h-15 w-15 touch-none flex-col items-center justify-center rounded-full border border-rose-200/40 bg-rose-500/85 font-display text-[11px] font-black tracking-widest text-white shadow-[0_10px_30px_-6px_rgba(244,63,94,0.7)] transition-transform active:scale-95 active:bg-rose-400 min-[380px]:h-16 min-[380px]:w-16"
            {...bind("brake")}
          >
            FREIO
          </button>
          <button
            type="button"
            aria-label="Acelerar"
            className="flex h-[4.5rem] w-[4.5rem] touch-none flex-col items-center justify-center rounded-full border border-emerald-200/50 bg-emerald-500/90 text-white shadow-[0_12px_36px_-6px_rgba(16,185,129,0.8)] transition-transform active:scale-95 active:bg-emerald-400 min-[380px]:h-20 min-[380px]:w-20"
            {...bind("throttle")}
          >
            <ChevronsUp className="h-7 w-7 min-[380px]:h-8 min-[380px]:w-8" strokeWidth={3} />
            <span className="font-display text-[10px] font-black tracking-[0.2em]">GÁS</span>
          </button>
        </div>
      </div>
    </div>
  );
}
