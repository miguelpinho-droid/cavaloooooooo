import { useEffect, useRef, useState } from "react";
import { Garage } from "./components/Garage";
import { GameScreen } from "./components/GameScreen";
import { HUD } from "./components/HUD";
import { Menu } from "./components/Menu";
import { OnlineLobby } from "./components/OnlineLobby";
import { PauseOverlay, ResultsOverlay, RotateHint } from "./components/Overlays";
import { TouchControls } from "./components/TouchControls";
import { SettingsModal } from "./components/SettingsModal";
import { loadSettings, saveSettings } from "./game/settings";
import { AudioManager } from "./game/audio";
import { DriftEngine3D } from "./game/engine3d";
import { NetClient, type NetStatus } from "./game/net";
import { DEFAULT_BUILD, STOCK_PARTS } from "./game/parts";
import { TRACKS, getTrack, rankForScore } from "./game/tracks";
import { TOTAL_LAPS, type BestRecord, type GameMode, type HudState, type InputState, type PeerInfo, type RaceResults, type SaveData, type Settings } from "./game/types";

const SAVE_KEY = "drift-king-3d-save-v2";
const START_CREDITS = 12000;
const PRIZES = [4000, 2500, 1500, 800];

const initialHud: HudState = {
  phase: "countdown",
  countdown: 3,
  speedKmh: 0,
  rpm: 0.15,
  gear: "N",
  score: 0,
  chainScore: 0,
  chainMult: 1,
  chainCharge: 0,
  drifting: false,
  driftAngle: 0,
  lap: 1,
  totalLaps: TOTAL_LAPS,
  lapTime: 0,
  bestLap: null,
  position: 4,
  racers: 4,
  standings: [],
  wrongWay: false,
  offRoad: false,
  toast: null,
  mode: "race",
  bestChain: 0,
  sessionTime: 0,
  zone: null,
  lights: true,
  hazard: false,
  camera: "chase",
  manual: false,
  shifting: false,
};

function loadSave(): SaveData {
  const fresh: SaveData = { credits: START_CREDITS, owned: [...STOCK_PARTS], build: { ...DEFAULT_BUILD }, bests: {} };
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw) as Partial<SaveData>;
      return {
        credits: typeof s.credits === "number" ? s.credits : START_CREDITS,
        owned: Array.from(new Set([...(s.owned ?? []), ...STOCK_PARTS])),
        build: { ...DEFAULT_BUILD, ...(s.build ?? {}) },
        bests: s.bests ?? {},
      };
    }
  } catch {
    /* storage unavailable */
  }
  return fresh;
}

type Screen = "menu" | "garage" | "game" | "online";

