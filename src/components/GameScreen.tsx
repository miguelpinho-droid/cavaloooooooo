import { useEffect, useRef, type RefObject } from "react";
import { AudioManager } from "../game/audio";
import { DriftEngine3D, type NetOpts } from "../game/engine3d";
import type { NetClient } from "../game/net";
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
  /** Multiplayer: NetClient conectado (null fora do online). */
  net?: NetClient | null;
  /** t0 epoch ms da contagem sincronizada (online). */
  netStartAt?: number | null;
}

/** Owns the WebGL container and the imperative 3D engine lifecycle. */
export function GameScreen({
  track, build, mode, settings, audio, paused, muted, engineRef, minimapRef,
  onHud, onFinish, onError, net = null, netStartAt = null,
}: GameScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const cbRef = useRef({ onHud, onFinish, net, netStartAt });
  cbRef.current = { onHud, onFinish, net, netStartAt };

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const activeNet = cbRef.current.net;
    let engine: DriftEngine3D | null = null;
    try {
      let netOpts: NetOpts | null = null;
      if (activeNet && mode === "online") {
        netOpts = {
          selfId: activeNet.id,
          roster: [activeNet.id, ...activeNet.peerList.map((p) => p.id)],
          peers: activeNet.peerList,
          startAt: cbRef.current.netStartAt ?? undefined,
        };
      }
      engine = new DriftEngine3D(host, minimapRef.current, track, build, audio, {
        onHud: (h) => cbRef.current.onHud(h),
        onFinish: (r) => cbRef.current.onFinish(r),
        onNetState: (s) => cbRef.current.net?.sendState(s),
      }, mode, settings, netOpts);
      engineRef.current = engine;
      engine.setMuted(muted);

      // Liga os eventos de rede ao motor (estados entram, roster sincroniza).
      if (activeNet && mode === "online") {
        engine.syncPeers(activeNet.peerList);
        activeNet.race = {
          onState: (s) => engine?.applyPeerState(s),
          onPeers: (peers) => engine?.syncPeers(peers),
          onPeerLeft: (id) => engine?.removePeer(id),
        };
      }

      engine.start();
    } catch (err) {
      console.error(err);
      onError("Seu navegador não conseguiu iniciar o WebGL (3D). Tente atualizar a página ou usar outro navegador.");
    }
    return () => {
      if (activeNet) activeNet.race = null;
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
