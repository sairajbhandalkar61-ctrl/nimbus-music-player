import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { usePlayerStore } from '../store/usePlayerStore';
import { audioEngine } from '../audio/audioEngine';
import { extractTrackPalette, getMoodFallbackPalette } from '../utils/colorExtract';

const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

const fragmentShader = `
  uniform float u_time;
  uniform float u_valence;
  uniform float u_energy;
  uniform float u_bass;
  uniform float u_mid;
  uniform vec3 u_colorA;
  uniform vec3 u_colorB;
  uniform vec3 u_colorC;
  uniform vec2 u_resolution;
  varying vec2 vUv;

  vec3 permute(vec3 x) { return mod(((x*34.0)+1.0)*x, 289.0); }

  float snoise(vec2 v){
    const vec4 C = vec4(0.211324865405187, 0.366025403784439,
             -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy) );
    vec2 x0 = v -   i + dot(i, C.xx);
    vec2 i1;
    i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod(i, 289.0);
    vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
    + i.x + vec3(0.0, i1.x, 1.0 ));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy),
      dot(x12.zw,x12.zw)), 0.0);
    m = m*m ;
    m = m*m ;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
    vec3 g;
    g.x  = a0.x  * x0.x  + h.x  * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  void main() {
    vec2 uv = (gl_FragCoord.xy - 0.5 * u_resolution.xy) / min(u_resolution.y, u_resolution.x);

    // Sub-bass organic breathing scale & radial glow modulation
    float bassScale = 1.0 + (u_bass * 0.22);
    vec2 p = uv * (1.52 / bassScale);

    float t = u_time;

    float n1 = snoise(p + vec2(t * 0.13, t * 0.08));
    float n2 = snoise(p * 1.85 - vec2(n1 * 0.68, t * 0.14 + u_mid * 0.24));
    float fluid = n1 * 0.58 + n2 * 0.42;

    // Obsidian base (#08080a) blended smoothly with extracted cover-art & mood colors
    vec3 colDark = vec3(0.031, 0.031, 0.039);

    vec3 cA = mix(colDark, u_colorA, 0.92);
    vec3 cB = mix(colDark, u_colorB, 0.88);
    vec3 cC = mix(colDark, u_colorC, 0.85);

    vec3 color = colDark;
    color = mix(color, cA, smoothstep(-0.55, 0.62, fluid) * (0.68 + u_energy * 0.24));
    color = mix(color, cB, smoothstep(0.04, 0.86, n2) * (0.58 + u_mid * 0.42));
    color = mix(color, cC, smoothstep(0.24, 0.92, fluid) * (0.42 + u_bass * 0.58));

    // Soft radial vignette
    float dist = length(uv);
    color *= smoothstep(1.68, 0.26, dist);

    gl_FragColor = vec4(color, 1.0);
  }
`;

