"use client";

import { Canvas } from "@react-three/fiber";
import { Bounds, Grid, OrbitControls } from "@react-three/drei";
import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import {
  fetchLayout, fetchMasterStl, generateBlob,
  type Analysis, type Layout, type MoldMode, type Params, type TwoPartAnalysis,
} from "@/lib/api";

const STEEL = "#aeb6bc";
const ORANGE = "#ff6a00";

function useStl(part: string | null, params: Params) {
  const [geom, setGeom] = useState<THREE.BufferGeometry | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!part) return;
    const ctl = new AbortController();
    setBusy(true);
    generateBlob(part, "stl", params, ctl.signal)
      .then(async (blob) => {
        const buf = await blob.arrayBuffer();
        const g = new STLLoader().parse(buf);
        g.computeVertexNormals();
        setGeom((old) => {
          old?.dispose();
          return g;
        });
      })
      .catch(() => {})
      .finally(() => setBusy(false));
    return () => ctl.abort();
  }, [part, params]);
  return { geom, busy };
}

function PartMesh({ geom, color = STEEL }: { geom: THREE.BufferGeometry; color?: string }) {
  return (
    <mesh geometry={geom} castShadow>
      <meshStandardMaterial color={color} metalness={0.15} roughness={0.55} />
    </mesh>
  );
}

function GhostBox({ size, position, color = "#8fb8cc", opacity = 0.18 }: {
  size: [number, number, number]; position: [number, number, number];
  color?: string; opacity?: number;
}) {
  return (
    <mesh position={[position[0] + size[0] / 2, position[1] + size[1] / 2, position[2] + size[2] / 2]}>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} transparent opacity={opacity} depthWrite={false} />
    </mesh>
  );
}

function MasterMesh({ analysis }: { analysis: Analysis }) {
  const [geom, setGeom] = useState<THREE.BufferGeometry | null>(null);
  useEffect(() => {
    let live = true;
    fetchMasterStl(analysis.master_id)
      .then((buf) => {
        if (!live) return;
        const g = new STLLoader().parse(buf);
        g.computeVertexNormals();
        setGeom((old) => { old?.dispose(); return g; });
      })
      .catch(() => {});
    return () => { live = false; };
  }, [analysis.master_id]);
  if (!geom) return null;
  return (
    <group position={[analysis.master_offset[0], analysis.master_offset[1], analysis.master_z_shift]}>
      <mesh geometry={geom}>
        <meshStandardMaterial color="#9db8c9" metalness={0.05} roughness={0.7} />
      </mesh>
    </group>
  );
}

function Assembly({ params, analysis, showMasterGhost = true }: {
  params: Params; analysis: Analysis | null; showMasterGhost?: boolean;
}) {
  const [lo, setLo] = useState<Layout | null>(null);
  const corner = useStl("corner", params);
  const brace = useStl("brace", params);
  const funnel = useStl("funnel", params);
  useEffect(() => {
    const ctl = new AbortController();
    fetchLayout(params, ctl.signal).then(setLo).catch(() => {});
    return () => ctl.abort();
  }, [params]);
  const geoms: Record<string, THREE.BufferGeometry | null> = {
    corner: corner.geom, brace: brace.geom, funnel: funnel.geom,
  };
  if (!lo) return null;
  return (
    <group>
      {lo.parts.map((q, i) => {
        const g = geoms[q.part];
        if (!g) return null;
        return (
          <group key={i} position={q.position} rotation={[0, 0, (q.rotation_z * Math.PI) / 180]}>
            <PartMesh geom={g} color={q.part === "funnel" ? ORANGE : STEEL} />
          </group>
        );
      })}
      {lo.ghosts.map((gh, i) => (
        <GhostBox key={i} {...gh} />
      ))}
      {analysis ? (
        <>
          <MasterMesh analysis={analysis} />
          {analysis.spacers.map((s, i) => (
            <GhostBox
              key={i}
              size={[s.spacer_x, s.spacer_y, s.spacer_z]}
              position={[s.center_x - s.spacer_x / 2, s.center_y - s.spacer_y / 2, 0]}
              color={ORANGE}
              opacity={0.45}
            />
          ))}
        </>
      ) : showMasterGhost ? (
        <GhostBox {...lo.master} color={ORANGE} opacity={0.25} />
      ) : null}
    </group>
  );
}

