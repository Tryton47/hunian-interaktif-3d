import * as THREE from "three";
import { loadOptionalGLB, instantiateGLB } from "./assets.js";

/* =========================================================
   Haven Township — living layer
   Articulated people, biomechanical gait, sculpted vehicles,
   soaring birds, and reactive playground props.
   ========================================================= */

const SKIN = [0xd9b08c, 0xc08e66, 0x8d5f43, 0xe4c3a2];
const SHIRT = [0xc9c1ad, 0x6b7c6d, 0x9a5f46, 0x46605e, 0xd8cfbd, 0x7a6a58, 0x5b86e2, 0x5f765f];
const PANTS = [0x3e423c, 0x2f3330, 0x6a6459, 0x4b5450, 0x8a7c6e];
const HAIR = [0x2d2a24, 0x3b2f26, 0x1f1e1c, 0x523f31];
const clampNum = (v, a, b) => Math.max(a, Math.min(b, v));

const wrapAngle = (v) => {
  while (v > Math.PI) v -= Math.PI * 2;
  while (v < -Math.PI) v += Math.PI * 2;
  return v;
};

// Build a closed path with smooth rounded corners
function buildRoundedLoop(points, radius = 3.0) {
  const pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const n = pts.length;
  const corners = pts.map((cur, i) => {
    const prev = pts[(i - 1 + n) % n];
    const next = pts[(i + 1) % n];
    const inDir = new THREE.Vector3().subVectors(prev, cur).normalize();
    const outDir = new THREE.Vector3().subVectors(next, cur).normalize();
    const r = Math.min(radius, prev.distanceTo(cur) * 0.35, next.distanceTo(cur) * 0.35);
    return {
      cur,
      a: cur.clone().addScaledVector(inDir, r),
      b: cur.clone().addScaledVector(outDir, r),
    };
  });
  const curve = new THREE.CurvePath();
  for (let i = 0; i < n; i += 1) {
    const next = corners[(i + 1) % n];
    if (corners[i].b.distanceToSquared(next.a) > 1e-4) {
      curve.add(new THREE.LineCurve3(corners[i].b, next.a));
    }
    curve.add(new THREE.QuadraticBezierCurve3(next.a, next.cur, next.b));
  }
  return curve;
}

