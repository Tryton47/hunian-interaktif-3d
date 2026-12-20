import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/* =========================================================
   Haven Township — masterplan world builders
   ========================================================= */

function canvasTexture(draw, size = 256) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function grassTexture() {
  const tex = canvasTexture((ctx, s) => {
    ctx.fillStyle = "#5a7248";
    ctx.fillRect(0, 0, s, s);
    // Subtle lawn mowing bands for crisp architectural depth
    ctx.fillStyle = "rgba(116, 144, 92, 0.14)";
    for (let x = 0; x < s; x += 32) {
      ctx.fillRect(x, 0, 16, s);
    }
    for (let i = 0; i < 280; i += 1) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const light = Math.random() > 0.5;
      ctx.fillStyle = light
        ? `rgba(128, 156, 102, ${0.04 + Math.random() * 0.06})`
        : `rgba(48, 64, 36, ${0.04 + Math.random() * 0.06})`;
      ctx.fillRect(x, y, 2 + Math.random() * 3, 2 + Math.random() * 3);
    }
  }, 256);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  return tex;
}

function asphaltTexture() {
  const tex = canvasTexture((ctx, s) => {
    ctx.fillStyle = "#363834";
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 650; i += 1) {
      const v = 46 + Math.random() * 20;
      ctx.fillStyle = `rgba(${v}, ${v + 1}, ${v - 1}, ${0.05 + Math.random() * 0.08})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 2, 2);
    }
  }, 256);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  return tex;
}

function waterTexture() {
  const tex = canvasTexture((ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, "#2d8c94");
    g.addColorStop(0.5, "#1f717a");
    g.addColorStop(1, "#32969c");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = "rgba(215, 248, 246, 0.22)";
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 26; i += 1) {
      const y = (i / 26) * s + Math.random() * 4;
      ctx.beginPath();
      for (let x = 0; x <= s; x += 8) {
        const yy = y + Math.sin(x * 0.05 + i) * 2.4;
        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
  }, 256);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}

function textTexture(text, opts = {}) {
  const w = opts.width || 1024;
  const h = opts.height || 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = opts.color || "#f5f1e6";
  ctx.font = `600 ${opts.size || 96}px Inter, Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "14px";
  ctx.fillText(text, w / 2, h / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createWorld() {
  const root = new THREE.Group();
  const geos = [];
  const mats = {};
  const zones = {};
  const pickables = [];
  const refs = { lamps: [], flags: [], seesaw: null, barriers: [], duskLights: [] };

  const mat = (name, params) => {
    const m = new THREE.MeshStandardMaterial(params);
    mats[name] = m;
    return m;
  };

  const noiseTexture = (base, light, dark, repeat = 8, alpha = 0.12) => {
    const tex = canvasTexture((ctx, s) => {
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i += 1) {
        const v = Math.random();
        ctx.fillStyle = v > 0.5 ? light : dark;
        ctx.globalAlpha = alpha * Math.random();
        ctx.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 2);
      }
      ctx.globalAlpha = 1;
    }, 256);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    return tex;
  };

  const grass = mat("grass", { map: grassTexture(), roughness: 1, metalness: 0.0 });
  const asphalt = mat("asphalt", { map: asphaltTexture(), bumpMap: noiseTexture("#3b3d38", "#555751", "#262724", 10, 0.08), bumpScale: 0.015, roughness: 0.94, metalness: 0.02 });
  const concrete = mat("concrete", { map: noiseTexture("#dbd4c4", "#ece6d9", "#c2baa8", 6, 0.08), roughness: 0.9, metalness: 0.02 });
  const concreteDark = mat("concreteDark", { map: noiseTexture("#b4ac9c", "#cbc3b4", "#989082", 4, 0.08), roughness: 0.94, metalness: 0.02 });
  const wall = mat("wall", { color: 0xebe4d6, roughness: 0.86, metalness: 0.02 });
  const wallWarm = mat("wallWarm", { color: 0xdfd1bc, roughness: 0.88, metalness: 0.02 });
  const wood = mat("wood", { color: 0x8f5a34, roughness: 0.72, metalness: 0.03 });
  const woodDark = mat("woodDark", { color: 0x5c3a23, roughness: 0.78, metalness: 0.03 });
  const roof = mat("roof", { color: 0x282b26, roughness: 0.68, metalness: 0.08 });
  const dark = mat("dark", { color: 0x1d1f1a, roughness: 0.55, metalness: 0.1 });
  const green = mat("green", { color: 0x456339, roughness: 0.88, metalness: 0.0 });
  const greenDark = mat("greenDark", { color: 0x334d2a, roughness: 0.9, metalness: 0.0 });
  const hedge = mat("hedge", { color: 0x3a5430, roughness: 0.92, metalness: 0.0 });
  const sand = mat("sand", { map: noiseTexture("#d8c08e", "#ead5a9", "#bfa570", 4, 0.1), roughness: 1, metalness: 0.0 });
  const track = mat("track", { map: noiseTexture("#b85c3e", "#cf7252", "#96462d", 6, 0.1), roughness: 0.92, metalness: 0.01 });
  const metal = mat("metal", { color: 0x767c75, roughness: 0.35, metalness: 0.72, envMapIntensity: 0.9 });
  const white = mat("white", { color: 0xf4efe3, roughness: 0.78, metalness: 0.01 });
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0x5e8f94,
    roughness: 0.08,
    metalness: 0.05,
    transparent: true,
    opacity: 0.62,
    transmission: 0.0,
    reflectivity: 0.85,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
    ior: 1.5,
    envMapIntensity: 1.2,
    depthWrite: false,
  });
  mats.glass = glass;
  const waterNormal = noiseTexture("#8080ff", "#9a9aff", "#6f6fdf", 3, 0.22);
  waterNormal.colorSpace = THREE.NoColorSpace;
  const water = new THREE.MeshPhysicalMaterial({
    map: waterTexture(),
    normalMap: waterNormal,
    normalScale: new THREE.Vector2(0.24, 0.24),
    color: 0x8ce0e4,
    roughness: 0.08,
    metalness: 0.04,
    transparent: true,
    opacity: 0.92,
    reflectivity: 0.9,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.3,
  });
  mats.water = water;
  const lampGlass = new THREE.MeshStandardMaterial({
    color: 0xfff2cf,
    emissive: 0xffd78a,
    emissiveIntensity: 0.18,
    roughness: 0.25,
    metalness: 0.05,
  });
  mats.lampGlass = lampGlass;
  const windowLit = new THREE.MeshStandardMaterial({
    color: 0xffe8bf,
    emissive: 0xffc978,
    emissiveIntensity: 0.0,
    roughness: 0.4,
    metalness: 0.0,
    transparent: true,
    opacity: 0.95,
  });
  mats.windowLit = windowLit;

  const add = (geo, material, x, y, z, opts = {}) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = opts.receive !== false;
    (opts.parent || root).add(mesh);
    return mesh;
  };

  const box = (w, h, d, m, x, y, z, opts) => add(new THREE.BoxGeometry(w, h, d), m, x, y, z, opts);
  const cyl = (rt, rb, h, seg, m, x, y, z, opts) =>
    add(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, opts);
  const ball = (r, m, x, y, z, opts) =>
    add(new THREE.SphereGeometry(r, opts?.segs ?? 10, opts?.rings ?? 8), m, x, y, z, opts);

  /* ---------------- ground + roads ---------------- */
  const ground = add(new THREE.PlaneGeometry(2400, 2400), grass, 0, 0, -10, {
    rx: -Math.PI / 2,
    cast: false,
  });
  ground.receiveShadow = true;

  const road = (w, d, x, z, opts = {}) =>
    box(w, 0.08, d, asphalt, x, 0.04, z, { cast: false, ...opts });
  const sidewalk = (w, d, x, z) => box(w, 0.12, d, concrete, x, 0.06, z, { cast: false });

  // main boulevard (connects cleanly to north access road z = -46 and entrance roundabout z = 57.5)
  road(12, 110, 0, 5);
  // boulevard sidewalks split cleanly at cross-road intersections and stop at gate (z=48)
  [
    [20, 38],    // between north-crossroad and gate (28..48)
    [22, 5],     // between central and north crossroad (-6..16)
    [23, -29.5], // between north-access and central (-41..-18)
  ].forEach(([len, cz]) => {
    sidewalk(2.4, len, -7.2, cz);
    sidewalk(2.4, len, 7.2, cz);
  });

  // west & east perimeter avenues connecting all cross-roads into a clean grid
  [-58, 58].forEach((px) => {
    road(8, 76.5, px, -11.75);
  });
  // outer perimeter sidewalks
  [-62.8, 62.8].forEach((sx) => {
    sidewalk(1.6, 78.5, sx, -11.75);
  });
  // inner perimeter sidewalks between cross-roads
  [-53.2, 53.2].forEach((sx) => {
    sidewalk(1.6, 22, sx, 5);
    sidewalk(1.6, 23, sx, -29.5);
  });

  // cross roads connecting west avenue (-58) to east avenue (+58)
  road(124, 9, 0, 22);
  [-30.4, 30.4].forEach((cx) => {
    sidewalk(44, 1.8, cx, 16.8);
  });
  // south sidewalk of north-crossroad extends past west/east avenues
  [-33.6, 33.6].forEach((cx) => {
    sidewalk(50.4, 1.8, cx, 27.2);
  });

  road(124, 9, 0, -12);
  [-30.4, 30.4].forEach((cx) => {
    sidewalk(44, 1.8, cx, -17.4);
    sidewalk(44, 1.8, cx, -6.6);
  });

  // north access road
  road(124, 8, 0, -46);
  sidewalk(127.2, 1.6, 0, -50.8);
  [-30.4, 30.4].forEach((cx) => {
    sidewalk(44, 1.6, cx, -41.2);
  });

  // pedestrian footpaths connecting north sidewalk -> playground -> running trail (flush, no overlap)
  sidewalk(2.2, 5.0, 17.5, 30.4);
  sidewalk(3.9, 2.0, 27.1, 38.5);

  // lane markings (skip intersections)
  const dashMat = mat("dash", { color: 0xf2ede0, roughness: 0.9 });
  for (let z = -39; z <= 52; z += 8) {
    if ((z > 16 && z < 28) || (z > -18 && z < -6)) continue;
    box(0.16, 0.02, 3.4, dashMat, 0, 0.1, z, { cast: false });
  }
  for (let x = -48; x <= 48; x += 8) {
    if (Math.abs(x) < 9) continue;
    box(3.4, 0.02, 0.16, dashMat, x, 0.1, 22, { cast: false });
    box(3.4, 0.02, 0.16, dashMat, x, 0.1, -12, { cast: false });
    box(3.4, 0.02, 0.16, dashMat, x, 0.1, -46, { cast: false });
  }

  // roundabout at the entrance + connector to main highway
  road(14, 14, 0, 61);
  cyl(9.2, 9.2, 0.08, 48, asphalt, 0, 0.04, 57.5, { cast: false });
  cyl(4.1, 4.1, 0.14, 32, concrete, 0, 0.07, 57.5, { cast: false });
  cyl(3.8, 3.8, 0.45, 32, hedge, 0, 0.24, 57.5, { cast: false });
  cyl(0.85, 1.05, 3.0, 12, wood, 0, 1.7, 57.5, { cast: true });
  ball(2.2, green, 0, 3.9, 57.5, { detail: 1 });

  // main highway (Jalan Raya Utama) in front of the township
  road(240, 16, 0, 74);
  // highway center median split at entrance junction
  [-64, 64].forEach((mx) => {
    box(112, 0.18, 0.9, concreteDark, mx, 0.09, 74, { cast: false });
  });
  // highway sidewalks
  [-64.5, 64.5].forEach((sx) => {
    sidewalk(113, 1.8, sx, 65.1);
  });
  sidewalk(240, 1.8, 0, 82.9);
  // highway lane markings
  for (let x = -112; x <= 112; x += 10) {
    if (Math.abs(x) < 9) continue;
    box(4.2, 0.02, 0.16, dashMat, x, 0.1, 70, { cast: false });
    box(4.2, 0.02, 0.16, dashMat, x, 0.1, 78, { cast: false });
    box(0.24, 0.06, 0.18, lampGlass, x, 0.2, 74, { cast: false });
  }

  // stop lines at entry (+X) and exit (-X) access-card gates
  box(4.4, 0.02, 0.28, white, 3.5, 0.1, 51.8, { cast: false });
  box(4.4, 0.02, 0.28, white, -3.5, 0.1, 46.2, { cast: false });

  // zebra crossings at main boulevard intersections
  const zebra = (cx, cz, vertical = false) => {
    for (let i = -3; i <= 3; i += 1) {
      if (vertical) {
        box(1.5, 0.02, 0.42, dashMat, cx, 0.095, cz + i * 1.1, { cast: false });
      } else {
        box(0.42, 0.02, 1.5, dashMat, cx + i * 1.3, 0.095, cz, { cast: false });
      }
    }
  };
  zebra(0, 16.6, false);
  zebra(0, 27.4, false);
  zebra(0, -6.6, false);
  zebra(0, -17.4, false);
  zebra(-7.4, 22, true);
  zebra(7.4, 22, true);
  zebra(-7.4, -12, true);
  zebra(7.4, -12, true);

  /* ---------------- gate + security post + access barriers ---------------- */
  const gate = new THREE.Group();
  gate.position.set(0, 0, 49);
  root.add(gate);
  box(2.0, 6.4, 2.0, wall, -7.4, 3.2, 0, { parent: gate });
  box(2.0, 6.4, 2.0, wall, 7.4, 3.2, 0, { parent: gate });
  box(17.6, 0.9, 0.7, roof, 0, 6.6, 0, { parent: gate });
  const signTex = textTexture("HAVEN TOWNSHIP", { width: 1400, height: 220, size: 108 });
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(12.4, 1.95),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }),
  );
  sign.position.set(0, 5.7, 0.42);
  gate.add(sign);
  const signBack = new THREE.Mesh(
    new THREE.PlaneGeometry(12.4, 1.95),
    new THREE.MeshBasicMaterial({ map: signTex, transparent: true, toneMapped: false }),
  );
  signBack.position.set(0, 5.7, -0.42);
  signBack.rotation.y = Math.PI;
  gate.add(signBack);

  // central security island + modern guard booth
  box(2.1, 0.18, 8.2, concrete, 0, 0.09, 0, { parent: gate, cast: false });
  box(1.65, 2.65, 3.8, wall, 0, 1.48, 0, { parent: gate });
  box(2.5, 0.2, 4.7, roof, 0, 2.9, 0, { parent: gate });
  box(2.56, 0.06, 4.76, metal, 0, 3.01, 0, { parent: gate, cast: false });
  box(1.75, 1.15, 2.8, glass, 0, 1.95, 0, { parent: gate, cast: false });
  box(0.95, 0.45, 1.4, lampGlass, 0, 1.45, 0, { parent: gate, cast: false });
  // barrier receiving posts on outer curb edges
  box(0.22, 0.95, 0.22, dark, 5.55, 0.56, 1.2, { parent: gate });
  box(0.22, 0.95, 0.22, dark, -5.55, 0.56, -1.2, { parent: gate });

  // RFID access card readers + automated boom barriers (entry: +X, exit: -X)
  const barrierRedMat = mat("barrierRed", { color: 0xc24432, roughness: 0.45 });
  const makeGateLane = (side) => {
    // side = 1 for entry (+X, approaching from +Z), -1 for exit (-X, approaching from -Z)
    const bx = side * 1.15;
    const bz = side * 1.2;
    const readerZ = side * 2.6;

    // access card reader pedestal
    box(0.26, 1.25, 0.26, dark, bx, 0.72, readerZ, { parent: gate });
    box(0.28, 0.24, 0.08, white, bx, 1.2, readerZ + side * 0.12, { parent: gate, cast: false });
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xd9483b,
      emissive: 0xd9483b,
      emissiveIntensity: 1.4,
      roughness: 0.3,
    });
    mats[`gateLed-${side}`] = ledMat;
    box(0.14, 0.08, 0.06, ledMat, bx, 1.38, readerZ + side * 0.12, { parent: gate, cast: false });

    // barrier housing + rotating arm pivot
    box(0.38, 1.05, 0.38, wallWarm, bx, 0.62, bz, { parent: gate });
    const pivot = new THREE.Group();
    pivot.position.set(bx, 1.0, bz);
    gate.add(pivot);
    box(4.2, 0.1, 0.08, white, side * 2.1, 0, 0, { parent: pivot });
    box(1.1, 0.11, 0.09, barrierRedMat, side * 1.4, 0, 0, { parent: pivot, cast: false });
    box(1.1, 0.11, 0.09, barrierRedMat, side * 3.4, 0, 0, { parent: pivot, cast: false });

    refs.barriers.push({ side, pivot, ledMat, open: 0 });
  };
  makeGateLane(1);  // entry lane
  makeGateLane(-1); // exit lane

  /* ---------------- street lamps ---------------- */
  const lampPole = (x, z, ry = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = ry;
    root.add(g);
    cyl(0.09, 0.12, 4.4, 8, dark, 0, 2.2, 0, { parent: g });
    box(1.5, 0.1, 0.1, dark, 0.7, 4.4, 0, { parent: g });
    const bulb = ball(0.22, lampGlass, 1.4, 4.28, 0, { parent: g, detail: 1 });
    refs.lamps.push(bulb);
    return g;
  };
  for (let z = 46; z >= -38; z -= 14) {
    lampPole(-7.9, z, 0);
    lampPole(7.9, z, Math.PI);
  }
  for (let x = -54; x <= 54; x += 18) {
    if (Math.abs(x) < 10) continue;
    lampPole(x, 15.6, -Math.PI / 2);
    lampPole(x, -18.4, Math.PI / 2);
  }
  // highway street lamps
  for (let x = -78; x <= 78; x += 26) {
    if (Math.abs(x) < 10) continue;
    lampPole(x, 65.1, -Math.PI / 2);
  }
  // real warm architectural/street light pools for dusk mode (4 key pools keep mobile shaders light)
  [
    [0, 5.0, 53, 24],
    [0, 5.2, 6, 26],
    [30, 4.5, 6, 24],
    [-34, 4.5, 5, 22],
  ].forEach(([lx, ly, lz, dist]) => {
    const pl = new THREE.PointLight(0xffb86c, 0, dist, 1.7);
    pl.position.set(lx, ly, lz);
    root.add(pl);
    refs.duskLights.push(pl);
  });

  /* ---------------- zone helper ---------------- */
  const zoneGroup = (id) => {
    const g = new THREE.Group();
    g.name = `zone-${id}`;
    root.add(g);
    zones[id] = g;
    return g;
  };

  /* ---------------- nature props ---------------- */
    const tree = (x, z, s = 1, parent = root, tone = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      parent.add(g);
      cyl(0.09, 0.17, 2.2, 8, woodDark, 0, 1.1, 0, { parent: g });
      cyl(0.04, 0.07, 1.1, 6, woodDark, -0.28, 2.05, 0.1, { parent: g, rz: 0.45 });
      cyl(0.04, 0.07, 1.0, 6, woodDark, 0.25, 2.0, -0.1, { parent: g, rz: -0.42 });
      const upper = tone ? greenDark : green;
      const lower = greenDark;
      ball(1.12, upper, 0, 3.05, 0, { parent: g });
      ball(0.8, lower, -0.78, 2.45, 0.34, { parent: g });
      ball(0.68, lower, 0.74, 2.55, -0.28, { parent: g });
      ball(0.54, upper, 0.1, 3.78, 0.18, { parent: g });
      return g;
    };

    const palm = (x, z, s = 1, parent = root) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.scale.setScalar(s);
      parent.add(g);
      cyl(0.09, 0.16, 3.6, 6, wood, 0, 1.8, 0, { parent: g });
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2;
        const leaf = box(2.1, 0.05, 0.42, green, Math.cos(a) * 0.8, 3.65, Math.sin(a) * 0.8, {
          parent: g,
          rz: Math.sin(a) * 0.22,
          ry: -a,
        });
        leaf.position.y += 0.05;
      }
      ball(0.24, greenDark, 0, 3.55, 0, { parent: g, detail: 0 });
      return g;
    };

    const bush = (x, z, s = 1, parent = root) =>
      ball(0.5 * s, hedge, x, 0.35 * s, z, { parent, detail: 0 });

    const bench = (x, z, ry = 0, parent = root) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      parent.add(g);
      box(2.1, 0.1, 0.55, wood, 0, 0.48, 0, { parent: g });
      box(2.1, 0.5, 0.09, wood, 0, 0.78, -0.24, { parent: g });
      box(0.09, 0.46, 0.5, dark, -0.86, 0.24, 0, { parent: g });
      box(0.09, 0.46, 0.5, dark, 0.86, 0.24, 0, { parent: g });
      return g;
    };

    const umbrella = (x, z, parent = root) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      parent.add(g);
      cyl(0.05, 0.05, 2.3, 6, metal, 0, 1.15, 0, { parent: g });
      add(new THREE.ConeGeometry(1.55, 0.55, 8), white, 0, 2.35, 0, { parent: g });
      return g;
    };

    const lounger = (x, z, ry = 0, parent = root) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      parent.add(g);
      box(1.9, 0.14, 0.72, white, 0, 0.38, 0, { parent: g });
      box(1.7, 0.1, 0.7, white, -0.82, 0.64, 0, { parent: g, rz: -0.55 });
      box(0.08, 0.34, 0.62, metal, -0.85, 0.2, 0, { parent: g });
      box(0.08, 0.34, 0.62, metal, 0.85, 0.2, 0, { parent: g });
      return g;
    };

    const parkedShape = new THREE.Shape();
    [
      [-2.05, 0.34], [2.05, 0.34], [2.12, 0.62], [1.95, 0.8],
      [0.9, 0.88], [0.22, 1.38], [-0.95, 1.38], [-1.62, 0.92],
      [-2.08, 0.84], [-2.12, 0.56],
    ].forEach(([px, py], idx) => (idx === 0 ? parkedShape.moveTo(px, py) : parkedShape.lineTo(px, py)));
    parkedShape.closePath();
    const parkedCarGeo = new THREE.ExtrudeGeometry(parkedShape, {
      depth: 1.56,
      bevelEnabled: true,
      bevelThickness: 0.11,
      bevelSize: 0.11,
      bevelSegments: 3,
    });
    parkedCarGeo.translate(0, 0, -0.78);
    geos.push(parkedCarGeo);

    const carShell = (parent, x, z, ry, color) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      parent.add(g);
      const paint = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.22,
        metalness: 0.35,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      });
      mats[`paint-${color}`] = paint;
      const body = new THREE.Mesh(parkedCarGeo, paint);
      body.castShadow = true;
      body.receiveShadow = false;
      g.add(body);
      box(1.75, 0.34, 1.62, glass, -0.25, 1.12, 0, { parent: g, cast: false });
      const wheel = () => add(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 14), dark, 0, 0, 0, { parent: g });
      [[-1.35, 0.86], [1.35, 0.86], [-1.35, -0.86], [1.35, -0.86]].forEach(([wx, wz]) => {
        const w = wheel();
        w.position.set(wx, 0.35, wz);
        w.rotation.x = Math.PI / 2;
      });
      return g;
    };

    /* ---------------- modern house ---------------- */
    const house = (parent, x, z, ry, opts = {}) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      parent.add(g);
      const w = opts.w || 7.6;
      const d = opts.d || 7;
      const two = opts.two !== false;

      box(w, 3.3, d, opts.warm ? wallWarm : wall, 0, 1.65, 0, { parent: g });
      box(w + 0.8, 0.22, d + 0.8, roof, 0, 3.42, 0, { parent: g });
      if (two) {
        box(w * 0.64, 2.1, d * 0.78, wall, -w * 0.08, 4.55, -0.2, { parent: g });
        box(w * 0.64 + 0.65, 0.16, d * 0.78 + 0.65, roof, -w * 0.08, 5.64, -0.2, { parent: g });
        const hip = add(new THREE.ConeGeometry(Math.max(w, d) * 0.48, 1.15, 4), roof, -w * 0.08, 6.28, -0.2, {
          parent: g,
          ry: Math.PI / 4,
        });
        hip.scale.set(1.0, 1.0, (d * 0.78) / (w * 0.64));
        box(w * 0.54, 0.96, 0.04, dark, -w * 0.08, 4.7, d * 0.39 + 0.11, { parent: g, cast: false });
        box(w * 0.5, 0.86, 0.04, windowLit, -w * 0.08, 4.7, d * 0.39 + 0.125, { parent: g, cast: false });
        box(w * 0.52, 0.9, 0.05, glass, -w * 0.08, 4.7, d * 0.39 + 0.15, { parent: g, cast: false });
        // upper floor vertical WPC wood louver accent
        for (let s = 0; s < 3; s += 1) {
          box(0.08, 1.85, 0.14, wood, w * 0.2 + s * 0.18, 4.6, d * 0.39 + 0.15, { parent: g });
        }
      }

      // ground-floor glazing + recessed dark frames + warm interior backing
      box(w * 0.48, 1.84, 0.04, dark, -w * 0.16, 1.55, d / 2 + 0.01, { parent: g, cast: false });
      box(w * 0.44, 1.72, 0.04, windowLit, -w * 0.16, 1.55, d / 2 + 0.025, { parent: g, cast: false });
      box(w * 0.46, 1.75, 0.06, glass, -w * 0.16, 1.55, d / 2 + 0.05, { parent: g, cast: false });
      box(w * 0.26, 2.22, 0.04, dark, w * 0.25, 1.5, d / 2 + 0.01, { parent: g, cast: false });
      box(w * 0.22, 2.1, 0.04, windowLit, w * 0.25, 1.5, d / 2 + 0.025, { parent: g, cast: false });
      box(w * 0.24, 2.15, 0.06, glass, w * 0.25, 1.5, d / 2 + 0.05, { parent: g, cast: false });
      box(w * 0.14, 2.8, 0.09, wood, -w * 0.4, 1.55, d / 2 + 0.07, { parent: g });
      for (let i = 0; i < 4; i += 1) {
        box(0.07, 2.6, 0.13, woodDark, -w * 0.4 - 0.4 + i * 0.22, 1.55, d / 2 + 0.09, { parent: g });
      }

      // carport
      const cx = w / 2 + 1.5;
      box(3.6, 0.16, 4.4, roof, cx, 2.5, 0.5, { parent: g });
      box(0.12, 2.5, 0.12, dark, cx - 1.6, 1.25, -1.4, { parent: g });
      box(0.12, 2.5, 0.12, dark, cx - 1.6, 1.25, 2.4, { parent: g });
      box(0.12, 2.5, 0.12, dark, cx + 1.6, 1.25, -1.4, { parent: g });
      box(0.12, 2.5, 0.12, dark, cx + 1.6, 1.25, 2.4, { parent: g });
      carShell(g, cx, 0.6, Math.PI / 2, opts.car || 0xdad4c4);

      // entry path + planting
      box(2.2, 0.06, 2.6, concrete, -w * 0.14, 0.03, d / 2 + 1.6, { parent: g, cast: false });
      bush(-w * 0.45, d / 2 + 0.85, 0.8, g);
      tree(w * 0.62, -d / 2 - 1.1, 0.75, g, 1);
      box(0.07, 1.1, 2.6, hedge, -w / 2 - 0.2, 0.55, 1.6, { parent: g, cast: false });
      return g;
    };

    /* ---------------- kost premium (detached boutique 2-story villas, 6-10 rooms each) ---------------- */
    const kostVilla = (parent, x, z, ry, warmTone = false) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = ry;
      parent.add(g);

      const w = 6.8;
      const d = 5.4;
      // ground floor + stone plinth
      box(w, 3.0, d, warmTone ? wallWarm : wall, 0, 1.5, 0, { parent: g });
      box(w + 0.2, 0.28, d + 0.2, concreteDark, 0, 0.14, 0, { parent: g, cast: false });
      box(w + 0.6, 0.18, d + 0.6, roof, 0, 3.08, 0, { parent: g });

      // recessed upper floor creating private balcony terrace on front (+Z)
      box(w - 0.6, 2.7, d - 0.9, wall, 0, 4.5, -0.35, { parent: g });
      box(w + 0.4, 0.22, d + 0.3, roof, 0, 5.92, -0.2, { parent: g });
      box(w + 0.1, 0.08, d, wood, 0, 5.8, -0.2, { parent: g, cast: false });
      // balcony glass/metal guardrail
      box(w - 0.4, 0.72, 0.06, metal, 0, 3.52, d / 2 - 0.05, { parent: g, cast: false });

      // large black-framed windows + warm interior backing on both floors
      [-1.55, 0.95].forEach((wx) => {
        box(1.55, 1.85, 0.04, dark, wx, 1.48, d / 2 + 0.01, { parent: g, cast: false });
        box(1.42, 1.72, 0.04, windowLit, wx, 1.48, d / 2 + 0.025, { parent: g, cast: false });
        box(1.48, 1.78, 0.05, glass, wx, 1.48, d / 2 + 0.045, { parent: g, cast: false });
        box(1.45, 1.65, 0.04, dark, wx, 4.45, d / 2 - 0.79, { parent: g, cast: false });
        box(1.32, 1.52, 0.04, windowLit, wx, 4.45, d / 2 - 0.775, { parent: g, cast: false });
        box(1.38, 1.58, 0.05, glass, wx, 4.45, d / 2 - 0.755, { parent: g, cast: false });
      });

      // vertical teak WPC wood louver slats (kisi-kisi)
      for (let i = 0; i < 4; i += 1) {
        box(0.08, 2.55, 0.14, wood, 2.15 + i * 0.24, 4.45, d / 2 - 0.72, { parent: g });
        box(0.08, 2.65, 0.14, woodDark, -2.85 + i * 0.2, 1.45, d / 2 + 0.08, { parent: g });
      }

      // minimalist porch canopy + stepping path
      box(2.2, 0.12, 1.15, wood, 0, 2.55, d / 2 + 0.45, { parent: g });
      box(1.5, 0.05, 1.4, concrete, 0, 0.025, d / 2 + 0.75, { parent: g, cast: false });
      return g;
    };

    const kost = zoneGroup("kost");
    // 6 detached boutique villas (3 north row, 3 south row) along a landscaped courtyard lane
    [-44, -31.5, -19].forEach((kx, idx) => {
      kostVilla(kost, kx, -0.4, 0, idx % 2 === 1);
      kostVilla(kost, kx, 10.6, Math.PI, idx % 2 === 0);
    });
    // central stone promenade + minimalist dry garden + entrance pergola near boulevard
    box(34, 0.06, 3.0, concrete, -31.5, 0.03, 5.1, { parent: kost, cast: false });
    box(4.8, 0.12, 2.2, wood, -12.8, 2.9, 5.1, { parent: kost });
    box(0.12, 2.9, 0.12, dark, -14.8, 1.45, 4.1, { parent: kost });
    box(0.12, 2.9, 0.12, dark, -10.8, 1.45, 4.1, { parent: kost });
    box(0.12, 2.9, 0.12, dark, -14.8, 1.45, 6.1, { parent: kost });
    box(0.12, 2.9, 0.12, dark, -10.8, 1.45, 6.1, { parent: kost });
    box(2.4, 0.45, 0.1, dark, -10.8, 2.4, 5.1, { parent: kost, ry: Math.PI / 2, cast: false });
    bench(-38, 5.1, 0, kost);
    bench(-25, 5.1, Math.PI, kost);
    palm(-13, 1.2, 0.85, kost);
    palm(-13, 9.2, 0.85, kost);
    tree(-50, 5.1, 0.85, kost, 1);
    tree(-37.8, -4.1, 0.72, kost, 0);
    tree(-25.2, 14.3, 0.72, kost, 1);
    // warm garden bollard path lights along Cozy Kost promenade
    [-42, -32, -22, -14].forEach((bx) => {
      [3.3, 6.9].forEach((bz) => {
        cyl(0.06, 0.07, 0.65, 6, dark, bx, 0.32, bz, { parent: kost });
        ball(0.08, lampGlass, bx, 0.7, bz, { parent: kost, cast: false, segs: 8, rings: 6 });
      });
    });
    bush(-31.5, 5.1, 0.9, kost);

    /* ---------------- ruko row ---------------- */
    const ruko = zoneGroup("ruko");
    const rukoColors = [0xb07a4f, 0x8a6a4d, 0x9d7f5e, 0xa8754f, 0x82624a, 0x94765a];
    for (let i = 0; i < 6; i += 1) {
      const g = new THREE.Group();
      g.position.set(-51 + i * 7.6, 0, 34);
      ruko.add(g);
      box(7.0, 10.2, 9.6, wall, 0, 5.1, 0, { parent: g });
      box(7.24, 0.34, 9.84, concreteDark, 0, 0.17, 0, { parent: g, cast: false });
      box(7.3, 0.22, 9.9, roof, 0, 10.3, 0, { parent: g });
      // vertical architectural divider fins
      box(0.18, 10.3, 0.45, dark, -3.45, 5.15, 4.95, { parent: g });
      box(0.18, 10.3, 0.45, dark, 3.45, 5.15, 4.95, { parent: g });
      // shopfront
      box(5.4, 2.4, 0.04, windowLit, 0, 1.45, 4.82, { parent: g, cast: false });
      box(5.6, 2.5, 0.08, glass, 0, 1.45, 4.86, { parent: g, cast: false });
      box(7.0, 0.5, 0.16, new THREE.MeshStandardMaterial({ color: rukoColors[i], roughness: 0.8 }), 0, 3.05, 4.9, { parent: g });
      box(6.6, 0.12, 1.2, roof, 0, 3.3, 5.35, { parent: g });
      box(6.4, 0.06, 1.0, wood, 0, 3.22, 5.3, { parent: g, cast: false });
      // upper windows
      for (let f = 0; f < 2; f += 1) {
        for (let k = 0; k < 2; k += 1) {
          box(2.1, 1.42, 0.04, windowLit, -1.7 + k * 3.4, 4.9 + f * 2.8, 4.82, { parent: g, cast: false });
          box(2.2, 1.5, 0.06, glass, -1.7 + k * 3.4, 4.9 + f * 2.8, 4.86, { parent: g, cast: false });
        }
      }
      // side pop-out sign
      box(0.12, 0.9, 1.9, new THREE.MeshStandardMaterial({ color: rukoColors[i], roughness: 0.7 }), 3.56, 4.3, 4.4, { parent: g });
    }
    // parking bays in front of ruko, flush with boulevard driveway
    for (let i = 0; i < 6; i += 1) {
      box(0.08, 0.02, 4.6, white, -50 + i * 7.6, 0.1, 41.4, { cast: false });
    }
    box(46, 0.05, 4.8, asphalt, -31.5, 0.06, 41.3, { cast: false });
    carShell(ruko, -47, 41.4, Math.PI / 2, 0x5d6a5a);
    carShell(ruko, -31, 41.4, Math.PI / 2, 0xb8ae9a);
    carShell(ruko, -16, 41.4, Math.PI / 2, 0x3d4547);

    /* ---------------- clusters ---------------- */
    const aria = zoneGroup("aria");
    const ariaSpots = [
      [20, -24, 0.08], [34, -24, -0.04], [47, -24, 0.08],
      [20, -35, Math.PI - 0.06], [34, -35, Math.PI], [47, -35, Math.PI + 0.05],
    ];
    ariaSpots.forEach(([x, z, ry], i) => {
      house(aria, x, z, ry, { warm: i % 2 === 0, car: [0xdad4c4, 0x8e9a89, 0x4c5352][i % 3] });
    });
    // internal lane between the two rows of houses
    box(40, 0.06, 5, concrete, 34, 0.03, -29.5, { cast: false });
    tree(13, -19.5, 0.85, aria, 1);
    tree(50, -19.5, 0.8, aria, 1);
    tree(30, -39.5, 0.95, aria, 0);
    bench(32, -29.5, Math.PI / 2, aria);

    const terra = zoneGroup("terra");
    const terraSpots = [
      [-47, -24, -0.08], [-34, -24, 0.05], [-20, -24, -0.06],
      [-47, -35, Math.PI + 0.04], [-34, -35, Math.PI], [-20, -35, Math.PI - 0.08],
    ];
    terraSpots.forEach(([x, z, ry], i) => {
      house(terra, x, z, ry, { w: 8.4, d: 7.6, warm: i % 2 === 1, car: [0x6b7b6a, 0xd6cfbf, 0x8a8f86][i % 3] });
    });
    // internal lane between the two rows of houses
    box(40, 0.06, 5, concrete, -34, 0.03, -29.5, { cast: false });
    tree(-50, -19.5, 0.85, terra, 1);
    tree(-13, -19.5, 0.85, terra, 1);
    tree(-34, -39.5, 0.95, terra, 0);
    bench(-36, -29.5, -Math.PI / 2, terra);

    /* ---------------- olympic pool ---------------- */
    const poolZone = zoneGroup("pool");
    const fairway = mat("fairway", { color: 0x4e703b, roughness: 0.96 });
    const putt = mat("putt", { color: 0x67944a, roughness: 0.92 });
    const paintRed = mat("paintRed", { color: 0xb84a36, roughness: 0.65 });
    const paintBlue = mat("paintBlue", { color: 0x3b767c, roughness: 0.65 });
    const paintYellow = mat("paintYellow", { color: 0xd4a23b, roughness: 0.65 });

    box(28, 0.06, 22, concrete, 30, 0.03, 6, { cast: false });
    box(19.6, 0.12, 9.8, concreteDark, 30, 0.07, 9, { cast: false });
    box(18.4, 0.04, 8.6, paintBlue, 30, 0.06, 9, { cast: false });
    box(18.4, 0.5, 8.6, water, 30, 0.23, 9, { cast: false });
    box(19.2, 0.24, 0.5, white, 30, 0.36, 4.6, { cast: false });
    box(19.2, 0.24, 0.5, white, 30, 0.36, 13.4, { cast: false });
    box(0.5, 0.24, 9.3, white, 20.9, 0.36, 9, { cast: false });
    box(0.5, 0.24, 9.3, white, 39.1, 0.36, 9, { cast: false });
    for (let i = 0; i < 5; i += 1) {
      box(17.8, 0.02, 0.06, white, 30, 0.49, 5.5 + i * 1.45, { cast: false });
    }
    // lane numbers / starting blocks
    for (let i = 0; i < 6; i += 1) {
      box(0.8, 0.12, 0.5, concreteDark, 21.9, 0.55, 5.9 + i * 1.24, { cast: false });
    }
    // steps into the water + chrome handrails
    box(2.4, 0.5, 1.2, concreteDark, 30, 0.28, 12.5, { cast: false });
    [29.1, 30.9].forEach((rx) => {
      cyl(0.035, 0.035, 0.75, 8, metal, rx, 0.85, 13.0, { parent: poolZone });
      cyl(0.035, 0.035, 0.75, 8, metal, rx, 0.65, 12.1, { parent: poolZone });
      box(0.06, 0.06, 0.95, metal, rx, 1.08, 12.55, { parent: poolZone, rx: 0.22 });
    });

    // clubhouse sits on the north end of the deck, clear of the water
    box(15, 4.2, 7.4, wall, 30, 2.1, -1.3);
    box(16.4, 0.28, 8.4, roof, 30, 4.35, -1.3);
    box(12.8, 2.7, 0.08, glass, 30, 1.65, 2.4, { cast: false });
    for (let i = 0; i < 5; i += 1) {
      box(0.14, 3.9, 0.14, woodDark, 23.6 + i * 3.2, 2.0, 2.6, { cast: false });
    }
    box(7.4, 0.14, 1.5, wood, 30, 3.15, 3.2);
    box(4.2, 2.6, 0.08, glass, 25.6, 1.55, 2.42, { cast: false });
    box(2.2, 1.2, 0.08, dark, 34.2, 2.4, 2.42, { cast: false });

    // loungers + umbrellas on the south deck
    for (let i = 0; i < 6; i += 1) {
      lounger(22.4 + i * 3.1, 15.4, 0, poolZone);
      if (i % 2 === 0) umbrella(22.4 + i * 3.1, 14.1, poolZone);
    }
    bench(17.2, 9, Math.PI / 2, poolZone);
    bench(42.8, 9, -Math.PI / 2, poolZone);
    palm(16.6, 15.4, 1.0, poolZone);
    palm(43.4, 15.4, 1.0, poolZone);
    palm(16.6, -2.4, 0.9, poolZone);
    palm(43.4, -2.4, 0.9, poolZone);
    box(9, 0.8, 0.6, hedge, 30, 0.4, 16.6, { cast: false });

    /* ---------------- golf park ---------------- */
    const golfZone = zoneGroup("golf");
    // the course starts south of the access road and its sidewalk, so the
    // asphalt never sits on top of a clickable fairway
    box(92, 0.04, 30, fairway, 0, 0.02, -69, { cast: false, parent: golfZone });

    const hill = (x, z, sx, sy, sz) => {
      const m = add(new THREE.SphereGeometry(1, 22, 14), fairway, x, -sy * 0.28, z, {
        cast: false,
      });
      m.scale.set(sx, sy, sz);
      return m;
    };
    // mounds frame the back of the course, clear of every green and bunker
    hill(-34, -82, 13, 2.6, 5.2);
    hill(-6, -84, 15, 3.0, 5.6);
    hill(22, -83, 13, 2.4, 5.0);
    hill(42, -81, 8, 1.8, 4.2);

    const greenCircle = (x, z, r) => {
      const geo = new THREE.CircleGeometry(r, 40);
      geos.push(geo);
      const m = new THREE.Mesh(geo, putt);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.08, z);
      m.receiveShadow = true;
      golfZone.add(m);
      return m;
    };
    const bunker = (x, z, r) => {
      const geo = new THREE.CircleGeometry(r, 30);
      geos.push(geo);
      const m = new THREE.Mesh(geo, sand);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.09, z);
      m.receiveShadow = true;
      golfZone.add(m);
      return m;
    };
    const flag = (x, z) => {
      cyl(0.045, 0.045, 2.6, 6, white, x, 1.3, z, { parent: golfZone });
      const pivot = new THREE.Group();
      pivot.position.set(x, 2.36, z);
      golfZone.add(pivot);
      box(0.9, 0.42, 0.04, paintRed, 0.45, 0, 0, { parent: pivot });
      refs.flags.push({ pivot, phase: x * 0.23 + z * 0.17 });
      const cup = cyl(0.18, 0.18, 0.05, 12, dark, x, 0.1, z, { parent: golfZone, cast: false });
      return cup;
    };

    greenCircle(-32, -63, 4.0);
    greenCircle(-8, -62, 3.2);
    greenCircle(14, -66, 4.2);
    greenCircle(34, -62, 3.6);
    bunker(-24, -68, 2.0);
    bunker(-1, -66, 1.6);
    bunker(22, -71, 2.0);
    bunker(40, -66, 1.6);
    bunker(-41, -60, 1.5);
    flag(-32, -63);
    flag(-8, -62);
    flag(14, -66);
    flag(34, -62);
    // tee-box markers
    [[-38, -59], [-14, -58], [10, -61], [28, -58]].forEach(([tx, tz]) => {
      box(1.8, 0.08, 1.1, putt, tx, 0.06, tz, { parent: golfZone, cast: false });
      ball(0.11, white, tx - 0.65, 0.14, tz - 0.35, { parent: golfZone, cast: false, segs: 8, rings: 6 });
      ball(0.11, white, tx - 0.65, 0.14, tz + 0.35, { parent: golfZone, cast: false, segs: 8, rings: 6 });
    });

    // winding path, kept inside the fairway
    for (let i = 0; i < 12; i += 1) {
      box(2.2, 0.05, 2.2, concrete, -40 + i * 6.6, 0.04, -55.4 - (i % 2) * 1.2, {
        cast: false,
        ry: i % 2 ? 0.3 : -0.2,
      });
    }
    // golf cart
    const cart = new THREE.Group();
    cart.position.set(30, 0, -73);
    cart.rotation.y = 0.6;
    golfZone.add(cart);
    box(3.0, 0.7, 1.6, white, 0, 0.75, 0, { parent: cart });
    box(2.4, 0.9, 1.55, white, -0.2, 1.5, 0, { parent: cart, cast: false });
    box(3.2, 0.1, 1.8, roof, 0, 2.2, 0, { parent: cart });
    [[-1, 0.8], [1, 0.8], [-1, -0.8], [1, -0.8]].forEach(([wx, wz]) => {
      const w = cyl(0.3, 0.3, 0.2, 10, dark, wx, 0.3, wz, { parent: cart });
      w.rotation.x = Math.PI / 2;
    });
    // trees and benches on the grass strip between sidewalk and fairway
    tree(-44, -52.4, 1.1, golfZone, 1);
    tree(-20, -52.4, 0.95, golfZone, 0);
    tree(6, -52.4, 1.05, golfZone, 1);
    tree(34, -52.4, 1.1, golfZone, 0);
    tree(-48.5, -64, 1.2, golfZone, 1);
    tree(-48.5, -78, 1.2, golfZone, 1);
    tree(48.5, -62, 1.15, golfZone, 1);
    tree(48.5, -79, 1.2, golfZone, 0);
    bench(-24, -52.6, Math.PI, golfZone);
    bench(30, -52.6, Math.PI, golfZone);

    /* ---------------- running trail + lake ---------------- */
    const trackZone = zoneGroup("track");
    trackZone.position.set(13, 0, 5);
    const ringGeo = new THREE.RingGeometry(10.0, 13.0, 80);
    geos.push(ringGeo);
    const ring = new THREE.Mesh(ringGeo, track);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(34, 0.06, 40);
    ring.scale.set(1.6, 1.0, 1);
    ring.receiveShadow = true;
    trackZone.add(ring);

    const lineGeo = new THREE.RingGeometry(12.82, 12.96, 80);
    geos.push(lineGeo);
    const line = new THREE.Mesh(lineGeo, white);
    line.rotation.x = -Math.PI / 2;
    line.position.set(34, 0.09, 40);
    line.scale.set(1.6, 1.0, 1);
    trackZone.add(line);

    const lakeGeo = new THREE.CircleGeometry(9.4, 64);
    geos.push(lakeGeo);
    const lake = new THREE.Mesh(lakeGeo, water);
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(34, 0.04, 40);
    lake.scale.set(1.6, 1.0, 1);
    lake.receiveShadow = true;
    trackZone.add(lake);

    const islandGeo = new THREE.CircleGeometry(2.6, 32);
    geos.push(islandGeo);
    const island = new THREE.Mesh(islandGeo, green);
    island.rotation.x = -Math.PI / 2;
    island.position.set(34, 0.09, 40);
    island.receiveShadow = true;
    trackZone.add(island);
    tree(34, 40, 1.1, trackZone, 1);

    tree(14, 30, 0.9, trackZone, 0);
    tree(54, 50, 1.0, trackZone, 1);
    tree(12, 52, 0.95, trackZone, 1);
    bench(34, 56.6, Math.PI, trackZone);    // hydration point
    box(1.6, 0.9, 0.7, concreteDark, 52.8, 0.45, 40, { parent: trackZone });
    box(1.2, 0.16, 0.5, metal, 52.8, 0.95, 40, { parent: trackZone, cast: false });
    box(0.1, 1.4, 0.1, metal, 52.8, 1.6, 40, { parent: trackZone });

    /* ---------------- playground ---------------- */
    const playZone = zoneGroup("play");
    playZone.position.set(9.5, 0, 8.5);
    box(15, 0.06, 11, sand, 8, 0.03, 30, { parent: playZone, cast: false });
    // low timber border with clean walkway openings on north (x=8) and east (z=30)
    box(6.4, 0.3, 0.18, wood, 3.6, 0.15, 24.4, { parent: playZone, cast: false });
    box(6.4, 0.3, 0.18, wood, 12.4, 0.15, 24.4, { parent: playZone, cast: false });
    box(15.4, 0.3, 0.18, wood, 8, 0.15, 35.6, { parent: playZone, cast: false });
    box(0.18, 0.3, 11.2, wood, 0.3, 0.15, 30, { parent: playZone, cast: false });
    box(0.18, 0.3, 4.4, wood, 15.7, 0.15, 26.6, { parent: playZone, cast: false });
    box(0.18, 0.3, 4.4, wood, 15.7, 0.15, 33.4, { parent: playZone, cast: false });

    // swing frame
    const swing = new THREE.Group();
    swing.position.set(4, 0, 32.5);
    playZone.add(swing);
    box(0.14, 4.2, 0.14, metal, -2.6, 2.1, 0, { parent: swing });
    box(0.14, 4.2, 0.14, metal, 2.6, 2.1, 0, { parent: swing });
    box(0.14, 4.2, 0.14, metal, -2.6, 2.1, 2.6, { parent: swing });
    box(0.14, 4.2, 0.14, metal, 2.6, 2.1, 2.6, { parent: swing });
    box(5.9, 0.16, 0.16, metal, 0, 4.15, 1.3, { parent: swing });
    refs.swings = [];
    for (let i = 0; i < 3; i += 1) {
      const pivot = new THREE.Group();
      pivot.position.set(-1.6 + i * 1.6, 4.05, 1.3);
      swing.add(pivot);
      cyl(0.02, 0.02, 1.5, 4, metal, -0.38, -0.75, 0, { parent: pivot, cast: false });
      cyl(0.02, 0.02, 1.5, 4, metal, 0.38, -0.75, 0, { parent: pivot, cast: false });
      box(0.95, 0.1, 0.5, i === 1 ? paintBlue : paintYellow, 0, -1.5, 0, { parent: pivot });
      refs.swings.push({ pivot, phase: i * 1.7 });
    }

    // slide tower
    box(2.3, 2.8, 2.3, wood, 12.4, 1.4, 33.4, { parent: playZone });
    box(2.9, 0.14, 2.9, roof, 12.4, 2.95, 33.4, { parent: playZone });
    box(0.08, 0.8, 0.08, metal, 11.4, 3.3, 32.4, { parent: playZone });
    box(0.08, 0.8, 0.08, metal, 13.4, 3.3, 32.4, { parent: playZone });
    box(0.08, 0.8, 0.08, metal, 11.4, 3.3, 34.4, { parent: playZone });
    box(0.08, 0.8, 0.08, metal, 13.4, 3.3, 34.4, { parent: playZone });
    box(2.9, 0.1, 2.9, paintRed, 12.4, 3.72, 33.4, { parent: playZone });
    const slide = box(1.6, 0.14, 4.4, paintRed, 12.4, 1.55, 30.3, { parent: playZone, rx: -0.62 });
    slide.position.y = 1.6;
    for (let i = 0; i < 5; i += 1) {
      box(1.5, 0.06, 0.08, metal, 11.3, 0.4 + i * 0.5, 34.9, { parent: playZone, cast: false });
    }

    // seesaw
    box(0.3, 0.7, 0.3, metal, 6.2, 0.35, 28.6, { parent: playZone });
    const seesawPivot = new THREE.Group();
    seesawPivot.position.set(6.2, 0.72, 28.6);
    playZone.add(seesawPivot);
    box(3.4, 0.18, 0.4, paintBlue, 0, 0, 0, { parent: seesawPivot });
    refs.seesaw = seesawPivot;
    // spring riders
    [[11.2, 27.2, paintYellow], [13.4, 27.6, paintRed]].forEach(([x, z, m]) => {
      cyl(0.1, 0.12, 0.5, 6, metal, x, 0.25, z, { parent: playZone });
      ball(0.42, m, x, 0.75, z, { parent: playZone, detail: 0 });
    });
    // benches for parents
    bench(5.2, 37, Math.PI, playZone);
    bench(11.2, 37, Math.PI, playZone);
    tree(1.5, 37.6, 0.9, playZone, 1);

    /* ---------------- perimeter greenery ---------------- */
    for (let x = -78; x <= 78; x += 9) {
      if (Math.abs(x) > 14) {
        tree(x + (x % 3), 61.2 + (x % 2) * 0.8, 0.95 + (Math.abs(x) % 4) * 0.08, root, x % 2 ? 1 : 0);
      }
      if (Math.abs(x) % 2 === 0) {
        tree(x - 2, 86.5 + Math.abs(x % 3) * 2.4, 1.15, root, x % 4 ? 0 : 1);
      }
      if (Math.abs(x) > 12) {
        tree(x, -90 - Math.abs(x % 4) * 1.5, 1.05 + (Math.abs(x) % 5) * 0.08, root, 1);
        tree(x + 3, -99 - Math.abs(x % 3) * 2, 1.2, root, 0);
      }
    }
    for (let z = -82; z <= 58; z += 9) {
      tree(-69 + (z % 3), z, 0.95 + Math.abs(z % 3) * 0.1, root, 0);
      tree(-77 - Math.abs(z % 4), z + 3, 1.15, root, 1);
      tree(69 - (z % 3), z, 0.95 + Math.abs(z % 3) * 0.1, root, 1);
      tree(77 + Math.abs(z % 4), z + 3, 1.15, root, 0);
    }

    /* ---------------- register zone meshes ---------------- */
    Object.entries(zones).forEach(([id, g]) => {
      g.traverse((o) => {
        if (o.isMesh) {
          o.userData.zone = id;
          pickables.push(o);
        }
      });
    });

    /* ---------------- batch static geometry ----------------
       Every zone is a stack of thousands of tiny boxes. Merge them
       per material so the renderer submits far fewer draw calls.
       Animated props (swings) and transparent materials stay as-is. */
    root.updateMatrixWorld(true);

    const zoneOf = new Map();
    Object.entries(zones).forEach(([id, group]) => {
      group.traverse((o) => {
        if (o.isMesh) zoneOf.set(o, id);
      });
    });

    const animated = new Set();
    if (refs.swings) refs.swings.forEach((s) => s.pivot.traverse((o) => animated.add(o)));
    if (refs.flags) refs.flags.forEach((f) => f.pivot.traverse((o) => animated.add(o)));
    if (refs.seesaw) refs.seesaw.traverse((o) => animated.add(o));
    if (refs.barriers) refs.barriers.forEach((b) => b.pivot.traverse((o) => animated.add(o)));

    const buckets = new Map();
    root.traverse((o) => {
      if (!o.isMesh || animated.has(o)) return;
      const material = o.material;
      if (!material || Array.isArray(material)) return;
      if (material.transparent || material.isMeshBasicMaterial) return;

      const zid = zoneOf.get(o) || "root";
      const key = `${zid}|${material.uuid}|${o.castShadow ? 1 : 0}|${o.receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { zid, material, cast: o.castShadow, receive: o.receiveShadow, meshes: [], geos: [] };
        buckets.set(key, bucket);
      }

      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      geo.applyMatrix4(o.matrixWorld);
      bucket.meshes.push(o);
      bucket.geos.push(geo);
    });

    buckets.forEach((bucket) => {
      if (bucket.meshes.length < 2) {
        bucket.geos.forEach((g) => g.dispose());
        return;
      }

      const geometry = mergeGeometries(bucket.geos, false);
      bucket.geos.forEach((g) => g.dispose());
      if (!geometry) return;

      const mesh = new THREE.Mesh(geometry, bucket.material);
      mesh.castShadow = bucket.cast;
      mesh.receiveShadow = bucket.receive;
      if (bucket.zid !== "root") mesh.userData.zone = bucket.zid;
      root.add(mesh);
      geos.push(geometry);

      bucket.meshes.forEach((m) => m.removeFromParent());
    });

    pickables.length = 0;
    root.traverse((o) => {
      if (o.isMesh && o.userData.zone) pickables.push(o);
    });

    return {
      root,
      zones,
      pickables,
      refs,
      geos,
      mats,
      zoneGroup,
      add,
      box,
      cyl,
      ball,
      mat,
      input: {
        concrete,
        concreteDark,
        wall,
        wallWarm,
        wood,
        woodDark,
        roof,
        dark,
        green,
        greenDark,
        hedge,
        sand,
        track,
        metal,
        white,
        glass,
        water,
        lampGlass,
        grass,
        asphalt,
      },
    };
  }
