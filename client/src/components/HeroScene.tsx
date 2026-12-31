import { useRef, useState } from 'react';
import { Canvas, useFrame, type ThreeEvent } from '@react-three/fiber';
import { Float, Html, Sparkles } from '@react-three/drei';
import * as THREE from 'three';
import { CATEGORIES, type CategoryId } from '../lib/constants';
import { makeT, type TFunction } from '../lib/i18n';
import type { Language } from '../lib/api';
import SceneBoundary, { webglAvailable } from './SceneBoundary';
import { HeroWheelFallback } from './SceneFallbacks';

const RADIUS = 2.72;

function ChakraCore({ hot }: { hot: boolean }) {
  const inner = useRef<THREE.Mesh>(null!);
  const shell = useRef<THREE.Mesh>(null!);
  const ringA = useRef<THREE.Mesh>(null!);
  const ringB = useRef<THREE.Mesh>(null!);
  const light = useRef<THREE.PointLight>(null!);

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const ic = inner.current;
    const sh = shell.current;
    if (ic) {
      ic.rotation.y += delta * 0.35;
      ic.rotation.x += delta * 0.12;
      ic.scale.setScalar(1 + Math.sin(t * 1.8) * (hot ? 0.06 : 0.035));
    }
    if (sh) {
      sh.rotation.y -= delta * 0.22;
      sh.rotation.x += delta * 0.08;
      sh.scale.setScalar(1.22 + Math.sin(t * 1.2 + 1) * 0.03);
    }
    if (ringA.current) ringA.current.rotation.z = t * 0.32;
    if (ringB.current) ringB.current.rotation.z = -t * 0.24;
    if (light.current) light.current.intensity = THREE.MathUtils.lerp(light.current.intensity, hot ? 34 : 20, Math.min(1, delta * 5));
  });

  return (
    <group>
      <mesh ref={inner}>
        <icosahedronGeometry args={[0.86, 1]} />
        <meshStandardMaterial
          color="#0d2644"
          emissive="#36e0c2"
          emissiveIntensity={hot ? 0.95 : 0.55}
          roughness={0.24}
          metalness={0.72}
          flatShading
        />
      </mesh>
      <mesh ref={shell}>
        <icosahedronGeometry args={[0.86, 0]} />
        <meshBasicMaterial color="#7c6cff" wireframe transparent opacity={0.38} />
      </mesh>
      <mesh ref={ringA} rotation={[Math.PI / 2.3, 0.2, 0]}>
        <torusGeometry args={[1.42, 0.016, 8, 96]} />
        <meshBasicMaterial color="#36e0c2" transparent opacity={0.85} />
      </mesh>
      <mesh ref={ringB} rotation={[Math.PI / 1.75, -0.35, 0]}>
        <torusGeometry args={[1.72, 0.011, 8, 96]} />
        <meshBasicMaterial color="#ffb454" transparent opacity={0.6} />
      </mesh>
      <pointLight ref={light} color="#36e0c2" intensity={20} distance={9} decay={2} />
    </group>
  );
}

interface StationProps {
  index: number;
  id: CategoryId;
  color: string;
  label: string;
  onSelect: (id: CategoryId) => void;
}

