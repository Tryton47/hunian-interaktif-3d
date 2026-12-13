import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { SSAOPass } from "three/addons/postprocessing/SSAOPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ZONES, ZONE_MAP } from "./township/data.js";
import { createWorld } from "./township/world.js";
import { createActors } from "./township/actors.js";

/* =========================================================
   Haven Township — interactive masterplan scene
   ========================================================= */

const clamp = THREE.MathUtils.clamp;

export function createTownshipScene(canvas, options = {}) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobileQuery = window.matchMedia("(max-width: 780px)");

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  // Push fog far to the outer horizon so the township stays crisp and clear
  scene.fog = new THREE.Fog(0xe6ece2, 360, 920);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);

  // Environment for realistic reflections (glass/water/metal)
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTex = pmrem.fromScene(envScene, 0.04).texture;
  scene.environment = envTex;
  envScene.dispose();

  // Post-processing (subtle archviz polish)
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const ssaoPass = new SSAOPass(scene, camera, 1, 1);
  ssaoPass.kernelRadius = 0.6;
  ssaoPass.minDistance = 0.0015;
  ssaoPass.maxDistance = 0.08;
  ssaoPass.output = SSAOPass.OUTPUT.Default;
  composer.addPass(ssaoPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.06, 0.35, 0.96);
  composer.addPass(bloomPass);
  if (mobileQuery.matches) {
    ssaoPass.enabled = false;
    bloomPass.strength = 0.04;
  }

  /* ---------------- sky ---------------- */
  const skyUniforms = {
    topColor: { value: new THREE.Color(0xb8ced2) },
    bottomColor: { value: new THREE.Color(0xf3ecda) },
    offset: { value: 24 },
    exponent: { value: 0.75 },
  };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(520, 32, 18),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      vertexShader: `
        varying vec3 vWorld;
        void main() {
          vWorld = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 bottomColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorld;
        void main() {
          float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y;
          gl_FragColor = vec4(mix(bottomColor, topColor, pow(max(h, 0.0), exponent)), 1.0);
        }
      `,
    }),
  );
  scene.add(sky);

  /* ---------------- lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xf6f1e4, 0x7d735e, 0.72);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff5e0, 2.85);
  sun.position.set(62, 108, 48);
  sun.target.position.set(0, 0, -12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 300;
  sun.shadow.camera.left = -95;
  sun.shadow.camera.right = 95;
  sun.shadow.camera.top = 100;
  sun.shadow.camera.bottom = -105;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.28;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0xc4d8e2, 0.42);
  fill.position.set(-70, 45, -60);
  scene.add(fill);

  const bounce = new THREE.DirectionalLight(0xffe3bf, 0.18);
  bounce.position.set(0, -20, 60);
  scene.add(bounce);

  /* ---------------- world + actors ---------------- */
  const world = createWorld();
  scene.add(world.root);
  const actors = createActors({ root: world.root, refs: world.refs, zones: world.zones });

  /* ---------------- floating pollen ---------------- */
  let pollen = null;
  let pollenBase = null;
  if (!reduceMotion) {
    const count = 180;
    pollenBase = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 1) {
      pollenBase[i * 3] = (Math.random() - 0.5) * 150;
      pollenBase[i * 3 + 1] = 1 + Math.random() * 26;
      pollenBase[i * 3 + 2] = -85 + Math.random() * 145;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pollenBase.slice(), 3));
    pollen = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xfff4da,
        size: 0.16,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    );
    pollen.frustumCulled = false;
    scene.add(pollen);
  }

  /* ---------------- camera state ---------------- */
  // orbit is the smoothed state that actually drives the camera;
  // goal is what input and flights write to. Every frame orbit eases toward goal.
  const orbit = {
    target: new THREE.Vector3(0, 0, -6),
    azimuth: 0.18,
    polar: 0.94,
    distance: 168,
  };
  const goal = {
    target: orbit.target.clone(),
    azimuth: orbit.azimuth,
    polar: orbit.polar,
    distance: orbit.distance,
  };
  const overview = () => {
    const m = mobileQuery.matches || canvas.clientWidth < 780;
    return m
      ? { pos: [0, 120, 200], target: [2, 0, -6], fov: 50 }
      : { pos: [-4, 100, 152], target: [-14, 0, -6], fov: 40 };
  };

  let flight = null;
  let spin = 0;

  const applyOrbit = () => {
    const sp = Math.sin(orbit.polar);
    camera.position.set(
      orbit.target.x + orbit.distance * sp * Math.sin(orbit.azimuth),
      orbit.target.y + orbit.distance * Math.cos(orbit.polar),
      orbit.target.z + orbit.distance * sp * Math.cos(orbit.azimuth),
    );
    camera.lookAt(orbit.target);
  };

  // exponential ease that behaves the same at 30fps and 144fps
  const easeTo = (dt, rate) => 1 - Math.exp(-dt * rate);

  const dampOrbit = (dt) => {
    orbit.target.lerp(goal.target, easeTo(dt, 6.4));
    orbit.azimuth += (goal.azimuth - orbit.azimuth) * easeTo(dt, 8.5);
    orbit.polar += (goal.polar - orbit.polar) * easeTo(dt, 8.5);
    orbit.distance += (goal.distance - orbit.distance) * easeTo(dt, 6.0);
  };

  const syncOrbit = (pos, target) => {
    const off = new THREE.Vector3().subVectors(pos, target);
    const d = off.length() || 1;
    orbit.target.copy(target);
    orbit.distance = d;
    orbit.polar = Math.acos(clamp(off.y / d, -1, 1));
    orbit.azimuth = Math.atan2(off.x, off.z);
    goal.target.copy(orbit.target);
    goal.distance = orbit.distance;
    goal.polar = orbit.polar;
    goal.azimuth = orbit.azimuth;
  };

  // stop a flight without snapping: keep the exact camera pose we are at
  const settle = () => {
    if (!flight) return;
    flight = null;
    syncOrbit(camera.position, orbit.target);
  };

  const startFlight = (pos, target, fov = 40, arc = 1) => {
    const fromPos = camera.position.clone();
    const toPos = new THREE.Vector3(...pos);
    const toTarget = new THREE.Vector3(...target);
    const dist = fromPos.distanceTo(toPos);
    // lift the path so long moves sweep over the township instead of sliding through it
    const mid = fromPos.clone().add(toPos).multiplyScalar(0.5);
    mid.y += Math.min(dist * 0.3, 54) * arc;
    const side = new THREE.Vector3().subVectors(toPos, fromPos).cross(new THREE.Vector3(0, 1, 0));
    if (side.lengthSq() > 0.0001) {
      mid.addScaledVector(side.normalize(), Math.min(dist * 0.12, 18) * arc);
    }
    flight = {
      curve: new THREE.QuadraticBezierCurve3(fromPos, mid, toPos),
      fromTarget: orbit.target.clone(),
      toTarget,
      fromFov: camera.fov,
      toFov: fov,
      t: 0,
      dur: reduceMotion ? 0.001 : clamp(0.95 + dist * 0.0055, 1.1, 1.9),
    };
  };

  let activeZone = null;
  let autoRotate = !reduceMotion;
  let lastInteraction = performance.now();
  let running = true;
  let hovered = null;
  let disposed = false;
  let frame = 0;
  let mood = "day";

  const overviewNow = () => {
    const o = overview();
    startFlight(o.pos, o.target, o.fov);
    activeZone = null;
    lastInteraction = performance.now();
  };

  /* ---------------- resize ---------------- */
  const resize = () => {
    const w = canvas.clientWidth || 1;
    const h = canvas.clientHeight || 1;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    ssaoPass.setSize(w, h);
    bloomPass.setSize(w, h);
    camera.aspect = w / h;
    if (!flight && !activeZone) {
      const o = overview();
      camera.fov = o.fov;
      syncOrbit(new THREE.Vector3(...o.pos), new THREE.Vector3(...o.target));
    }
    camera.updateProjectionMatrix();
    applyOrbit();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  overviewNow();
  flight.t = 0;
  // start from overview instantly
  camera.position.set(...overview().pos);
  orbit.target.set(...overview().target);
  camera.fov = overview().fov;
  camera.updateProjectionMatrix();
  camera.lookAt(orbit.target);
  flight = null;

  /* ---------------- interaction ---------------- */
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const pointer = new THREE.Vector2();
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hitPoint = new THREE.Vector3();
  const pointers = new Map();
  let dragging = false;
  let dragMoved = 0;
  let lastX = 0;
  let lastY = 0;
  let pinchDist = 0;
  let hoverQueued = false;
  let hoverLast = 0;
  let downTime = 0;

  const onSelect = options.onSelect || (() => {});
  const onHover = options.onHover || (() => {});
  const onMarkers = options.onMarkers || (() => {});
  const onFocusChange = options.onFocusChange || (() => {});

  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(e.clientX - r.left, e.clientY - r.top);
    ndc.set((pointer.x / r.width) * 2 - 1, -(pointer.y / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
  };

  const findZoneAt = (e) => {
    setPointer(e);
    const hits = raycaster.intersectObjects(world.pickables, false);
    for (const h of hits) {
      if (h.object.userData.zone) return h.object.userData.zone;
    }
    if (raycaster.ray.intersectPlane(plane, hitPoint)) {
      let best = null;
      let bestD = Infinity;
      for (const z of ZONES) {
        const dx = hitPoint.x - z.center[0];
        const dz = hitPoint.z - z.center[2];
        const d = Math.hypot(dx, dz);
        if (d < z.radius * 1.25 && d < bestD) {
          best = z.id;
          bestD = d;
        }
      }
      return best;
    }
    return null;
  };

  const doHover = (e) => {
    const id = findZoneAt(e);
    if (id !== hovered) {
      hovered = id;
      onHover(id ? ZONE_MAP[id] : null, id ? pointer : null);
      canvas.style.cursor = id ? "pointer" : "grab";
    } else if (id) {
      onHover(ZONE_MAP[id], pointer);
    }
  };

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    canvas.setPointerCapture?.(e.pointerId);
    if (pointers.size === 1) {
      dragging = true;
      dragMoved = 0;
      lastX = e.clientX;
      lastY = e.clientY;
      downTime = performance.now();
      lastInteraction = performance.now();
      settle();
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      dragging = false;
      settle();
    }
  };

  const onPointerMove = (e) => {
    if (pointers.has(e.pointerId)) {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) {
        goal.distance = clamp(goal.distance * (pinchDist / d), 48, 240);
        pinchDist = d;
        lastInteraction = performance.now();
      }
      return;
    }
    if (dragging) {
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      dragMoved += Math.abs(dx) + Math.abs(dy);
      goal.azimuth -= dx * 0.0042;
      goal.polar = clamp(goal.polar + dy * 0.0032, 0.22, Math.PI / 2.3);
      lastInteraction = performance.now();
    } else {
      pointer.set(e.clientX, e.clientY);
      const r = canvas.getBoundingClientRect();
      const now = performance.now();
      if (now - hoverLast > 70) {
        hoverLast = now;
        hoverQueued = true;
      }
    }
  };

  const onPointerUp = (e) => {
    const wasDrag = dragMoved;
    const dt = performance.now() - downTime;
    pointers.delete(e.pointerId);
    if (pointers.size === 0) {
      dragging = false;
      pinchDist = 0;
    }
    if (wasDrag < 7 && dt < 500) {
      const id = findZoneAt(e);
      if (id) {
        onSelect(id);
      } else {
        onSelect(null);
      }
    }
  };

  const onPointerLeave = () => {
    if (hovered) {
      hovered = null;
      onHover(null, null);
    }
    canvas.style.cursor = "grab";
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  canvas.style.cursor = "grab";

  const onVisibility = () => {
    running = !document.hidden;
  };
  document.addEventListener("visibilitychange", onVisibility);
  const io = new IntersectionObserver(
    (entries) => {
      running = entries[0]?.isIntersecting ?? true;
    },
    { threshold: 0.01 },
  );
  io.observe(canvas);

  /* ---------------- mood ---------------- */
  const setMood = (next) => {
    mood = next === "dusk" ? "dusk" : "day";
    if (mood === "dusk") {
      skyUniforms.topColor.value.setHex(0x2f4766);
      skyUniforms.bottomColor.value.setHex(0xf2b07a);
      skyUniforms.exponent.value = 0.58;
      scene.fog.color.setHex(0xe8c19a);
      scene.fog.near = 320;
      scene.fog.far = 880;
      sun.position.set(95, 28, 30);
      sun.color.setHex(0xffa85a);
      sun.intensity = 2.4;
      hemi.color.setHex(0x9bb4d8);
      hemi.groundColor.setHex(0x4a3f35);
      hemi.intensity = 0.42;
      fill.color.setHex(0x7fa0c8);
      fill.intensity = 0.45;
      bounce.color.setHex(0xffc48a);
      bounce.intensity = 0.14;
      world.mats.lampGlass.emissiveIntensity = 2.2;
      world.mats.glass.emissive.setHex(0xffc98a);
      world.mats.glass.emissiveIntensity = 0.38;
      if (world.mats.windowLit) world.mats.windowLit.emissiveIntensity = 1.1;
      renderer.toneMappingExposure = 1.02;
      bloomPass.strength = 0.18;
      bloomPass.threshold = 0.88;
      bloomPass.radius = 0.48;
      ssaoPass.kernelRadius = 0.5;
    } else {
      skyUniforms.topColor.value.setHex(0xb8ced2);
      skyUniforms.bottomColor.value.setHex(0xf3ecda);
      skyUniforms.exponent.value = 0.75;
      scene.fog.color.setHex(0xe6ece2);
      scene.fog.near = 360;
      scene.fog.far = 920;
      sun.position.set(62, 108, 48);
      sun.color.setHex(0xfff5e0);
      sun.intensity = 2.85;
      hemi.color.setHex(0xf6f1e4);
      hemi.groundColor.setHex(0x7d735e);
      hemi.intensity = 0.72;
      fill.color.setHex(0xc4d8e2);
      fill.intensity = 0.42;
      bounce.color.setHex(0xffe3bf);
      bounce.intensity = 0.18;
      world.mats.lampGlass.emissiveIntensity = 0.18;
      world.mats.glass.emissive.setHex(0x000000);
      world.mats.glass.emissiveIntensity = 0;
      if (world.mats.windowLit) world.mats.windowLit.emissiveIntensity = 0.0;
      renderer.toneMappingExposure = 1.04;
      bloomPass.strength = 0.06;
      bloomPass.threshold = 0.96;
      bloomPass.radius = 0.35;
      ssaoPass.kernelRadius = 0.6;
    }
  };

  /* ---------------- markers ---------------- */
  const markerVec = new THREE.Vector3();
  const emitMarkers = () => {
    const out = [];
    for (const z of ZONES) {
      markerVec.set(z.center[0], z.center[1] + 1.5, z.center[2]).project(camera);
      const x = (markerVec.x * 0.5 + 0.5) * 100;
      const y = (-markerVec.y * 0.5 + 0.5) * 100;
      const visible =
        markerVec.z < 1 &&
        x > 1 &&
        x < 99 &&
        y > 4 &&
        y < 96;
      out.push({ id: z.id, x, y, visible, active: activeZone === z.id });
    }
    onMarkers(out);
  };

  /* ---------------- API ---------------- */
  const focusZone = (id, opts = {}) => {
    const z = ZONE_MAP[id];
    if (!z) return;
    activeZone = id;
    autoRotate = false;
    startFlight(z.camera, z.target, mobileQuery.matches ? 46 : 38, 0.45);
    lastInteraction = performance.now();
    onFocusChange(z);
    if (opts.select) onSelect(id);
  };

  const resetView = () => {
    activeZone = null;
    autoRotate = !reduceMotion;
    overviewNow();
    onFocusChange(null);
  };

  const zoomBy = (factor) => {
    settle();
    goal.distance = clamp(goal.distance * factor, 46, 240);
    lastInteraction = performance.now();
  };

  // opening sweep: pull the camera back high, then glide down onto the masterplan
  const intro = () => {
    if (reduceMotion) return;
    const o = overview();
    const toTarget = new THREE.Vector3(...o.target);
    const toPos = new THREE.Vector3(...o.pos);
    const from = toPos.clone();
    from.y += 44;
    from.z += 34;
    if (!mobileQuery.matches) from.x += 30;
    camera.position.copy(from);
    orbit.target.copy(toTarget);
    goal.target.copy(toTarget);
    camera.fov = o.fov + 7;
    camera.updateProjectionMatrix();
    camera.lookAt(orbit.target);
    startFlight(o.pos, o.target, o.fov, 0.18);
    flight.dur = 2.5;
  };

  /* ---------------- animate ---------------- */
  const clock = new THREE.Clock();
  let markersTick = 0;

  const animate = () => {
    if (disposed) return;
    requestAnimationFrame(animate);
    if (!running) return;

    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    frame += 1;

    if (flight) {
      flight.t += dt;
      const p = Math.min(flight.t / flight.dur, 1);
      const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
      flight.curve.getPoint(e, camera.position);
      orbit.target.lerpVectors(flight.fromTarget, flight.toTarget, e);
      goal.target.copy(orbit.target);
      camera.fov = THREE.MathUtils.lerp(flight.fromFov, flight.toFov, e);
      camera.updateProjectionMatrix();
      camera.lookAt(orbit.target);
      if (p >= 1) {
        const toPos = flight.curve.getPoint(1);
        const toTarget = flight.toTarget.clone();
        flight = null;
        syncOrbit(toPos, toTarget);
        applyOrbit();
      }
    } else {
      const idle =
        !dragging && !activeZone && autoRotate && performance.now() - lastInteraction > 2000;
      // ramp the drift in and out so the world never starts or stops with a jolt
      spin += ((idle ? 1 : 0) - spin) * easeTo(dt, 1.4);
      if (spin > 0.001) goal.azimuth += dt * 0.04 * spin;
      dampOrbit(dt);
      applyOrbit();
    }

    actors.update(t, dt);

    // water drifts and breathes, lamps warm up with a soft flicker at dusk
    const water = world.mats.water;
    if (water && water.map) {
      water.map.offset.x = (t * 0.009) % 1;
      water.map.offset.y = (t * 0.0042) % 1;
      if (water.normalMap) {
        water.normalMap.offset.x = (t * 0.013) % 1;
        water.normalMap.offset.y = (t * -0.008) % 1;
      }
      water.opacity = 0.86 + Math.sin(t * 0.9) * 0.03;
    }
    if (mood === "dusk") {
      world.mats.lampGlass.emissiveIntensity =
        1.62 + Math.sin(t * 2.6) * 0.1 + Math.sin(t * 7.3 + 1.2) * 0.04;
    }

    // shadows follow the moving crowd, but 30fps is plenty
    if (frame % 2 === 0) renderer.shadowMap.needsUpdate = true;

    if (pollen) {
      const pos = pollen.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 1) {
        const ix = i * 3;
        pos.array[ix] = pollenBase[ix] + Math.sin(t * 0.12 + i * 0.7) * 1.4;
        pos.array[ix + 1] = pollenBase[ix + 1] + Math.sin(t * 0.24 + i) * 0.5;
        pos.array[ix + 2] = pollenBase[ix + 2] + Math.cos(t * 0.1 + i * 0.5) * 1.2;
      }
      pos.needsUpdate = true;
      pollen.material.opacity = 0.36 + Math.sin(t * 0.6) * 0.1;
      pollen.rotation.y = t * 0.004;
    }

    if (hoverQueued) {
      hoverQueued = false;
      doHover({ clientX: lastPointerEventX, clientY: lastPointerEventY });
    }

    composer.render();

    markersTick += 1;
    if (markersTick === 1 || markersTick % 5 === 0) emitMarkers();
  };

  // hover needs the last pointer coords; keep a light reference
  let lastPointerEventX = 0;
  let lastPointerEventY = 0;
  const trackPointer = (e) => {
    lastPointerEventX = e.clientX;
    lastPointerEventY = e.clientY;
  };
  canvas.addEventListener("pointermove", trackPointer, { passive: true });

  if (window.matchMedia("(pointer: fine)").matches) {
    canvas.addEventListener("wheel", (e) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        zoomBy(e.deltaY > 0 ? 1.08 : 0.92);
      }
    }, { passive: false });
  }

  animate();

  const api = {
    focusZone,
    resetView,
    zoomBy,
    intro,
    setMood,
    getMood: () => mood,
    getActive: () => activeZone,
    dispose() {
      disposed = true;
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvas.removeEventListener("pointermove", trackPointer);
      actors.dispose();
      world.geos.forEach((g) => g.dispose());
      Object.values(world.mats).forEach((m) => {
        if (m.map) m.map.dispose();
        if (m.normalMap) m.normalMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        m.dispose();
      });
      sky.geometry.dispose();
      sky.material.dispose();
      if (pollen) {
        pollen.geometry.dispose();
        pollen.material.dispose();
      }
      envTex.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };

  return api;
}
