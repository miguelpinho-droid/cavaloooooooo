import { useEffect, useRef, type RefObject } from "react";
import { AudioManager } from "../game/audio";
import { DriftEngine3D } from "../game/engine3d";
import type { CarBuild, GameMode, HudState, RaceResults, Settings, TrackDef } from "../game/types";

interface GameScreenProps {
  track: TrackDef;
  build: CarBuild;
  mode: GameMode;
  settings: Settings;
  audio: AudioManager;
  paused: boolean;
  muted: boolean;
  engineRef: RefObject<DriftEngine3D | null>;
  minimapRef: RefObject<HTMLCanvasElement | null>;
  onHud: (hud: HudState) => void;
  onFinish: (results: RaceResults) => void;
  onError: (msg: string) => void;
}

/** Owns the WebGL container and the imperative 3D engine lifecycle. */
export function GameScreen({ track, build, mode, settings, audio, paused, muted, engineRef, minimapRef, onHud, onFinish, onError }: GameScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cbRef = useRef({ onHud, onFinish });
  cbRef.current = { onHud, onFinish };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let engine: DriftEngine3D | null = null;
    try {
      engine = new DriftEngine3D(host, minimapRef.current, track, build, audio, {
        onHud: (h) => cbRef.current.onHud(h),
        onFinish: (r) => cbRef.current.onFinish(r),
      }, mode, settings);
      engineRef.current = engine;
      engine.setMuted(muted);
      engine.start();
    } catch (err) {
      console.error(err);
      onError("Seu navegador não conseguiu iniciar o WebGL (3D). Tente atualizar a página ou usar outro navegador.");
    }
    return () => {
      engine?.destroy();
      engineRef.current = null;
    };
    // The engine is created once per mounted race.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused, engineRef]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
  }, [muted, engineRef]);

  useEffect(() => {
    engineRef.current?.setSettings(settings);
  }, [settings, engineRef]);

  return <div ref={hostRef} className="absolute inset-0 bg-black" />;
}