export default function DriftGame() {
  const [screen, setScreen] = useState<Screen>("menu");
  const [trackId, setTrackId] = useState<string>(TRACKS[0].id);
  const [mode, setMode] = useState<GameMode>("race");
  const [settings, setSettingsState] = useState<Settings>(loadSettings);
  const [showSettings, setShowSettings] = useState(false);
  const updateSettings = (s: Settings) => {
    setSettingsState(s);
    saveSettings(s);
    audio.uiClick();
  };
  const [save, setSave] = useState<SaveData>(loadSave);
  const [muted, setMuted] = useState(false);
  const [paused, setPaused] = useState(false);
  const [gameKey, setGameKey] = useState(0);
  const [hud, setHud] = useState<HudState>(initialHud);
  const [results, setResults] = useState<RaceResults | null>(null);
  const [earned, setEarned] = useState({ prize: 0, style: 0 });
  const [isNewBest, setIsNewBest] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Multiplayer (NetClient vivendo fora do React para não perder a conexão entre telas).
  const netRef = useRef<NetClient | null>(null);
  if (!netRef.current) {
    netRef.current = new NetClient({});
  }
  const [netStatus, setNetStatus] = useState<NetStatus>("idle");
  const [netDetail, setNetDetail] = useState<string | undefined>(undefined);
  const [netPeers, setNetPeers] = useState<PeerInfo[]>([]);
  const [netStartAt, setNetStartAt] = useState<number | null>(null);

  useEffect(() => {
    const net = netRef.current!;
    net.ev = {
      onStatus: (s, d) => {
        setNetStatus(s);
        setNetDetail(d);
      },
      onPeers: (list) => setNetPeers(list),
      onGo: (msg) => {
        // O anfitrião larga pelo próprio onStart; aqui só convidados recebem o GO.
        if (screen !== "online") return;
        if (msg.from === netRef.current?.id) return;
        setTrackId(msg.track);
        setNetStartAt(msg.t0);
        startRaceRef.current?.("online");
      },
    };
    return () => {
      net.ev = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [screen]);

  const [audio] = useState(() => new AudioManager());
  const engineRef = useRef<DriftEngine3D | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (screen === "game" && hud.camera !== settings.camera) {
      const next = { ...settings, camera: hud.camera };
      setSettingsState(next);
      saveSettings(next);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hud.camera]);

  useEffect(() => {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    setIsTouch(coarse || "ontouchstart" in window);
  }, []);

  const persist = (s: SaveData) => {
    setSave(s);
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(s));
    } catch {
      /* storage unavailable */
    }
  };

  const startRace = (m: GameMode = mode) => {
    setMode(m);
    audio.unlock();
    audio.setMuted(muted);
    audio.uiClick();
    setError(null);
    setResults(null);
    setIsNewBest(false);
    setPaused(false);
    setHud({ ...initialHud, mode: m, position: m === "free" ? 1 : 4, racers: m === "free" ? 1 : 4 });
    setGameKey((k) => k + 1);
    setScreen("game");
  };
  // Referência estável para callbacks de rede (onGo) chamarem o startRace atual.
  const startRaceRef = useRef<((m?: GameMode) => void) | null>(null);
  startRaceRef.current = startRace;

  const toMenu = () => {
    audio.uiClick();
    setPaused(false);
    setResults(null);
    setScreen("menu");
  };

  const toGarage = () => {
    audio.unlock();
    audio.uiClick();
    setPaused(false);
    setResults(null);
    setScreen("garage");
  };

  const handleFinish = (r: RaceResults) => {
    const isRaceLike = r.mode === "race" || r.mode === "online";
    const prize = isRaceLike ? PRIZES[r.position - 1] ?? 0 : 0;
    const style = Math.round(r.score * (r.mode === "free" ? 0.35 : 0.5));
    setEarned({ prize, style });
    const old = save.bests[r.trackId];
    const newBest = !old || r.score > old.score;
    setIsNewBest(newBest);
    const score = Math.max(r.score, old?.score ?? 0);
    const bestLap = old?.bestLap == null ? r.bestLap : r.bestLap == null ? old.bestLap : Math.min(old.bestLap, r.bestLap);
    const record: BestRecord = {
      score,
      bestLap,
      rank: rankForScore(getTrack(r.trackId), score),
      bestPosition: r.mode === "race" || r.mode === "online" ? Math.min(old?.bestPosition ?? 99, r.position) : old?.bestPosition,
    };
    persist({ ...save, credits: save.credits + prize + style, bests: { ...save.bests, [r.trackId]: record } });
    setResults(r);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Enter") {
        if (screen === "menu") startRace();
        else if (screen === "game" && results) startRace();
      } else if (e.code === "Escape" || e.code === "KeyP") {
        if (screen === "game" && !results) {
          e.preventDefault();
          setPaused((p) => !p);
        }
      }
    };
    const onVis = () => {
      if (document.hidden && screen === "game" && !results) setPaused(true);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVis);
    };
  });

  const handleControl = (key: keyof InputState, value: boolean) => engineRef.current?.setControl(key, value);

  const toggleMute = () => {
    setMuted((m) => {
      audio.setMuted(!m);
      return !m;
    });
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#070912] font-body text-white">
      {screen === "menu" && (
        <Menu
          trackId={trackId}
          save={save}
          timeMode={settings.time}
          onTimeSelect={(time) => updateSettings({ ...settings, time })}
          onSelectTrack={(id) => {
            setTrackId(id);
            audio.uiClick();
          }}
          onGarage={toGarage}
          onStart={(m) => startRace(m)}
          onMultiplayer={() => {
            audio.uiClick();
            setNetStartAt(null);
            setScreen("online");
          }}
          onSettings={() => setShowSettings(true)}
        />
      )}

      {screen === "online" && netRef.current && (
        <OnlineLobby
          net={netRef.current}
          save={save}
          trackName={getTrack(trackId).name}
          status={netStatus}
          statusDetail={netDetail}
          peers={netPeers}
          onBack={() => setScreen("menu")}
          onStart={() => {
            // Anfitrião dispara o GO com lead time e larga junto (mesmo t0).
            const t0 = netRef.current?.sendGo(trackId) ?? 0;
            setNetStartAt(t0);
            startRace("online");
          }}
          onClick={() => audio.uiClick()}
        />
      )}

      {screen === "garage" && (
        <Garage
          save={save}
          onSave={persist}
          onBack={toMenu}
          onRace={() => startRace()}
          onClick={() => audio.uiClick()}
          onBuy={() => {
            audio.beep(880, 0.08, "square", 0.12);
            setTimeout(() => audio.beep(1320, 0.14, "square", 0.12), 80);
          }}
        />
      )}

      {screen === "game" && (
        <div className="absolute inset-0">
          <GameScreen
            key={gameKey}
            track={getTrack(trackId)}
            build={save.build}
            mode={mode}
            settings={settings}
            audio={audio}
            paused={paused}
            muted={muted}
            engineRef={engineRef}
            minimapRef={minimapRef}
            onHud={setHud}
            onFinish={handleFinish}
            onError={setError}
            net={mode === "online" ? netRef.current : null}
            netStartAt={netStartAt}
          />
          <HUD
            hud={hud}
            muted={muted}
            isTouch={isTouch}
            minimapRef={minimapRef}
            onPause={() => {
              audio.uiClick();
              setPaused(true);
            }}
            onToggleMute={toggleMute}
            onReset={() => engineRef.current?.resetCar()}
            onLights={() => engineRef.current?.toggleLights()}
            onHazard={() => engineRef.current?.toggleHazard()}
            onCamera={() => engineRef.current?.toggleCamera()}
            onShift={(d) => engineRef.current?.shift(d)}
            onSettings={() => {
              setPaused(true);
              setShowSettings(true);
            }}
          />
          {isTouch && !results && <TouchControls onControl={handleControl} />}
          {isTouch && !results && <RotateHint />}
          {paused && !results && (
            <PauseOverlay
              onResume={() => {
                audio.uiClick();
                setPaused(false);
              }}
              onRestart={() => startRace()}
              onMenu={toMenu}
              onSettings={() => setShowSettings(true)}
              onEndSession={
                mode === "free"
                  ? () => {
                      audio.uiClick();
                      setPaused(false);
                      engineRef.current?.endSession();
                    }
                  : undefined
              }
            />
          )}
          {results && (
            <ResultsOverlay results={results} isNewBest={isNewBest} earned={earned} onRestart={() => startRace()} onMenu={toMenu} onGarage={toGarage} />
          )}
          {error && (
            <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/85 p-6">
              <div className="max-w-md rounded-2xl border border-white/15 bg-[#0b1022] p-6 text-center">
                <div className="font-display text-lg font-black text-white">Ops! 3D indisponível</div>
                <p className="mt-2 text-sm font-semibold text-white/70">{error}</p>
                <button type="button" onClick={toMenu} className="btn-primary mx-auto mt-5">
                  VOLTAR AO MENU
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {showSettings && <SettingsModal settings={settings} onChange={updateSettings} onClose={() => setShowSettings(false)} inRace={screen === "game"} />}
    </div>
  );
}