function TwoPartOverlay({ twoPart }: { twoPart: TwoPartAnalysis }) {
  const [geom, setGeom] = useState<THREE.BufferGeometry | null>(null);
  const [offset, setOffset] = useState<{ x: number; y: number; z: number } | null>(null);

  useEffect(() => {
    let live = true;
    fetchMasterStl(twoPart.master_id)
      .then((buf) => {
        if (!live) return;
        const g = new STLLoader().parse(buf);
        // same rotation convention as the backend search: static X then Y
        const m = new THREE.Matrix4()
          .makeRotationY(THREE.MathUtils.degToRad(twoPart.orientation.tilt_y))
          .multiply(new THREE.Matrix4().makeRotationX(THREE.MathUtils.degToRad(twoPart.orientation.tilt_x)));
        g.applyMatrix4(m);
        g.computeVertexNormals();
        g.computeBoundingBox();
        const bb = g.boundingBox!;
        const sizeX = bb.max.x - bb.min.x;
        const sizeY = bb.max.y - bb.min.y;
        setOffset({
          x: (twoPart.suggested.interior_x - sizeX) / 2 - bb.min.x,
          y: (twoPart.suggested.interior_y - sizeY) / 2 - bb.min.y,
          z: -bb.min.z,
        });
        setGeom((old) => { old?.dispose(); return g; });
      })
      .catch(() => {});
    return () => { live = false; };
  }, [twoPart.master_id, twoPart.orientation.tilt_x, twoPart.orientation.tilt_y,
      twoPart.suggested.interior_x, twoPart.suggested.interior_y]);

  if (!geom || !offset) return null;
  const planeZ = twoPart.parting_height + offset.z;
  return (
    <group>
      <group position={[offset.x, offset.y, offset.z]}>
        <mesh geometry={geom}>
          <meshStandardMaterial color="#9db8c9" metalness={0.05} roughness={0.7} />
        </mesh>
      </group>
      <mesh position={[twoPart.suggested.interior_x / 2, twoPart.suggested.interior_y / 2, planeZ]}>
        <planeGeometry args={[twoPart.suggested.interior_x, twoPart.suggested.interior_y]} />
        <meshBasicMaterial color={ORANGE} transparent opacity={0.15} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
      {twoPart.board?.buttons.map(([bx, by], i) => (
        <mesh key={i} position={[bx, by, planeZ]}>
          <sphereGeometry args={[3, 12, 12]} />
          <meshStandardMaterial color={ORANGE} />
        </mesh>
      ))}
    </group>
  );
}

const DEG = Math.PI / 180;

