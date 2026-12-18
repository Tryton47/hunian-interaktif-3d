import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

/* =========================================================
   Haven Township — optional HD .glb / .hdr asset pipeline
   Drop files into public/models/ and public/env/ to
   automatically upgrade any procedural asset to HD meshes.
   ========================================================= */

const gltfLoader = new GLTFLoader();
const draco = new DRACOLoader();
draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
gltfLoader.setDRACOLoader(draco);

const rgbeLoader = new RGBELoader();

async function headExists(url) {
  try {
    const signal = typeof AbortSignal !== "undefined" && AbortSignal.timeout ? AbortSignal.timeout(3500) : undefined;
    const res = await fetch(url, { method: "HEAD", signal });
    return res.ok;
  } catch {
    return false;
  }
}

export async function loadOptionalHDR(url, pmremGenerator) {
  if (!(await headExists(url))) return null;
  try {
    const tex = await rgbeLoader.loadAsync(url);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    const envMap = pmremGenerator.fromEquirectangular(tex).texture;
    tex.dispose();
    return envMap;
  } catch {
    return null;
  }
}

export async function loadOptionalGLB(url) {
  if (!(await headExists(url))) return null;
  try {
    return await gltfLoader.loadAsync(url);
  } catch {
    return null;
  }
}

export function instantiateGLB(gltf, targetHeight = 1.8) {
  const root = cloneSkinned(gltf.scene);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = size.y > 0.001 ? targetHeight / size.y : 1;
  root.scale.setScalar(scale);

  // Align base to y = 0
  box.setFromObject(root);
  root.position.y -= box.min.y;

  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });

  return { root, animations: gltf.animations || [] };
}
