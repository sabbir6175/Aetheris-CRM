import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface ThreeBackdropProps {
  variant?: 'hero' | 'ambient';
}

const _vec3 = new THREE.Vector3();

export function ThreeBackdrop({ variant = 'hero' }: ThreeBackdropProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)',
    ).matches;

    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8fafc);
    scene.fog = new THREE.FogExp2(0xf8fafc, variant === 'hero' ? 0.036 : 0.052);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 100);
    camera.position.set(0, 0.4, variant === 'hero' ? 9.2 : 11);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    renderer.setSize(width, height);
    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04,
    ).texture;
    scene.environment = envTexture;
    pmremGenerator.dispose();

    // Studio lighting rig with warm key + cool mint hemisphere + emerald rim
    const hemiLight = new THREE.HemisphereLight(0xd1fae5, 0xf8fafc, 1.35);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 1.9);
    keyLight.position.set(6, 7, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x10b981, 1.45);
    rimLight.position.set(-6, -3, 4);
    scene.add(rimLight);

    // Composite multi-part 3D procedural sculpture (6 distinct parts)
    const sculpture = new THREE.Group();
    const baseX = variant === 'hero' ? -3.1 : 3.4;
    const baseY = variant === 'hero' ? 0.35 : -0.3;
    const baseZ = variant === 'hero' ? -0.5 : -2.2;
    sculpture.position.set(baseX, baseY, baseZ);

    const coreGeo = new THREE.IcosahedronGeometry(0.95, 1);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: 0x059669,
      metalness: 0.18,
      roughness: 0.24,
      clearcoat: 1.0,
      clearcoatRoughness: 0.14,
      flatShading: true,
      transparent: true,
      opacity: 0.22,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    sculpture.add(coreMesh);

    const cageGeo = new THREE.IcosahedronGeometry(1.36, 1);
    const cageMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      wireframe: true,
      transparent: true,
      opacity: 0.28,
      roughness: 0.48,
      metalness: 0.62,
    });
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    sculpture.add(cageMesh);

    const ringGeo1 = new THREE.TorusGeometry(2.05, 0.026, 16, 96);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: 0x047857,
      metalness: 0.88,
      roughness: 0.18,
      transparent: true,
      opacity: 0.42,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(Math.PI / 3, Math.PI / 6, 0);
    sculpture.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(2.55, 0.02, 16, 96);
    const ringMat2 = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      metalness: 0.82,
      roughness: 0.22,
      transparent: true,
      opacity: 0.45,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(-Math.PI / 4, Math.PI / 3, 0);
    sculpture.add(ring2);

    const haloGeo = new THREE.TorusGeometry(1.68, 0.016, 12, 72);
    const haloMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      metalness: 0.72,
      roughness: 0.3,
      transparent: true,
      opacity: 0.32,
    });
    const haloRing = new THREE.Mesh(haloGeo, haloMat);
    haloRing.rotation.set(Math.PI / 2, 0, Math.PI / 5);
    sculpture.add(haloRing);

    const nodeCount = 28;
    const nodeGeo = new THREE.OctahedronGeometry(0.075, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0x059669,
      metalness: 0.55,
      roughness: 0.28,
      transparent: true,
      opacity: 0.65,
    });
    const nodeInstances = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < nodeCount; i++) {
      const angle = (i / nodeCount) * Math.PI * 2;
      const radius = 2.05 + (i % 2) * 0.5;
      dummy.position.set(
        Math.cos(angle) * radius,
        Math.sin(angle * 2) * 0.45,
        Math.sin(angle) * radius,
      );
      const scale = 0.85 + (i % 3) * 0.15;
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      nodeInstances.setMatrixAt(i, dummy.matrix);
    }
    nodeInstances.computeBoundingSphere();
    sculpture.add(nodeInstances);

    scene.add(sculpture);

    // Subtle spatial emerald particle field
    const particleCount = variant === 'hero' ? 320 : 180;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 22;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12 - 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: 0x10b981,
      size: 0.065,
      transparent: true,
      opacity: variant === 'hero' ? 0.36 : 0.22,
      sizeAttenuation: true,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let pointerX = 0;
    let pointerY = 0;
    let scrollProgress = 0;

    const updateScroll = () => {
      const maxScroll = Math.max(
        1,
        document.documentElement.scrollHeight - window.innerHeight,
      );
      scrollProgress = Math.min(1, Math.max(0, window.scrollY / maxScroll));
    };
    updateScroll();

    const handlePointerMove = (e: PointerEvent) => {
      pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      pointerY = -(e.clientY / window.innerHeight) * 2 + 1;
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('scroll', updateScroll, { passive: true });

    const handleResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      updateScroll();
    };
    window.addEventListener('resize', handleResize);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.1);
      const elapsed = clock.getElapsedTime();

      if (!prefersReducedMotion) {
        coreMesh.rotation.y += delta * 0.22;
        coreMesh.rotation.x += delta * 0.09;
        cageMesh.rotation.y -= delta * 0.13;
        ring1.rotation.z += delta * 0.16;
        ring2.rotation.x -= delta * 0.12;
        haloRing.rotation.y += delta * 0.14;
        nodeInstances.rotation.y += delta * 0.2;
        particles.rotation.y = elapsed * 0.018;
        particles.position.y = Math.sin(elapsed * 0.45) * 0.18;

        // Scroll path: smoothly travel from LEFT (-3.6) → CENTER (0) → RIGHT (+3.6)
        // plus a gentle continuous sine drift when near top of short pages
        const span = variant === 'hero' ? 3.8 : 3.4;
        const scrollX =
          scrollProgress <= 0.5
            ? THREE.MathUtils.lerp(-span, 0, scrollProgress * 2)
            : THREE.MathUtils.lerp(0, span, (scrollProgress - 0.5) * 2);
        const scrollY = Math.sin(scrollProgress * Math.PI * 2) * 0.55;
        const scrollZ = baseZ + Math.sin(scrollProgress * Math.PI) * 0.9;

        _vec3.set(
          scrollX + pointerX * 0.35 + Math.sin(elapsed * 0.28) * 0.18,
          baseY + scrollY + pointerY * 0.25,
          scrollZ,
        );
        sculpture.position.x = THREE.MathUtils.damp(
          sculpture.position.x,
          _vec3.x,
          3.2,
          delta,
        );
        sculpture.position.y = THREE.MathUtils.damp(
          sculpture.position.y,
          _vec3.y,
          3.2,
          delta,
        );
        sculpture.position.z = THREE.MathUtils.damp(
          sculpture.position.z,
          _vec3.z,
          3.0,
          delta,
        );
        sculpture.rotation.z = THREE.MathUtils.damp(
          sculpture.rotation.z,
          (scrollProgress - 0.5) * 0.38,
          2.6,
          delta,
        );
      }

      renderer.render(scene, camera);

      if (prefersReducedMotion) {
        return;
      }
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', handleResize);

      coreGeo.dispose();
      coreMat.dispose();
      cageGeo.dispose();
      cageMat.dispose();
      ringGeo1.dispose();
      ringMat1.dispose();
      ringGeo2.dispose();
      ringMat2.dispose();
      haloGeo.dispose();
      haloMat.dispose();
      nodeGeo.dispose();
      nodeMat.dispose();
      particleGeo.dispose();
      particleMat.dispose();
      envTexture.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [variant]);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    />
  );
}
