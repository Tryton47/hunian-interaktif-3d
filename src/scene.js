import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ZONES, ZONE_MAP } from "./township/data.js";
import { createWorld } from "./township/world.js";
import { createActors } from "./township/actors.js";
import { loadOptionalHDR } from "./township/assets.js";

/* =========================================================
   Haven Township — interactive masterplan scene
   ========================================================= */

const clamp = THREE.MathUtils.clamp;

export function createTownshipScene(canvas, options = {}) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobileQuery = window.matchMedia("(max-width: 900px)");
  const isMobile = mobileQuery.matches;
  const lowPower = isMobile || (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isMobile,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  // Push fog far to the outer horizon so the township stays crisp and clear
  scene.fog = new THREE.Fog(0xdbe5dc, 380, 950);

  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 900);

  // Environment for realistic reflections (glass/water/metal) without washing out matte surfaces
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  let envTex = pmrem.fromScene(envScene, 0.04).texture;
  let dayHdr = null;
  let duskHdr = null;
  scene.environment = envTex;
  scene.environmentIntensity = 0.35;
  envScene.dispose();

  // Automatically upgrade reflections if user places public/env/day.hdr or dusk.hdr
  loadOptionalHDR("/env/day.hdr", pmrem).then((tex) => {
    if (!tex || disposed) return;
    dayHdr = tex;
    if (mood === "day") {
      scene.environment = dayHdr;
      scene.environmentIntensity = 0.85;
    }
  });
  loadOptionalHDR("/env/dusk.hdr", pmrem).then((tex) => {
    if (!tex || disposed) return;
    duskHdr = tex;
    if (mood === "dusk") {
      scene.environment = duskHdr;
      scene.environmentIntensity = 0.75;
    }
  });

  // Post-processing: crisp render + subtle bloom + proper ACES/sRGB OutputPass
  const composer = new EffectComposer(renderer);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.06, 0.35, 0.96);
  bloomPass.enabled = !lowPower;
  composer.addPass(bloomPass);
  if (isMobile) {
    bloomPass.strength = 0.04;
  }
  composer.addPass(new OutputPass());

  /* ---------------- sky ---------------- */
  const skyUniforms = {
    topColor: { value: new THREE.Color(0x7ca7c7) },
    bottomColor: { value: new THREE.Color(0xe6eff0) },
    sunDir: { value: new THREE.Vector3(62, 108, 48).normalize() },
    sunColor: { value: new THREE.Color(0xfff6e0) },
    offset: { value: 24 },
    exponent: { value: 0.72 },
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
        uniform vec3 sunDir;
        uniform vec3 sunColor;
        uniform float offset;
        uniform float exponent;
        varying vec3 vWorld;
        void main() {
          vec3 dir = normalize(vWorld);
          float h = normalize(vWorld + vec3(0.0, offset, 0.0)).y;
          vec3 col = mix(bottomColor, topColor, pow(max(h, 0.0), exponent));
          float sunDot = max(dot(dir, normalize(sunDir)), 0.0);
          col += sunColor * pow(sunDot, 24.0) * 0.25;
          col += sunColor * smoothstep(0.996, 0.9994, sunDot) * 0.85;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  scene.add(sky);

  /* ---------------- lights ---------------- */
  const hemi = new THREE.HemisphereLight(0xdce9f2, 0x455238, 0.45);
  scene.add(hemi);

  const sun = new THREE.DirectionalLight(0xfff4db, 2.45);
  sun.position.set(62, 108, 48);
  sun.target.position.set(0, 0, -12);
  sun.castShadow = true;
  const shadowRes = isMobile ? 1024 : 2048;
  sun.shadow.mapSize.set(shadowRes, shadowRes);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 280;
  sun.shadow.camera.left = -82;
  sun.shadow.camera.right = 82;
  sun.shadow.camera.top = 92;
  sun.shadow.camera.bottom = -92;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.28;
  sun.shadow.radius = 2;
  scene.add(sun);
  scene.add(sun.target);

  const fill = new THREE.DirectionalLight(0xaac4d8, 0.28);
  fill.position.set(-70, 45, -60);
  scene.add(fill);

  const bounce = new THREE.DirectionalLight(0xffdfb8, 0.1);
  bounce.position.set(0, -20, 60);
  scene.add(bounce);

  // Subtle architectural highlight light that tracks the focused zone
  const focusLight = new THREE.PointLight(0xfff1d6, 0, 52, 1.5);
  focusLight.position.set(0, 18, 0);
  scene.add(focusLight);
  let focusLightTargetIntensity = 0;
  let duskLightTarget = 0;
  let duskLightCur = 0;

  /* ---------------- world + actors ---------------- */
  const world = createWorld();
  scene.add(world.root);
  const actors = createActors({ root: world.root, refs: world.refs, zones: world.zones });

  /* ---------------- floating pollen ---------------- */
  let pollen = null;
  let pollenBase = null;
  if (!reduceMotion) {
    const count = isMobile ? 70 : 180;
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
      ? { pos: [0, 88, 142], target: [2, 0, 12], fov: 44 }
      : { pos: [-6, 62, 104], target: [-12, 0, 14], fov: 36 };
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
      skyUniforms.topColor.value.setHex(0x1b2b47);
      skyUniforms.bottomColor.value.setHex(0xe5834e);
      skyUniforms.sunDir.value.set(95, 24, 30).normalize();
      skyUniforms.sunColor.value.setHex(0xffb46e);
      skyUniforms.exponent.value = 0.56;
      scene.fog.color.setHex(0xc97c57);
      scene.fog.near = 340;
      scene.fog.far = 900;
      scene.environment = duskHdr || envTex;
      scene.environmentIntensity = duskHdr ? 0.75 : 0.18;
      sun.position.set(95, 24, 30);
      sun.color.setHex(0xff8d45);
      sun.intensity = 2.65;
      hemi.color.setHex(0x5c7aa6);
      hemi.groundColor.setHex(0x26201a);
      hemi.intensity = 0.32;
      fill.color.setHex(0x4e6c94);
      fill.intensity = 0.32;
      bounce.color.setHex(0xffb478);
      bounce.intensity = 0.08;
      world.mats.lampGlass.emissiveIntensity = 2.8;
      world.mats.glass.emissive.setHex(0xffb970);
      world.mats.glass.emissiveIntensity = 0.45;
      if (world.mats.windowLit) world.mats.windowLit.emissiveIntensity = 1.55;
      duskLightTarget = 16;
      actors.setMood?.("dusk");
      renderer.toneMappingExposure = 0.95;
      bloomPass.enabled = true;
      bloomPass.strength = isMobile ? 0.14 : 0.2;
      bloomPass.threshold = 0.85;
      bloomPass.radius = 0.5;
    } else {
      skyUniforms.topColor.value.setHex(0x7ca7c7);
      skyUniforms.bottomColor.value.setHex(0xe6eff0);
      skyUniforms.sunDir.value.set(62, 108, 48).normalize();
      skyUniforms.sunColor.value.setHex(0xfff6e0);
      skyUniforms.exponent.value = 0.72;
      scene.fog.color.setHex(0xdbe5dc);
      scene.fog.near = 380;
      scene.fog.far = 950;
      scene.environment = dayHdr || envTex;
      scene.environmentIntensity = dayHdr ? 0.85 : 0.35;
      sun.position.set(62, 108, 48);
      sun.color.setHex(0xfff4db);
      sun.intensity = 2.45;
      hemi.color.setHex(0xdce9f2);
      hemi.groundColor.setHex(0x455238);
      hemi.intensity = 0.45;
      fill.color.setHex(0xaac4d8);
      fill.intensity = 0.28;
      bounce.color.setHex(0xffdfb8);
      bounce.intensity = 0.1;
      world.mats.lampGlass.emissiveIntensity = 0.15;
      world.mats.glass.emissive.setHex(0x000000);
      world.mats.glass.emissiveIntensity = 0;
      if (world.mats.windowLit) world.mats.windowLit.emissiveIntensity = 0.0;
      duskLightTarget = 0;
      actors.setMood?.("day");
      renderer.toneMappingExposure = 0.96;
      bloomPass.enabled = !lowPower;
      bloomPass.strength = 0.05;
      bloomPass.threshold = 0.96;
      bloomPass.radius = 0.35;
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
    focusLight.position.set(z.center[0], 16, z.center[2]);
    focusLightTargetIntensity = mood === "dusk" ? 26 : 14;
    startFlight(z.camera, z.target, mobileQuery.matches ? 46 : 38, 0.45);
    lastInteraction = performance.now();
    onFocusChange(z);
    if (opts.select) onSelect(id);
  };

  const resetView = () => {
    activeZone = null;
    autoRotate = !reduceMotion;
    focusLightTargetIntensity = 0;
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
    focusLight.intensity += (focusLightTargetIntensity - focusLight.intensity) * easeTo(dt, 4.5);
    if (world.refs.duskLights && Math.abs(duskLightTarget - duskLightCur) > 0.01) {
      duskLightCur += (duskLightTarget - duskLightCur) * easeTo(dt, 3.5);
      world.refs.duskLights.forEach((pl) => { pl.intensity = duskLightCur; });
    }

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

    // shadows follow the moving crowd; throttle slightly more on mobile/low-power
    const shadowInterval = lowPower ? 3 : 2;
    if (frame % shadowInterval === 0) renderer.shadowMap.needsUpdate = true;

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
      if (world.refs.duskLights) world.refs.duskLights.forEach((pl) => pl.dispose());
      focusLight.dispose();
      envTex.dispose();
      if (dayHdr) dayHdr.dispose();
      if (duskHdr) duskHdr.dispose();
      pmrem.dispose();
      composer.dispose();
      renderer.dispose();
    },
  };

  return api;
}