function PolyAssembly({ params, analysis }: { params: Params; analysis: Analysis }) {
  const poly = analysis.polygon!;
  const brace = useStl("brace", params);
  const [cornerGeoms, setCornerGeoms] = useState<Map<string, THREE.BufferGeometry>>(new Map());
  const specsKey = poly.unique_corners.map((s) => `${s.angle}${s.reflex ? "r" : ""}`).join(",");
  useEffect(() => {
    const ctl = new AbortController();
    let live = true;
    (async () => {
      const m = new Map<string, THREE.BufferGeometry>();
      for (const spec of poly.unique_corners) {
        const blob = await generateBlob("arc_corner", "stl", {
          ...params,
          corner_angle: spec.angle,
          corner_reflex: spec.reflex,
          corner_radius: poly.corner_radius,
        }, ctl.signal);
        const g = new STLLoader().parse(await blob.arrayBuffer());
        g.computeVertexNormals();
        m.set(`${spec.angle}${spec.reflex ? "r" : ""}`, g);
      }
      if (live) setCornerGeoms(m);
    })().catch(() => {});
    return () => { live = false; ctl.abort(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [specsKey, params]);

  const slotW = (params.sheet_t as number) + (params.fit as number);
  const wallH = params.wall_h as number;
  return (
    <group>
      {poly.corners.map((c, i) => {
        const g = cornerGeoms.get(`${c.angle}${c.reflex ? "r" : ""}`);
        if (!g) return null;
        return (
          <group key={i} position={[c.x, c.y, 0]} rotation={[0, 0, c.rotation_z * DEG]}>
            <PartMesh geom={g} />
          </group>
        );
      })}
      {poly.edges.flatMap((e, i) =>
        e.braces.map((b, j) =>
          brace.geom ? (
            <group key={`${i}-${j}`} position={[b.x, b.y, 0]} rotation={[0, 0, b.rotation_z * DEG]}>
              <PartMesh geom={brace.geom} color={STEEL} />
            </group>
          ) : null,
        ),
      )}
      {/* ghost sheets: one slab per edge, sitting just outside the inner-face line */}
      {poly.edges.map((e, i) => {
        const rot = e.rotation_z * DEG;
        // outward normal (right of the CCW edge direction)
        const nx = Math.sin(rot);
        const ny = -Math.cos(rot);
        return (
          <group
            key={`s${i}`}
            position={[e.center[0] + nx * (slotW / 2), e.center[1] + ny * (slotW / 2), 0]}
            rotation={[0, 0, rot]}
          >
            <mesh position={[0, 0, wallH / 2]}>
              <boxGeometry args={[e.cut_length, slotW, wallH]} />
              <meshStandardMaterial color="#8fb8cc" transparent opacity={0.18} depthWrite={false} />
            </mesh>
          </group>
        );
      })}
      <MasterMesh analysis={analysis} />
      {poly.spacers.map((s, i) => (
        <GhostBox
          key={`sp${i}`}
          size={[s.spacer_x, s.spacer_y, s.spacer_z]}
          position={[s.center_x - s.spacer_x / 2, s.center_y - s.spacer_y / 2, 0]}
          color={ORANGE}
          opacity={0.45}
        />
      ))}
    </group>
  );
}

export default function Viewer({
  part, params, analysis = null, mode = "rect", twoPart = null,
}: {
  part: string; params: Params; analysis?: Analysis | null; mode?: MoldMode;
  twoPart?: TwoPartAnalysis | null;
}) {
  const single = useStl(part === "assembly" ? null : part, params);
  const busy = single.busy;
  // parts are modeled Z-up; three.js is Y-up
  const zUp = useMemo(() => [-Math.PI / 2, 0, 0] as [number, number, number], []);
  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows
        gl={{ antialias: true, alpha: true }}
        camera={{ position: [280, 220, 280], fov: 40, near: 1, far: 20000 }}
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[400, 600, 300]} intensity={1.4} castShadow />
        <directionalLight position={[-300, 200, -200]} intensity={0.4} color="#ffd9b8" />
        <Bounds fit clip observe margin={1.35} key={part}>
          <group rotation={zUp}>
            {part === "assembly" ? (
              twoPart ? (
                <>
                  <Assembly params={params} analysis={null} showMasterGhost={false} />
                  <TwoPartOverlay twoPart={twoPart} />
                </>
              ) : mode === "poly" && analysis?.polygon ? (
                <PolyAssembly params={params} analysis={analysis} />
              ) : (
                <Assembly params={params} analysis={analysis} />
              )
            ) : (
              single.geom && <PartMesh geom={single.geom} />
            )}
          </group>
        </Bounds>
        <Grid
          infiniteGrid
          cellSize={10}
          sectionSize={50}
          sectionColor="#2c3942"
          cellColor="#1c2429"
          fadeDistance={3000}
          position={[0, -0.5, 0]}
        />
        <OrbitControls makeDefault />
      </Canvas>
      {busy && (
        <div className="absolute top-3 right-3 text-[10px] text-accent display font-bold tracking-widest animate-pulse">
          MACHINING…
        </div>
      )}
    </div>
  );
}
