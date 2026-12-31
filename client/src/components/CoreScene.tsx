import { useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, OrbitControls, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import SceneBoundary, { webglAvailable } from './SceneBoundary';
import { CoreChipFallback } from './SceneFallbacks';
import type { Theme } from '../lib/theme';
import type { TFunction } from '../lib/i18n';

export type CoreState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

export interface SceneNode {
  id: string;
  label: string;
  group: string;
  color: string;
  active: boolean;
}

const STATE_COLORS: Record<CoreState, string> = {
  idle: '#36e0c2',
  listening: '#ffb454',
  transcribing: '#7c6cff',
  thinking: '#7c6cff',
  speaking: '#65e38f',
};

function Orb({ state }: { state: CoreState }) {
  const color = STATE_COLORS[state];
  const target = useMemo(() => new THREE.Color(color), [color]);
  const core = useRef<THREE.Mesh>(null!);
  const shell = useRef<THREE.Mesh>(null!);
  const ringA = useRef<THREE.Mesh>(null!);
  const ringB = useRef<THREE.Mesh>(null!);
  const ringC = useRef<THREE.Mesh>(null!);
  const light = useRef<THREE.PointLight>(null!);
  const mat = useRef<THREE.MeshStandardMaterial>(null!);
  const rim = useRef<THREE.MeshBasicMaterial>(null!);

  useFrame((s, delta) => {
    const t = s.clock.elapsedTime;
    const pulseSpeed = state === 'thinking' ? 5 : state === 'listening' ? 6.5 : state === 'speaking' ? 4 : 1.6;
    const amp = state === 'idle' ? 0.035 : 0.085;
    const c = core.current;
    const sh = shell.current;
    if (c) {
      c.scale.setScalar(1 + Math.sin(t * pulseSpeed) * amp);
      c.rotation.y += delta * (state === 'idle' ? 0.22 : 0.6);
    }
    if (sh) {
      sh.rotation.y -= delta * 0.3;
      sh.rotation.x += delta * 0.1;
    }
    if (ringA.current) ringA.current.rotation.z += delta * (state === 'listening' ? 1.2 : 0.45);
    if (ringB.current) ringB.current.rotation.z -= delta * (state === 'thinking' ? 1.5 : 0.55);
    if (ringC.current) ringC.current.rotation.y += delta * 0.7;
    if (mat.current) mat.current.emissive.lerp(target, Math.min(1, delta * 4));
    if (rim.current) rim.current.color.lerp(target, Math.min(1, delta * 4));
    if (light.current) {
      light.current.color.lerp(target, Math.min(1, delta * 4));
      light.current.intensity = THREE.MathUtils.lerp(light.current.intensity, state === 'idle' ? 18 : 30, Math.min(1, delta * 4));
    }
  });

  return (
    <group position={[0, 0.1, 0]}>
      <mesh ref={core}>
        <sphereGeometry args={[0.92, 48, 48]} />
        <meshStandardMaterial
          ref={mat}
          color="#0c2039"
          emissive={color}
          emissiveIntensity={0.85}
          roughness={0.22}
          metalness={0.68}
        />
      </mesh>
      <mesh ref={shell} scale={1.24}>
        <icosahedronGeometry args={[0.92, 1]} />
        <meshBasicMaterial ref={rim} color={color} wireframe transparent opacity={0.32} />
      </mesh>
      <mesh ref={ringA} rotation={[Math.PI / 2.2, 0.25, 0]}>
        <torusGeometry args={[1.4, 0.02, 10, 100]} />
        <meshBasicMaterial color={color} transparent opacity={0.85} />
      </mesh>
      <mesh ref={ringB} rotation={[Math.PI / 1.7, -0.4, 0]}>
        <torusGeometry args={[1.68, 0.014, 10, 100]} />
        <meshBasicMaterial color="#ffb454" transparent opacity={0.55} />
      </mesh>
      <mesh ref={ringC} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[1.95, 0.008, 6, 100]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} />
      </mesh>
      <pointLight ref={light} color={color} intensity={18} distance={11} decay={2} />
    </group>
  );
}

interface NodeProps {
  node: SceneNode;
  index: number;
  count: number;
  onSelect: (id: string) => void;
}