function Station({ index, id, color, label, onSelect }: StationProps) {
  const [hovered, setHovered] = useState(false);
  const gem = useRef<THREE.Mesh>(null!);
  const halo = useRef<THREE.Mesh>(null!);
  const angle = (index / CATEGORIES.length) * Math.PI * 2 - Math.PI / 2;
  const x = Math.cos(angle) * RADIUS;
  const y = Math.sin(angle) * RADIUS;
  const z = Math.sin(index * 1.9) * 0.32;
  const lx = x + (x / RADIUS) * 0.98;
  const ly = y + (y / RADIUS) * 0.98;
  const target = useRef(new THREE.Vector3(1, 1, 1));

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const g = gem.current;
    if (g) {
      g.rotation.y += delta * (hovered ? 2.4 : 0.7);
      const s = hovered ? 1.3 : 1 + Math.sin(t * 2 + index) * 0.05;
      target.current.set(s, s, s);
      g.scale.lerp(target.current, Math.min(1, delta * 9));
    }
    if (halo.current) halo.current.rotation.z += delta * 0.6;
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
    onSelect(id);
  };

  return (
    <group>
      {/* spoke from the core to this station */}
      <mesh position={[x / 2, y / 2, z / 2]} rotation={[0, 0, angle - Math.PI / 2]}>
        <cylinderGeometry args={[0.009, 0.009, RADIUS, 6]} />
        <meshBasicMaterial color={color} transparent opacity={hovered ? 0.8 : 0.3} />
      </mesh>

      <Float speed={1.7} rotationIntensity={0.35} floatIntensity={0.8}>
        <mesh position={[x, y, z]} ref={gem} onPointerOver={enter} onPointerOut={leave} onClick={pick}>
          <octahedronGeometry args={[0.36, 0]} />
          <meshStandardMaterial
            color={color}
            emissive={color}
            emissiveIntensity={hovered ? 1.5 : 0.65}
            roughness={0.2}
            metalness={0.42}
          />
        </mesh>
      </Float>

      <mesh ref={halo} position={[x, y, z]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.62, 0.012, 6, 40]} />
        <meshBasicMaterial color={color} transparent opacity={hovered ? 0.85 : 0.3} />
      </mesh>

      <Html center position={[lx, ly, 0]} zIndexRange={[30, 10]} style={{ pointerEvents: 'none' }}>
        <button
          type="button"
          className={`chakra-label${hovered ? ' is-hovered' : ''}`}
          style={{ ['--cat' as string]: color, pointerEvents: 'auto' }}
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setHovered(true)}
          onBlur={() => setHovered(false)}
          onClick={pick}
          aria-label={label}
        >
          <span className="chakra-dot" />
          <span className="chakra-name">{label}</span>
        </button>
      </Html>
    </group>
  );
}

function Wheel({ onSelect, t }: { onSelect: (id: CategoryId) => void; t: TFunction }) {
  const wheel = useRef<THREE.Group>(null!);
  const [hot, setHot] = useState(false);

  useFrame((state) => {
    if (wheel.current) wheel.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.2) * 0.055;
  });

  return (
    <group rotation={[0.44, -0.1, 0.05]}>
      <group
        ref={wheel}
        onPointerOver={() => setHot(true)}
        onPointerOut={() => setHot(false)}
      >
        {CATEGORIES.map((c, i) => (
          <Station key={c.id} index={i} id={c.id} color={c.color} label={t(c.labelKey)} onSelect={onSelect} />
        ))}
        <ChakraCore hot={hot} />
      </group>
    </group>
  );
}

interface Props {
  lang: Language;
  onSelect: (category: CategoryId) => void;
}

export default function HeroScene({ lang, onSelect }: Props) {
  const t = makeT(lang);
  const [webgl] = useState(() => webglAvailable());

  if (!webgl) {
    return <HeroWheelFallback lang={lang} onSelect={onSelect} />;
  }

  return (
    <SceneBoundary fallback={<HeroWheelFallback lang={lang} onSelect={onSelect} />}>
      <Canvas
        dpr={[1, 1.8]}
        camera={{ position: [0, 0.05, 10.1], fov: 42 }}
        gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
        style={{ background: 'transparent' }}
      >
        <ambientLight intensity={0.8} />
        <directionalLight position={[5, 6, 6]} intensity={1.6} color="#d4eaff" />
        <Wheel onSelect={onSelect} t={t} />
        <Sparkles count={70} scale={[11, 7, 4]} size={2.4} speed={0.35} color="#7c6cff" opacity={0.55} />
        <Sparkles count={34} scale={[9, 5.5, 3]} size={1.9} speed={0.26} color="#36e0c2" opacity={0.5} />
      </Canvas>
    </SceneBoundary>
  );
}
