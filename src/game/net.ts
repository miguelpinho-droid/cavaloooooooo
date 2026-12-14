import mqtt from "mqtt";
import type { CarBuild, NetCarState, PeerInfo } from "./types";

/**
 * Multiplayer via MQTT sobre WebSocket seguro (WSS).
 * Broker público gratuito da EMQX (com fallbacks) — sem cadastro e sem servidor próprio.
 *
 * Protocolo (JSON no tópico `dk3d/{sala}/msg`, assinatura `dk3d/{sala}/#`):
 *   join → { t:"join", id, name, color, build }      presença + build do carro
 *   st   → { t:"st", id, x, y, a, v, p, l, d, b }    estado do carro (~15 Hz)
 *   go   → { t:"go", track, t0, from }               anfitrião inicia a corrida
 *   bye  → { t:"bye", id }                           saiu (também via last-will)
 *   ping → { t:"ping", id }                          keep-alive / descoberta
 */

const BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://test.mosquitto.org:8081",
];

export type NetStatus = "idle" | "connecting" | "online" | "error";

export interface LobbyEvents {
  onStatus?: (s: NetStatus, detail?: string) => void;
  onPeers?: (peers: PeerInfo[]) => void;
  onGo?: (msg: { track: string; t0: number; from: string }) => void;
}

export interface RaceEvents {
  onState?: (s: NetCarState) => void;
  onPeers?: (peers: PeerInfo[]) => void;
  onPeerLeft?: (id: string) => void;
}

interface JoinMsg {
  t: "join";
  id: string;
  name: string;
  color: string;
  build: CarBuild;
}
interface StateMsg extends NetCarState {
  t: "st";
}
interface ByeMsg {
  t: "bye";
  id: string;
}
interface GoMsg {
  t: "go";
  track: string;
  t0: number;
  from: string;
}
interface PingMsg {
  t: "ping";
  id: string;
}
type Msg = JoinMsg | StateMsg | ByeMsg | GoMsg | PingMsg;

const PEER_TIMEOUT = 7500;

export function makeRoomCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 5; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return s;
}