function SchemeNode({ node, index, count, onSelect }: NodeProps) {
  const [hovered, setHovered] = useState(false);
  const gem = useRef<THREE.Group>(null!);
  const halo = useRef<THREE.Mesh>(null!);

  const angle = (index / Math.max(1, count)) * Math.PI * 2 + 0.35;
  const radius = 3.0 + (index % 2 === 0 ? 0.24 : -0.1);
  const x = Math.cos(angle) * radius;
  const z = Math.sin(angle) * radius;
  const baseY = Math.sin(index * 1.7 + 0.4) * 0.5 + 0.2;
  const bright = node.active || hovered;

  useFrame((s, delta) => {
    const t = s.clock.elapsedTime;
    const g = gem.current;
    if (!g) return;
    const targetScale = (node.active ? 1.5 : 1) * (hovered ? 1.28 : 1);
    const next = THREE.MathUtils.lerp(g.scale.x, targetScale, Math.min(1, delta * 7));
    g.scale.setScalar(next);
    g.position.y = baseY + Math.sin(t * 1.15 + index * 1.3) * 0.13;
    g.rotation.y += delta * (node.active ? 0.95 : 0.32);
    if (halo.current) {
      halo.current.rotation.z += delta * 0.8;
      halo.current.scale.setScalar(1 + Math.sin(t * 2.4 + index) * 0.06);
    }
  });

  const enter = (e?: ThreeEvent<PointerEvent>) => {
    e?.stopPropagation();
    setHovered(true);
    document.body.style.cursor = 'pointer';
  };
  const leave = () => {
    setHovered(false);
    document.body.style.cursor = '';
  };
  const pick = () => {
    document.body.style.cursor = '';
    onSelect(node.id);
  };

  const labelPos: [number, number, number] = [x * 1.1, baseY + 0.62, z * 1.1];

  return (
    <group>
      <group
        ref={gem}
        position={[x, baseY, z]}
        onPointerOver={enter}
        onPointerOut={leave}
        onClick={pick}
      >
        <octahedronGeometry args={[0.34, 0]} />
        <meshStandardMaterial
          color={node.color}
          emissive={node.color}
          emissiveIntensity={bright ? 1.45 : 0.4}
          roughness={0.2}
          metalness={0.45}
          transparent
          opacity={bright ? 1 : 0.74}
        />
      </group>

      {node.active && (
        <mesh ref={halo} position={[x, baseY, z]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.62, 0.02, 8, 48]} />
          <meshBasicMaterial color={node.color} transparent opacity={0.9} />
        </mesh>
      )}

      {/* vertical beam of light under an active node */}
      {node.active && (
        <mesh position={[x, baseY - 0.85, z]}>
          <cylinderGeometry args={[0.012, 0.07, 1.5, 10, 1, true]} />
          <meshBasicMaterial color={node.color} transparent opacity={0.35} side={THREE.DoubleSide} />
        </mesh>
      )}

      <Html center position={labelPos} zIndexRange={[25, 5]} style={{ pointerEvents: 'none' }}>
        <button
          type="button"
          className={`node-label${node.active ? ' is-active' : ''}${hovered ? ' is-hovered' : ''}`}
          style={{ ['--cat' as string]: node.color, pointerEvents: 'auto' }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
          onClick={pick}
        >
          <span className="node-dot" />
          {node.label}
        </button>
      </Html>
    </group>
  );
}

function GroundRings({ theme }: { theme: Theme }) {
  const ring = useRef<THREE.Group>(null!);
  useFrame((_s, delta) => {
    if (ring.current) ring.current.rotation.y += delta * 0.06;
  });
  const dim = theme === 'dark' ? '#27456b' : '#9db4d4';
  return (
    <group position={[0, -1.35, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[4.1, 4.14, 96]} />
        <meshBasicMaterial color={dim} transparent opacity={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.55, 2.575, 96]} />
        <meshBasicMaterial color={dim} transparent opacity={0.45} side={THREE.DoubleSide} />
      </mesh>
      <group ref={ring}>
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return (
            <mesh key={i} position={[Math.cos(a) * 4.12, 0.01, Math.sin(a) * 4.12]}>
              <boxGeometry args={[0.34, 0.015, 0.035]} />
              <meshBasicMaterial color={dim} transparent opacity={0.55} />
            </mesh>
          );
        })}
      </group>
    </group>
  );
}

interface Props {
  state: CoreState;
  nodes: SceneNode[];
  onSelect: (id: string) => void;
  autoRotate: boolean;
  theme: Theme;
  t: TFunction;
}

export default function CoreScene({ state, nodes, onSelect, autoRotate, theme, t }: Props) {
  const [webgl] = useState(() => webglAvailable());
  const stateColor = STATE_COLORS[state];
  const fallback = <CoreChipFallback state={state} nodes={nodes} onSelect={onSelect} t={t} />;

  if (!webgl) return fallback;

  return (
    <SceneBoundary fallback={fallback}>
      <Canvas
        dpr={[1, 1.8]}
        camera={{ position: [0.6, 2.7, 8.7], fov: 45 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ background: 'transparent' }}
      >
        <ambientLight intensity={0.9} />
        <directionalLight position={[5, 8, 6]} intensity={1.5} color="#d6ecff" />
        <Orb state={state} />
        {nodes.map((n, i) => (
          <SchemeNode key={n.id} node={n} index={i} count={nodes.length} onSelect={onSelect} />
        ))}
        <GroundRings theme={theme} />
        <Sparkles
          count={64}
          scale={[12, 5.5, 12]}
          size={2.1}
          speed={0.3}
          color={stateColor}
          opacity={theme === 'dark' ? 0.5 : 0.35}
          position={[0, 0.8, 0]}
        />
        <OrbitControls
          makeDefault
          enablePan={false}
          enableZoom
          autoRotate={autoRotate}
          autoRotateSpeed={0.8}
          minDistance={5.6}
          maxDistance={12.5}
          minPolarAngle={Math.PI / 3.3}
          maxPolarAngle={Math.PI / 2.05}
          target={[0, 0.1, 0]}
        />
      </Canvas>
    </SceneBoundary>
  );
}
