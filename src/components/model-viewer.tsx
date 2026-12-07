"use client";

import {
  Bounds,
  Center,
  ContactShadows,
  Html,
  OrbitControls,
  useGLTF,
  useProgress,
} from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Component, Suspense, type ReactNode } from "react";

function Model({ url }: { url: string }) {
  const { scene } = useGLTF(url);
  return (
    <Center>
      <primitive object={scene} />
    </Center>
  );
}

function Loader() {
  const { progress } = useProgress();
  return (
    <Html center>
      <span className="font-mono text-xs tabular-nums text-muted">
        {Math.round(progress)}%
      </span>
    </Html>
  );
}

class ViewerErrorBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="grid h-full place-items-center px-4 text-center text-xs text-muted">
        This model couldn&apos;t be loaded. GLTF files must embed their textures
        and buffers.
      </div>
    ) : (
      this.props.children
    );
  }
}

/** Interactive GLTF/GLB preview. Drag to orbit, scroll to zoom. */
export default function ModelViewer({ url }: { url: string }) {
  return (
    <ViewerErrorBoundary>
      <Canvas
        dpr={[1, 2]}
        camera={{ position: [3, 2, 4], fov: 40 }}
        gl={{ antialias: true, preserveDrawingBuffer: false }}
        aria-label="3D model preview. Drag to rotate, scroll to zoom."
        role="img"
      >
        <ambientLight intensity={0.6} />
        <directionalLight position={[5, 8, 5]} intensity={1.6} />
        <directionalLight position={[-6, 3, -4]} intensity={0.5} />
        <Suspense fallback={<Loader />}>
          <Bounds fit clip observe margin={1.2}>
            <Model url={url} />
          </Bounds>
          <ContactShadows position={[0, -1, 0]} opacity={0.35} blur={2.5} far={4} />
        </Suspense>
        <OrbitControls makeDefault enableDamping dampingFactor={0.08} />
      </Canvas>
    </ViewerErrorBoundary>
  );
}
