import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createCarModel, type CarModel } from "../game/carModel";
import { radialTexture } from "../game/textures";
import type { CarBuild } from "../game/types";

interface CarPreviewProps {
  build: CarBuild;
  className?: string;
  transparent?: boolean;
}

/** Showroom turntable with drag-to-rotate. */
export function CarPreview({ build, className, transparent = false }: CarPreviewProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const api = useRef<{ setBuild: (b: CarBuild) => void } | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.touchAction = "none";
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04);
    pmrem.dispose();
    scene.environment = env.texture;
    scene.environmentIntensity = 0.9;

    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 100);

    // Floor + glow ring.
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(6, 64),
      new THREE.MeshStandardMaterial({ color: 0x0d1222, metalness: 0.15, roughness: 0.7 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    floor.visible = !transparent;
    scene.add(floor);
    const glowTex = radialTexture("rgba(163,230,53,0.42)", "rgba(163,230,53,0)");
    const ring = new THREE.Mesh(
      new THREE.PlaneGeometry(9, 9),
      new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.01;
    scene.add(ring);
    const edge = new THREE.Mesh(new THREE.RingGeometry(3.6, 3.66, 96), new THREE.MeshBasicMaterial({ color: 0xa3e635 }));
    edge.rotation.x = -Math.PI / 2;
    edge.position.y = 0.015;
    scene.add(edge);

    scene.add(new THREE.HemisphereLight(0xbcd7ff, 0x10131f, 1.2));
    const key = new THREE.SpotLight(0xffffff, 180, 30, 0.6, 0.5, 2);
    key.position.set(4, 7, 4);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xbfd4ff, 0.9);
    rim.position.set(-5, 3, -4);
    scene.add(rim);
    const fill = new THREE.DirectionalLight(0x9ce65b, 0.85);
    fill.position.set(-4, 2, 5);
    scene.add(fill);

    const turntable = new THREE.Group();
    scene.add(turntable);
    let model: CarModel | null = null;
    const setBuild = (b: CarBuild) => {
      if (model) {
        turntable.remove(model.root);
        model.dispose();
      }
      model = createCarModel(b, { plate: "DRIFT" });
      model.root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = true;
      });
      turntable.add(model.root);
    };
    api.current = { setBuild };
    setBuild(build);

    let yaw = 0.7;
    let vel = 0.25;
    let dragging = false;
    let lastX = 0;
    const el = renderer.domElement;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yaw += dx * 0.01;
      vel = dx * 0.6;
    };
    const up = () => {
      dragging = false;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const ar = w / h;
      const far = ar < 1 ? 13 : ar > 2 ? 8.2 : 10.5;
      camera.position.set(far * 0.72, 3.1, far * 0.72);
      camera.lookAt(0, 0.7, 0);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!dragging) {
        vel += (0.25 - vel) * (1 - Math.exp(-1.5 * dt));
        yaw += vel * dt;
      }
      turntable.rotation.y = yaw;
      renderer.render(scene, camera);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      if (model) model.dispose();
      glowTex.dispose();
      env.dispose();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          m.geometry.dispose();
          (Array.isArray(m.material) ? m.material : [m.material]).forEach((mt) => mt.dispose());
        }
      });
      renderer.dispose();
      el.remove();
      api.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    api.current?.setBuild(build);
  }, [build]);

  return <div ref={hostRef} className={className} />;
}