export function createActors({ root, refs }) {
  const geos = [];
  const mats = [];
  const matCache = new Map();
  const actors = [];

  const trackGeo = (geo) => {
    geos.push(geo);
    return geo;
  };

  const std = (color, opts = {}) => {
    const key = `${color}-${opts.roughness ?? 0.8}-${opts.metalness ?? 0}-${opts.emissive ?? 0}-${opts.emissiveIntensity ?? 0}`;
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

  const makeMesh = (geo, material, x = 0, y = 0, z = 0, opts = {}) => {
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

  /* ---------------- shared geometries for people ---------------- */
  const personGeos = {
    torso: trackGeo(new THREE.CapsuleGeometry(0.185, 0.38, 5, 10)),
    pelvis: trackGeo(new THREE.CapsuleGeometry(0.16, 0.1, 4, 8)),
    head: trackGeo(new THREE.SphereGeometry(0.175, 14, 10)),
    hair: trackGeo(new THREE.SphereGeometry(0.182, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    thigh: trackGeo(new THREE.CapsuleGeometry(0.072, 0.28, 4, 8)),
    shin: trackGeo(new THREE.CapsuleGeometry(0.056, 0.28, 4, 8)),
    shoe: trackGeo(new THREE.CapsuleGeometry(0.058, 0.11, 4, 8)),
    upperArm: trackGeo(new THREE.CapsuleGeometry(0.052, 0.21, 4, 8)),
    forearm: trackGeo(new THREE.CapsuleGeometry(0.044, 0.19, 4, 8)),
    hand: trackGeo(new THREE.SphereGeometry(0.052, 8, 6)),
  };

  const makePerson = (opts = {}) => {
    const skin = opts.skin ?? SKIN[Math.floor(Math.random() * SKIN.length)];
    const shirt = opts.shirt ?? SHIRT[Math.floor(Math.random() * SHIRT.length)];
    const pants = opts.pants ?? PANTS[Math.floor(Math.random() * PANTS.length)];
    const hair = opts.hair ?? HAIR[Math.floor(Math.random() * HAIR.length)];
    const scale = opts.scale ?? 1;

    const g = new THREE.Group();
    g.scale.setScalar(scale);
    root.add(g);

    const shirtMat = std(shirt, { roughness: 0.88 });
    const pantsMat = std(pants, { roughness: 0.92 });
    const skinMat = std(skin, { roughness: 0.82 });
    const shoeMat = std(0x363934, { roughness: 0.95 });
    const hairMat = std(hair, { roughness: 0.95 });

    // Pelvis is the center of mass (y = 0.88)
    const pelvis = new THREE.Group();
    pelvis.position.y = 0.88;
    g.add(pelvis);
    makeMesh(personGeos.pelvis, pantsMat, 0, 0.02, 0, { parent: pelvis, rz: Math.PI / 2 });

    // Spine / upper body counter-rotates against pelvis
    const spine = new THREE.Group();
    spine.position.y = 0.08;
    pelvis.add(spine);
    const torso = makeMesh(personGeos.torso, shirtMat, 0, 0.3, 0, { parent: spine });

    // Head + hair cap
    const head = new THREE.Group();
    head.position.y = 0.78;
    spine.add(head);
    makeMesh(personGeos.head, skinMat, 0, 0, 0, { parent: head });
    makeMesh(personGeos.hair, hairMat, 0, 0.02, -0.015, { parent: head, rx: -0.18, cast: false });

    // Articulated 2-segment legs & arms
    const legs = [];
    const knees = [];
    const ankles = [];
    const arms = [];
    const elbows = [];

    for (let i = 0; i < 2; i += 1) {
      const side = i ? 1 : -1;

      // Hip -> Thigh -> Knee -> Shin -> Ankle -> Shoe
      const hip = new THREE.Group();
      hip.position.set(side * 0.1, 0, 0);
      pelvis.add(hip);
      makeMesh(personGeos.thigh, pantsMat, 0, -0.2, 0, { parent: hip });

      const knee = new THREE.Group();
      knee.position.set(0, -0.4, 0);
      hip.add(knee);
      makeMesh(personGeos.shin, pantsMat, 0, -0.21, 0, { parent: knee });

      const ankle = new THREE.Group();
      ankle.position.set(0, -0.42, 0);
      knee.add(ankle);
      makeMesh(personGeos.shoe, shoeMat, 0, -0.01, 0.05, { parent: ankle, rx: Math.PI / 2 });

      legs.push(hip);
      knees.push(knee);
      ankles.push(ankle);

      // Shoulder -> UpperArm -> Elbow -> Forearm -> Hand
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.24, 0.56, 0);
      spine.add(shoulder);
      makeMesh(personGeos.upperArm, shirtMat, 0, -0.15, 0, { parent: shoulder });

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.3, 0);
      shoulder.add(elbow);
      makeMesh(personGeos.forearm, skinMat, 0, -0.14, 0, { parent: elbow });
      makeMesh(personGeos.hand, skinMat, 0, -0.28, 0, { parent: elbow, cast: false });

      arms.push(shoulder);
      elbows.push(elbow);
    }

    return {
      group: g,
      pelvis,
      spine,
      body: torso,
      head,
      legs,
      knees,
      ankles,
      arms,
      elbows,
      cycle: Math.random() * Math.PI * 2,
      amp: 0,
      lean: 0,
      stride: 1.65 * scale,
    };
  };

  /* ---------------- biomechanical gait animation ---------------- */
  // Note: person faces +Z. Positive rotation.x swings limb backward (-Z),
  // negative rotation.x swings limb forward (+Z).
  // Anatomical knee bend = positive rx; anatomical elbow bend = negative rx.
  const animateWalk = (p, dt, opts = {}) => {
    const {
      moving = true,
      turn = 0,
      amp = 1,
      lean = 0,
      hop = 0,
      bob = 0.028,
      run = false,
    } = opts;

    p.amp += ((moving ? 1 : 0) - p.amp) * Math.min(1, dt * 8);
    const a = p.amp;
    const s = Math.sin(p.cycle);
    const c = Math.cos(p.cycle);

    const hipSwing = run ? 0.68 : 0.46;
    const kneeFlex = run ? 1.15 : 0.68;
    const armSwing = run ? 0.62 : 0.36;
    const elbowBase = run ? 1.25 : 0.24;

    // Legs: hip swing + natural swing-phase knee bend + ankle pitch
    p.legs[0].rotation.x = s * hipSwing * a;
    p.legs[1].rotation.x = -s * hipSwing * a;

    // Knee bends when leg swings forward (leg0 forward velocity when c > 0? Wait:
    // d/dt(sin) = cos. At cycle=0, sin=0 and increasing -> leg0 moving +rx (back).
    // At cycle=PI, sin=0 and decreasing -> leg0 moving -rx (forward, c = -1).
    // So leg0 swings forward when c < 0; leg1 swings forward when c > 0.)
    const k0 = 0.05 + Math.max(0, -c) * kneeFlex;
    const k1 = 0.05 + Math.max(0, c) * kneeFlex;
    p.knees[0].rotation.x = k0 * a;
    p.knees[1].rotation.x = k1 * a;

    p.ankles[0].rotation.x = (-s * 0.18 - k0 * 0.25) * a;
    p.ankles[1].rotation.x = (s * 0.18 - k1 * 0.25) * a;

    // Arms: opposite to legs, with natural elbow flexion + follow-through
    p.arms[0].rotation.x = -s * armSwing * a * amp;
    p.arms[1].rotation.x = s * armSwing * a * amp;
    p.arms[0].rotation.z = 0.06 + 0.03 * a;
    p.arms[1].rotation.z = -0.06 - 0.03 * a;

    // Forearm bends more on forward swing (-rx)
    p.elbows[0].rotation.x = -(elbowBase + Math.max(0, s) * (run ? 0.35 : 0.26)) * a;
    p.elbows[1].rotation.x = -(elbowBase + Math.max(0, -s) * (run ? 0.35 : 0.26)) * a;

    // Pelvis & Spine counter-rotation (eliminates robotic stiffness)
    p.pelvis.position.y = 0.88 + (Math.abs(c) * (bob + hop) - 0.022) * a;
    p.pelvis.rotation.y = -s * (run ? 0.13 : 0.08) * a;
    p.pelvis.rotation.z = s * 0.035 * a;

    p.spine.rotation.x = lean * a;
    p.spine.rotation.y = s * (run ? 0.16 : 0.11) * a;
    p.spine.rotation.z = -s * 0.025 * a;

    // Head stabilizes against torso twist
    p.head.rotation.x = -lean * 0.4 * a + Math.sin(p.cycle * 2) * 0.02 * a;
    p.head.rotation.y = -s * 0.04 * a;

    // Lean smoothly into turns
    p.lean += (turn * 0.095 - p.lean) * Math.min(1, dt * 5);
    p.group.rotation.z = p.lean;
  };

  /* ---------------- pedestrians on smooth rounded sidewalks ---------------- */
  const walker = (points, speed, opts = {}) => {
    const person = makePerson(opts);
    const loop = buildRoundedLoop(points, opts.cornerRadius ?? 1.2);
    const len = loop.getLength();
    const state = {
      u: opts.startU ?? Math.random(),
      pos: new THREE.Vector3(),
      yaw: 0,
      turn: 0,
      pauseTimer: 0,
      nextPause: 8 + Math.random() * 14,
    };

    loop.getPointAt(state.u, state.pos);
    const initTan = loop.getTangentAt(state.u);
    state.yaw = Math.atan2(initTan.x, initTan.z);
    person.group.position.copy(state.pos);
    person.group.rotation.y = state.yaw;

    actors.push({
      update(t, dt) {
        let moving = true;
        let step = 0;

        if (opts.canPause) {
          state.nextPause -= dt;
          if (state.nextPause <= 0 && state.pauseTimer <= 0) {
            state.pauseTimer = 1.6 + Math.random() * 1.8;
            state.nextPause = 10 + Math.random() * 16;
          }
          if (state.pauseTimer > 0) {
            state.pauseTimer -= dt;
            moving = false;
            // Subtle idle look-around while paused
            person.head.rotation.y = Math.sin(t * 1.4) * 0.28;
          }
        }

        if (moving) {
          const here = loop.getTangentAt(state.u);
          const ahead = loop.getTangentAt((state.u + 0.015) % 1);
          const bend = Math.acos(clampNum(here.dot(ahead), -1, 1));
          const curSpeed = speed * (1 - Math.min(0.35, bend * 1.6));
          step = curSpeed * dt;
          state.u = (state.u + step / len) % 1;
          loop.getPointAt(state.u, state.pos);

          const targetYaw = Math.atan2(here.x, here.z);
          const diff = wrapAngle(targetYaw - state.yaw);
          state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.25, -1, 1);
          state.yaw += diff * Math.min(1, dt * 7);
        } else {
          state.turn *= Math.max(0, 1 - dt * 6);
        }

        person.cycle += (step / person.stride) * Math.PI * 2;
        person.group.position.copy(state.pos);
        person.group.rotation.y = state.yaw;
        animateWalk(person, dt, {
          moving,
          turn: state.turn,
          amp: 1,
          bob: 0.026,
        });
      },
    });
    return person;
  };

  walker([[-8.2, 44], [-8.2, -36], [-6.2, -36], [-6.2, 44]], 1.35, {
    shirt: 0x6b7c6d,
    pants: 0x3e423c,
    startU: 0.08,
  });
  walker([[8.2, -36], [8.2, 20], [6.2, 20], [6.2, -36]], 1.2, {
    shirt: 0xd8cfbd,
    pants: 0x4b5450,
    startU: 0.35,
  });
  walker(
    [
      [-52, 16.8], [52, 16.8], [52, 18.6], [-52, 18.6],
    ],
    1.5,
    { shirt: 0x9a5f46, pants: 0x2f3330, startU: 0.15 },
  );
  walker(
    [
      [-52, 26.2], [-10, 26.2], [-10, 27.8], [-52, 27.8],
    ],
    1.15,
    { shirt: 0x46605e, pants: 0x3e423c, scale: 0.96, startU: 0.52 },
  );
  // pool deck stroll along the north walkway between clubhouse and pool
  walker(
    [
      [21, 3.0], [39, 3.0], [39, 3.9], [21, 3.9],
    ],
    0.88,
    { shirt: 0xd9b08c, pants: 0x4b5450, scale: 0.95, cornerRadius: 0.4, canPause: true, startU: 0.25 },
  );
  // cozy kost boutique villa garden promenade stroll
  walker(
    [
      [-45, 4.4], [-17, 4.4], [-17, 5.8], [-45, 5.8],
    ],
    0.92,
    { shirt: 0x5f765f, pants: 0x3e423c, scale: 0.98, cornerRadius: 0.6, canPause: true, startU: 0.2 },
  );
  // cluster resident
  walker(
    [
      [30, -20], [30, -14], [44, -14], [44, -20], [38, -20], [38, -25], [30, -25],
    ],
    1.05,
    { shirt: 0x7a6a58, pants: 0x2f3330, canPause: true, startU: 0.4 },
  );

  /* ---------------- joggers on the trail ---------------- */
  const jogger = (offset, speed, color) => {
    const p = makePerson({ shirt: color, pants: 0x2f3330, scale: 1 });
    const state = {
      angle: offset,
      x: 47 + Math.cos(offset) * 18.4,
      z: 45 + Math.sin(offset) * 11.5,
      yaw: 0,
      turn: 0,
    };
    actors.push({
      update(t, dt) {
        state.angle += dt * speed;
        const a = state.angle;
        const x = 47 + Math.cos(a) * 18.4;
        const z = 45 + Math.sin(a) * 11.5;
        const dist = Math.hypot(x - state.x, z - state.z);
        state.x = x;
        state.z = z;
        const targetYaw = Math.atan2(-Math.sin(a) * 18.4, Math.cos(a) * 11.5);
        const diff = wrapAngle(targetYaw - state.yaw);
        state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.2, -1, 1);
        state.yaw += diff * Math.min(1, dt * 6);
        p.cycle += (dist / p.stride) * Math.PI * 2;
        p.group.position.set(x, 0, z);
        p.group.rotation.y = state.yaw;
        animateWalk(p, dt, {
          moving: true,
          turn: state.turn,
          amp: 1.15,
          lean: 0.16,
          hop: 0.045,
          bob: 0.03,
          run: true,
        });
      },
    });
  };
  jogger(0.4, 0.26, 0xc9c1ad);
  jogger(3.6, 0.22, 0x9a5f46);

  /* ---------------- gardener watering plants ---------------- */
  const gardener = makePerson({ shirt: 0x6b7c6d, pants: 0x3e423c, scale: 1 });
  gardener.group.position.set(-32.6, 0, 8.4);
  gardener.group.rotation.y = -1.9;

  // Watering can attached to right hand/forearm
  const can = new THREE.Group();
  can.position.set(0.02, -0.28, 0.12);
  gardener.elbows[1].add(can);
  const metalMat = std(0x7c817a, { metalness: 0.55, roughness: 0.35 });
  makeMesh(trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.26, 10)), metalMat, 0, 0, 0, {
    parent: can,
  });
  makeMesh(trackGeo(new THREE.CylinderGeometry(0.02, 0.03, 0.32, 6)), metalMat, 0, 0.04, 0.18, {
    parent: can,
    rx: 0.95,
  });

  // Parabolic gravity-driven water drops
  const DROPS = 40;
  const dropGeo = trackGeo(new THREE.BufferGeometry());
  const dropPos = new Float32Array(DROPS * 3);
  const dropSeed = new Float32Array(DROPS);
  for (let i = 0; i < DROPS; i += 1) {
    dropSeed[i] = Math.random();
  }
  dropGeo.setAttribute("position", new THREE.BufferAttribute(dropPos, 3));
  const dropMat = new THREE.PointsMaterial({
    color: 0xa6d8d4,
    size: 0.055,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  mats.push(dropMat);
  const drops = new THREE.Points(dropGeo, dropMat);
  gardener.group.add(drops);

  actors.push({
    update(t, dt) {
      const sway = Math.sin(t * 1.8) * 0.14;
      const breathe = Math.sin(t * 2.1) * 0.02;
      gardener.spine.rotation.x = 0.08 + breathe;
      gardener.spine.rotation.y = Math.sin(t * 0.9) * 0.12;
      gardener.head.rotation.x = 0.18 + Math.sin(t * 1.3) * 0.04;
      gardener.arms[1].rotation.x = -0.68 + sway;
      gardener.elbows[1].rotation.x = -0.45 + Math.sin(t * 1.8) * 0.08;
      gardener.arms[0].rotation.x = 0.08 + Math.sin(t * 0.9) * 0.05;
      gardener.elbows[0].rotation.x = -0.25;
      gardener.knees[0].rotation.x = 0.08;
      gardener.knees[1].rotation.x = 0.08;

      const pos = dropGeo.attributes.position;
      for (let i = 0; i < DROPS; i += 1) {
        dropSeed[i] = (dropSeed[i] + dt * 1.35) % 1;
        const k = dropSeed[i];
        const spread = ((i % 5) - 2) * 0.035;
        // Parabolic trajectory from spout
        pos.array[i * 3] = 0.24 + spread * k + Math.sin(t * 1.8) * 0.06;
        pos.array[i * 3 + 1] = 1.05 + k * 0.12 - k * k * 1.15;
        pos.array[i * 3 + 2] = 0.52 + k * 0.65;
      }
      pos.needsUpdate = true;
    },
  });

  /* ---------------- kids at the playground ---------------- */
  const kid = (offset, radius, speed, shirt) => {
    const p = makePerson({ shirt, pants: 0x3e423c, scale: 0.68 });
    const state = {
      angle: offset,
      x: 17.5 + Math.cos(offset) * radius,
      z: 38.5 + Math.sin(offset) * radius * 0.72,
      yaw: 0,
      turn: 0,
    };
    actors.push({
      update(t, dt) {
        state.angle += dt * speed;
        const a = state.angle;
        const x = 17.5 + Math.cos(a) * radius;
        const z = 38.5 + Math.sin(a) * radius * 0.72;
        const dist = Math.hypot(x - state.x, z - state.z);
        state.x = x;
        state.z = z;
        const dirSign = speed >= 0 ? 1 : -1;
        const targetYaw = Math.atan2(-Math.sin(a) * radius * dirSign, Math.cos(a) * radius * 0.72 * dirSign);
        const diff = wrapAngle(targetYaw - state.yaw);
        state.turn = clampNum((diff / Math.max(dt, 0.016)) * 0.25, -1, 1);
        state.yaw += diff * Math.min(1, dt * 7);
        p.cycle += (dist / p.stride) * Math.PI * 2;
        p.group.position.set(x, 0, z);
        p.group.rotation.y = state.yaw;
        animateWalk(p, dt, {
          moving: true,
          turn: state.turn,
          amp: 1.15,
          hop: 0.05,
          bob: 0.02,
          run: true,
        });
      },
    });
  };
  kid(0.2, 3.6, 0.4, 0xc9a24d);
  kid(2.6, 4.4, -0.33, 0xa9503c);
  kid(4.4, 2.6, 0.5, 0x4f7d7d);

  // Kid on a spring rider, leaning back-and-forth with spring motion
  const rider = makePerson({ shirt: 0xc9a24d, pants: 0x3e423c, scale: 0.62 });
  rider.group.position.set(20.7, 0.56, 35.7);
  rider.legs[0].rotation.x = -0.75;
  rider.legs[1].rotation.x = -0.75;
  rider.knees[0].rotation.x = 0.85;
  rider.knees[1].rotation.x = 0.85;
  rider.arms[0].rotation.x = -0.65;
  rider.arms[1].rotation.x = -0.65;
  rider.elbows[0].rotation.x = -0.4;
  rider.elbows[1].rotation.x = -0.4;
  actors.push({
    update(t) {
      const rock = Math.sin(t * 3.4);
      rider.group.position.y = 0.56 + Math.abs(rock) * 0.06;
      rider.group.rotation.x = rock * 0.16;
      rider.group.rotation.z = Math.sin(t * 1.7) * 0.04;
      rider.spine.rotation.x = -rock * 0.12;
      rider.head.rotation.x = rock * 0.08;
    },
  });

  /* ---------------- swings ---------------- */
  if (refs.swings) {
    actors.push({
      update(t) {
        refs.swings.forEach((s, idx) => {
          // Slight natural phase/frequency difference per swing
          const freq = 1.45 + idx * 0.08;
          s.pivot.rotation.x = Math.sin(t * freq + s.phase) * 0.16;
        });
      },
    });
  }

  /* ---------------- articulated soaring birds ---------------- */
  const birdMat = std(0x3f4640, { roughness: 0.86 });
  const birdGeos = {
    body: trackGeo(new THREE.ConeGeometry(0.08, 0.46, 6)),
    innerWing: trackGeo(new THREE.BoxGeometry(0.32, 0.03, 0.18)),
    outerWing: trackGeo(new THREE.BoxGeometry(0.3, 0.02, 0.13)),
    tail: trackGeo(new THREE.BoxGeometry(0.16, 0.02, 0.18)),
  };
  birdGeos.body.rotateX(Math.PI / 2);

  const flock = [];
  for (let i = 0; i < 8; i += 1) {
    const g = new THREE.Group();
    const body = makeMesh(birdGeos.body, birdMat, 0, 0, 0, { parent: g, cast: false });
    makeMesh(birdGeos.tail, birdMat, 0, 0.01, -0.25, { parent: g, cast: false });

    const leftInner = new THREE.Group();
    leftInner.position.set(-0.04, 0.01, 0.02);
    g.add(leftInner);
    makeMesh(birdGeos.innerWing, birdMat, -0.16, 0, 0, { parent: leftInner, cast: false });

    const leftOuter = new THREE.Group();
    leftOuter.position.set(-0.32, 0, 0);
    leftInner.add(leftOuter);
    makeMesh(birdGeos.outerWing, birdMat, -0.15, 0, -0.02, { parent: leftOuter, cast: false });

    const rightInner = new THREE.Group();
    rightInner.position.set(0.04, 0.01, 0.02);
    g.add(rightInner);
    makeMesh(birdGeos.innerWing, birdMat, 0.16, 0, 0, { parent: rightInner, cast: false });

    const rightOuter = new THREE.Group();
    rightOuter.position.set(0.32, 0, 0);
    rightInner.add(rightOuter);
    makeMesh(birdGeos.outerWing, birdMat, 0.15, 0, -0.02, { parent: rightOuter, cast: false });

    g.scale.setScalar(2.1 + Math.random() * 1.0);
    root.add(g);
    flock.push({
      g,
      body,
      leftInner,
      leftOuter,
      rightInner,
      rightOuter,
      cx: -6 + (Math.random() - 0.5) * 28,
      cz: -8 + (Math.random() - 0.5) * 28,
      radius: 18 + Math.random() * 26,
      height: 25 + Math.random() * 12,
      speed: 0.055 + Math.random() * 0.05,
      angle: Math.random() * Math.PI * 2,
      flap: 5.8 + Math.random() * 2.4,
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

        // Flap-then-glide envelope: alternate between active flapping and smooth soaring
        const glideCycle = Math.sin(t * 0.45 + b.phase);
        const flapAmp = clampNum((glideCycle + 0.35) * 1.4, 0.05, 1);

        const soarY = Math.sin(t * 0.45 + b.phase) * 1.1;
        const climbSlope = Math.cos(t * 0.45 + b.phase) * 0.12;
        b.g.position.set(x, b.height + soarY, z);
        b.g.rotation.y = Math.atan2(-Math.sin(a), Math.cos(a));
        b.g.rotation.x = -climbSlope;
        // Bank gently inward while circling
        b.g.rotation.z = 0.18 + Math.sin(t * 0.6 + b.phase) * 0.06;

        const innerFlap = Math.sin(t * b.flap + b.phase) * 0.46 * flapAmp + (1 - flapAmp) * 0.12;
        const outerFlap = Math.sin(t * b.flap + b.phase - 0.55) * 0.52 * flapAmp - (1 - flapAmp) * 0.08;

        b.leftInner.rotation.z = -innerFlap;
        b.rightInner.rotation.z = innerFlap;
        b.leftOuter.rotation.z = -outerFlap;
        b.rightOuter.rotation.z = outerFlap;
      }
    },
  });

  /* ---------------- sculpted cars with spinning/steering wheels + suspension ---------------- */
  const wheelTireGeo = trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.22, 16));
  wheelTireGeo.rotateX(Math.PI / 2);
  const wheelRimGeo = trackGeo(new THREE.CylinderGeometry(0.21, 0.21, 0.23, 12));
  wheelRimGeo.rotateX(Math.PI / 2);
  const wheelSpokeGeo = trackGeo(new THREE.BoxGeometry(0.34, 0.05, 0.24));

  const extrudeProfile = (pts, depth, bevel = 0.1) => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i += 1) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, {
      depth: depth - bevel * 2,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 3,
      curveSegments: 8,
    });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    return trackGeo(g);
  };

  const carBodyGeos = {
    sedanBody: extrudeProfile(
      [
        [-2.05, 0.34], [2.05, 0.34], [2.12, 0.62], [1.95, 0.8],
        [0.9, 0.88], [0.22, 1.38], [-0.95, 1.38], [-1.62, 0.92],
        [-2.08, 0.84], [-2.12, 0.56],
      ],
      1.78,
      0.11,
    ),
    suvBody: extrudeProfile(
      [
        [-2.05, 0.36], [2.05, 0.36], [2.12, 0.68], [1.95, 0.92],
        [0.95, 0.98], [0.35, 1.54], [-1.65, 1.52], [-2.02, 1.02],
        [-2.1, 0.62],
      ],
      1.84,
      0.12,
    ),
    sedanGlass: extrudeProfile(
      [[0.78, 0.92], [0.2, 1.32], [-0.9, 1.32], [-1.46, 0.94]],
      1.56,
      0.04,
    ),
    suvGlass: extrudeProfile(
      [[0.84, 1.02], [0.34, 1.46], [-1.52, 1.45], [-1.85, 1.04]],
      1.62,
      0.04,
    ),
    bumperFront: trackGeo(new THREE.BoxGeometry(0.18, 0.2, 1.72)),
    bumperRear: trackGeo(new THREE.BoxGeometry(0.18, 0.2, 1.72)),
    mirror: trackGeo(new THREE.BoxGeometry(0.12, 0.08, 0.18)),
    headlight: trackGeo(new THREE.BoxGeometry(0.1, 0.12, 0.34)),
    taillight: trackGeo(new THREE.BoxGeometry(0.08, 0.12, 0.34)),
  };

  const headBeamMat = new THREE.MeshBasicMaterial({
    color: 0xffecc2,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  mats.push(headBeamMat);
  const headBeamGeo = trackGeo(new THREE.ConeGeometry(1.1, 4.8, 8, 1, true));
  headBeamGeo.rotateZ(Math.PI / 2);

  const carShadowGeo = trackGeo(new THREE.PlaneGeometry(4.55, 2.15));
  carShadowGeo.rotateX(-Math.PI / 2);
  const carShadowMat = new THREE.MeshBasicMaterial({
    color: 0x111310,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  mats.push(carShadowMat);

  const makeCar = (color, style = "sedan") => {
    const g = new THREE.Group();
    root.add(g);

    const shadow = new THREE.Mesh(carShadowGeo, carShadowMat);
    shadow.position.y = 0.095;
    g.add(shadow);

    const chassis = new THREE.Group();
    g.add(chassis);

    const paint = new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.2,
      metalness: 0.35,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
    });
    mats.push(paint);
    const trim = std(0x232520, { roughness: 0.72, metalness: 0.1 });
    const glassMat = new THREE.MeshPhysicalMaterial({
      color: 0x1a2628,
      roughness: 0.06,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
    });
    mats.push(glassMat);
    const tireMat = std(0x22241f, { roughness: 0.92 });
    const rimMat = std(0xc4c7c2, { roughness: 0.24, metalness: 0.85 });
    const headMat = std(0xfff2cc, { emissive: 0xffdca0, emissiveIntensity: 0.75 });
    const tailMat = new THREE.MeshStandardMaterial({
      color: 0x8c2f24,
      emissive: 0xb83526,
      emissiveIntensity: 0.5,
      roughness: 0.4,
    });
    mats.push(tailMat);

    const isSuv = style === "suv";
    makeMesh(isSuv ? carBodyGeos.suvBody : carBodyGeos.sedanBody, paint, 0, 0, 0, { parent: chassis });
    makeMesh(isSuv ? carBodyGeos.suvGlass : carBodyGeos.sedanGlass, glassMat, 0, 0, 0, {
      parent: chassis,
      cast: false,
    });
    makeMesh(carBodyGeos.bumperFront, trim, 2.12, 0.42, 0, { parent: chassis, cast: false });
    makeMesh(carBodyGeos.bumperRear, trim, -2.12, 0.42, 0, { parent: chassis, cast: false });

    // Side mirrors
    makeMesh(carBodyGeos.mirror, paint, 0.62, 0.98, 0.96, { parent: chassis, cast: false });
    makeMesh(carBodyGeos.mirror, paint, 0.62, 0.98, -0.96, { parent: chassis, cast: false });

    // Headlights & taillights
    makeMesh(carBodyGeos.headlight, headMat, 2.1, 0.64, 0.54, { parent: chassis, cast: false });
    makeMesh(carBodyGeos.headlight, headMat, 2.1, 0.64, -0.54, { parent: chassis, cast: false });
    makeMesh(headBeamGeo, headBeamMat, 4.4, 0.25, 0.54, { parent: chassis, cast: false });
    makeMesh(headBeamGeo, headBeamMat, 4.4, 0.25, -0.54, { parent: chassis, cast: false });
    makeMesh(carBodyGeos.taillight, tailMat, -2.12, 0.68, 0.56, { parent: chassis, cast: false });
    makeMesh(carBodyGeos.taillight, tailMat, -2.12, 0.68, -0.56, { parent: chassis, cast: false });

    // 4 wheels: front pair wrapped in steer pivots, all 4 spin around local Z
    const wheels = [];
    const frontSteers = [];
    [
      [-1.35, 0.88, false],
      [1.38, 0.88, true],
      [-1.35, -0.88, false],
      [1.38, -0.88, true],
    ].forEach(([x, z, isFront]) => {
      const mount = new THREE.Group();
      mount.position.set(x, 0.35, z);
      g.add(mount);
      if (isFront) frontSteers.push(mount);

      const spin = new THREE.Group();
      mount.add(spin);
      makeMesh(wheelTireGeo, tireMat, 0, 0, 0, { parent: spin });
      makeMesh(wheelRimGeo, rimMat, 0, 0, 0, { parent: spin, cast: false });
      makeMesh(wheelSpokeGeo, rimMat, 0, 0, 0, { parent: spin, cast: false });
      makeMesh(wheelSpokeGeo, rimMat, 0, 0, 0, { parent: spin, rz: Math.PI / 2, cast: false });
      wheels.push(spin);
    });

    return { group: g, chassis, wheels, frontSteers, tailMat };
  };

  const carDriver = (loop, speed, color, startU = 0, style = "sedan", opts = {}) => {
    const car = makeCar(color, style);
    const len = loop.getLength();
    const state = { u: startU, yaw: 0, speed, pitch: 0, roll: 0, steer: 0 };
    const wheelRadius = 0.35;

    // Car nose points along +X
    const faceTangent = (tan) => Math.atan2(-tan.z, tan.x);
    const tan = loop.getTangentAt(startU);
    state.yaw = faceTangent(tan);
    loop.getPointAt(startU, car.group.position);
    car.group.rotation.y = state.yaw;

    actors.push({
      carStyle: style,
      carGroup: car.group,
      update(t, dt) {
        const here = loop.getTangentAt(state.u);
        const ahead = loop.getTangentAt((state.u + 0.014) % 1);
        const bend = Math.acos(clampNum(here.dot(ahead), -1, 1));
        let want = speed * (1 - Math.min(0.45, bend * 2.8));

        // Slow down briefly at the RFID access card reader before entering/exiting gate
        if (opts.checkGate) {
          const pz = car.group.position.z;
          const px = car.group.position.x;
          const atEntry = px > 0 && pz > 50.6 && pz < 53.2;
          const atExit = px < 0 && pz > 44.8 && pz < 47.4;
          if (atEntry || atExit) want = Math.min(want, 1.35);
        }

        const prevSpeed = state.speed;
        state.speed += (want - state.speed) * Math.min(1, dt * 2.6);
        const accel = (state.speed - prevSpeed) / Math.max(dt, 0.016);
        car.tailMat.emissiveIntensity = accel < -0.45 ? 1.85 : 0.5;

        const dist = state.speed * dt;
        state.u = (state.u + dist / len) % 1;
        loop.getPointAt(state.u, car.group.position);

        const dir = loop.getTangentAt(state.u);
        const diff = wrapAngle(faceTangent(dir) - state.yaw);
        state.yaw += diff * Math.min(1, dt * 7.5);
        car.group.rotation.y = state.yaw;

        // Wheel spin synced to ground distance
        const spinDelta = dist / wheelRadius;
        for (const w of car.wheels) w.rotation.z -= spinDelta;

        // Front wheel steering into corners
        const targetSteer = clampNum(diff * 1.4, -0.42, 0.42);
        state.steer += (targetSteer - state.steer) * Math.min(1, dt * 10);
        for (const fs of car.frontSteers) fs.rotation.y = state.steer;

        // Suspension pitch (dive on brake, squat on accel) & corner roll
        const targetPitch = clampNum(accel * 0.008, -0.032, 0.032);
        const targetRoll = clampNum(diff * 0.65, -0.045, 0.045);
        state.pitch += (targetPitch - state.pitch) * Math.min(1, dt * 6);
        state.roll += (targetRoll - state.roll) * Math.min(1, dt * 6);

        car.chassis.position.y = Math.sin(t * 7.5 + state.u * 40) * 0.008;
        car.chassis.rotation.z = state.pitch;
        car.chassis.rotation.x = state.roll;
      },
    });
    return car;
  };

  // main boulevard loop: passes through gate, circles the entrance roundabout, and returns via access barrier
  const boulevardCar = carDriver(
    buildRoundedLoop(
      [
        [-3.4, 48],
        [-6.2, 57.5],
        [-3.4, 63.4],
        [3.4, 63.4],
        [6.2, 57.5],
        [3.4, 48],
        [3.2, -40],
        [-3.2, -40],
      ],
      2.6,
    ),
    6.4,
    0x6b7c6d,
    0.15,
    "sedan",
    { checkGate: true },
  );

  // second resident car entering from highway -> roundabout -> boulevard
  const residentCar = carDriver(
    buildRoundedLoop(
      [
        [-3.4, 48],
        [-6.2, 57.5],
        [-3.4, 63.4],
        [3.4, 63.4],
        [6.2, 57.5],
        [3.4, 48],
        [3.2, -12],
        [-3.2, -12],
      ],
      2.6,
    ),
    5.8,
    0xc4b8a0,
    0.65,
    "suv",
    { checkGate: true },
  );

  // north street (centered cleanly in 9m asphalt lanes)
  carDriver(buildRoundedLoop([[-56, 19.8], [56, 19.8], [56, 24.2], [-56, 24.2]], 2.2), 5.6, 0xb8ae9a, 0.18, "suv");
  // central street
  carDriver(buildRoundedLoop([[-52, -9.8], [52, -9.8], [52, -14.2], [-52, -14.2]], 2.2), 5.2, 0x4c5352, 0.42, "sedan");
  // service loop behind the clusters
  carDriver(buildRoundedLoop([[-3, -44], [-46, -44], [-46, -48], [-3, -48]], 1.8), 4.6, 0x8a6a4d, 0.66, "suv");

  // highway cars cruising on Jalan Raya Utama (z = 70 westbound, z = 78 eastbound)
  const highwayCar = (zLane, dir, speed, color, startX, style) => {
    const car = makeCar(color, style);
    let x = startX;
    car.group.position.set(x, 0, zLane);
    car.group.rotation.y = dir > 0 ? 0 : Math.PI;
    actors.push({
      carStyle: style,
      carGroup: car.group,
      update(t, dt) {
        const dist = speed * dt;
        x += dir * dist;
        if (dir > 0 && x > 116) x = -116;
        if (dir < 0 && x < -116) x = 116;
        car.group.position.x = x;
        for (const w of car.wheels) w.rotation.z -= dist / 0.35;
        car.chassis.position.y = Math.sin(t * 9 + x * 0.2) * 0.008;
      },
    });
  };
  highwayCar(70, -1, 12.5, 0x3f4a45, 40, "sedan");
  highwayCar(70, -1, 11.2, 0xd4cbb8, -55, "suv");
  highwayCar(78, 1, 13.0, 0x7c5c43, -30, "suv");
  highwayCar(78, 1, 11.8, 0x2f3638, 65, "sedan");

  /* ---------------- security officer at Pos Security + automated RFID barriers ---------------- */
  const guard = makePerson({ shirt: 0x2c3b47, pants: 0x1f2428, scale: 1.0 });
  guard.group.position.set(0.55, 0.18, 49.4);
  guard.group.rotation.y = 0.2;

  if (refs.barriers && refs.barriers.length) {
    const gateCars = [boulevardCar.group, residentCar.group];
    let guardWave = 0;
    actors.push({
      update(t, dt) {
        let anyOpen = false;
        for (const b of refs.barriers) {
          let triggered = false;
          for (const cg of gateCars) {
            const dx = cg.position.x;
            const dz = cg.position.z;
            // Entry barrier (+1): car on +X approaching/passing z=49; Exit barrier (-1): car on -X
            if (b.side > 0 && dx > 0.5 && dz > 45.5 && dz < 54.5) triggered = true;
            if (b.side < 0 && dx < -0.5 && dz > 43.5 && dz < 52.5) triggered = true;
          }
          if (triggered) anyOpen = true;
          b.open += ((triggered ? 1 : 0) - b.open) * Math.min(1, dt * 7);
          b.pivot.rotation.z = b.side * b.open * 1.28;
          if (triggered) {
            b.ledMat.color.setHex(0x38cf6d);
            b.ledMat.emissive.setHex(0x38cf6d);
          } else {
            b.ledMat.color.setHex(0xd9483b);
            b.ledMat.emissive.setHex(0xd9483b);
          }
        }
        // Guard monitors traffic and waves/salutes when a car passes the gate
        guardWave += ((anyOpen ? 1 : 0) - guardWave) * Math.min(1, dt * 6);
        guard.head.rotation.y = Math.sin(t * 0.9) * 0.35 * (1 - guardWave * 0.7);
        guard.arms[1].rotation.x = -guardWave * 1.65;
        guard.elbows[1].rotation.x = -0.25 - guardWave * (0.45 + Math.sin(t * 7) * 0.12);
      },
    });
  }

  /* ---------------- golf flags & playground seesaw ---------------- */
  if (refs.flags && refs.flags.length) {
    actors.push({
      update(t) {
        for (const f of refs.flags) {
          const gust = Math.sin(t * 2.4 + f.phase) * 0.18 + Math.sin(t * 5.7 + f.phase * 1.3) * 0.06;
          f.pivot.rotation.y = 0.15 + gust;
          f.pivot.rotation.z = Math.sin(t * 3.8 + f.phase) * 0.04;
        }
      },
    });
  }

  if (refs.seesaw) {
    actors.push({
      update(t) {
        refs.seesaw.rotation.z = Math.sin(t * 1.25) * 0.14;
      },
    });
  }

  /* ---------------- olympic pool lap swimmers ---------------- */
  const rippleGeo = trackGeo(new THREE.RingGeometry(0.18, 0.32, 16));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = new THREE.MeshBasicMaterial({
    color: 0xeefaf8,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  mats.push(rippleMat);

  const swimmer = (laneZ, speed, startX, dirInit, swimColor) => {
    const p = makePerson({ shirt: swimColor, pants: 0x263238, scale: 0.96 });
    // Lie horizontal along +Z (head forward)
    const swimWrap = new THREE.Group();
    root.add(swimWrap);
    swimWrap.add(p.group);
    p.group.rotation.x = Math.PI / 2;
    p.group.position.set(0, -0.08, -0.95);

    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.position.y = 0.03;
    swimWrap.add(ripple);

    const state = { x: startX, dir: dirInit, cycle: Math.random() * Math.PI * 2, yaw: dirInit > 0 ? Math.PI / 2 : -Math.PI / 2 };
    const minX = 22.6;
    const maxX = 37.4;

    actors.push({
      update(t, dt) {
        state.x += state.dir * speed * dt;
        if (state.x >= maxX) {
          state.x = maxX;
          state.dir = -1;
        } else if (state.x <= minX) {
          state.x = minX;
          state.dir = 1;
        }

        const targetYaw = state.dir > 0 ? Math.PI / 2 : -Math.PI / 2;
        state.yaw += wrapAngle(targetYaw - state.yaw) * Math.min(1, dt * 4.5);

        state.cycle += dt * speed * 3.8;
        const s = Math.sin(state.cycle);
        const c = Math.cos(state.cycle);

        swimWrap.position.set(state.x, 0.46 + Math.sin(state.cycle * 2) * 0.018, laneZ);
        swimWrap.rotation.y = state.yaw;

        // Freestyle alternating arm windmill + slight elbow bend
        p.arms[0].rotation.x = -state.cycle;
        p.arms[1].rotation.x = -state.cycle + Math.PI;
        p.elbows[0].rotation.x = -0.35;
        p.elbows[1].rotation.x = -0.35;

        // Flutter kick
        p.legs[0].rotation.x = Math.sin(state.cycle * 3) * 0.24;
        p.legs[1].rotation.x = -Math.sin(state.cycle * 3) * 0.24;
        p.knees[0].rotation.x = 0.12 + Math.max(0, c) * 0.15;
        p.knees[1].rotation.x = 0.12 + Math.max(0, -c) * 0.15;

        // Torso roll with stroke
        p.spine.rotation.y = s * 0.22;
        p.head.rotation.y = -s * 0.15;

        const rScale = 0.8 + ((t * 0.9) % 1) * 1.4;
        ripple.scale.setScalar(rScale);
        ripple.position.z = -0.6;
      },
    });
  };
  swimmer(7.65, 1.35, 26, 1, 0x4f7d7d);
  swimmer(10.55, 1.15, 34, -1, 0xa9503c);

  /* ---------------- drifting high clouds ---------------- */
  const cloudGeo = trackGeo(new THREE.IcosahedronGeometry(1, 1));
  const cloudMat = new THREE.MeshStandardMaterial({
    color: 0xfaf7ef,
    roughness: 1,
    metalness: 0,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    flatShading: true,
  });
  mats.push(cloudMat);

  const clouds = [];
  for (let i = 0; i < 6; i += 1) {
    const cg = new THREE.Group();
    const puffs = [
      [0, 0, 0, 5.2, 2.2, 3.6],
      [-4.2, -0.4, 0.8, 3.6, 1.7, 2.8],
      [4.0, -0.3, -0.6, 3.8, 1.8, 3.0],
      [1.2, 0.8, 0.4, 3.4, 1.9, 2.6],
    ];
    for (const [px, py, pz, sx, sy, sz] of puffs) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set(px, py, pz);
      m.scale.set(sx, sy, sz);
      m.castShadow = false;
      m.receiveShadow = false;
      cg.add(m);
    }
    const cx = -140 + i * 54;
    const cy = 38 + (i % 3) * 6;
    const cz = -170 - (i % 2) * 32;
    cg.position.set(cx, cy, cz);
    root.add(cg);
    clouds.push({ g: cg, speed: 1.2 + (i % 3) * 0.35, baseY: cy, phase: i * 1.3 });
  }

  actors.push({
    update(t, dt) {
      for (const c of clouds) {
        c.g.position.x += c.speed * dt;
        c.g.position.y = c.baseY + Math.sin(t * 0.25 + c.phase) * 0.45;
        if (c.g.position.x > 160) c.g.position.x = -160;
      }
    },
  });

  /* ---------------- optional HD .glb actor upgrade ---------------- */
  const mixers = [];
  const upgradeCarsWithGLB = async (url, targetStyle) => {
    const gltf = await loadOptionalGLB(url);
    if (!gltf) return;
    actors.forEach((a) => {
      if (a.carStyle !== targetStyle || !a.carGroup) return;
      const { root: model } = instantiateGLB(gltf, 1.55);
      a.carGroup.clear();
      a.carGroup.add(model);
    });
  };
  upgradeCarsWithGLB("/models/sedan.glb", "sedan");
  upgradeCarsWithGLB("/models/suv.glb", "suv");

  /* ---------------- update loop ---------------- */
  const update = (t, dt) => {
    const safeDt = Math.min(dt, 0.05);
    for (const a of actors) a.update(t, safeDt);
    for (const m of mixers) m.update(safeDt);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    matCache.clear();
  };

  const setMood = (nextMood) => {
    headBeamMat.opacity = nextMood === "dusk" ? 0.22 : 0.04;
  };

  return { update, dispose, setMood };
}
