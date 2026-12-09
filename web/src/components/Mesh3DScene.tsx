import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { components } from "../types/api.generated";
import { BANK_META, formatINR } from "../lib/format";
import { useConsoleStore } from "../store/useConsoleStore";

type Ring = components["schemas"]["Ring"];

interface Mesh3DSceneProps {
  mode: "federation" | "ring";
  ring?: Ring;
  height?: number;
}

interface LabelAnchor {
  id: string;
  text: string;
  color: string;
  pos: THREE.Vector3;
}

export const Mesh3DScene: React.FC<Mesh3DSceneProps> = ({ mode, ring, height = 390 }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelOverlayRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [hoverInfo, setHoverInfo] = useState<{ title: string; sub: string; x: number; y: number } | null>(null);
  const selectNode = useConsoleStore((s) => s.selectNode);

  useEffect(() => {
    const container = mountRef.current;
    const overlay = labelOverlayRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    let rafId = 0;

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 640;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 100);
    camera.position.set(0, 3.8, 12.0);
    camera.lookAt(0, 0, 0);

    const ambient = new THREE.AmbientLight(0xffffff, 0.95);
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(7, 12, 9);
    scene.add(ambient, dirLight);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Subtle spatial 3D reference grid floor
    const grid = new THREE.GridHelper(14, 14, 0x9aa6b5, 0xd8dfe8);
    grid.position.y = -2.8;
    rootGroup.add(grid);

    const particles: { curve: THREE.CatmullRomCurve3; mesh: THREE.Mesh; speed: number; offset: number }[] = [];
    const shieldRings: THREE.Mesh[] = [];
    const pickables: THREE.Mesh[] = [];
    const anchors: LabelAnchor[] = [];

    if (mode === "federation") {
      const core = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1.08, 1),
        new THREE.MeshStandardMaterial({ color: 0x16202e, wireframe: true, transparent: true, opacity: 0.85 })
      );
      core.userData = { title: "Federation Ring Registry", sub: "Salted-HMAC & DH-PSI Hub (zero raw PII)" };
      rootGroup.add(core);
      pickables.push(core);
      anchors.push({ id: "hub", text: "Federation Hub (PSI + DP)", color: "#16202E", pos: new THREE.Vector3(0, 1.35, 0) });

      const coreInner = new THREE.Mesh(
        new THREE.SphereGeometry(0.55, 24, 24),
        new THREE.MeshStandardMaterial({ color: 0x2f6fb0, emissive: 0x16385e, roughness: 0.25 })
      );
      rootGroup.add(coreInner);

      [
        { r: 1.85, color: 0x2f7d6b, rx: 0.65, ry: 0.2 },
        { r: 2.3, color: 0xc4234f, rx: -0.55, ry: 0.4 },
      ].forEach((cfg) => {
        const torus = new THREE.Mesh(
          new THREE.TorusGeometry(cfg.r, 0.03, 12, 80),
          new THREE.MeshBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.58 })
        );
        torus.rotation.set(cfg.rx, cfg.ry, 0);
        rootGroup.add(torus);
        shieldRings.push(torus);
      });

      const bankPositions = [
        new THREE.Vector3(-4.4, 1.4, -1.0),
        new THREE.Vector3(4.4, 1.6, 0.6),
        new THREE.Vector3(-3.8, -1.5, 1.7),
        new THREE.Vector3(3.9, -1.4, -1.4),
      ];
      const bankKeys = ["A", "B", "C", "D"];

      bankKeys.forEach((b, idx) => {
        const pos = bankPositions[idx];
        const meta = BANK_META[b];
        const hex = parseInt((meta?.color ?? "#2F6FB0").replace("#", ""), 16);
        const bankOrb = new THREE.Mesh(
          new THREE.SphereGeometry(0.62, 24, 24),
          new THREE.MeshStandardMaterial({ color: hex, roughness: 0.2, metalness: 0.2 })
        );
        bankOrb.position.copy(pos);
        bankOrb.userData = { title: `Bank ${b} · ${meta?.name ?? b}`, sub: "Local GraphSAGE + Opacus DP node" };
        rootGroup.add(bankOrb);
        pickables.push(bankOrb);
        anchors.push({
          id: `bank_${b}`,
          text: `Bank ${b} · ${meta?.name ?? b}`,
          color: meta?.color ?? "#2F6FB0",
          pos: pos.clone().add(new THREE.Vector3(0, 0.9, 0)),
        });

        for (let j = 0; j < 6; j++) {
          const ang = (j / 6) * Math.PI * 2;
          const sat = new THREE.Mesh(
            new THREE.SphereGeometry(0.14, 12, 12),
            new THREE.MeshStandardMaterial({ color: hex, transparent: true, opacity: 0.8 })
          );
          sat.position.set(pos.x + Math.cos(ang) * 1.15, pos.y + Math.sin(ang) * 0.85, pos.z + Math.sin(ang * 2) * 0.45);
          rootGroup.add(sat);
          const linkGeo = new THREE.BufferGeometry().setFromPoints([pos, sat.position]);
          rootGroup.add(new THREE.Line(linkGeo, new THREE.LineBasicMaterial({ color: hex, transparent: true, opacity: 0.35 })));
        }

        const mid = pos.clone().multiplyScalar(0.5).add(new THREE.Vector3(0, 1.15, 0));
        const hubCurve = new THREE.CatmullRomCurve3([pos, mid, new THREE.Vector3(0, 0, 0)]);
        rootGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(hubCurve, 24, 0.025, 8, false),
            new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.32 })
          )
        );

        for (let k = 0; k < 2; k++) {
          const pkt = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), new THREE.MeshBasicMaterial({ color: 0x2f7d6b }));
          rootGroup.add(pkt);
          particles.push({ curve: hubCurve, mesh: pkt, speed: 0.25 + idx * 0.03, offset: idx * 0.2 + k * 0.5 });
        }
      });

      const muleOrder = [0, 1, 3, 2];
      for (let i = 0; i < muleOrder.length - 1; i++) {
        const p1 = bankPositions[muleOrder[i]];
        const p2 = bankPositions[muleOrder[i + 1]];
        const mid = p1.clone().add(p2).multiplyScalar(0.5).add(new THREE.Vector3(0, 1.0, 1.3));
        const muleCurve = new THREE.CatmullRomCurve3([p1, mid, p2]);
        rootGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(muleCurve, 30, 0.04, 8, false),
            new THREE.MeshBasicMaterial({ color: 0xc4234f, transparent: true, opacity: 0.78 })
          )
        );
        for (let s = 0; s < 2; s++) {
          const muleDot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 14), new THREE.MeshBasicMaterial({ color: 0xc4234f }));
          rootGroup.add(muleDot);
          particles.push({ curve: muleCurve, mesh: muleDot, speed: 0.45, offset: i * 0.25 + s * 0.5 });
        }
      }
    } else if (mode === "ring" && ring) {
      const bankList = [...ring.banks].sort();
      const nodePos = new Map<string, THREE.Vector3>();
      ring.members.forEach((m, idx) => {
        const bIdx = Math.max(0, bankList.indexOf(m.bank));
        const angle = (bIdx / Math.max(1, bankList.length)) * Math.PI * 2;
        const spread = (idx - ring.members.length / 2) * 0.85;
        const p = new THREE.Vector3(
          Math.cos(angle) * 3.5 + spread * 0.45,
          (m.risk - 0.5) * 3.2,
          Math.sin(angle) * 3.1 + (idx % 2 === 0 ? 0.65 : -0.65)
        );
        nodePos.set(m.account_token, p);

        const hex = parseInt((BANK_META[m.bank]?.color ?? "#2F6FB0").replace("#", ""), 16);
        const radius = 0.28 + m.risk * 0.25;
        const sphere = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 24, 24),
          new THREE.MeshStandardMaterial({ color: m.risk >= 0.85 ? 0xc4234f : hex, roughness: 0.22 })
        );
        sphere.position.copy(p);
        sphere.userData = {
          accountToken: m.account_token,
          title: `${m.account_token} (Bank ${m.bank})`,
          sub: `Role: ${m.role} · Risk ${Math.round(m.risk * 100)} · In ${formatINR(m.in_paise)}`,
        };
        rootGroup.add(sphere);
        pickables.push(sphere);

        if (m.role === "entry" || m.role === "cash_out" || idx < 6) {
          anchors.push({
            id: m.account_token,
            text: `${m.account_token.slice(0, 9)} · B${m.bank} (${m.role})`,
            color: m.risk >= 0.85 ? "#C4234F" : BANK_META[m.bank]?.color ?? "#16202E",
            pos: p.clone().add(new THREE.Vector3(0, radius + 0.3, 0)),
          });
        }

        if (m.role === "entry" || m.role === "cash_out") {
          const halo = new THREE.Mesh(
            new THREE.TorusGeometry(radius + 0.16, 0.032, 10, 32),
            new THREE.MeshBasicMaterial({ color: 0x16202e })
          );
          halo.position.copy(p);
          rootGroup.add(halo);
          shieldRings.push(halo);
        }
      });

      ring.edges.forEach((e, idx) => {
        const p1 = nodePos.get(e.from);
        const p2 = nodePos.get(e.to);
        if (!p1 || !p2) return;
        const mid = p1.clone().add(p2).multiplyScalar(0.5).add(new THREE.Vector3(0, 0.8, 0));
        const curve = new THREE.CatmullRomCurve3([p1, mid, p2]);
        rootGroup.add(
          new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, e.suspicious ? 0.048 : 0.02, 8, false),
            new THREE.MeshBasicMaterial({
              color: e.suspicious ? 0xc4234f : 0x8d99a8,
              transparent: true,
              opacity: e.suspicious ? 0.82 : 0.4,
            })
          )
        );
        if (e.suspicious) {
          for (let s = 0; s < 2; s++) {
            const dot = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), new THREE.MeshBasicMaterial({ color: 0xc4234f }));
            rootGroup.add(dot);
            particles.push({ curve, mesh: dot, speed: 0.48, offset: ((idx * 0.27) + s * 0.5) % 1 });
          }
        }
      });
    }

    // Build floating DOM labels projected from 3D world coords
    const labelEls: { el: HTMLDivElement; anchor: LabelAnchor }[] = [];
    if (overlay) {
      overlay.innerHTML = "";
      anchors.forEach((a) => {
        const el = document.createElement("div");
        el.textContent = a.text;
        el.style.position = "absolute";
        el.style.left = "0px";
        el.style.top = "0px";
        el.style.padding = "2px 6px";
        el.style.fontSize = "10.5px";
        el.style.fontWeight = "600";
        el.style.borderRadius = "2px";
        el.style.background = "rgba(250,251,252,0.92)";
        el.style.border = `1px solid ${a.color}`;
        el.style.color = a.color;
        el.style.whiteSpace = "nowrap";
        el.style.pointerEvents = "none";
        overlay.appendChild(el);
        labelEls.push({ el, anchor: a });
      });
    }

    const raycaster = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    let dragYaw = 0;
    let dragPitch = 0;
    let isDragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (ev: MouseEvent) => {
      isDragging = true;
      lastX = ev.clientX;
      lastY = ev.clientY;
    };
    const onUp = () => {
      isDragging = false;
    };
    const onMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      if (isDragging) {
        dragYaw += (ev.clientX - lastX) * 0.008;
        dragPitch = Math.max(-0.5, Math.min(0.6, dragPitch + (ev.clientY - lastY) * 0.006));
        lastX = ev.clientX;
        lastY = ev.clientY;
      }
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0 && hits[0].object.userData.title) {
        setHoverInfo({
          title: hits[0].object.userData.title,
          sub: hits[0].object.userData.sub,
          x: ev.clientX - rect.left + 12,
          y: ev.clientY - rect.top - 12,
        });
      } else {
        setHoverInfo(null);
      }
    };
    const onClick = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(ndc, camera);
      const hits = raycaster.intersectObjects(pickables, false);
      if (hits.length > 0 && hits[0].object.userData.accountToken) {
        selectNode(hits[0].object.userData.accountToken, true);
      }
    };

    container.addEventListener("mousedown", onDown);
    window.addEventListener("mouseup", onUp);
    container.addEventListener("mousemove", onMove);
    container.addEventListener("click", onClick);

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const clock = new THREE.Clock();
    const projVec = new THREE.Vector3();

    const animate = () => {
      const t = clock.getElapsedTime();
      if (!reducedMotion) {
        rootGroup.rotation.y = (isDragging ? 0 : t * 0.16) + dragYaw;
        rootGroup.rotation.x = 0.06 + dragPitch;
        shieldRings.forEach((sr, i) => {
          sr.rotation.z = t * (i % 2 === 0 ? 0.35 : -0.28);
          sr.rotation.x = 0.5 + Math.sin(t + i) * 0.12;
        });
        particles.forEach((pt) => {
          const u = (t * pt.speed + pt.offset) % 1;
          pt.mesh.position.copy(pt.curve.getPointAt(u));
        });
      }
      rootGroup.updateMatrixWorld();
      const cw = container.clientWidth || width;
      labelEls.forEach(({ el, anchor }) => {
        projVec.copy(anchor.pos).applyMatrix4(rootGroup.matrixWorld).project(camera);
        if (projVec.z > 1) {
          el.style.display = "none";
          return;
        }
        el.style.display = "block";
        const sx = (projVec.x * 0.5 + 0.5) * cw;
        const sy = (-projVec.y * 0.5 + 0.5) * height;
        el.style.transform = `translate3d(${Math.round(sx)}px, ${Math.round(sy)}px, 0) translate(-50%, -50%)`;
      });

      renderer?.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      if (!container || !renderer) return;
      const w = container.clientWidth || 640;
      camera.aspect = w / height;
      camera.updateProjectionMatrix();
      renderer.setSize(w, height);
    };
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimationFrame(rafId);
      container.removeEventListener("mousedown", onDown);
      window.removeEventListener("mouseup", onUp);
      container.removeEventListener("mousemove", onMove);
      container.removeEventListener("click", onClick);
      window.removeEventListener("resize", onResize);
      renderer?.dispose();
    };
  }, [mode, ring, height, selectNode]);

  if (webglFailed) {
    return (
      <div
        style={{ height }}
        className="data-surface flex flex-col items-center justify-center bg-surface p-6 text-center text-[13px] text-ink-soft"
      >
        <div className="font-semibold text-ink">3D Cross-Bank Topology</div>
        <p className="mt-1 max-w-md">
          WebGL acceleration is unavailable in this environment; all 2D Cytoscape clusters and D3 Money Trail graphs remain active.
        </p>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[2px] border border-rule bg-gradient-to-b from-[#FAFBFC] to-[#E6ECF3]">
      <div ref={mountRef} style={{ height }} className="w-full cursor-grab active:cursor-grabbing" />
      <div ref={labelOverlayRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {hoverInfo && (
        <div
          style={{ left: Math.min(hoverInfo.x, 380), top: Math.max(8, hoverInfo.y) }}
          className="pointer-events-none absolute z-20 rounded-[2px] border border-rule bg-surface/95 px-2.5 py-1.5 shadow-sm text-[11px]"
        >
          <div className="font-semibold text-ink">{hoverInfo.title}</div>
          <div className="text-ink-soft">{hoverInfo.sub}</div>
        </div>
      )}
      <div className="pointer-events-none absolute bottom-3 left-3 flex flex-wrap items-center gap-3 rounded-[2px] border border-rule bg-surface/90 px-3 py-1.5 text-[11px] text-ink-soft">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-alert" /> Cross-bank mule trail
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-safe" /> Opacus DP-protected updates
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#2F6FB0]" /> Drag to orbit · Click nodes
        </span>
      </div>
    </div>
  );
};
