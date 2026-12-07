"use client";

import {
  Clone,
  Grid,
  OrbitControls,
  TransformControls,
  useGLTF,
  useHelper,
} from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Component, Suspense, useMemo, useRef, type ReactNode } from "react";
import { Box3, BoxHelper, type Group, Vector3 } from "three";
import type { Vec3, VisibleObject } from "@/lib/crdt/scene-crdt";

export type TransformMode = "translate" | "rotate" | "scale";
export type Transform = { position: Vec3; rotation: Vec3; scale: Vec3 };

const SELF_COLOR = "#6366f1";

/**
 * Fits any model into a ~1 unit box resting on the ground, centered on its origin.
 * Deterministic from the file alone, so every client sees the same result.
 */
function NormalizedModel({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  const fit = useMemo(() => {
    const box = new Box3().setFromObject(scene);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const s = 1 / (Math.max(size.x, size.y, size.z) || 1);
    return { s, offset: [-center.x * s, -box.min.y * s, -center.z * s] as Vec3 };
  }, [scene]);
  return (
    <group position={fit.offset} scale={fit.s}>
      <Clone object={scene} />
    </group>
  );
}

function Placeholder({ wire = false }: { wire?: boolean }) {
  return (
    <mesh position={[0, 0.5, 0]}>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#9ca3af" wireframe={wire} transparent opacity={wire ? 0.6 : 0.35} />
    </mesh>
  );
}

class ModelBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <Placeholder wire /> : this.props.children;
  }
}

function readTransform(g: Group): Transform {
  return {
    position: [g.position.x, g.position.y, g.position.z],
    rotation: [g.rotation.x, g.rotation.y, g.rotation.z],
    scale: [g.scale.x, g.scale.y, g.scale.z],
  };
}

function SceneItem({
  obj,
  url,
  selected,
  highlight,
  mode,
  canEdit,
  onSelect,
  onTransform,
  dragGuard,
}: {
  obj: VisibleObject;
  url: string | undefined;
  selected: boolean;
  highlight: string | null;
  mode: TransformMode;
  canEdit: boolean;
  onSelect: (id: string) => void;
  onTransform: (id: string, t: Transform, final: boolean) => void;
  dragGuard: React.MutableRefObject<boolean>;
}) {
  const ref = useRef<Group>(null!);
  useHelper(highlight ? ref : false, BoxHelper, highlight ?? SELF_COLOR);

  return (
    <>
      <group
        ref={ref}
        position={obj.position}
        rotation={obj.rotation}
        scale={obj.scale}
        onClick={(e) => {
          e.stopPropagation();
          onSelect(obj.id);
        }}
      >
        <ModelBoundary>
          <Suspense fallback={<Placeholder wire />}>
            {url ? <NormalizedModel url={url} /> : <Placeholder wire />}
          </Suspense>
        </ModelBoundary>
      </group>
      {selected && canEdit && (
        <TransformControls
          object={ref}
          mode={mode}
          size={0.75}
          onMouseDown={() => {
            dragGuard.current = true;
          }}
          onObjectChange={() => onTransform(obj.id, readTransform(ref.current), false)}
          onMouseUp={() => {
            onTransform(obj.id, readTransform(ref.current), true);
            // Clicking the gizmo also fires onPointerMissed; ignore that one.
            setTimeout(() => (dragGuard.current = false), 50);
          }}
        />
      )}
    </>
  );
}

export default function Viewport({
  objects,
  urls,
  selectedId,
  remoteSelections,
  mode,
  canEdit,
  onSelect,
  onTransform,
}: {
  objects: VisibleObject[];
  urls: Record<string, string>;
  selectedId: string | null;
  /** objectId → color of a teammate who has it selected */
  remoteSelections: Record<string, string>;
  mode: TransformMode;
  canEdit: boolean;
  onSelect: (id: string | null) => void;
  onTransform: (id: string, t: Transform, final: boolean) => void;
}) {
  const dragGuard = useRef(false);
  return (
    <Canvas
      dpr={[1, 2]}
      camera={{ position: [4, 3, 5], fov: 40 }}
      onPointerMissed={() => {
        if (!dragGuard.current) onSelect(null);
      }}
      aria-label="Shared 3D scene"
      role="img"
    >
      <ambientLight intensity={0.6} />
      <directionalLight position={[5, 8, 5]} intensity={1.6} />
      <directionalLight position={[-6, 3, -4]} intensity={0.5} />
      <Grid
        infiniteGrid
        cellSize={0.5}
        sectionSize={2}
        cellThickness={0.6}
        sectionThickness={1}
        cellColor="#9ca3af"
        sectionColor="#6b7280"
        fadeDistance={35}
        fadeStrength={1.5}
      />
      {objects.map((obj) => (
        <SceneItem
          key={obj.id}
          obj={obj}
          url={urls[obj.assetId]}
          selected={obj.id === selectedId}
          highlight={remoteSelections[obj.id] ?? (obj.id === selectedId ? SELF_COLOR : null)}
          mode={mode}
          canEdit={canEdit}
          onSelect={onSelect}
          onTransform={onTransform}
          dragGuard={dragGuard}
        />
      ))}
      <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
    </Canvas>
  );
}