export function makeId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export class NetClient {
  readonly id = makeId();
  room = "";
  name = "PILOTO";
  host = false;
  status: NetStatus = "idle";
  /** Handlers da corrida (o motor3D) — conectados/desconectados pela GameScreen. */
  race: RaceEvents | null = null;
  private client: mqtt.MqttClient | null = null;
  /** Handlers de lobby — o DriftGame reatribui a cada troca de tela. */
  ev: LobbyEvents = {};
  private peers = new Map<string, { info: PeerInfo; last: number }>();
  private rosterTimer = 0;
  private brokerIdx = 0;

  constructor(ev: LobbyEvents = {}) {
    this.ev = ev;
  }

  private setStatus(s: NetStatus, detail?: string) {
    this.status = s;
    this.ev.onStatus?.(s, detail);
  }

  private topic(): string {
    return `dk3d/${this.room}/msg`;
  }

  private topicSub(): string {
    return `dk3d/${this.room}/#`;
  }

  /** Entra numa sala (cria a conexão se preciso). */
  join(room: string, name: string, host: boolean, build: CarBuild): void {
    this.room = room.toUpperCase().trim();
    this.name = name;
    this.host = host;
    if (this.client?.connected) {
      this.publish({ t: "join", id: this.id, name, color: build.color, build });
      return;
    }
    if (this.client) {
      try {
        this.client.end(true);
      } catch {
        /* noop */
      }
      this.client = null;
    }
    this.connectThen(build);
  }

  private connectThen(build: CarBuild): void {
    this.setStatus("connecting");
    const tryBroker = (idx: number) => {
      if (idx >= BROKERS.length) {
        this.setStatus("error", "Nenhum broker respondeu. Tente de novo.");
        return;
      }
      const client = mqtt.connect(BROKERS[idx], {
        connectTimeout: 6000,
        reconnectPeriod: 2500,
        keepalive: 30,
        clean: true,
        resubscribe: true,
        // Last-will: avisa a sala se a aba fechar de forma abrupta.
        will: {
          topic: this.topic(),
          payload: JSON.stringify({ t: "bye", id: this.id } as ByeMsg),
          qos: 0,
          retain: false,
        },
      });
      this.client = client;
      let everConnected = false;
      const failTimer = window.setTimeout(() => {
        if (!everConnected) {
          try {
            client.end(true);
          } catch {
            /* noop */
          }
          if (this.client === client) this.client = null;
          tryBroker(idx + 1);
        }
      }, 7000);

      client.on("connect", () => {
        const first = !everConnected;
        everConnected = true;
        window.clearTimeout(failTimer);
        this.brokerIdx = idx;
        client.subscribe(this.topicSub(), { qos: 0 }, (err) => {
          if (err) {
            if (first) this.setStatus("error", "Falha ao assinar a sala.");
            return;
          }
          this.setStatus("online");
          this.publish({ t: "join", id: this.id, name: this.name, color: build.color, build });
          this.publish({ t: "ping", id: this.id });
          if (first) this.startRoster();
        });
      });

      client.on("message", (_topic, payload) => this.handle(payload.toString()));

      client.on("error", (err) => {
        if (!everConnected) console.warn("mqtt:", err.message);
      });

      client.on("close", () => {
        if (everConnected && this.status === "online") this.setStatus("connecting");
      });

      client.on("offline", () => {
        if (this.status === "online") this.setStatus("connecting");
      });
    };
    tryBroker(this.brokerIdx);
  }

  private startRoster(): void {
    window.clearInterval(this.rosterTimer);
    this.rosterTimer = window.setInterval(() => {
      if (this.status !== "online") return;
      this.publish({ t: "ping", id: this.id });
      const now = Date.now();
      let changed = false;
      for (const [pid, e] of this.peers) {
        if (now - e.last > PEER_TIMEOUT) {
          this.peers.delete(pid);
          this.race?.onPeerLeft?.(pid);
          this.ev.onPeers?.(this.peerList);
          this.race?.onPeers?.(this.peerList);
          changed = true;
        }
      }
      void changed;
    }, 2500);
  }

  private handle(raw: string): void {
    let m: Msg;
    try {
      m = JSON.parse(raw) as Msg;
    } catch {
      return;
    }
    if ("id" in m && m.id === this.id) return; // ignora as próprias mensagens
    switch (m.t) {
      case "join": {
        const isNew = !this.peers.has(m.id);
        this.peers.set(m.id, {
          info: { id: m.id, name: m.name, color: m.color, build: m.build },
          last: Date.now(),
        });
        this.emitPeers();
        // Novo chegou: responde com o próprio join para ele nos conhecer;
        // conhecido: só ping (evita loop join↔join).
        this.publish(isNew ? { t: "join", id: this.id, name: this.name, color: m.color, build: m.build } : { t: "ping", id: this.id });
        break;
      }
      case "ping": {
        const e = this.peers.get(m.id);
        if (e) {
          e.last = Date.now();
        } else {
          // Ping de desconhecido: manda nosso join completo para ele.
          const own = this.lastBuild;
          if (own) this.publish({ t: "join", id: this.id, name: this.name, color: own.color, build: own });
          else this.publish({ t: "ping", id: this.id });
        }
        break;
      }
      case "st": {
        const e = this.peers.get(m.id);
        if (!e) return; // estado de quem ainda não apresentou join — descarta
        e.last = Date.now();
        const { t: _t, ...state } = m;
        this.race?.onState?.(state);
        break;
      }
      case "bye": {
        if (this.peers.delete(m.id)) {
          this.race?.onPeerLeft?.(m.id);
          this.emitPeers();
        }
        break;
      }
      case "go": {
        this.ev.onGo?.({ track: m.track, t0: m.t0, from: m.from });
        break;
      }
    }
  }

  private lastBuild: CarBuild | null = null;

  private emitPeers(): void {
    const list = this.peerList;
    this.ev.onPeers?.(list);
    this.race?.onPeers?.(list);
  }

  private publish(m: Msg): void {
    if (!this.client?.connected || !this.room) return;
    this.client.publish(this.topic(), JSON.stringify(m), { qos: 0 });
  }

  sendState(s: Omit<NetCarState, "id">): void {
    if (this.status !== "online") return;
    this.publish({ t: "st", id: this.id, ...s });
  }

  /** Anfitrião inicia: todos recebem e largam juntos (t0 alinha a contagem).
   *  Devolve o t0 para o próprio anfitrião começar sem depender do eco do broker. */
  sendGo(track: string, leadMs = 3400): number {
    const t0 = Date.now() + leadMs;
    this.publish({ t: "go", track, t0, from: this.id });
    return t0;
  }

  leave(): void {
    window.clearInterval(this.rosterTimer);
    this.rosterTimer = 0;
    if (this.client) {
      try {
        this.publish({ t: "bye", id: this.id });
        this.client.end(true);
      } catch {
        /* noop */
      }
      this.client = null;
    }
    this.peers.clear();
    this.room = "";
    this.host = false;
    this.race = null;
    this.setStatus("idle");
  }

  get peerList(): PeerInfo[] {
    return [...this.peers.values()].map((e) => e.info);
  }

  rememberBuild(b: CarBuild): void {
    this.lastBuild = b;
  }
}
