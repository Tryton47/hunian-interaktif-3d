import * as THREE from "three";

/* =========================================================
   Haven Township — living layer
   People, gardener, joggers, kids, cars, moving props
   ========================================================= */

const SKIN = [0xd9b08c, 0xc08e66, 0x8d5f43, 0xe4c3a2];
const SHIRT = [0xc9c1ad, 0x6b7c6d, 0x9a5f46, 0x46605e, 0xd8cfbd, 0x7a6a58, 0x5b86e2, 0x5f765f];
const PANTS = [0x3e423c, 0x2f3330, 0x6a6459, 0x4b5450, 0x8a7c6e];
const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

export function createActors({ root, refs }) {
  const geos = [];
  const mats = [];
  const matCache = new Map();
  const actors = [];

  const std = (color, opts = {}) => {
    const key = `${color}-${opts.roughness ?? 0.8}-${opts.metalness ?? 0}`;
    if (matCache.has(key)) return matCache.get(key);
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: opts.roughness ?? 0.8,
      metalness: opts.metalness ?? 0,
      ...opts,
    });
    matCache.set(key, m);
    mats.push(m);
    return m;
  };

  const add = (geo, material, x, y, z, opts = {}) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, material);
    mesh.position.set(x, y, z);
    if (opts.ry) mesh.rotation.y = opts.ry;
    if (opts.rx) mesh.rotation.x = opts.rx;
    if (opts.rz) mesh.rotation.z = opts.rz;
    mesh.castShadow = opts.cast !== false;
    mesh.receiveShadow = false;
    (opts.parent || root).add(mesh);
    return mesh;
  };

  const makePerson = (opts = {}) => {
    const skin = opts.skin ?? SKIN[Math.floor(Math.random() * SKIN.length)];
    const shirt = opts.shirt ?? SHIRT[Math.floor(Math.random() * SHIRT.length)];
    const pants = opts.pants ?? PANTS[Math.floor(Math.random() * PANTS.length)];
    const scale = opts.scale ?? 1;
    const g = new THREE.Group();
    g.scale.setScalar(scale);
    root.add(g);

    const body = add(
      new THREE.CapsuleGeometry(0.21, 0.5, 4, 10),
      std(shirt, { roughness: 0.9 }),
      0,
      1.28,
      0,
      { parent: g },
    );
    const head = add(new THREE.SphereGeometry(0.2, 14, 10), std(skin, { roughness: 0.85 }), 0, 1.9, 0, {
      parent: g,
    });
    add(new THREE.SphereGeometry(0.205, 12, 8), std(0x2d2a24, { roughness: 1 }), 0, 1.98, 0.02, {
      parent: g,
      cast: false,
    });
    head.position.y = 1.9;

    const legs = [];
    const arms = [];
    for (let i = 0; i < 2; i += 1) {
      const legPivot = new THREE.Group();
      legPivot.position.set(i ? 0.12 : -0.12, 0.86, 0);
      g.add(legPivot);
      add(new THREE.BoxGeometry(0.14, 0.8, 0.16), std(pants, { roughness: 0.95 }), 0, -0.4, 0, {
        parent: legPivot,
      });
      add(new THREE.BoxGeometry(0.15, 0.09, 0.26), std(0x3e423c, { roughness: 1 }), 0, -0.8, 0.05, {
        parent: legPivot,
      });
      legs.push(legPivot);

      const armPivot = new THREE.Group();
      armPivot.position.set(i ? 0.27 : -0.27, 1.52, 0);
      g.add(armPivot);
      add(new THREE.BoxGeometry(0.1, 0.62, 0.12), std(shirt, { roughness: 0.9 }), 0, -0.3, 0, {
        parent: armPivot,
      });
      add(new THREE.SphereGeometry(0.075, 8, 6), std(skin, { roughness: 0.85 }), 0, -0.63, 0, {
        parent: armPivot,
      });
      arms.push(armPivot);
    }

    return {
      group: g,
      body,
      head,
      legs,
      arms,
      // gait state: cycle is driven by distance walked, so feet never slide
      cycle: Math.random() * Math.PI * 2,
      amp: 0,
      lean: 0,
      stride: 1.7 * scale,
    };
  };

  const wrapAngle = (v) => {
    while (v > Math.PI) v -= Math.PI * 2;
    while (v < -Math.PI) v += Math.PI * 2;
    return v;
  };

  const animateWalk = (p, dt, opts = {}) => {
    const { moving = true, turn = 0, amp = 1, lean = 0, hop = 0, bob = 0.03 } = opts;
    // ease the gait in and out so nobody snaps from statue to sprint
    p.amp += ((moving ? 1 : 0) - p.amp) * Math.min(1, dt * 8);
    const a = p.amp;
    const s = Math.sin(p.cycle);
    const c = Math.cos(p.cycle);

    p.legs[0].rotation.x = s * 0.52 * a;
    p.legs[1].rotation.x = -s * 0.52 * a;
    p.arms[0].rotation.x = -s * 0.4 * a * amp;
    p.arms[1].rotation.x = s * 0.4 * a * amp;

    p.body.rotation.x = lean * a;
    p.body.rotation.z = s * 0.03 * a;
    p.head.rotation.x = lean * a * 0.5;
    p.head.rotation.z = -s * 0.045 * a;

    // lean into corners instead of pivoting like a turret
    p.lean += (turn * 0.085 - p.lean) * Math.min(1, dt * 5);
    p.group.rotation.z = p.lean;
    p.group.position.y = Math.abs(c) * (bob + hop) * a;
  };

  /* ---------------- pedestrians on sidewalks ---------------- */
  const walker = (path, speed, opts = {}) => {
    const person = makePerson(opts);
    const state = {
      path,
      i: 1,
      speed,
      pos: new THREE.Vector2(path[0][0], path[0][1]),
      yaw: 0,
      turn: 0,
    };
    person.group.position.set(state.pos.x, 0, state.pos.y);
    actors.push({
      update(t, dt) {
        const target = path[state.i];
        const dx = target[0] - state.pos.x;
        const dz = target[1] - state.pos.y;
        const dist = Math.hypot(dx, dz);
        let step = 0;
        if (dist < 0.35) {
          state.i = (state.i + 1) % path.length;
        } else {
          const targetYaw = Math.atan2(dx, dz);
          const diff = wrapAngle(targetYaw - state.yaw);
          state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.35, -1, 1);
          state.yaw += diff * Math.min(1, dt * 6.5);
          // ease off the throttle when the path bends so corners feel natural
          step = Math.min(dist, speed * dt * (1 - 0.4 * Math.abs(state.turn)));
          state.pos.x += (dx / dist) * step;
          state.pos.y += (dz / dist) * step;
        }
        person.cycle += (step / person.stride) * Math.PI * 2;
        person.group.position.set(state.pos.x, 0, state.pos.y);
        person.group.rotation.y = state.yaw;
        animateWalk(person, dt, {
          moving: step > 0.0002,
          turn: state.turn,
          amp: 1,
          bob: 0.028,
        });
      },
    });
    return person;
  };

  walker([[-8.2, 44], [-8.2, -36], [-6.2, -36], [-6.2, 44]], 1.35, {
    shirt: 0x6b7c6d,
    pants: 0x3e423c,
  });
  walker([[8.2, -36], [8.2, 20], [6.2, 20], [6.2, -36]], 1.2, {
    shirt: 0xd8cfbd,
    pants: 0x4b5450,
  });
  walker(
    [
      [-52, 16.8], [52, 16.8], [52, 18.6], [-52, 18.6],
    ],
    1.5,
    { shirt: 0x9a5f46, pants: 0x2f3330 },
  );
  walker(
    [
      [-52, 26.2], [-10, 26.2], [-10, 27.8], [-52, 27.8],
    ],
    1.15,
    { shirt: 0x46605e, pants: 0x3e423c, scale: 0.96 },
  );
  // pool deck stroll along the north walkway between clubhouse and pool
  walker(
    [
      [21, 3.0], [39, 3.0], [39, 3.9], [21, 3.9],
    ],
    0.85,
    { shirt: 0xd9b08c, pants: 0x4b5450, scale: 0.95 },
  );
  // cluster resident
  walker(
    [
      [30, -20], [30, -14], [44, -14], [44, -20], [38, -20], [38, -25], [30, -25],
    ],
    1.05,
    { shirt: 0x7a6a58, pants: 0x2f3330 },
  );

  /* ---------------- joggers on the trail ---------------- */
  const jogger = (offset, speed, color) => {
    const p = makePerson({ shirt: color, pants: 0x2f3330, scale: 1 });
    const state = {
      angle: offset,
      x: 47 + Math.cos(offset) * 18.2,
      z: 38 + Math.sin(offset) * 11.2,
      yaw: 0,
      turn: 0,
    };
    actors.push({
      update(t, dt) {
        state.angle += dt * speed;
        const a = state.angle;
        const x = 47 + Math.cos(a) * 18.2;
        const z = 38 + Math.sin(a) * 11.2;
        const dist = Math.hypot(x - state.x, z - state.z);
        state.x = x;
        state.z = z;
        const targetYaw = Math.atan2(-Math.sin(a) * 18.2, Math.cos(a) * 11.2);
        const diff = wrapAngle(targetYaw - state.yaw);
        state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.2, -1, 1);
        state.yaw += diff * Math.min(1, dt * 6);
        p.cycle += (dist / p.stride) * Math.PI * 2;
        p.group.position.set(x, 0, z);
        p.group.rotation.y = state.yaw;
        animateWalk(p, dt, { moving: true, turn: state.turn, amp: 1.35, lean: 0.13, bob: 0.05 });
      },
    });
  };
  jogger(0.4, 0.26, 0xc9c1ad);
  jogger(3.6, 0.22, 0x9a5f46);

  /* ---------------- gardener watering plants ---------------- */
  const gardener = makePerson({ shirt: 0x6b7c6d, pants: 0x3e423c, scale: 1 });
  gardener.group.position.set(-32.6, 0, 8.4);
  gardener.group.rotation.y = -1.9;
  // watering can
  const can = new THREE.Group();
  can.position.set(0.42, 1.05, 0.12);
  gardener.group.add(can);
  add(new THREE.CylinderGeometry(0.11, 0.13, 0.28, 10), std(0x7c817a, { metalness: 0.5, roughness: 0.4 }), 0, 0, 0, {
    parent: can,
  });
  add(new THREE.CylinderGeometry(0.02, 0.03, 0.34, 6), std(0x7c817a, { metalness: 0.5, roughness: 0.4 }), 0.14, 0.05, 0.16, {
    parent: can,
    rx: 0.9,
  });

  // water drops as points
  const DROPS = 34;
  const dropGeo = new THREE.BufferGeometry();
  const dropPos = new Float32Array(DROPS * 3);
  const dropSeed = new Float32Array(DROPS);
  for (let i = 0; i < DROPS; i += 1) {
    dropSeed[i] = Math.random();
    dropPos[i * 3] = 0.5 + Math.random() * 0.5;
    dropPos[i * 3 + 1] = 1.0 - Math.random() * 1.1;
    dropPos[i * 3 + 2] = 0.2 + Math.random() * 0.3;
  }
  dropGeo.setAttribute("position", new THREE.BufferAttribute(dropPos, 3));
  geos.push(dropGeo);
  const dropMat = new THREE.PointsMaterial({
    color: 0x9fc9c5,
    size: 0.045,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  mats.push(dropMat);
  const drops = new THREE.Points(dropGeo, dropMat);
  gardener.group.add(drops);

  actorGardenerUpdate();
  function actorGardenerUpdate() {
    actors.push({
      update(t) {
        const sway = Math.sin(t * 2.2) * 0.16;
        gardener.arms[1].rotation.x = -1.05 + sway;
        gardener.arms[0].rotation.x = 0.08 + Math.sin(t * 0.9) * 0.04;
        gardener.group.position.y = Math.abs(Math.sin(t * 1.1)) * 0.012;
        const pos = dropGeo.attributes.position;
        for (let i = 0; i < DROPS; i += 1) {
          dropSeed[i] += 0.012;
          if (dropSeed[i] > 1) dropSeed[i] = 0;
          const k = dropSeed[i];
          pos.array[i * 3] = 0.55 + k * 0.5;
          pos.array[i * 3 + 1] = 1.0 - k * 1.0;
          pos.array[i * 3 + 2] = 0.28 + Math.sin(k * 7 + i) * 0.12;
        }
        pos.needsUpdate = true;
      },
    });
  }

  /* ---------------- kids at the playground ---------------- */
  const kid = (offset, radius, speed, shirt) => {
    const p = makePerson({ shirt, pants: 0x3e423c, scale: 0.68 });
    const state = {
      angle: offset,
      x: 16.5 + Math.cos(offset) * radius,
      z: 33.5 + Math.sin(offset) * radius * 0.72,
      yaw: 0,
      turn: 0,
    };
    actors.push({
      update(t, dt) {
        state.angle += dt * speed;
        const a = state.angle;
        const x = 16.5 + Math.cos(a) * radius;
        const z = 33.5 + Math.sin(a) * radius * 0.72;
        const dist = Math.hypot(x - state.x, z - state.z);
        state.x = x;
        state.z = z;
        const targetYaw = Math.atan2(-Math.sin(a) * radius, Math.cos(a) * radius * 0.72);
        const diff = wrapAngle(targetYaw - state.yaw);
        state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.25, -1, 1);
        state.yaw += diff * Math.min(1, dt * 7);
        p.cycle += (dist / p.stride) * Math.PI * 2;
        p.group.position.set(x, 0, z);
        p.group.rotation.y = state.yaw;
        animateWalk(p, dt, { moving: true, turn: state.turn, amp: 1.15, hop: 0.045, bob: 0.02 });
      },
    });
  };
  kid(0.2, 3.6, 0.4, 0xc9a24d);
  kid(2.6, 4.4, -0.33, 0xa9503c);
  kid(4.4, 2.6, 0.5, 0x4f7d7d);

  // kid on a spring rider, bouncing
  const rider = makePerson({ shirt: 0xc9a24d, pants: 0x3e423c, scale: 0.62 });
  rider.group.position.set(19.7, 0.72, 30.7);
  actors.push({
    update(t) {
      rider.group.position.y = 0.72 + Math.abs(Math.sin(t * 3.4)) * 0.08;
      rider.group.rotation.z = Math.sin(t * 3.4) * 0.05;
      rider.legs[0].rotation.x = 0.8;
      rider.legs[1].rotation.x = 0.8;
      rider.arms[0].rotation.x = 0.5;
      rider.arms[1].rotation.x = 0.5;
    },
  });

  /* ---------------- swings ---------------- */
  if (refs.swings) {
    actors.push({
      update(t) {
        refs.swings.forEach((s) => {
          s.pivot.rotation.x = Math.sin(t * 1.5 + s.phase) * 0.12;
        });
      },
    });
  }

  /* ---------------- birds ---------------- */
  const birdMat = std(0x3f4640, { roughness: 0.88 });
  const wingGeo = new THREE.BoxGeometry(0.62, 0.05, 0.2);
  const bodyGeo = new THREE.BoxGeometry(0.13, 0.08, 0.46);
  geos.push(wingGeo, bodyGeo);
  const flock = [];
  for (let i = 0; i < 7; i += 1) {
    const g = new THREE.Group();
    const body = new THREE.Mesh(bodyGeo, birdMat);
    const left = new THREE.Mesh(wingGeo, birdMat);
    const right = new THREE.Mesh(wingGeo, birdMat);
    left.position.x = -0.33;
    right.position.x = 0.33;
    body.castShadow = left.castShadow = right.castShadow = false;
    g.add(body, left, right);
    g.scale.setScalar(2.2 + Math.random() * 1.1);
    root.add(g);
    flock.push({
      g,
      left,
      right,
      cx: -6 + (Math.random() - 0.5) * 26,
      cz: -8 + (Math.random() - 0.5) * 26,
      radius: 18 + Math.random() * 24,
      height: 25 + Math.random() * 11,
      speed: 0.055 + Math.random() * 0.05,
      angle: Math.random() * Math.PI * 2,
      flap: 4.5 + Math.random() * 3,
      phase: Math.random() * 6.28,
    });
  }
  actors.push({
    update(t, dt) {
      for (const b of flock) {
        b.angle += dt * b.speed;
        const a = b.angle;
        const x = b.cx + Math.cos(a) * b.radius;
        const z = b.cz + Math.sin(a) * b.radius;
        b.g.position.set(x, b.height + Math.sin(t * 0.45 + b.phase) * 0.9, z);
        b.g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
        const flap = Math.sin(t * b.flap + b.phase) * 0.5;
        b.left.rotation.z = flap;
        b.right.rotation.z = -flap;
      }
    },
  });

  /* ---------------- cars ---------------- */
  const makeCar = (color) => {
    const g = new THREE.Group();
    root.add(g);
    const paint = std(color, { roughness: 0.25, metalness: 0.38 });
    add(new THREE.BoxGeometry(4.3, 0.6, 1.85), paint, 0, 0.62, 0, { parent: g });
    add(new THREE.BoxGeometry(2.35, 0.55, 1.62), paint, -0.15, 1.16, 0, { parent: g });
    add(new THREE.BoxGeometry(2.15, 0.36, 1.66), std(0x22302e, { roughness: 0.12, metalness: 0.35 }), -0.15, 1.19, 0, {
      parent: g,
      cast: false,
    });
    [[-1.35, 0.86], [1.38, 0.86], [-1.35, -0.86], [1.38, -0.86]].forEach(([x, z]) => {
      const w = add(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 12), std(0x24261f, { roughness: 0.93 }), x, 0.35, z, {
        parent: g,
      });
      w.rotation.x = Math.PI / 2;
    });
    add(new THREE.BoxGeometry(0.14, 0.16, 0.42), std(0xfff0c8, { emissive: 0xffdca0, emissiveIntensity: 0.65 }), 2.16, 0.64, 0.45, { parent: g, cast: false });
    add(new THREE.BoxGeometry(0.14, 0.16, 0.42), std(0xfff0c8, { emissive: 0xffdca0, emissiveIntensity: 0.65 }), 2.16, 0.64, -0.45, { parent: g, cast: false });
    add(new THREE.BoxGeometry(0.08, 0.12, 0.35), std(0x8c2f24, { emissive: 0x9b3427, emissiveIntensity: 0.45 }), -2.16, 0.66, 0.5, { parent: g, cast: false });
    add(new THREE.BoxGeometry(0.08, 0.12, 0.35), std(0x8c2f24, { emissive: 0x9b3427, emissiveIntensity: 0.45 }), -2.16, 0.66, -0.5, { parent: g, cast: false });
    return g;
  };

  // turn a square road loop into a closed curve with rounded corners
  const roadLoop = (points, radius = 3.4) => {
    const pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    const n = pts.length;
    const corners = pts.map((cur, i) => {
      const prev = pts[(i - 1 + n) % n];
      const next = pts[(i + 1) % n];
      const inDir = new THREE.Vector3().subVectors(prev, cur).normalize();
      const outDir = new THREE.Vector3().subVectors(next, cur).normalize();
      const r = Math.min(radius, prev.distanceTo(cur) * 0.3, next.distanceTo(cur) * 0.3);
      return {
        cur,
        a: cur.clone().addScaledVector(inDir, r),
        b: cur.clone().addScaledVector(outDir, r),
      };
    });
    const curve = new THREE.CurvePath();
    for (let i = 0; i < n; i += 1) {
      const next = corners[(i + 1) % n];
      curve.add(new THREE.LineCurve3(corners[i].b, next.a));
      curve.add(new THREE.QuadraticBezierCurve3(next.a, next.cur, next.b));
    }
    return curve;
  };

  const carDriver = (loop, speed, color, startU = 0) => {
    const g = makeCar(color);
    const len = loop.getLength();
    const state = { u: startU, yaw: 0, speed };
    // face the travel direction: the model's nose points down +X
    const faceTangent = (tan) => Math.atan2(-tan.z, tan.x);
    const tan = loop.getTangentAt(startU);
    state.yaw = faceTangent(tan);
    loop.getPointAt(startU, g.position);
    g.rotation.y = state.yaw;

    actors.push({
      update(t, dt) {
        // read the bend ahead and ease off before entering it
        const here = loop.getTangentAt(state.u);
        const ahead = loop.getTangentAt((state.u + 0.012) % 1);
        const bend = Math.acos(clampNum(here.dot(ahead), -1, 1));
        const want = speed * (1 - Math.min(0.42, bend * 2.6));
        state.speed += (want - state.speed) * Math.min(1, dt * 2.2);

        state.u = (state.u + (state.speed * dt) / len) % 1;
        loop.getPointAt(state.u, g.position);
        g.position.y = Math.sin(t * 8.5 + state.u * 40) * 0.012;

        const dir = loop.getTangentAt(state.u);
        const diff = wrapAngle(faceTangent(dir) - state.yaw);
        state.yaw += diff * Math.min(1, dt * 7);
        g.rotation.y = state.yaw;
        // lean the body a touch through the corner
        g.rotation.z = clampNum(-diff * 0.6, -0.035, 0.035);
      },
    });
    return g;
  };

  // main boulevard loop
  carDriver(roadLoop([[-3, 50], [-3, -40], [3, -40], [3, 50]], 3), 6.4, 0x6b7c6d, 0);
  // north street
  carDriver(roadLoop([[-58, 18.6], [58, 18.6], [58, 25.4], [-58, 25.4]], 3.2), 5.6, 0xb8ae9a, 0.18);
  // central street
  carDriver(roadLoop([[-52, -8.6], [52, -8.6], [52, -15.4], [-52, -15.4]], 3.2), 5.2, 0x4c5352, 0.42);
  // service loop behind the clusters
  carDriver(roadLoop([[-3, -42], [-46, -42], [-46, -50], [-3, -50]], 2.6), 4.6, 0x8a6a4d, 0.66);

  /* ---------------- update loop ---------------- */
  const update = (t, dt) => {
    for (const a of actors) a.update(t, dt);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    matCache.clear();
  };

  return { update, dispose };
}