export const FluidShader: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const performanceMode = usePlayerStore((s) => s.performanceMode);
  const isPlayingRef = useRef(isPlaying);
  const perfModeRef = useRef(performanceMode);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    perfModeRef.current = performanceMode;
    const renderer = rendererRef.current;
    if (renderer) {
      const rawDpr = window.devicePixelRatio || 1;
      const targetDpr =
        performanceMode === 'ultra'
          ? Math.min(rawDpr, 1.5)
          : performanceMode === 'battery'
            ? 0.75
            : Math.min(rawDpr, 1.0);
      renderer.setPixelRatio(targetDpr);
    }
  }, [performanceMode]);

  const initialFb = getMoodFallbackPalette(null);
  const targets = useRef({
    valence: 0.5,
    energy: 0.5,
    bass: 0.0,
    mid: 0.0,
    cA: [...initialFb.primary] as [number, number, number],
    cB: [...initialFb.secondary] as [number, number, number],
    cC: [...initialFb.accent] as [number, number, number],
  });

  const currents = useRef({
    valence: 0.5,
    energy: 0.5,
    bass: 0.0,
    mid: 0.0,
    cA: [...initialFb.primary] as [number, number, number],
    cB: [...initialFb.secondary] as [number, number, number],
    cC: [...initialFb.accent] as [number, number, number],
  });

  // Extract cover-art palette cleanly and trigger ~900ms shader color crossfade
  useEffect(() => {
    let active = true;
    const fb = getMoodFallbackPalette(currentTrack);
    targets.current.valence = currentTrack?.valence ?? 0.5;
    targets.current.energy = currentTrack?.energy ?? 0.5;
    targets.current.cA = [...fb.primary];
    targets.current.cB = [...fb.secondary];
    targets.current.cC = [...fb.accent];

    if (currentTrack) {
      void extractTrackPalette(currentTrack).then((pal) => {
        if (!active) return;
        targets.current.cA = [...pal.primary];
        targets.current.cB = [...pal.secondary];
        targets.current.cC = [...pal.accent];
      });
    }

    return () => {
      active = false;
    };
  }, [currentTrack?.id, currentTrack?.artworkUrl, currentTrack?.artwork]);

  useEffect(() => {
    const unsub = audioEngine.subscribeFrequency((data) => {
      targets.current.bass = isPlayingRef.current ? data.bass : 0.0;
      targets.current.mid = isPlayingRef.current ? data.mid : 0.0;
    });
    return unsub;
  }, []);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth;
    const height = container.clientHeight;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
    renderer.setSize(width, height);
    const rawDpr = window.devicePixelRatio || 1;
    const initDpr =
      perfModeRef.current === 'ultra'
        ? Math.min(rawDpr, 1.5)
        : perfModeRef.current === 'battery'
          ? 0.75
          : Math.min(rawDpr, 1.0);
    renderer.setPixelRatio(initDpr);
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const uniforms = {
      u_time: { value: 0.0 },
      u_valence: { value: 0.5 },
      u_energy: { value: 0.5 },
      u_bass: { value: 0.0 },
      u_mid: { value: 0.0 },
      u_colorA: { value: new THREE.Vector3(...currents.current.cA) },
      u_colorB: { value: new THREE.Vector3(...currents.current.cB) },
      u_colorC: { value: new THREE.Vector3(...currents.current.cC) },
      u_resolution: { value: new THREE.Vector2(width, height) },
    };

    const geometry = new THREE.PlaneGeometry(2, 2);
    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });

    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let lastTime = performance.now();
    let lastDrawTime = 0;
    let animationId = 0;

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      renderer.setSize(w, h);
      uniforms.u_resolution.value.set(w, h);
    };

    window.addEventListener('resize', handleResize);

    const animate = (now: number) => {
      if (document.hidden && !prefersReduced) {
        animationId = 0;
        return;
      }

      const mode = perfModeRef.current;
      // Frame pacing: 120Hz uncapped in Ultra while playing; throttle paused calm drift or Battery Saver
      const minFrameMs = !isPlayingRef.current
        ? 40
        : mode === 'ultra'
          ? 0
          : mode === 'battery'
            ? 33
            : 16;

      if (minFrameMs > 0 && now - lastDrawTime < minFrameMs) {
        if (!prefersReduced) {
          animationId = requestAnimationFrame(animate);
        }
        return;
      }

      const dt = Math.min(Math.max((now - lastTime) / 1000, 0.001), 0.1);
      lastTime = now;
      lastDrawTime = now;

      // ~900ms exponential crossfade for track palette & mood
      const dampColor = 1 - Math.exp(-3.1 * dt);
      const dampFreq = 1 - Math.exp(-12.5 * dt);

      currents.current.valence += (targets.current.valence - currents.current.valence) * dampColor;
      currents.current.energy += (targets.current.energy - currents.current.energy) * dampColor;
      currents.current.bass += (targets.current.bass - currents.current.bass) * dampFreq;
      currents.current.mid += (targets.current.mid - currents.current.mid) * dampFreq;

      for (let i = 0; i < 3; i++) {
        currents.current.cA[i] += (targets.current.cA[i] - currents.current.cA[i]) * dampColor;
        currents.current.cB[i] += (targets.current.cB[i] - currents.current.cB[i]) * dampColor;
        currents.current.cC[i] += (targets.current.cC[i] - currents.current.cC[i]) * dampColor;
      }

      // Soften drift into calm motion when paused; subtly accelerate with energy + sub-bass on play
      const driftVel = isPlayingRef.current
        ? 0.18 + currents.current.energy * 0.34 + currents.current.bass * 0.22
        : 0.07;

      uniforms.u_time.value += prefersReduced ? 0 : dt * driftVel;
      uniforms.u_valence.value = currents.current.valence;
      uniforms.u_energy.value = currents.current.energy;
      uniforms.u_bass.value = currents.current.bass;
      uniforms.u_mid.value = currents.current.mid;
      uniforms.u_colorA.value.set(...currents.current.cA);
      uniforms.u_colorB.value.set(...currents.current.cB);
      uniforms.u_colorC.value.set(...currents.current.cC);

      renderer.render(scene, camera);

      if (!prefersReduced && !document.hidden) {
        animationId = requestAnimationFrame(animate);
      } else {
        animationId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        if (animationId) cancelAnimationFrame(animationId);
        animationId = 0;
      } else if (!prefersReduced && !animationId) {
        lastTime = performance.now();
        animationId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    animationId = requestAnimationFrame(animate);

    return () => {
      if (animationId) cancelAnimationFrame(animationId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('resize', handleResize);
      rendererRef.current = null;
      renderer.dispose();
      geometry.dispose();
      material.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 -z-10 pointer-events-none overflow-hidden"
    />
  );
};
