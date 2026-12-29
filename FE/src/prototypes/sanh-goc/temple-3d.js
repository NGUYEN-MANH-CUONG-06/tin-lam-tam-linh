import { createRockLod, selectRockRange } from './rock-lod.js';
import { disposeThreeObjectTree, disposeThreeSceneResources } from './three-resource-utils.js';
import { getFootPlantingPose, getFootPlantingStep, getHumanFootPose, getHumanUpperPose, getRitualPoseState, getGiftReactionBlend } from './three-gait-utils.js';
import { getTempleRenderProfile, createAdaptiveQualityGovernor } from './temple-render-quality.js';
import { getScopedAppearanceKey } from './sanh-account-sync.js';

function reportBootProgress(percent, stage) {
  window.dispatchEvent(new CustomEvent('temple:boot-progress', {
    detail: { percent, stage }
  }));
}

const yieldToBrowser = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Full 3D temple world. The 2D artwork remains the fallback, but is hidden
 * while this world is active. Coordinates are world-space, not screen-space.
 */
const enabled = true;
const stage =
  document.getElementById('templeStage') ||
  document.getElementById('stage9x16') ||
  document.body;
const canvas = document.getElementById('temple3dCanvas');

if (enabled && stage && canvas) {
  stage.classList.add('temple-3d-mode');
  boot().catch((error) => {
    console.error('[Temple3D] World unavailable:', error);
    stage.classList.remove('temple-3d-mode');
    canvas.hidden = true;
    window.__TEMPLE_3D_READY__ = false;
    window.dispatchEvent(new Event('temple:3d-unavailable'));
  });
} else {
  window.__TEMPLE_3D_READY__ = false;
  window.dispatchEvent(new Event('temple:3d-unavailable'));
}

function gardenFilter(THREE) {
  const rocks = createRockLod(THREE);
  const cameraPos = new THREE.Vector3();
  const batches = [];
  const frustum = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  const sphere = new THREE.Sphere();
  let total = 0, visible = 0, skipped = 0;
  function add(mesh, rock = false) {
    const local = [], matrix = new THREE.Matrix4();
    const geo = mesh.geometry;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const bound = geo.boundingSphere.clone().applyMatrix4(matrix);
      bound.radius += 0.15;
      local.push(bound);
    }
    const originalTriangles = (geo.index || geo.attributes.position).count / 3;
    total += mesh.count;
    batches.push({mesh, local, lod:rock ? rocks.attach(geo) : null, previous:local.map((_,i)=>i),
      transforms:mesh.instanceMatrix.array.slice(), colors:mesh.instanceColor.array.slice(),
      triangles:originalTriangles});
  }
  function update(camera) {
    if (!batches.length) return;
    camera.updateWorldMatrix(true,false);
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(projection);
    camera.getWorldPosition(cameraPos);
    visible = skipped = 0;
    for (const {mesh,local,previous,transforms,colors,triangles,lod} of batches) {
      mesh.updateWorldMatrix(true,false);
      let nearest = Infinity;
      let n=0,dirty=false;
      for (let i=0;i<local.length;i++) {
        sphere.copy(local[i]).applyMatrix4(mesh.matrixWorld);
        if (!frustum.intersectsSphere(sphere)) continue;
        if (lod?.ready) {
          const distance = sphere.center.distanceTo(cameraPos) - sphere.radius;
          nearest = Math.min(nearest, distance / Math.max(1, sphere.radius));
        }
        if (previous[n] !== i) {
          mesh.instanceMatrix.array.set(transforms.subarray(i*16,i*16+16),n*16);
          mesh.instanceColor.array.set(colors.subarray(i*3,i*3+3),n*3);
          previous[n]=i;
          dirty=true;
        }
        n++;
      }
      if (dirty) {
        mesh.instanceMatrix.needsUpdate=true;
        mesh.instanceColor.needsUpdate=true;
      }
      if (lod) skipped += selectRockRange(lod, nearest, n);
      mesh.count=n;
      visible+=n;
      skipped+=(local.length-n)*triangles;
    }
  }
  return {add,update,loadRocks:rocks.load,dispose:rocks.dispose,stats:()=>({total,visible,excludedTriangles:skipped})};
}

function batchDetails(THREE, nodes, threadMaterial) {
  const groups = new Map();
  for (const obj of nodes) {
    if (obj.type !== 'Mesh' || obj.isInstancedMesh || obj.children.length ||
        !obj.visible || !obj.parent || Array.isArray(obj.material) || obj.material.transparent) continue;
    const thread = threadMaterial && obj.material === threadMaterial;
    const geo = obj.geometry;
    if (thread && (geo.type !== 'CylinderGeometry' || !geo.parameters.height)) continue;
    const shape = thread ? JSON.stringify({...geo.parameters, height:1}) : geo.uuid;
    const key = [obj.parent.uuid,shape,obj.material.uuid,obj.castShadow,obj.receiveShadow,obj.layers.mask,obj.renderOrder].join('|');
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push(obj);
  }
  let reduction = 0;
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const base = group[0];
    const batch = new THREE.InstancedMesh(base.geometry,base.material,group.length);
    batch.castShadow = base.castShadow;
    batch.receiveShadow = base.receiveShadow;
    batch.renderOrder = base.renderOrder;
    batch.layers.mask = base.layers.mask;
    group.forEach((obj,i) => {
      obj.updateMatrix();
      const matrix = obj.matrix.clone();
      if (obj.material === threadMaterial) {
        matrix.scale(new THREE.Vector3(1,obj.geometry.parameters.height/base.geometry.parameters.height,1));
      }
      batch.setMatrixAt(i,matrix);
    });
    batch.computeBoundingSphere();
    base.parent.add(batch);
    for (const obj of group) obj.removeFromParent();
    reduction += group.length - 1;
  }
  return reduction;
}

async function boot() {
  reportBootProgress(12, 'Đang khởi tạo không gian 3D…');
  const [THREE, { mergeGeometries }] = await Promise.all([
    import('three'),
    import('three/addons/utils/BufferGeometryUtils.js')
  ]);
  let performanceMode = 'auto';
  try {
    if (localStorage.getItem('tltl-sanh-perf-mode-v1') === 'saver') {
      performanceMode = 'saver';
    }
  } catch {
    // Restricted storage falls back to automatic tier selection.
  }
  const renderProfile = getTempleRenderProfile({
    devicePixelRatio: window.devicePixelRatio || 1,
    deviceMemory: navigator.deviceMemory,
    hardwareConcurrency: navigator.hardwareConcurrency,
    performanceMode
  });
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: renderProfile.antialias !== false,
    powerPreference: 'high-performance'
  });
  renderer.setPixelRatio(renderProfile.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  const adaptiveGovernor = createAdaptiveQualityGovernor({
    initialPixelRatio: renderProfile.pixelRatio
  });
  renderer.setClearColor(0x160904, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.03;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  // Không gian rừng bao quanh chính điện
  scene.background = new THREE.Color(0x373e36);

  const pondEnvironment = {
    value: null
  };

  const pondEnvironmentReady = {
    value: 0
  };

  // ===== MISTY FOREST ENVIRONMENT =====

  const forestLoader = new THREE.TextureLoader();

  const useLightForest =
    performanceMode === 'saver' ||
    renderProfile.tier === 'low' ||
    window.matchMedia('(pointer: coarse)').matches ||
    window.innerWidth < 900 ||
    renderer.capabilities.maxTextureSize < 4096 ||
    (navigator.deviceMemory &&
      navigator.deviceMemory <= 4);

  const forestPath = useLightForest
    ? '/assets/environment/misty-pines-2k.jpg'
    : '/assets/environment/misty-pines-4k.jpg';

  function applyForestBackground(texture) {
    texture.mapping =
      THREE.EquirectangularReflectionMapping;

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.anisotropy = Math.min(
      4,
      renderer.capabilities.getMaxAnisotropy()
    );

    scene.background = texture;

    // Đồng bộ phản chiếu hồ sen
    pondEnvironment.value = texture;
    pondEnvironmentReady.value = 1;

    // Ánh sáng rừng buổi sáng
    scene.backgroundIntensity = 0.32;

    // Giữ chi tiết cây phía xa
    scene.backgroundBlurriness = 0.012;

    // Đồng bộ hướng panorama với mặt hồ
    scene.backgroundRotation.y = 0;

    console.log(
      '[Temple] Forest loaded:',
      texture.image.width,
      'x',
      texture.image.height
    );
  }

  forestLoader.load(
    forestPath,
    applyForestBackground,
    undefined,
    (error) => {
      console.warn(
        'Không tải được Misty Pines:',
        error
      );

      forestLoader.load(
        '/textures/hien-forest.jpg',
        applyForestBackground,
        undefined,
        (fallbackError) => {
          console.warn(fallbackError);
        }
      );
    }
  );

  // ===== MORNING FOREST FOG =====
  scene.fog = new THREE.Fog(
    0x788778,
    43,
    108
  );
  const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, 0.1, 140);
  camera.position.set(0, 11.75, 28.5);
  camera.lookAt(0, -1.5, -5.5);

  const mats = {
    wood: new THREE.MeshStandardMaterial({ color: 0x48200e, roughness: 0.55, metalness: 0.18 }),
    woodLight: new THREE.MeshStandardMaterial({ color: 0x79401b, roughness: 0.48, metalness: 0.25 }),
    gold: new THREE.MeshStandardMaterial({ color: 0xe6ae45, roughness: 0.3, metalness: 0.78 }),
    goldBright: new THREE.MeshStandardMaterial({ color: 0xffdf83, roughness: 0.24, metalness: 0.62, emissive: 0x70400b, emissiveIntensity: 0.25 }),
    red: new THREE.MeshPhysicalMaterial({ color: 0x741321, roughness: 0.48, metalness: 0.22, clearcoat: 0.28, clearcoatRoughness: 0.32 }),
    redBright: new THREE.MeshPhysicalMaterial({ color: 0x9d2030, roughness: 0.4, metalness: 0.3, clearcoat: 0.42, clearcoatRoughness: 0.22 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x777a7c, roughness: 0.92 }),
    statueStone: new THREE.MeshStandardMaterial({ color: 0x98866d, roughness: 0.92 }),
    statueShadow: new THREE.MeshStandardMaterial({ color: 0x493724, roughness: 0.96 }),
    statueLight: new THREE.MeshStandardMaterial({ color: 0xd9c7a5, roughness: 0.9 }),
    ivory: new THREE.MeshStandardMaterial({ color: 0xffe0a0, roughness: 0.35, metalness: 0.18 }),
    skin: new THREE.MeshStandardMaterial({ color: 0xe7ad6b, roughness: 0.52 }),
    robe: new THREE.MeshStandardMaterial({ color: 0x71859a, roughness: 0.82 }),
    robeDark: new THREE.MeshStandardMaterial({ color: 0x3e5367, roughness: 0.86 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x1d100b, roughness: 0.65 }),
    lotus: new THREE.MeshStandardMaterial({ color: 0xe9829a, roughness: 0.42, side: THREE.DoubleSide }),
    leaf: new THREE.MeshStandardMaterial({ color: 0x315a35, roughness: 0.85 })
  };

  // Procedural micro-roughness breaks up the perfectly uniform finish on
  // lacquer, carved timber and gilding without adding image assets.
  const detailTextureSize = 64;
  const makeRoughnessTexture = (kind) => {
    const data = new Uint8Array(detailTextureSize * detailTextureSize * 4);
    for (let y = 0; y < detailTextureSize; y++) {
      for (let x = 0; x < detailTextureSize; x++) {
        const index = (y * detailTextureSize + x) * 4;
        const grain = (Math.sin(y * 1.17 + Math.sin(x * 0.19) * 2.2)
          + Math.sin(y * 0.37 + x * 0.11) * 0.32) * 0.5;
        const noise = ((Math.imul(x + 17, 374761393) ^ Math.imul(y + 29, 668265263)) >>> 24) / 255;
        let value;
        if (kind === 'wood') value = 178 + grain * 30 + noise * 13;
        else if (kind === 'lacquer') value = 82 + grain * 10 + noise * 9;
        else if (kind === 'stone') value = 222 + grain * 7 + noise * 10;
        else value = 112 + grain * 8 + noise * 15;
        const channel = Math.max(0, Math.min(255, Math.round(value)));
        data[index] = data[index + 1] = data[index + 2] = channel;
        data[index + 3] = 255;
      }
    }
    const texture = new THREE.DataTexture(data, detailTextureSize, detailTextureSize, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(kind === 'wood' ? 2 : kind === 'stone' ? 4 : 3, kind === 'wood' ? 5 : kind === 'stone' ? 4 : 3);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.needsUpdate = true;
    return texture;
  };
  const woodRoughness = makeRoughnessTexture('wood');
  const lacquerRoughness = makeRoughnessTexture('lacquer');
  const goldRoughness = makeRoughnessTexture('gold');
  const stoneRoughness = makeRoughnessTexture('stone');
  for (const material of [mats.wood, mats.woodLight]) material.roughnessMap = woodRoughness;
  for (const material of [mats.red, mats.redBright]) material.roughnessMap = lacquerRoughness;
  for (const material of [mats.gold, mats.goldBright]) material.roughnessMap = goldRoughness;
  for (const material of [mats.statueStone, mats.statueShadow, mats.statueLight]) material.roughnessMap = stoneRoughness;
  // A tiny deterministic grayscale bump tile gives the carved stone a restrained mineral grain.
  const stoneGrainSize = 64;
  const stoneGrainData = new Uint8Array(stoneGrainSize * stoneGrainSize * 4);
  for (let y = 0; y < stoneGrainSize; y++) {
    for (let x = 0; x < stoneGrainSize; x++) {
      const index = (y * stoneGrainSize + x) * 4;
      let grain = (Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263)) | 0;
      grain = Math.imul(grain ^ (grain >>> 13), 1274126177);
      grain = (grain ^ (grain >>> 16)) & 255;
      const value = 112 + Math.round(grain * 0.28);
      stoneGrainData[index] = value;
      stoneGrainData[index + 1] = value;
      stoneGrainData[index + 2] = value;
      stoneGrainData[index + 3] = 255;
    }
  }
  const stoneGrain = new THREE.DataTexture(
    stoneGrainData, stoneGrainSize, stoneGrainSize, THREE.RGBAFormat
  );
  stoneGrain.wrapS = THREE.RepeatWrapping;
  stoneGrain.wrapT = THREE.RepeatWrapping;
  stoneGrain.repeat.set(3, 3);
  stoneGrain.magFilter = THREE.LinearFilter;
  stoneGrain.minFilter = THREE.LinearMipmapLinearFilter;
  stoneGrain.generateMipmaps = true;
  stoneGrain.needsUpdate = true;
  for (const material of [mats.statueStone, mats.statueShadow, mats.statueLight]) {
    material.bumpMap = stoneGrain;
    material.bumpScale = material === mats.statueStone ? 0.022 : 0.012;
    material.roughness = material === mats.statueLight ? 0.92 : 0.98;
    material.needsUpdate = true;
  }
  mats.statueStone.emissive.setHex(0x241507);
  mats.statueStone.emissiveIntensity = 0.035;

  const world = new THREE.Group();
  const decorStats = {
    enabled: new URLSearchParams(location.search).get('decorBatch') !== '0',
    screen: 0, rails: 0
  };
  scene.add(world);

  // Reuse immutable primitive geometry across repeated architectural pieces.
  // This reduces duplicate GPU buffers while preserving independent transforms/materials.
  const primitiveGeometryCache = new Map();
  const getPrimitiveGeometry = (key, create) => {
    if (!primitiveGeometryCache.has(key)) primitiveGeometryCache.set(key, create());
    return primitiveGeometryCache.get(key);
  };
  const box = (w, h, d, material, x, y, z, parent = world) => {
    const geometry = getPrimitiveGeometry(`box:${w}:${h}:${d}`, () => new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };
  const cylinder = (rt, rb, h, material, x, y, z, parent = world, radial = 24) => {
    const geometry = getPrimitiveGeometry(`cylinder:${rt}:${rb}:${h}:${radial}`, () => new THREE.CylinderGeometry(rt, rb, h, radial));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    parent.add(mesh); return mesh;
  };
  const sphere = (r, material, x, y, z, sx = 1, sy = 1, sz = 1, parent = world) => {
    const geometry = getPrimitiveGeometry(`sphere:${r}:24:16`, () => new THREE.SphereGeometry(r, 24, 16));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz);
    mesh.castShadow = true; mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };
  const plane = (w, h, material, x, y, z, rx = -Math.PI / 2) => {
    const geometry = getPrimitiveGeometry(`plane:${w}:${h}`, () => new THREE.PlaneGeometry(w, h));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z); mesh.rotation.x = rx; mesh.receiveShadow = true; world.add(mesh); return mesh;
  };

  const naturalSkyLight =
    new THREE.HemisphereLight(
      0xfff2db,
      0x6b6d4f,
      0.98
    );

  scene.add(naturalSkyLight);

  const ambient = new THREE.AmbientLight(
    0xffecd5,
    0.28
  );

  scene.add(ambient);

  // ===== NATURAL MORNING SUNLIGHT =====

  const key = new THREE.DirectionalLight(
    0xffe5c5,
    2.08
  );

  key.position.set(-22, 38, 26);

  key.target.position.set(0, 0, 12);

  scene.add(key.target);

  key.castShadow = true;

  const templeShadowSize = renderProfile.shadowMapSize;

  key.shadow.mapSize.set(
    templeShadowSize,
    templeShadowSize
  );

  key.shadow.camera.left = -26;
  key.shadow.camera.right = 26;

  key.shadow.camera.top = 34;
  key.shadow.camera.bottom = -30;

  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 95;

  key.shadow.bias = -0.00018;
  key.shadow.normalBias = 0.035;

  key.shadow.camera.updateProjectionMatrix();

  scene.add(key);

  // ===== SOFT MORNING GOD RAYS =====

  const morningRays = new THREE.Group();

  scene.add(morningRays);

  const rayTime = { value: 0 };

  function createMorningRay(
    start,
    end,
    topRadius,
    bottomRadius,
    opacity,
    phase
  ) {
    const direction = new THREE.Vector3()
      .subVectors(end, start);

    const length = direction.length();

    const geometry = new THREE.CylinderGeometry(
      topRadius,
      bottomRadius,
      length,
      32,
      1,
      true
    );

    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: rayTime,
        uColor: {
          value: new THREE.Color(0xffdfaa)
        },
        uOpacity: { value: opacity },
        uPhase: { value: phase }
      },

      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDirection;

        void main() {
          vUv = uv;

          vec4 mvPosition =
            modelViewMatrix * vec4(position, 1.0);

          vNormal = normalize(
            normalMatrix * normal
          );

          vViewDirection = -mvPosition.xyz;

          gl_Position =
            projectionMatrix * mvPosition;
        }
      `,

      fragmentShader: `
        uniform float uTime;
        uniform float uOpacity;
        uniform float uPhase;
        uniform vec3 uColor;

        varying vec2 vUv;
        varying vec3 vNormal;
        varying vec3 vViewDirection;

        void main() {
          float facing = max(
            dot(
              normalize(vNormal),
              normalize(vViewDirection)
            ),
            0.0
          );

          float edge = pow(facing, 2.4);

          float fadeBottom =
            smoothstep(0.0, 0.30, vUv.y);

          float fadeTop =
            1.0 - smoothstep(0.65, 1.0, vUv.y);

          float movement =
            0.88 +
            0.08 * sin(uTime * 0.38 + uPhase) +
            0.04 * cos(uTime * 0.61 + uPhase);

          float alpha =
            edge *
            fadeBottom *
            fadeTop *
            movement *
            uOpacity;

          gl_FragColor = vec4(uColor, alpha);

          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,

      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: THREE.AdditiveBlending,
      side: THREE.FrontSide
    });

    const ray = new THREE.Mesh(
      geometry,
      material
    );

    ray.position.copy(start)
      .add(end)
      .multiplyScalar(0.5);

    ray.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      direction.clone().normalize().negate()
    );

    ray.renderOrder = 2;

    morningRays.add(ray);

    return ray;
  }

  // ===== MORNING RAY LOCATIONS =====

  // Hồ sen bên trái
  createMorningRay(
    new THREE.Vector3(-26, 12, 8),
    new THREE.Vector3(-10, -0.3, 1),
    0.28, 1.35, 0.075, 0
  );

  createMorningRay(
    new THREE.Vector3(-25, 11, 12),
    new THREE.Vector3(-9, -0.3, 5),
    0.16, 0.72, 0.055, 1.8
  );

  createMorningRay(
    new THREE.Vector3(-27, 13, 2),
    new THREE.Vector3(-12, -0.3, -5),
    0.38, 1.65, 0.065, 3.2
  );

  // Khu vực sân trước
  createMorningRay(
    new THREE.Vector3(-23, 12, 25),
    new THREE.Vector3(-4, 0.1, 17),
    0.24, 1.5, 0.055, 4.6
  );

  createMorningRay(
    new THREE.Vector3(-24, 13, 28),
    new THREE.Vector3(-2, 0.1, 19),
    0.15, 0.85, 0.042, 5.8
  );

  // Phía cuối hồ sen
  createMorningRay(
    new THREE.Vector3(-28, 14, -5),
    new THREE.Vector3(-11, -0.3, -13),
    0.45, 1.8, 0.06, 2.5
  );

  // Ánh sáng khu vực bàn thờ gộp gọn để tối ưu tốc độ PBR shader
  const buddhaLight = new THREE.PointLight(
    0xffdfb7, 10.5, 18, 2
  );
  buddhaLight.position.set(0, 6.8, -7);
  scene.add(buddhaLight);

  const statueRimLight = { intensity: 0 };

  const altarTarget = new THREE.Object3D();
  altarTarget.position.set(0, 2.8, -8.1);
  scene.add(altarTarget);
  const altarSpot = new THREE.SpotLight(
    0xffe2bc,
    26,
    21,
    Math.PI / 3.8,
    0.88,
    1.5
  );
  altarSpot.position.set(0, 9.1, -2.8);
  altarSpot.target = altarTarget;
  altarSpot.castShadow = false;
  scene.add(altarSpot);

  const altarFill = new THREE.PointLight(
    0xffad68, 13.5, 10.5, 2
  );
  altarFill.position.set(0, 2.95, -5.3);
  scene.add(altarFill);

  // Sân lát phiến đá xám ấm, so le nửa viên giữa hai hàng.
  const grout = new THREE.MeshStandardMaterial({
    color: 0x514c45,
    roughness: 1
  });
  plane(22, 36, grout, 0, -0.18, 1);

  const slabMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.94,
    metalness: 0,
    bumpMap: stoneGrain,
    bumpScale: 0.009
  });

  const rows = 39;
  const columns = 15;
  const slabWidth = 1.42;
  const slabDepth = 0.84;
  const gap = 0.012;

  const slabs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.055, 1),
    slabMaterial,
    rows * (columns + 1)
  );

  const slabPose = new THREE.Object3D();
  const slabColors = [
    0xaaa69b,
    0xb3aea2,
    0xa6a398,
    0xb6b0a4,
    0xada99e,
    0xb0ac9f,
    0xaaa599,
    0xb5afa3,
    0xaca89d
  ].map(value => new THREE.Color(value));

  const leftEdge = -columns * slabWidth / 2;
  const rightEdge = -leftEdge;
  let slabIndex = 0;

  for (let row = 0; row < rows; row++) {
    const offset = (row % 2) * slabWidth / 2;

    for (let col = -1; col < columns; col++) {
      const start = leftEdge + col * slabWidth + offset;
      const left = Math.max(leftEdge, start);
      const right = Math.min(rightEdge, start + slabWidth);
      if (right - left <= gap) continue;

      slabPose.position.set((left + right) / 2, -0.13, -14 + row * slabDepth);
      slabPose.scale.set(right - left - gap, 1, slabDepth - gap);
      slabPose.updateMatrix();

      slabs.setMatrixAt(slabIndex, slabPose.matrix);
      const shade = (row * 7 + (col + 1) * 13 + row * (col + 1)) % slabColors.length;
      slabs.setColorAt(slabIndex, slabColors[shade]);
      slabIndex++;
    }
  }

  slabs.instanceMatrix.needsUpdate = true;
  if (slabs.instanceColor) slabs.instanceColor.needsUpdate = true;
  slabs.count = slabIndex;
  slabs.receiveShadow = true;
  world.add(slabs);

  // ===== THẢM DỆT HOA SEN TRUYỀN THỐNG =====

  function createLuxuryCarpet() {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 1024;

    const ctx = canvas.getContext('2d');
    ctx.scale(0.5, 0.5);

    const w = 1024;
    const h = 2048;

    // Nền đỏ rượu vang
    const gradient = ctx.createLinearGradient(0, 0, w, 0);

    gradient.addColorStop(0, '#491419');
    gradient.addColorStop(0.12, '#681c24');
    gradient.addColorStop(0.5, '#80252b');
    gradient.addColorStop(0.88, '#681c24');
    gradient.addColorStop(1, '#491419');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    // Họa tiết hoa sen
    function drawLotus(x, y, size, opacity) {
      ctx.save();

      ctx.translate(x, y);
      ctx.globalAlpha = opacity;
      ctx.strokeStyle = '#e2b76d';
      ctx.fillStyle = '#c98b54';
      ctx.lineWidth = 1.6;

      for (let layer = 0; layer < 2; layer++) {
        const radius = size * (layer === 0 ? 1 : 0.64);

        for (let i = 0; i < 12; i++) {
          ctx.save();

          ctx.rotate(
            i * Math.PI / 6 +
            layer * Math.PI / 12
          );

          ctx.beginPath();

          ctx.moveTo(0, 0);

          ctx.bezierCurveTo(
            -radius * 0.32,
            -radius * 0.38,
            -radius * 0.22,
            -radius * 0.78,
            0,
            -radius
          );

          ctx.bezierCurveTo(
            radius * 0.22,
            -radius * 0.78,
            radius * 0.32,
            -radius * 0.38,
            0,
            0
          );

          ctx.closePath();
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.beginPath();
      ctx.arc(0, 0, size * 0.13, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Hoa văn chìm trên nền
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 3; col++) {
        drawLotus(
          256 + col * 256,
          128 + row * 256,
          76,
          0.095
        );
      }
    }

    // Hoa sen trung tâm
    for (let i = 0; i < 2; i++) {
      const y = 512 + i * 1024;

      drawLotus(512, y, 165, 0.36);

      for (const radius of [180, 187, 210]) {
        ctx.beginPath();

        ctx.arc(
          512, y,
          radius,
          0,
          Math.PI * 2
        );

        ctx.strokeStyle = 'rgba(215,168,95,0.29)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Viền thảm hai bên
    for (const side of [0, 1]) {
      ctx.save();

      if (side === 1) {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
      }

      ctx.fillStyle = '#43151c';
      ctx.fillRect(0, 0, 108, h);

      ctx.fillStyle = '#a9753d';
      ctx.fillRect(12, 0, 5, h);
      ctx.fillRect(92, 0, 4, h);

      ctx.fillStyle = '#d0a365';
      ctx.fillRect(23, 0, 2, h);
      ctx.fillRect(101, 0, 2, h);

      // Hoa văn dọc theo viền
      for (let y = 0; y < h; y += 128) {
        drawLotus(58, y + 64, 29, 0.72);

        ctx.save();

        ctx.translate(58, y);
        ctx.rotate(Math.PI / 4);

        ctx.strokeStyle = '#ad804a';
        ctx.lineWidth = 2;
        ctx.strokeRect(-8, -8, 16, 16);

        ctx.restore();
      }

      ctx.restore();
    }

    // Mô phỏng sợi vải nhẹ không chặn luồng chính bằng getImageData
    for (let y = 0; y < h; y += 4) {
      ctx.fillStyle = 'rgba(255,218,169,0.038)';
      ctx.fillRect(0, y, w, 1.5);
    }

    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = 'rgba(35,10,12,0.058)';
      ctx.fillRect(x, 0, 1.5, h);
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.repeat.set(1, 2.33);

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  const carpetTexture = createLuxuryCarpet();

  // Một ô dệt lặp lại trên thảm. Sợi ngang và sợi dọc luân phiên nổi.
  const weaveCanvas = document.createElement('canvas');
  weaveCanvas.width = 64;
  weaveCanvas.height = 64;

  const weaveCtx = weaveCanvas.getContext('2d');
  weaveCtx.fillStyle = '#777777';
  weaveCtx.fillRect(0, 0, 64, 64);

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const x = col * 8;
      const y = row * 8;
      const horizontal = (row + col) % 2 === 0;

      weaveCtx.fillStyle = '#a6a6a6';
      if (horizontal) {
        weaveCtx.fillRect(x, y + 2, 8, 4);
      } else {
        weaveCtx.fillRect(x + 2, y, 4, 8);
      }
    }
  }

  const carpetWeave = new THREE.CanvasTexture(weaveCanvas);
  carpetWeave.wrapS = THREE.RepeatWrapping;
  carpetWeave.wrapT = THREE.RepeatWrapping;
  carpetWeave.repeat.set(48, 224);
  carpetWeave.anisotropy = carpetTexture.anisotropy;

  const runnerMaterial = new THREE.MeshPhysicalMaterial({
    map: carpetTexture,
    bumpMap: carpetWeave,
    bumpScale: 0.0015,
    roughness: 0.94,
    metalness: 0,
    sheen: 0.26,
    sheenColor: new THREE.Color(0xa45255),
    sheenRoughness: 0.90
  });

  // Đế thảm
  const carpetBaseMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x50191d,
      roughness: 1
    });

  box(
    5.8, 0.115, 27,
    carpetBaseMaterial,
    0, -0.02, 3
  );

  // Mặt thảm
  const carpetMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 27),
    runnerMaterial
  );

  carpetMesh.rotation.x = -Math.PI / 2;
  carpetMesh.position.set(0, 0.041, 3);

  carpetMesh.receiveShadow = true;

  world.add(carpetMesh);

  const carpetBindingMaterial = new THREE.MeshStandardMaterial({
    color: 0x642c2a,
    roughness: 0.95,
    metalness: 0
  });

  // Viền đồng trầm
  const carpetEdgeMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x98703d,
      roughness: 0.64,
      metalness: 0.45
    });

  for (const side of [-1, 1]) {
    box(
      0.040, 0.014, 27,
      carpetBindingMaterial,
      side * 2.889, 0.042, 3
    );

    box(
      0.22, 0.16, 27.2,
      mats.stone,
      side * 3.08, 0.025, 3
    );

    box(
      0.035, 0.025, 27,
      carpetEdgeMaterial,
      side * 3.19, 0.115, 3
    );

    box(
      1.05, 0.045, 27,
      mats.woodLight,
      side * 3.82, -0.105, 3
    );
  }

  // Rear sanctuary dais and altar.
  const daisWood = new THREE.MeshStandardMaterial({
    color: 0xf2dccb,
    roughness: 0.57,
    metalness: 0
  });

  const daisDarkWood = new THREE.MeshStandardMaterial({
    color: 0x45241b,
    roughness: 0.61,
    metalness: 0
  });

  const daisBrass = new THREE.MeshStandardMaterial({
    color: 0xa5804c,
    roughness: 0.51,
    metalness: 0.62
  });

  // Chân bè ra, thân thu vào, mép trên nhô nhẹ để bắt sáng.
  box(11.00, 0.20, 3.20, daisDarkWood, 0, -0.075, -9.40);
  box(10.78, 0.37, 3.00, daisWood,     0,  0.210, -9.40);
  box(10.92, 0.08, 3.12, daisDarkWood, 0,  0.435, -9.40);

  // Chỉ đồng nằm giữa hai lớp gỗ. Mặt trên cùng vẫn ở y = 0.61.
  box(10.58, 0.025, 2.98, daisBrass, 0, 0.4875, -9.35);
  box(10.54, 0.110, 2.94, daisWood,  0, 0.5550, -9.35);

  box(8.4, 1.0, 1.1, mats.woodLight, 0, 1.05, -10.45);
  const screenBatchStart = world.children.length;
  for (let x = -3.8; x <= 3.8; x += 0.95) {
    cylinder(0.12, 0.16, 0.82, mats.goldBright, x, 1.12, -9.7, world, 12);
  }

  // Vách son phía sau tượng: nền tối, pano nổi và khung gỗ nẹp vàng.
  const altarScreenBase = new THREE.MeshStandardMaterial({
    color: 0x501d19,
    roughness: 0.65,
    metalness: 0
  });

  const altarScreenPanel = new THREE.MeshStandardMaterial({
    color: 0x722b23,
    roughness: 0.52,
    metalness: 0
  });

  const altarScreenFrame = new THREE.MeshStandardMaterial({
    color: 0x48251c,
    roughness: 0.48,
    metalness: 0
  });

  const altarScreenTrim = new THREE.MeshStandardMaterial({
    color: 0xaf8546,
    roughness: 0.47,
    metalness: 0.62
  });

  box(9.2, 5.5, 0.28, altarScreenBase, 0, 4.05, -11.25);

  // Bốn khoang gỗ, mỗi khoang có pano trên và dưới.
  // Khe quanh pano để lộ lớp nền sẫm, tạo đường ráp có chiều sâu.
  for (const x of [-3.45, -1.15, 1.15, 3.45]) {
    for (const y of [2.72, 5.38]) {
      box(2.12, 2.48, 0.07, altarScreenPanel, x, y, -11.085);
    }
  }

  // Xà trên và dưới: phần gỗ chịu khối, chỉ vàng chạy trên mặt.
  for (const y of [1.24, 6.86]) {
    box(9.55, 0.22, 0.42, altarScreenFrame, 0, y, -11.22);
    box(9.40, 0.035, 0.025, altarScreenTrim, 0, y, -11.0);
  }

  // Đố đứng và một đố ngang giữa vách.
  for (const x of [-4.60, -2.30, 0, 2.30, 4.60]) {
    box(0.135, 5.45, 0.25, altarScreenFrame, x, 4.05, -11.05);
    box(0.023, 5.38, 0.018, altarScreenTrim, x, 4.05, -10.918);
  }

  box(9.2, 0.105, 0.19, altarScreenFrame, 0, 4.05, -11.07);

  // Central carved medallion and side relief panels.
  cylinder(0.92, 0.92, 0.1, mats.gold, 0, 4.25, -10.98, world, 48).rotation.x = Math.PI / 2;
  cylinder(0.72, 0.72, 0.12, mats.redBright, 0, 4.25, -10.9, world, 48).rotation.x = Math.PI / 2;
  // Repeated brass rosettes and ruby centres enrich the recessed side panels.
  // Instancing keeps the ornamentation to two draw calls for the whole screen.
  const panelRosetteGeometry = new THREE.TorusGeometry(0.085, 0.012, 6, 20);
  const panelRosettes = new THREE.InstancedMesh(panelRosetteGeometry, mats.goldBright, 10);
  const panelGemGeometry = new THREE.SphereGeometry(0.043, 10, 8);
  const panelGems = new THREE.InstancedMesh(panelGemGeometry, mats.redBright, 10);
  const panelOrnamentTransform = new THREE.Object3D();
  let panelOrnamentIndex = 0;
  for (const panelX of [-3.45, 3.45]) {
    for (const ornamentY of [2.72, 3.38, 4.05, 4.72, 5.38]) {
      panelOrnamentTransform.position.set(panelX, ornamentY, -10.79);
      panelOrnamentTransform.rotation.set(0, 0, 0);
      panelOrnamentTransform.scale.set(1, 1, 1);
      panelOrnamentTransform.updateMatrix();
      panelRosettes.setMatrixAt(panelOrnamentIndex, panelOrnamentTransform.matrix);
      panelOrnamentTransform.position.z = -10.765;
      panelOrnamentTransform.scale.set(1, 1, 0.52);
      panelOrnamentTransform.updateMatrix();
      panelGems.setMatrixAt(panelOrnamentIndex, panelOrnamentTransform.matrix);
      panelOrnamentIndex++;
    }
  }
  panelRosettes.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  panelGems.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  panelRosettes.castShadow = panelGems.castShadow = false;
  panelRosettes.receiveShadow = panelGems.receiveShadow = true;
  world.add(panelRosettes, panelGems);

  for (const x of [-3.45, 3.45]) {
    box(1.55, 3.8, 0.12, mats.woodLight, x, 4.05, -10.98);
    // Recessed cinnabar panels sit behind the brass lattice, adding a second
    // architectural plane instead of leaving the side screens visually flat.
    box(1.34, 3.55, 0.05, mats.redBright, x, 4.05, -10.90);
    for (let y = 2.55; y <= 5.55; y += 0.75) {
      box(1.42, 0.045, 0.08, mats.goldBright, x, y, -10.88);
    }
    for (let dx = -0.48; dx <= 0.49; dx += 0.48) {
      box(0.045, 3.55, 0.08, mats.goldBright, x + dx, 4.05, -10.88);
    }
    // Fine inner mouldings catch the warm altar light and make each niche
    // read as a framed cabinet, matching the reference's red-and-gold screen.
    for (const side of [-1, 1]) {
      box(0.065, 3.68, 0.1, mats.gold, x + side * 0.72, 4.05, -10.78);
    }
    for (const y of [2.19, 5.91]) {
      box(1.5, 0.075, 0.1, mats.goldBright, x, y, -10.78);
    }
    for (const y of [2.3, 5.8]) {
      for (const side of [-1, 1]) {
        sphere(0.075, mats.goldBright, x + side * 0.72, y, -10.69, 1, 1, 0.55);
      }
    }
  }

  if (decorStats.enabled) {
    decorStats.screen = batchDetails(THREE, world.children.slice(screenBatchStart));
  }

  // ===== CÂU ĐỐI SƠN SON THẾP VÀNG =====

  function createSacredCouplet(words, seed) {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 2048;

    const ctx = canvas.getContext('2d');

    const w = canvas.width;
    const h = canvas.height;

    let state = seed;

    function random() {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    }

    // Nền gỗ sơn son
    const wood = ctx.createLinearGradient(0, 0, w, 0);

    wood.addColorStop(0, '#260907');
    wood.addColorStop(0.15, '#501310');
    wood.addColorStop(0.48, '#761e16');
    wood.addColorStop(0.78, '#57120e');
    wood.addColorStop(1, '#290907');

    ctx.fillStyle = wood;
    ctx.fillRect(0, 0, w, h);

    // Vân gỗ
    for (let i = 0; i < 800; i++) {
      const x = random() * w;
      const phase = random() * 10;

      ctx.beginPath();

      for (let y = 0; y <= h; y += 12) {
        const offset =
          Math.sin(y * 0.004 + phase) * 6 +
          Math.sin(y * 0.013 + phase) * 1.5;

        if (y === 0) ctx.moveTo(x + offset, y);
        else ctx.lineTo(x + offset, y);
      }

      ctx.strokeStyle = random() > 0.5
        ? `rgba(255,160,90,${random() * 0.065})`
        : `rgba(20,3,2,${random() * 0.12})`;

      ctx.lineWidth = 0.5 + random() * 1.8;
      ctx.stroke();
    }

    // Viền thếp vàng
    function border(inset, thickness, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = thickness;

      ctx.strokeRect(
        inset,
        inset,
        w - inset * 2,
        h - inset * 2
      );
    }

    border(13, 9, '#97622a');
    border(25, 3, '#efcc84');
    border(39, 2, '#ba8945');

    // Hoa sen trang trí
    function drawLotus(cx, cy, size) {
      ctx.save();

      ctx.translate(cx, cy);

      ctx.strokeStyle = '#e1b466';
      ctx.lineWidth = 3.2;

      for (let i = 0; i < 12; i++) {
        ctx.save();

        ctx.rotate(i * Math.PI / 6);

        ctx.beginPath();
        ctx.moveTo(0, 0);

        ctx.bezierCurveTo(
          -size * 0.38,
          -size * 0.38,
          -size * 0.22,
          -size * 0.78,
          0,
          -size
        );

        ctx.bezierCurveTo(
          size * 0.22,
          -size * 0.78,
          size * 0.38,
          -size * 0.38,
          0,
          0
        );

        ctx.stroke();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.arc(0, 0, size * 0.2, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }

    drawLotus(w / 2, 145, 75);
    drawLotus(w / 2, h - 145, 75);

    // Chữ vàng
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const spacing = 308;

    words.forEach((word, index) => {
      const y = 408 + index * spacing;

      let fontSize = 158;

      ctx.font = `bold ${fontSize}px "Times New Roman", serif`;

      while (ctx.measureText(word).width > 390) {
        fontSize -= 2;

        ctx.font =
          `bold ${fontSize}px "Times New Roman", serif`;
      }

      const gold = ctx.createLinearGradient(
        0, y - 90,
        0, y + 90
      );

      gold.addColorStop(0, '#fff0b7');
      gold.addColorStop(0.32, '#efce81');
      gold.addColorStop(0.65, '#d5a14e');
      gold.addColorStop(1, '#a56a29');

      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 9;
      ctx.shadowOffsetY = 7;

      ctx.fillStyle = '#683708';
      ctx.fillText(word, w / 2, y + 5);

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      ctx.fillStyle = gold;
      ctx.fillText(word, w / 2, y);

      if (index < words.length - 1) {
        ctx.save();

        ctx.translate(w / 2, y + spacing / 2);
        ctx.rotate(Math.PI / 4);

        ctx.fillStyle = '#bd8a42';
        ctx.fillRect(-6, -6, 12, 12);

        ctx.restore();
      }
    });

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  const coupletWood = new THREE.MeshStandardMaterial({
    color: 0x471811,
    roughness: 0.48,
    metalness: 0.05
  });

  const coupletGold = new THREE.MeshStandardMaterial({
    color: 0xb58a46,
    metalness: 0.65,
    roughness: 0.42
  });

  for (const side of [-1, 1]) {
    const words = side < 0
      ? ['Tâm', 'An', 'Vạn', 'Sự', 'An']
      : ['Tâm', 'Thiện', 'Vạn', 'Sự', 'Lành'];

    const x = side * 3.45;

    const panel = new THREE.Group();

    panel.position.set(x, 4.05, -10.56);
    world.add(panel);

    // Thân bảng gỗ
    box(
      1.48, 3.85, 0.13,
      coupletWood,
      0, 0, 0,
      panel
    );

    const texture = createSacredCouplet(
      words,
      side < 0 ? 125 : 456
    );

    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.54,
      metalness: 0.08,
      emissive: 0xffffff,
      emissiveMap: texture,
      emissiveIntensity: 0.16
    });

    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 3.66),
      material
    );

    face.position.z = 0.069;
    face.receiveShadow = true;

    panel.add(face);

    // Khung đồng nổi hai bên
    for (const edge of [-1, 1]) {
      box(
        0.034, 3.78, 0.045,
        coupletGold,
        edge * 0.69, 0, 0.075,
        panel
      );
    }

    // Khung ngang
    for (const edge of [-1, 1]) {
      box(
        1.42, 0.038, 0.045,
        coupletGold,
        0, edge * 1.87, 0.075,
        panel
      );
    }
  }

  // Foreground offering table with bronze incense burner, candles, vases and fruit.
  const offeringTable = new THREE.Group();
  offeringTable.position.set(0, 0, -5.85);
  world.add(offeringTable);
  // ===== BÀN THỜ GỖ CHẠM KHẮC =====

  function createAltarWoodTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 1024;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;

    const gradient = ctx.createLinearGradient(0, 0, 0, h);

    gradient.addColorStop(0, '#582516');
    gradient.addColorStop(0.3, '#71321d');
    gradient.addColorStop(0.6, '#552013');
    gradient.addColorStop(1, '#39140d');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, w, h);

    let seed = 1805;

    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    // Vân gỗ chạy ngang
    for (let i = 0; i < 2400; i++) {
      const y = random() * h;
      const phase = random() * 6.28;

      ctx.beginPath();

      for (let x = 0; x <= w; x += 8) {
        const yy = y
          + Math.sin(x * 0.009 + phase) * 3
          + Math.sin(x * 0.026 + phase) * 0.8
          + Math.sin(x * 0.003 + phase) * 8;

        if (x === 0) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }

      ctx.strokeStyle = random() > 0.48
        ? `rgba(255,165,90,${random() * 0.085})`
        : `rgba(22,4,2,${random() * 0.16})`;

      ctx.lineWidth = 0.3 + random() * 1.6;
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  const carvedWoodMap = createAltarWoodTexture();
  daisWood.map = carvedWoodMap;
  daisWood.needsUpdate = true;

  const carvedWood = new THREE.MeshStandardMaterial({
    map: carvedWoodMap,
    roughness: 0.46,
    metalness: 0.035
  });

  const carvedDarkWood = new THREE.MeshStandardMaterial({
    map: carvedWoodMap,
    color: 0x99776a,
    roughness: 0.58,
    metalness: 0.025
  });

  const carvedGold = new THREE.MeshStandardMaterial({
    color: 0xc39752,
    metalness: 0.68,
    roughness: 0.38
  });

  const carvedRed = new THREE.MeshStandardMaterial({
    color: 0x6b1015,
    roughness: 0.72,
    metalness: 0.02
  });

  // ===== MẶT BÀN NHIỀU TẦNG =====

  box(
    5.38, 0.12, 1.35,
    carvedWood,
    0, 1.86, 0,
    offeringTable
  );

  box(
    5.68, 0.085, 1.51,
    carvedWood,
    0, 1.7575, 0,
    offeringTable
  );

  box(
    5.71, 0.022, 1.54,
    carvedGold,
    0, 1.704, 0,
    offeringTable
  );

  box(
    5.55, 0.115, 1.44,
    carvedDarkWood,
    0, 1.635, 0,
    offeringTable
  );

  box(
    5.42, 0.045, 1.38,
    carvedGold,
    0, 1.555, 0,
    offeringTable
  );

  // Khăn phủ bàn
  box(
    5.22, 0.008, 1.24,
    carvedRed,
    0, 1.92, 0,
    offeringTable
  );

  // ===== YẾM BÀN GỖ UỐN CONG =====

  const altarApronShape = new THREE.Shape();

  altarApronShape.moveTo(-2.62, 1.54);
  altarApronShape.lineTo(2.62, 1.54);
  altarApronShape.lineTo(2.62, 0.96);

  altarApronShape.bezierCurveTo(
    2.3, 0.96,
    2.36, 1.22,
    1.92, 1.22
  );

  altarApronShape.bezierCurveTo(
    1.5, 1.22,
    1.38, 1.11,
    1.04, 1.12
  );

  altarApronShape.bezierCurveTo(
    0.52, 1.12,
    0.52, 0.94,
    0, 0.91
  );

  altarApronShape.bezierCurveTo(
    -0.52, 0.94,
    -0.52, 1.12,
    -1.04, 1.12
  );

  altarApronShape.bezierCurveTo(
    -1.38, 1.11,
    -1.5, 1.22,
    -1.92, 1.22
  );

  altarApronShape.bezierCurveTo(
    -2.36, 1.22,
    -2.3, 0.96,
    -2.62, 0.96
  );

  altarApronShape.closePath();

  const altarApronGeometry = new THREE.ExtrudeGeometry(
    altarApronShape,
    {
      depth: 0.095,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 3,
      curveSegments: 18
    }
  );

  // Chuẩn hóa UV cho vân gỗ
  {
    const pos = altarApronGeometry.attributes.position;
    const uv = altarApronGeometry.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      uv.setXY(
        i,
        (pos.getX(i) + 2.65) / 5.3,
        (pos.getY(i) - 0.88) / 0.7
      );
    }

    uv.needsUpdate = true;
  }

  const altarApron = new THREE.Mesh(
    altarApronGeometry,
    carvedWood
  );

  altarApron.position.z = 0.63;
  altarApron.castShadow = true;
  altarApron.receiveShadow = true;

  offeringTable.add(altarApron);

  // ===== ĐƯỜNG VIỀN CHẠM NỔI =====

  function altarCarvedLine(points, radius, material) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(p => new THREE.Vector3(...p))
    );

    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, radius, 8, false),
      material
    );

    mesh.castShadow = true;
    offeringTable.add(mesh);

    return mesh;
  }

  for (const side of [-1, 1]) {
    altarCarvedLine([
      [0, 0.96, 0.751],
      [side * 0.38, 1.035, 0.751],
      [side * 0.75, 1.15, 0.751],
      [side * 1.15, 1.17, 0.751],
      [side * 1.6, 1.25, 0.751],
      [side * 1.97, 1.265, 0.751],
      [side * 2.28, 1.2, 0.751],
      [side * 2.56, 1.02, 0.751]
    ], 0.014, carvedGold);
  }

  // ===== HOA SEN CHẠM NỔI 3D =====

  function createCarvedLotus(x, y, z, scale) {
    const flower = new THREE.Group();

    flower.position.set(x, y, z);
    flower.scale.setScalar(scale);

    offeringTable.add(flower);

    const petalShape = new THREE.Shape();

    petalShape.moveTo(0, 0);

    petalShape.bezierCurveTo(
      -0.095, 0.065,
      -0.075, 0.16,
      0, 0.235
    );

    petalShape.bezierCurveTo(
      0.075, 0.16,
      0.095, 0.065,
      0, 0
    );

    const geometry = new THREE.ExtrudeGeometry(
      petalShape,
      {
        depth: 0.018,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
        bevelSegments: 3,
        curveSegments: 12
      }
    );

    for (let i = 0; i < 12; i++) {
      const petal = new THREE.Mesh(geometry, carvedGold);

      petal.rotation.z = i * Math.PI / 6;

      if (i % 2 === 0) {
        petal.scale.setScalar(0.82);
        petal.position.z = 0.022;
      }

      flower.add(petal);
    }

    sphere(
      0.062,
      carvedGold,
      0, 0, 0.05,
      1, 1, 0.52,
      flower
    );
  }

  createCarvedLotus(0, 1.25, 0.755, 1.05);

  for (const side of [-1, 1]) {
    createCarvedLotus(
      side * 1.03, 1.345, 0.755, 0.63
    );

    createCarvedLotus(
      side * 2.03, 1.375, 0.755, 0.48
    );
  }

  // ===== CHÂN BÀN GỖ TIỆN =====

  const altarLegProfile = [
    [0, 0],
    [0.145, 0],
    [0.155, 0.035],
    [0.145, 0.075],
    [0.115, 0.12],
    [0.098, 0.21],
    [0.085, 0.39],
    [0.093, 0.56],
    [0.12, 0.75],
    [0.145, 0.86],
    [0.143, 0.93],
    [0.115, 0.99],
    [0.147, 1.08],
    [0.158, 1.2],
    [0, 1.2]
  ];

  const altarLegGeometry = new THREE.LatheGeometry(
    altarLegProfile.map(
      ([r, y]) => new THREE.Vector2(r, y)
    ),
    32
  );

  for (const side of [-1, 1]) {
    for (const depth of [-1, 1]) {
      const x = side * 2.39;
      const z = depth * 0.49;

      const leg = new THREE.Mesh(
        altarLegGeometry,
        carvedWood
      );

      leg.position.set(x, 0.36, z);
      leg.castShadow = true;
      leg.receiveShadow = true;

      offeringTable.add(leg);

      cylinder(
        0.155, 0.175, 0.065,
        carvedGold,
        x, 0.385, z,
        offeringTable, 32
      );

      cylinder(
        0.145, 0.145, 0.035,
        carvedGold,
        x, 1.265, z,
        offeringTable, 32
      );
    }

    box(
      0.43, 0.12, 1.36,
      carvedDarkWood,
      side * 2.39, 0.30, 0,
      offeringTable
    );

    box(
      0.45, 0.025, 1.38,
      carvedGold,
      side * 2.39, 0.2325, 0,
      offeringTable
    );
  }

  // ===== LƯ HƯƠNG ĐỒNG CỔ =====

  const bronze = new THREE.MeshStandardMaterial({
    color: 0x79502e,
    roughness: 0.57,
    metalness: 0.64
  });

  const antiqueGold = new THREE.MeshStandardMaterial({
    color: 0xb78a48,
    roughness: 0.48,
    metalness: 0.68
  });

  const darkBronze = new THREE.MeshStandardMaterial({
    color: 0x463321,
    roughness: 0.74,
    metalness: 0.48
  });

  const incenseAsh = new THREE.MeshStandardMaterial({
    color: 0x918376,
    roughness: 1,
    metalness: 0
  });

  const incense = new THREE.Group();

  incense.position.set(
    0, 1.92, 0.02
  );

  offeringTable.add(incense);

  const incenseProfile = [
    [0.00, 0.105],
    [0.19, 0.105],
    [0.24, 0.120],
    [0.31, 0.155],
    [0.37, 0.215],
    [0.405, 0.290],
    [0.415, 0.350],
    [0.400, 0.410],
    [0.365, 0.465],
    [0.330, 0.495],
    [0.325, 0.530],
    [0.345, 0.555],
    [0.380, 0.565],
    [0.380, 0.595],
    [0.355, 0.610],
    [0.320, 0.610],
    [0.310, 0.580],
    [0.305, 0.490],
    [0.290, 0.330],
    [0.220, 0.220],
    [0.000, 0.220]
  ];

  const incenseBody = new THREE.Mesh(
    new THREE.LatheGeometry(
      incenseProfile.map(
        ([r, y]) => new THREE.Vector2(r, y)
      ),
      64
    ),
    bronze
  );

  incenseBody.castShadow = true;
  incenseBody.receiveShadow = true;

  incense.add(incenseBody);

  function addIncenseBand(radius, y, thickness, material) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(
        radius,
        thickness,
        8,
        64
      ),
      material
    );

    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;

    incense.add(ring);
  }

  addIncenseBand(0.378, 0.58, 0.012, antiqueGold);
  addIncenseBand(0.333, 0.50, 0.009, antiqueGold);
  addIncenseBand(0.399, 0.41, 0.008, antiqueGold);
  addIncenseBand(0.386, 0.24, 0.008, antiqueGold);
  addIncenseBand(0.302, 0.155, 0.012, darkBronze);

  const ashGeometry = new THREE.SphereGeometry(0.308, 56, 20);
  const ashPositions = ashGeometry.attributes.position;
  const ashColors = [];
  const ashColor = new THREE.Color();

  for (let i = 0; i < ashPositions.count; i++) {
    const x = ashPositions.getX(i);
    const z = ashPositions.getZ(i);

    // Cùng một tọa độ cho cùng sắc độ, kể cả ở đường nối của mesh.
    const grain = Math.sin(x * 153.7 + z * 219.3) * 43758.5453;
    const variation = grain - Math.floor(grain);

    ashColor.setHex(0x857b70).multiplyScalar(0.77 + variation * 0.34);
    ashColors.push(ashColor.r, ashColor.g, ashColor.b);
  }

  ashGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(ashColors, 3)
  );

  const ashBed = new THREE.Mesh(
    ashGeometry,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0
    })
  );

  ashBed.scale.y = 0.105;
  ashBed.position.y = 0.55;
  ashBed.receiveShadow = true;
  incense.add(ashBed);

  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;

    const x = Math.sin(angle) * 0.235;
    const z = Math.cos(angle) * 0.235;

    const foot = cylinder(
      0.058,
      0.042,
      0.15,
      bronze,
      x, 0.085, z,
      incense,
      16
    );

    foot.rotation.x = Math.cos(angle) * 0.15;
    foot.rotation.z = -Math.sin(angle) * 0.15;

    sphere(
      0.055,
      darkBronze,
      x, 0.025, z,
      1.15, 0.48, 1.15,
      incense
    );
  }

  for (const side of [-1, 1]) {
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.35, 0.45, 0),
      new THREE.Vector3(side * 0.48, 0.46, 0),
      new THREE.Vector3(side * 0.56, 0.55, 0),
      new THREE.Vector3(side * 0.55, 0.66, 0),
      new THREE.Vector3(side * 0.49, 0.70, 0),
      new THREE.Vector3(side * 0.45, 0.65, 0),
      new THREE.Vector3(side * 0.47, 0.60, 0)
    ]);

    const handle = new THREE.Mesh(
      new THREE.TubeGeometry(
        handleCurve, 28, 0.026, 10, false
      ),
      antiqueGold
    );

    handle.castShadow = true;

    incense.add(handle);
  }

  const incenseDecorGeometry =
    new THREE.SphereGeometry(1, 12, 8);

  const incenseDecor =
    new THREE.InstancedMesh(
      incenseDecorGeometry,
      antiqueGold,
      32
    );

  const incenseDummy = new THREE.Object3D();

  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI * 2 / 32;

    incenseDummy.position.set(
      Math.sin(angle) * 0.411,
      0.327,
      Math.cos(angle) * 0.411
    );

    incenseDummy.rotation.set(
      0,
      angle,
      Math.sin(angle * 8) * 0.2
    );

    incenseDummy.scale.set(
      0.021,
      0.052,
      0.009
    );

    incenseDummy.updateMatrix();

    incenseDecor.setMatrixAt(
      i,
      incenseDummy.matrix
    );
  }

  incense.add(incenseDecor);

  // ===== ANTIQUE BRONZE INCENSE =====
  const bronzeCanvas = document.createElement('canvas');
  bronzeCanvas.width = 512;
  bronzeCanvas.height = 256;

  const bronzeCtx = bronzeCanvas.getContext('2d');

  bronzeCtx.fillStyle = '#805333';
  bronzeCtx.fillRect(0, 0, 512, 256);

  let bronzeSeed = 1973;

  function bronzeRandom() {
    bronzeSeed = (bronzeSeed * 16807) % 2147483647;
    return bronzeSeed / 2147483647;
  }

  // Các vùng đồng xuống màu
  for (let i = 0; i < 350; i++) {
    const x = bronzeRandom() * 512;
    const y = bronzeRandom() * 256;
    const r = 4 + bronzeRandom() * 30;

    const color = bronzeRandom() > 0.82
      ? 'rgba(49,83,65,0.18)'
      : 'rgba(48,24,10,0.16)';

    for (const offset of [-512, 0, 512]) {
      const gradient = bronzeCtx.createRadialGradient(
        x + offset, y, 0,
        x + offset, y, r
      );

      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');

      bronzeCtx.fillStyle = gradient;
      bronzeCtx.fillRect(
        x + offset - r,
        y - r,
        r * 2,
        r * 2
      );
    }
  }

  // Hạt kim loại nhỏ (tối ưu số lần vẽ trên mobile)
  for (let i = 0; i < 4800; i++) {
    bronzeCtx.fillStyle = bronzeRandom() > 0.5
      ? 'rgba(255,205,135,0.14)'
      : 'rgba(30,15,5,0.17)';

    bronzeCtx.fillRect(
      bronzeRandom() * 512,
      bronzeRandom() * 256,
      1.6,
      1.6
    );
  }

  const agedBronzeMap = new THREE.CanvasTexture(bronzeCanvas);
  agedBronzeMap.colorSpace = THREE.SRGBColorSpace;
  agedBronzeMap.wrapS = THREE.RepeatWrapping;

  const agedBronze = bronze.clone();
  agedBronze.color.set(0xffffff);
  agedBronze.map = agedBronzeMap;
  agedBronze.roughness = 0.72;
  agedBronze.metalness = 0.68;

  const agedGold = antiqueGold.clone();
  agedGold.color.set(0xb18b54);
  agedGold.roughness = 0.43;
  agedGold.metalness = 0.76;

  incense.traverse((obj) => {
    if (!obj.isMesh) return;

    if (obj.material === bronze) {
      obj.material = agedBronze;
    }

    if (obj.material === antiqueGold) {
      obj.material = agedGold;
    }
  });

  const incenseStickMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x98623b,
      roughness: 0.96
    });

  const incenseRedMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x942f23,
      roughness: 0.88
    });

  const incenseEmberMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xff7733,
      emissive: 0xff4108,
      emissiveIntensity: 1.6
    });

  for (let i = -1; i <= 1; i++) {
    const stickGroup = new THREE.Group();

    stickGroup.position.set(
      i * 0.075,
      0.55,
      0
    );

    stickGroup.rotation.z = -i * 0.085;

    incense.add(stickGroup);

    cylinder(
      0.009,
      0.009,
      0.18,
      incenseRedMaterial,
      0, 0.09, 0,
      stickGroup,
      10
    );

    cylinder(
      0.012,
      0.012,
      0.665,
      incenseStickMaterial,
      0, 0.5125, 0,
      stickGroup,
      10
    );

    cylinder(
      0.012,
      0.012,
      0.025,
      incenseAsh,
      0, 0.8575, 0,
      stickGroup,
      10
    );

    sphere(
      0.012,
      incenseEmberMaterial,
      0, 0.844, 0,
      1, 0.8, 1,
      stickGroup
    );
  }

  // ===== KHÓI NHANG TỰ NHIÊN =====

  const sacredSmokeGroup = new THREE.Group();

  sacredSmokeGroup.position.set(0, 3.34, -5.83);

  world.add(sacredSmokeGroup);

  const sacredSmokeMaterials = [];
  const sacredEmbers = [];

  let incenseBoostUntil = 0;

  const smokeVertexShader = `
    varying vec2 vUv;

    void main() {
      vUv = uv;

      vec4 center = modelViewMatrix *
        vec4(0.0, 0.0, 0.0, 1.0);

      center.xy += position.xy;

      gl_Position = projectionMatrix * center;
    }
  `;

  const smokeFragmentShader = `
    uniform float uTime;
    uniform float uSeed;
    uniform float uStrength;

    varying vec2 vUv;

    float hash(vec2 p) {
      return fract(
        sin(dot(p, vec2(127.1, 311.7)))
        * 43758.5453
      );
    }

    float noise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);

      f = f * f * (3.0 - 2.0 * f);

      return mix(
        mix(
          hash(i),
          hash(i + vec2(1.0, 0.0)),
          f.x
        ),
        mix(
          hash(i + vec2(0.0, 1.0)),
          hash(i + vec2(1.0, 1.0)),
          f.x
        ),
        f.y
      );
    }

    float fbm(vec2 p) {
      float value = 0.0;
      float amplitude = 0.5;

      for (int i = 0; i < 4; i++) {
        value += noise(p) * amplitude;
        p *= 2.04;
        amplitude *= 0.5;
      }

      return value;
    }

    void main() {
      float y = vUv.y;
      float t = uTime;

      float drift =
        sin(y * 7.0 - t * 0.8 + uSeed)
        * 0.085 * y;

      float turbulence = fbm(vec2(
        uSeed + y * 3.5,
        y * 5.0 - t * 0.55
      ));

      float center = 0.5
        + drift
        + (turbulence - 0.46) * y * 0.38;

      float x = vUv.x - center;

      float width =
        0.009 + y * 0.065 + y * y * 0.065;

      float mainSmoke = exp(
        -(x * x) / (width * width)
      );

      float fineSmoke = exp(
        -(x * x) / (width * width * 0.19)
      );

      float detail = fbm(vec2(
        vUv.x * 9.0 + uSeed,
        y * 8.0 - t * 0.85
      ));

      float fade =
        smoothstep(0.0, 0.025, y)
        * (1.0 - smoothstep(0.24, 1.0, y));

      float alpha =
        (mainSmoke * 0.20 + fineSmoke * 0.15)
        * fade
        * (0.4 + detail)
        * uStrength;

      if (alpha < 0.003) discard;

      vec3 smokeColor = vec3(0.82, 0.79, 0.73);

      gl_FragColor = vec4(smokeColor, alpha);

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  // Ba đầu nhang
  const incenseTipPositions = [
    [-0.125, 0, 0],
    [0, 0.008, 0],
    [0.125, 0, 0]
  ];

  incenseTipPositions.forEach((p, i) => {

    const smokeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uSeed: { value: i * 3.71 + 1.3 },
        uStrength: { value: 1.0 }
      },

      vertexShader: smokeVertexShader,
      fragmentShader: smokeFragmentShader,

      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide
    });

    const smokeHeight = 1.65 + i * 0.14;

    const geometry = new THREE.PlaneGeometry(
      0.95,
      smokeHeight
    );

    geometry.translate(0, smokeHeight / 2, 0);

    const smoke = new THREE.Mesh(
      geometry,
      smokeMaterial
    );

    smoke.position.set(p[0], p[1], p[2]);
    smoke.renderOrder = 8;
    smoke.frustumCulled = false;

    sacredSmokeGroup.add(smoke);

    sacredSmokeMaterials.push(smokeMaterial);

    // Tàn nhang đỏ
    const emberMaterial = new THREE.MeshStandardMaterial({
      color: 0xff6633,
      emissive: 0xff3508,
      emissiveIntensity: 1.8,
      roughness: 0.95
    });

    const ember = new THREE.Mesh(
      new THREE.SphereGeometry(0.012, 10, 8),
      emberMaterial
    );

    ember.position.set(
      p[0],
      p[1] - 0.009,
      p[2]
    );

    ember.scale.set(0.85, 1.25, 0.85);

    sacredSmokeGroup.add(ember);
    sacredEmbers.push(ember);
  });

  // Animation khói
  function updateIncenseWisps(time) {
    const t = time * 0.001;

    const remaining = Math.max(
      0,
      incenseBoostUntil - time
    );

    const boost = Math.min(1, remaining / 3500);

    sacredSmokeMaterials.forEach((material, i) => {
      material.uniforms.uTime.value = t;

      material.uniforms.uStrength.value =
        1.0 +
        Math.sin(t * 0.65 + i) * 0.08 +
        boost * 0.85;
    });

    sacredEmbers.forEach((ember, i) => {
      ember.material.emissiveIntensity =
        1.6 +
        Math.sin(t * 2.4 + i) * 0.25 +
        Math.sin(t * 4.8 + i * 2) * 0.1 +
        boost * 1.2;
    });
  }

  // ===== BÌNH GỐM MEN NGỌC =====

  // ===== GỐM MEN NGỌC THỦ CÔNG =====

  reportBootProgress(30, 'Đang dựng điện thờ & chạm khắc bàn lễ…');
  await yieldToBrowser();

  function createCeladonTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');
    ctx.scale(0.5, 0.5);

    const W = 1024;
    const H = 1024;

    let seed = 20261208;

    function random() {
      seed = (
        Math.imul(seed, 1664525) + 1013904223
      ) >>> 0;

      return seed / 4294967296;
    }

    // Màu men ngọc
    const gradient = ctx.createLinearGradient(
      0, 0, 0, H
    );

    gradient.addColorStop(0, '#71978a');
    gradient.addColorStop(0.2, '#90b5a4');
    gradient.addColorStop(0.4, '#7da798');
    gradient.addColorStop(0.65, '#91b5a3');
    gradient.addColorStop(0.85, '#729789');
    gradient.addColorStop(1, '#456c60');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, W, H);

    // Những vùng men loang
    for (let i = 0; i < 230; i++) {
      const x = random() * W;
      const y = random() * H;
      const radius = 15 + random() * 95;

      const g = ctx.createRadialGradient(
        x, y, 0,
        x, y, radius
      );

      if (random() > 0.5) {
        g.addColorStop(0, 'rgba(220,240,207,0.10)');
      } else {
        g.addColorStop(0, 'rgba(26,72,57,0.10)');
      }

      g.addColorStop(1, 'rgba(0,0,0,0)');

      ctx.fillStyle = g;
      ctx.fillRect(
        x - radius,
        y - radius,
        radius * 2,
        radius * 2
      );
    }

    // Hạt men gốm li ti (tối ưu thời gian dựng trên thiết bị di động)
    for (let i = 0; i < 4500; i++) {
      const x = random() * W;
      const y = random() * H;

      ctx.fillStyle = random() > 0.5
        ? 'rgba(255,255,225,0.13)'
        : 'rgba(21,48,39,0.11)';

      ctx.fillRect(x, y, 1.8, 1.8);
    }

    // Vân rạn men
    for (let i = 0; i < 390; i++) {
      let x = random() * W;
      let y = random() * H;

      let angle = random() * Math.PI * 2;

      ctx.beginPath();
      ctx.moveTo(x, y);

      const steps = 3 + Math.floor(random() * 7);

      for (let j = 0; j < steps; j++) {
        angle += (random() - 0.5) * 1.25;

        const distance = 5 + random() * 18;

        x += Math.cos(angle) * distance;
        y += Math.sin(angle) * distance;

        ctx.lineTo(x, y);
      }

      ctx.lineWidth = 0.35 + random() * 0.6;
      ctx.strokeStyle = 'rgba(35,68,55,0.16)';
      ctx.stroke();
    }

    // ===== HOA VĂN SEN TRÊN THÂN BÌNH =====

    function drawCeramicLotus(x, y, scale) {
      ctx.save();

      ctx.translate(x, y);
      ctx.scale(scale, scale);

      ctx.strokeStyle = 'rgba(24,75,66,0.72)';
      ctx.fillStyle = 'rgba(44,104,88,0.24)';

      ctx.lineWidth = 3.2;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      function petal(angle, width, height) {
        ctx.save();

        ctx.rotate(angle);

        ctx.beginPath();
        ctx.moveTo(0, 0);

        ctx.bezierCurveTo(
          -width, -height * 0.25,
          -width * 0.75, -height * 0.72,
          0, -height
        );

        ctx.bezierCurveTo(
          width * 0.75, -height * 0.72,
          width, -height * 0.25,
          0, 0
        );

        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Gân cánh sen
        ctx.beginPath();
        ctx.moveTo(0, -4);
        ctx.quadraticCurveTo(
          width * 0.12,
          -height * 0.48,
          0,
          -height * 0.85
        );

        ctx.lineWidth = 1.3;
        ctx.stroke();

        ctx.restore();
      }

      petal(-1.13, 23, 72);
      petal(1.13, 23, 72);

      petal(-0.73, 24, 85);
      petal(0.73, 24, 85);

      petal(-0.36, 26, 94);
      petal(0.36, 26, 94);

      petal(0, 28, 106);

      // Lá trang trí hai bên
      for (const side of [-1, 1]) {
        ctx.beginPath();

        ctx.moveTo(0, 0);

        ctx.bezierCurveTo(
          side * 28, 25,
          side * 71, 32,
          side * 94, 2
        );

        ctx.bezierCurveTo(
          side * 66, 8,
          side * 34, 6,
          0, 0
        );

        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    }

    for (let i = 0; i < 4; i++) {
      drawCeramicLotus(
        128 + i * 256,
        710,
        1.07
      );
    }

    // Đường chỉ trang trí
    for (const y of [
      210, 218,
      432, 439,
      817, 825
    ]) {
      ctx.beginPath();

      ctx.moveTo(0, y);
      ctx.lineTo(W, y);

      ctx.strokeStyle = 'rgba(37,83,69,0.52)';
      ctx.lineWidth = 2.7;

      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  const celadonTexture = createCeladonTexture();

  const altarVaseMaterial =
    new THREE.MeshPhysicalMaterial({
      map: celadonTexture,

      color: 0xffffff,

      roughness: 0.34,
      metalness: 0,

      clearcoat: 0.58,
      clearcoatRoughness: 0.20,

      envMapIntensity: 0.74,

      side: THREE.DoubleSide
    });

  const altarVaseStemMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x42643b,
      roughness: 0.91
    });

  const altarVaseProfile = [
    [0.000, 0.000],
    [0.130, 0.000],
    [0.145, 0.026],
    [0.145, 0.055],
    [0.175, 0.100],
    [0.215, 0.170],
    [0.230, 0.260],
    [0.217, 0.350],
    [0.180, 0.425],
    [0.120, 0.500],
    [0.088, 0.570],
    [0.082, 0.670],
    [0.095, 0.750],
    [0.125, 0.790],
    [0.130, 0.815],
    [0.110, 0.830],
    [0.092, 0.805],
    [0.070, 0.750],
    [0.065, 0.590]
  ];

  // ===== LÀM MƯỢT ĐƯỜNG CONG THÂN BÌNH =====

  const celadonProfileCurve =
    new THREE.CatmullRomCurve3(
      altarVaseProfile.map(
        ([radius, height]) =>
          new THREE.Vector3(radius, height, 0)
      ),
      false,
      'centripetal'
    );

  const celadonSmoothProfile =
    celadonProfileCurve.getPoints(72).map(
      point => new THREE.Vector2(
        Math.max(0, point.x),
        point.y
      )
    );

  const altarVaseGeometry =
    new THREE.LatheGeometry(
      celadonSmoothProfile,
      64
    );

  altarVaseGeometry.computeVertexNormals();

  const altarVases = [];

  for (const side of [-1, 1]) {
    const vase = new THREE.Group();

    vase.position.set(
      side * 1.72,
      1.92,
      0.02
    );

    offeringTable.add(vase);

    const body = new THREE.Mesh(
      altarVaseGeometry,
      altarVaseMaterial
    );

    // Xoay họa tiết sen về phía người xem
    body.rotation.y = -Math.PI / 4;

    body.castShadow = true;
    body.receiveShadow = true;

    vase.add(body);

    for (const [radius, y] of [
      [0.142, 0.035],
      [0.126, 0.811],
      [0.09, 0.575]
    ]) {
      const trim = new THREE.Mesh(
        new THREE.TorusGeometry(
          radius, 0.005, 8, 40
        ),
        antiqueGold
      );

      trim.rotation.x = Math.PI / 2;
      trim.position.y = y;

      vase.add(trim);
    }

    altarVases.push({
      vase,
      side
    });
  }
  // ===== MÂM TRÁI CÂY VÀ CHÂN NẾN CHÍNH ĐIỆN =====

  const offeringFlames = [];

  const altarCeramic = new THREE.MeshStandardMaterial({
    color: 0xd8e2ce,
    roughness: 0.27,
    metalness: 0.04
  });

  const altarBrass = new THREE.MeshStandardMaterial({
    color: 0xb48742,
    metalness: 0.76,
    roughness: 0.36
  });

  const altarWax = new THREE.MeshStandardMaterial({
    color: 0x982326,
    roughness: 0.72
  });

  const fruitLeafMaterial = new THREE.MeshStandardMaterial({
    color: 0x365c23,
    roughness: 0.78,
    side: THREE.DoubleSide
  });

  const fruitStemMaterial = new THREE.MeshStandardMaterial({
    color: 0x52341c,
    roughness: 0.9
  });

  function altarLathe(profile, material, parent) {
    const points = profile.map(
      ([r, y]) => new THREE.Vector2(r, y)
    );

    const mesh = new THREE.Mesh(
      new THREE.LatheGeometry(points, 48),
      material
    );

    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);

    return mesh;
  }

  function altarGoldRing(parent, radius, y, thickness = 0.006) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, thickness, 8, 48),
      altarBrass
    );

    ring.rotation.x = Math.PI / 2;
    ring.position.y = y;
    parent.add(ring);
  }

  // ===== TRÁI CÂY =====

  function createAltarFruit(parent, x, y, z, radius, color, type, angle) {
    const fruit = new THREE.Group();

    fruit.position.set(x, y, z);
    fruit.rotation.y = angle;
    parent.add(fruit);

    const material = new THREE.MeshStandardMaterial({
      color,
      roughness: type === 'orange' ? 0.74 : 0.49,
      metalness: 0
    });

    const geometry = new THREE.SphereGeometry(radius, 28, 20);
    const pos = geometry.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      let px = pos.getX(i);
      let py = pos.getY(i);
      let pz = pos.getZ(i);

      const h = py / radius;
      const a = Math.atan2(pz, px);

      if (type === 'apple') {
        const factor =
          1 + h * 0.09 + Math.cos(a * 5) * 0.035;

        px *= factor;
        pz *= factor;

        if (h > 0.65) {
          py -= radius * 0.22 *
            Math.pow((h - 0.65) / 0.35, 2);
        }
      }

      if (type === 'pear') {
        const factor = 1 - h * 0.31;
        px *= factor;
        pz *= factor;
        py *= 1.19;
      }

      if (type === 'orange') {
        py *= 0.92;
      }

      pos.setXYZ(i, px, py, pz);
    }

    pos.needsUpdate = true;
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();

    const body = new THREE.Mesh(geometry, material);
    body.castShadow = true;
    body.receiveShadow = true;
    fruit.add(body);

    const top = radius * (
      type === 'pear' ? 1.19 :
      type === 'apple' ? 0.8 : 0.92
    );

    const stem = cylinder(
      0.007, 0.009, 0.046,
      fruitStemMaterial,
      0, top + 0.012, 0,
      fruit, 8
    );

    stem.rotation.z = -0.22;

    const leaf = sphere(
      0.048,
      fruitLeafMaterial,
      0.039, top + 0.024, 0,
      1.1, 0.13, 0.43,
      fruit
    );

    leaf.rotation.z = 0.35;

    return fruit;
  }

  // ===== MODEL TRÁI CÂY POLY HAVEN =====

  const realFruitPlates = [];

  async function loadRealOfferingFruits() {
    const { GLTFLoader } = await import(
      'three/addons/loaders/GLTFLoader.js'
    );

    const loader = new GLTFLoader();

    const base = '/assets/offerings/';

    const [appleGLTF, pearGLTF, pomegranateGLTF] =
      await Promise.all([
        loader.loadAsync(
          base + 'food_apple_01/scene.gltf'
        ),

        loader.loadAsync(
          base + 'food_pears_asian_01/scene.gltf'
        ),

        loader.loadAsync(
          base + 'food_pomegranate_01/scene.gltf'
        )
      ]);

    if (disposed) {
      for (const gltf of [
        appleGLTF,
        pearGLTF,
        pomegranateGLTF
      ]) {
        disposeThreeSceneResources(gltf.scene);
      }

      return;
    }

    // Lấy từng quả riêng biệt
    function getFruitMeshes(scene) {
      const meshes = [];

      scene.updateMatrixWorld(true);

      scene.traverse((obj) => {
        if (!obj.isMesh) return;

        const mesh = obj.clone(false);

        obj.matrixWorld.decompose(
          mesh.position,
          mesh.quaternion,
          mesh.scale
        );

        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const materials = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material];

        for (const mat of materials) {
          if (!mat) continue;

          if (mat.map) {
            mat.map.anisotropy = Math.min(
              4,
              renderer.capabilities.getMaxAnisotropy()
            );
          }

          mat.metalness = 0;

          if (mat.isMeshStandardMaterial) {
            mat.envMapIntensity = 0.72;
          }

          mat.needsUpdate = true;
        }

        meshes.push(mesh);
      });

      return meshes;
    }

    const apples = getFruitMeshes(appleGLTF.scene);
    const pears = getFruitMeshes(pearGLTF.scene);
    const pomegranates = getFruitMeshes(
      pomegranateGLTF.scene
    );

    if (
      !apples.length ||
      !pears.length ||
      !pomegranates.length
    ) {
      throw new Error('Khong tim thay mesh trai cay');
    }

    console.log('[Temple3D] Trai cay da tai:', {
      apple: apples.length,
      pear: pears.length,
      pomegranate: pomegranates.length
    });

    // Căn kích thước, hướng và đáy từng quả
    function placeFruit(
      parent,
      source,
      x,
      z,
      diameter,
      rotationY,
      tiltX = 0,
      tiltZ = 0
    ) {
      const fruit = new THREE.Group();

      const mesh = source.clone(false);

      fruit.add(mesh);

      mesh.updateMatrixWorld(true);

      const originalBox = new THREE.Box3()
        .setFromObject(mesh, true);

      const originalCenter = originalBox.getCenter(
        new THREE.Vector3()
      );

      mesh.position.sub(originalCenter);

      fruit.rotation.set(
        tiltX,
        rotationY,
        tiltZ
      );

      fruit.updateMatrixWorld(true);

      const bounds = new THREE.Box3()
        .setFromObject(fruit, true);

      const size = bounds.getSize(
        new THREE.Vector3()
      );

      const width = Math.max(size.x, size.z);

      if (!Number.isFinite(width) || width <= 0) {
        throw new Error('Kich thuoc trai cay khong hop le');
      }

      const scale = diameter / width;

      fruit.scale.setScalar(scale);
      fruit.updateMatrixWorld(true);

      const finalBox = new THREE.Box3()
        .setFromObject(fruit, true);

      const center = finalBox.getCenter(
        new THREE.Vector3()
      );

      // Độ cao lòng đĩa sứ hiện tại
      const distance = Math.hypot(x, z);

      const plateSurface =
        0.135 + Math.min(distance / 0.22, 1) * 0.005;

      fruit.position.set(
        x - center.x,
        plateSurface - finalBox.min.y + 0.002,
        z - center.z
      );

      parent.add(fruit);

      return fruit;
    }

    // Dựng xong cả hai mâm mới thay quả cũ
    const preparedPlates = [];

    for (const item of realFruitPlates) {
      const group = new THREE.Group();

      if (item.side < 0) {

        // Mâm trái: hai táo và một lê
        placeFruit(
          group,
          apples[0],
          -0.163, 0.095,
          0.305, 0.42,
          0.06, -0.08
        );

        placeFruit(
          group,
          pears[2] || pears[0],
          0.163, 0.095,
          0.315, 0.65,
          0.02, -0.04
        );

        placeFruit(
          group,
          apples[0],
          0, -0.185,
          0.315, 3.25,
          0.08, 0.12
        );

      } else {

        // Mâm phải: lựu, lê và táo
        placeFruit(
          group,
          pomegranates[0],
          -0.165, 0.095,
          0.315, 0.75,
          0.04, -0.06
        );

        placeFruit(
          group,
          apples[0],
          0.163, 0.095,
          0.3, 2.65,
          -0.07, 0.08
        );

        placeFruit(
          group,
          pears[2] || pears[0],
          0, -0.185,
          0.305, 4.25,
          0.06, -0.12
        );
      }

      preparedPlates.push({
        item,
        group
      });
    }

    for (const { item, group } of preparedPlates) {
      item.fallback.visible = false;
      item.plate.add(group);
    }

    console.log(
      '[Temple3D] Da thay trai cay Poly Haven thanh cong'
    );
  }

  // ===== HAI MÂM SỨ VIỀN ĐỒNG =====

  for (const side of [-1, 1]) {
    const plate = new THREE.Group();

    plate.position.set(side * 1.01, 1.92, 0.08);
    offeringTable.add(plate);

    altarLathe([
      [0, 0],
      [0.145, 0],
      [0.155, 0.018],
      [0.14, 0.038],
      [0.1, 0.056],
      [0.11, 0.085],
      [0.22, 0.105],
      [0.32, 0.13],
      [0.39, 0.175],
      [0.405, 0.194],
      [0.397, 0.207],
      [0.38, 0.205],
      [0.32, 0.167],
      [0.22, 0.14],
      [0, 0.135]
    ], altarCeramic, plate);

    altarGoldRing(plate, 0.398, 0.202);
    altarGoldRing(plate, 0.15, 0.018);
    altarGoldRing(plate, 0.32, 0.133, 0.004);

    const fruits = side < 0
      ? [
          [-0.145, 0.276, 0.1, 0.132, 0xa92223, 'apple'],
          [0.135, 0.269, 0.1, 0.125, 0xe89425, 'orange'],
          [0, 0.28, -0.14, 0.14, 0x96a43e, 'apple'],
          [0.005, 0.495, 0.015, 0.13, 0xc43826, 'apple']
        ]
      : [
          [-0.14, 0.27, 0.1, 0.127, 0xe28a20, 'orange'],
          [0.14, 0.275, 0.1, 0.13, 0x9d2226, 'apple'],
          [0, 0.28, -0.14, 0.14, 0xe6ab32, 'orange'],
          [0, 0.512, 0, 0.122, 0xb4b84c, 'pear']
        ];

    // Giữ trái cây cũ làm dự phòng
    const fallbackFruits = new THREE.Group();

    plate.add(fallbackFruits);

    fruits.forEach((f, i) => {
      createAltarFruit(
        fallbackFruits,
        ...f,
        i * 1.83 + side * 0.7
      );
    });

    realFruitPlates.push({
      plate,
      side,
      fallback: fallbackFruits
    });
  }

  // Kích hoạt trái cây 3D thật
  loadRealOfferingFruits().catch((error) => {
    console.warn(
      '[Temple3D] Loi tai trai cay, giu model cu:',
      error
    );
  });

  // ===== ĐÔI CHÂN NẾN ĐỒNG =====

  // ===== NGỌN LỬA NẾN TỰ NHIÊN =====

  function createCandleTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 256;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 256, 512);

    function flameLayer(width, height, color, blur) {
      ctx.save();

      ctx.translate(128, 470);
      ctx.filter = `blur(${blur}px)`;

      ctx.beginPath();
      ctx.moveTo(0, 0);

      ctx.bezierCurveTo(
        -width, -height * 0.12,
        -width * 0.65, -height * 0.5,
        8, -height
      );

      ctx.bezierCurveTo(
        width * 0.5, -height * 0.5,
        width, -height * 0.14,
        0, 0
      );

      ctx.closePath();

      ctx.fillStyle = color;
      ctx.fill();

      ctx.restore();
    }

    flameLayer(105, 420, 'rgba(255,100,12,0.45)', 18);
    flameLayer(86, 408, 'rgba(255,148,25,0.9)', 6);
    flameLayer(65, 340, 'rgba(255,205,76,1)', 4);
    flameLayer(43, 255, 'rgba(255,241,172,1)', 3);
    flameLayer(25, 165, 'rgba(255,255,235,1)', 3);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  function createCandleGlowTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 256;
    canvas.height = 256;

    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(
      128, 128, 0,
      128, 128, 128
    );

    gradient.addColorStop(0, 'rgba(255,225,155,0.95)');
    gradient.addColorStop(0.12, 'rgba(255,180,64,0.65)');
    gradient.addColorStop(0.35, 'rgba(255,120,20,0.25)');
    gradient.addColorStop(0.65, 'rgba(255,80,10,0.07)');
    gradient.addColorStop(1, 'rgba(255,60,0,0)');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  const candleFireTexture = createCandleTexture();
  const candleGlowTexture = createCandleGlowTexture();

  const altarWickMaterial = new THREE.MeshStandardMaterial({
    color: 0x23180f,
    roughness: 1
  });

  for (const side of [-1, 1]) {
    const stand = new THREE.Group();

    stand.position.set(side * 2.36, 1.92, 0.04);
    offeringTable.add(stand);

    altarLathe([
      [0, 0],
      [0.182, 0],
      [0.195, 0.025],
      [0.185, 0.047],
      [0.15, 0.065],
      [0.126, 0.083],
      [0.09, 0.104],
      [0.062, 0.145],
      [0.05, 0.21],
      [0.065, 0.236],
      [0.085, 0.257],
      [0.082, 0.28],
      [0.055, 0.304],
      [0.049, 0.365],
      [0.09, 0.39],
      [0.15, 0.414],
      [0.167, 0.44],
      [0.163, 0.458],
      [0.135, 0.45],
      [0, 0.435]
    ], altarBrass, stand);

    altarGoldRing(stand, 0.187, 0.031);
    altarGoldRing(stand, 0.078, 0.269);
    altarGoldRing(stand, 0.163, 0.454);

    altarLathe([
        [0.000, 0.438],
        [0.074, 0.438],
        [0.077, 0.449],
        [0.075, 0.690],
        [0.073, 0.751],
        [0.071, 0.770],
        [0.063, 0.774],
        [0.051, 0.765],
        [0.030, 0.759],
        [0.000, 0.759]
    ], altarWax, stand);

    for (let i = 0; i < 5; i++) {
      const a = i * 1.31;
      const length = 0.03 + (i % 3) * 0.018;

      sphere(
        0.012,
        altarWax,
        Math.cos(a) * 0.072,
        0.766 - length / 2,
        Math.sin(a) * 0.072,
        1, length / 0.024, 1,
        stand
      );
    }

    cylinder(
      0.005, 0.006, 0.04,
      altarWickMaterial,
      0, 0.782, 0,
      stand, 8
    );

    // ===== LỬA NẾN VÀ QUẦNG SÁNG =====

    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: candleFireTexture,
        transparent: true,
        depthWrite: false,
        toneMapped: false
      })
    );

    flame.center.set(0.5, 0.085);
    flame.position.set(0, 0.795, 0);
    flame.scale.set(0.105, 0.22, 1);
    flame.renderOrder = 10;

    stand.add(flame);

    // Quầng sáng
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: candleGlowTexture,
        color: 0xffad56,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false
      })
    );

    glow.position.set(0, 0.87, 0);
    glow.scale.set(0.63, 0.75, 1);
    glow.renderOrder = 9;

    stand.add(glow);

    flame.userData.glow = glow;
    flame.userData.light = null;
    flame.userData.phase = side > 0 ? 2.7 : 0;

    offeringFlames.push(flame);
  }

  const offeringGlow = { intensity: 0 };

  // Layered lotus pedestal.
  cylinder(2.05, 1.8, 0.55, mats.wood, 0, 1.0, -8.25, world, 48);
  cylinder(1.82, 2.0, 0.28, mats.redBright, 0, 1.38, -8.25, world, 48);
  cylinder(1.62, 1.82, 0.2, mats.gold, 0, 1.62, -8.25, world, 48);

  // Fine brass beads and double mouldings finish the carved pedestal drum.
  const pedestalTrimGeometry = new THREE.TorusGeometry(1.94, 0.026, 8, 64);
  const pedestalTrim = new THREE.InstancedMesh(pedestalTrimGeometry, mats.goldBright, 2);
  const pedestalTrimTransform = new THREE.Object3D();
  [[0.78, 0.95], [1.2, 1.04]].forEach(([y, scale], index) => {
    pedestalTrimTransform.position.set(0, y, -8.25);
    pedestalTrimTransform.rotation.set(Math.PI / 2, 0, 0);
    pedestalTrimTransform.scale.setScalar(scale);
    pedestalTrimTransform.updateMatrix();
    pedestalTrim.setMatrixAt(index, pedestalTrimTransform.matrix);
  });
  pedestalTrim.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  pedestalTrim.castShadow = false;
  pedestalTrim.receiveShadow = true;
  world.add(pedestalTrim);

  const pedestalStudGeometry = new THREE.SphereGeometry(0.052, 8, 6);
  const pedestalStuds = new THREE.InstancedMesh(pedestalStudGeometry, mats.goldBright, 32);
  const pedestalStudTransform = new THREE.Object3D();
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI * 2 / 32;
    pedestalStudTransform.position.set(
      Math.cos(angle) * 1.93,
      1.38,
      -8.25 + Math.sin(angle) * 1.93
    );
    pedestalStudTransform.scale.set(1, 1, 0.72);
    pedestalStudTransform.rotation.y = -angle;
    pedestalStudTransform.updateMatrix();
    pedestalStuds.setMatrixAt(i, pedestalStudTransform.matrix);
  }
  pedestalStuds.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  pedestalStuds.castShadow = false;
  pedestalStuds.receiveShadow = true;
  world.add(pedestalStuds);

  // Seven front-facing lotus-seed plaques decorate the red pedestal band.
  // The shallow Z offsets follow the cylinder's curved face rather than floating flat.
  const pedestalPlaqueXs = [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35];
  const pedestalPlaqueGeometry = new THREE.BoxGeometry(0.19, 0.19, 0.035);
  const pedestalPlaques = new THREE.InstancedMesh(pedestalPlaqueGeometry, mats.goldBright, pedestalPlaqueXs.length);
  const pedestalGemGeometry = new THREE.SphereGeometry(0.052, 10, 8);
  const pedestalGems = new THREE.InstancedMesh(pedestalGemGeometry, mats.red, pedestalPlaqueXs.length);
  const pedestalPlaqueTransform = new THREE.Object3D();
  pedestalPlaqueXs.forEach((x, index) => {
    const faceZ = -8.25 + Math.sqrt(1.94 * 1.94 - x * x);
    pedestalPlaqueTransform.position.set(x, 1.38, faceZ + 0.018);
    pedestalPlaqueTransform.rotation.set(0, 0, Math.PI / 4);
    pedestalPlaqueTransform.scale.set(1, 1, 1);
    pedestalPlaqueTransform.updateMatrix();
    pedestalPlaques.setMatrixAt(index, pedestalPlaqueTransform.matrix);
    pedestalPlaqueTransform.position.z = faceZ + 0.047;
    pedestalPlaqueTransform.rotation.set(0, 0, 0);
    pedestalPlaqueTransform.scale.set(1, 1, 0.5);
    pedestalPlaqueTransform.updateMatrix();
    pedestalGems.setMatrixAt(index, pedestalPlaqueTransform.matrix);
  });
  pedestalPlaques.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  pedestalGems.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  pedestalPlaques.castShadow = pedestalGems.castShadow = false;
  pedestalPlaques.receiveShadow = pedestalGems.receiveShadow = true;
  world.add(pedestalPlaques, pedestalGems);

  const lotusThrone = new THREE.Group(); lotusThrone.position.set(0, 1.7, -8.25); world.add(lotusThrone);
  // Special gifts briefly reveal a soft gold aura around the lotus without adding lights.
  const lotusGiftAuraMaterial = new THREE.MeshBasicMaterial({
    color: 0xffc978, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const lotusGiftAura = new THREE.Mesh(new THREE.TorusGeometry(1.78, 0.035, 8, 96), lotusGiftAuraMaterial);
  lotusGiftAura.rotation.x = Math.PI / 2;
  lotusGiftAura.position.y = 0.24;
  lotusThrone.add(lotusGiftAura);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    const petal = sphere(0.55, i % 2 ? mats.redBright : mats.goldBright,
      Math.cos(a) * 1.4, 0.2 + Math.sin(a) * 0.08, Math.sin(a) * 1.4, 0.52, 0.24, 1, lotusThrone);
    petal.rotation.y = -a;
  }

  // Sculpted upright lotus leaves: one shared curved surface, instanced in two
  // nested rings to create a layered throne without dozens of individual draws.
  function createLotusPetalGeometry() {
    const lengthSegments = 12;
    const widthSegments = 8;
    const positions = [];
    const indices = [];
    for (let row = 0; row <= lengthSegments; row++) {
      const t = row / lengthSegments;
      const taper = Math.pow(Math.sin(Math.PI * t), 0.72);
      const halfWidth = 0.34 * taper * (0.84 + 0.16 * t);
      for (let column = 0; column <= widthSegments; column++) {
        const u = (column / widthSegments) * 2 - 1;
        const petalRidge = Math.max(0, 1 - u * u);
        positions.push(
          u * halfWidth,
          t,
          0.08 + 0.19 * Math.sin(Math.PI * t) + 0.07 * petalRidge * Math.sin(Math.PI * t)
        );
      }
    }
    for (let row = 0; row < lengthSegments; row++) {
      for (let column = 0; column < widthSegments; column++) {
        const a = row * (widthSegments + 1) + column;
        const b = a + widthSegments + 1;
        const c = a + 1;
        const d = b + 1;
        indices.push(a, c, b, c, d, b);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }
  const lotusPetalGeometry = createLotusPetalGeometry();
  // A fine raised midrib follows the sculpted crown of each petal.
  const lotusVeinCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.1, 0.17),
    new THREE.Vector3(0, 0.34, 0.275),
    new THREE.Vector3(0, 0.58, 0.31),
    new THREE.Vector3(0, 0.9, 0.17)
  ]);
  const lotusVeinGeometry = new THREE.TubeGeometry(lotusVeinCurve, 16, 0.009, 5, false);
  const lotusPetalRings = [];
  function createLotusPetalRing(count, radius, y, size, lean = 0.08) {
    const ring = new THREE.Group();
    lotusThrone.add(ring);
    lotusPetalRings.push(ring);
    const redCount = Math.ceil(count / 2);
    const goldCount = Math.floor(count / 2);
    const redPetals = new THREE.InstancedMesh(lotusPetalGeometry, mats.redBright, redCount);
    const goldPetals = new THREE.InstancedMesh(lotusPetalGeometry, mats.goldBright, goldCount);
    const petalVeins = new THREE.InstancedMesh(lotusVeinGeometry, mats.goldBright, count);
    const redSlots = [];
    const goldSlots = [];
    const transform = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2;
      transform.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      transform.rotation.set(Math.cos(angle) * lean, Math.PI / 2 - angle, Math.sin(angle) * lean);
      transform.scale.set(size, size, size);
      transform.updateMatrix();
      petalVeins.setMatrixAt(i, transform.matrix);
      if (i % 2 === 0) {
        redPetals.setMatrixAt(redSlots.length, transform.matrix);
        redSlots.push(i);
      } else {
        goldPetals.setMatrixAt(goldSlots.length, transform.matrix);
        goldSlots.push(i);
      }
    }
    for (const petals of [redPetals, goldPetals, petalVeins]) {
      petals.instanceMatrix.setUsage(THREE.StaticDrawUsage);
      petals.castShadow = false;
      petals.receiveShadow = false;
    }
    ring.add(redPetals, goldPetals, petalVeins);
    return ring;
  }
  createLotusPetalRing(16, 1.46, 0.02, 1.0, 0.1);
  createLotusPetalRing(12, 1.12, 0.1, 0.78, 0.06);

  // A fixed, low-cost point cloud carries warm sparks from the lotus toward
  // the Buddha halo during special gifts. Buffers are reused every frame.
  const lotusSparkCount = 32;
  const lotusSparkPositions = new Float32Array(lotusSparkCount * 3);
  const lotusSparkPhases = new Float32Array(lotusSparkCount);
  const lotusSparkSpeeds = new Float32Array(lotusSparkCount);
  const lotusSparkRadii = new Float32Array(lotusSparkCount);
  for (let i = 0; i < lotusSparkCount; i++) {
    lotusSparkPhases[i] = i / lotusSparkCount;
    lotusSparkSpeeds[i] = 0.16 + (i % 5) * 0.025;
    lotusSparkRadii[i] = 1.08 + (i % 4) * 0.11;
  }
  const lotusSparkGeometry = new THREE.BufferGeometry();
  lotusSparkGeometry.setAttribute('position', new THREE.BufferAttribute(lotusSparkPositions, 3));
  const lotusSparkMaterial = new THREE.PointsMaterial({
    color: 0xffd58a, size: 0.085, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true
  });
  const lotusSparks = new THREE.Points(lotusSparkGeometry, lotusSparkMaterial);
  lotusThrone.add(lotusSparks);

  // Seated stone Buddha statue: sculpted silhouette, robe folds, calm face and halo.
  const statue = new THREE.Group(); statue.position.set(0, 1.8, -8.25); statue.scale.set(1.16, 1, 1.04); world.add(statue);
  // Cross-legged lotus posture and layered robe silhouette.
  sphere(1.12, mats.statueStone, 0, 1.45, 0.12, 1.35, 0.42, 0.82, statue);
  sphere(0.78, mats.statueStone, 0, 2.18, -0.02, 0.9, 1.15, 0.72, statue);
  sphere(0.72, mats.statueLight, 0, 2.0, 0.12, 1.18, 0.42, 0.9, statue);
  // A pair of fine front-facing fillets follows the curved lower robe/base silhouette.
  // Their depth is sampled from the seated base ellipsoid so the transition reads as carved-in.
  const statueBaseBandPoints = [];
  const statueBaseHighlightPoints = [];
  for (let i = 0; i <= 20; i++) {
    const x = -1.12 + (i / 20) * 2.24;
    const surfaceZ = 0.12 + 0.82 * Math.sqrt(Math.max(0.08,
      1 - ((1.24 - 1.45) / 0.42) ** 2 - (x / 1.512) ** 2));
    statueBaseBandPoints.push(new THREE.Vector3(x, 1.24, surfaceZ + 0.012));
    statueBaseHighlightPoints.push(new THREE.Vector3(x, 1.29, surfaceZ + 0.018));
  }
  const statueBaseBand = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(statueBaseBandPoints), 48, 0.018, 6, false),
    mats.goldBright
  );
  const statueBaseHighlight = new THREE.Mesh(
    new THREE.TubeGeometry(new THREE.CatmullRomCurve3(statueBaseHighlightPoints), 48, 0.009, 6, false),
    mats.statueLight
  );
  for (const detail of [statueBaseBand, statueBaseHighlight]) {
    detail.castShadow = false;
    detail.receiveShadow = false;
  }
  statue.add(statueBaseBand, statueBaseHighlight);
  sphere(0.76, mats.statueStone, 0, 3.35, 0.02, 1.16, 1.2, 0.9, statue);
  // A continuous shoulder mantle gives the upper body a clear carved silhouette at portrait scale.
  sphere(0.8, mats.statueStone, 0, 3.72, -0.015, 1.18, 0.72, 0.8, statue);
  // A shallow curved neckline softens the join between neck, shoulders and chest.
  const necklineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.48, 3.98, 0.43),
    new THREE.Vector3(-0.28, 3.91, 0.53),
    new THREE.Vector3(0, 3.88, 0.56),
    new THREE.Vector3(0.28, 3.91, 0.53),
    new THREE.Vector3(0.48, 3.98, 0.43)
  ]);
  const neckline = new THREE.Mesh(
    new THREE.TubeGeometry(necklineCurve, 32, 0.018, 6, false),
    mats.statueShadow
  );
  neckline.castShadow = false;
  neckline.receiveShadow = false;
  statue.add(neckline);
  const collarRidgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.42, 4.015, 0.445),
    new THREE.Vector3(-0.22, 3.965, 0.545),
    new THREE.Vector3(0, 3.945, 0.575),
    new THREE.Vector3(0.22, 3.965, 0.545),
    new THREE.Vector3(0.42, 4.015, 0.445)
  ]);
  const collarRidge = new THREE.Mesh(
    new THREE.TubeGeometry(collarRidgeCurve, 32, 0.01, 6, false),
    mats.statueLight
  );
  collarRidge.castShadow = false;
  collarRidge.receiveShadow = false;
  statue.add(collarRidge);
  // Robe drapes over both shoulders and falls across the lap.
  const robeFold = (points, radius = 0.035) => {
    const curve = new THREE.CatmullRomCurve3(points.map(([x,y,z]) => new THREE.Vector3(x,y,z)));
    const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, radius, 8, false), mats.statueShadow);
    mesh.castShadow = true; statue.add(mesh); return mesh;
  };
  // Subtle neck tendons and shoulder drape creases bridge the head into the robe.
  for (const side of [-1, 1]) {
    const neckContour = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.22, 4.2, 0.235),
      new THREE.Vector3(side * 0.24, 4.08, 0.275),
      new THREE.Vector3(side * 0.2, 3.96, 0.305)
    ]);
    const neckContourMesh = new THREE.Mesh(
      new THREE.TubeGeometry(neckContour, 18, 0.009, 6, false), mats.statueLight
    );
    neckContourMesh.castShadow = false;
    neckContourMesh.receiveShadow = false;
    statue.add(neckContourMesh);
    const shoulderDrape = [
      [side * 0.39, 3.98, 0.46],
      [side * 0.55, 3.88, 0.51],
      [side * 0.68, 3.72, 0.51]
    ];
    robeFold(shoulderDrape, 0.014);
    const shoulderDrapeHighlight = new THREE.CatmullRomCurve3(shoulderDrape.map(([x, y, z]) =>
      new THREE.Vector3(x - side * 0.018, y + 0.018, z + 0.012)
    ));
    const shoulderDrapeHighlightMesh = new THREE.Mesh(
      new THREE.TubeGeometry(shoulderDrapeHighlight, 18, 0.007, 6, false), mats.statueLight
    );
    shoulderDrapeHighlightMesh.castShadow = false;
    shoulderDrapeHighlightMesh.receiveShadow = false;
    statue.add(shoulderDrapeHighlightMesh);
  }
  // One continuous shoulder-to-hand robe contour avoids stacked parallel seams.
  robeFold([[-0.58,4.02,0.18],[-0.44,3.55,0.57],[-0.18,3.02,0.72],[0.34,2.52,0.67],[0.72,2.25,0.4]],0.045);
  robeFold([[0.58,4.0,0.18],[0.7,3.55,0.48],[0.5,3.1,0.67],[0.15,2.65,0.72],[-0.42,2.34,0.55]],0.035);
  for (let k=0;k<5;k++) {
    const x=-0.42+k*0.21;
    const lapFoldPoints = [[x,2.55,0.72],[x*1.3,2.25,0.82],[x*1.7,1.95,0.78]];
    robeFold(lapFoldPoints,0.022);
    const lapFoldHighlight = new THREE.CatmullRomCurve3(lapFoldPoints.map(([px, py, pz]) =>
      new THREE.Vector3(px + 0.028, py + 0.012, pz + 0.018)
    ));
    const lapFoldGroove = new THREE.CatmullRomCurve3(lapFoldPoints.map(([px, py, pz]) =>
      new THREE.Vector3(px - 0.026, py - 0.012, pz + 0.008)
    ));
    const highlightMesh = new THREE.Mesh(
      new THREE.TubeGeometry(lapFoldHighlight, 24, 0.008, 6, false), mats.statueLight
    );
    const grooveMesh = new THREE.Mesh(
      new THREE.TubeGeometry(lapFoldGroove, 24, 0.007, 6, false), mats.statueShadow
    );
    highlightMesh.castShadow = grooveMesh.castShadow = false;
    highlightMesh.receiveShadow = grooveMesh.receiveShadow = false;
    statue.add(highlightMesh, grooveMesh);
  }
  // Small paired elbow creases connect the upper-arm drape to the resting forearms.
  for (const side of [-1, 1]) {
    const elbowCrease = [
      [side * 0.53, 3.22, 0.61],
      [side * 0.64, 3.17, 0.64],
      [side * 0.75, 3.2, 0.59]
    ];
    robeFold(elbowCrease, 0.012);
    const elbowRidgeCurve = new THREE.CatmullRomCurve3(elbowCrease.map(([x, y, z]) =>
      new THREE.Vector3(x, y + 0.026, z + 0.012)
    ));
    const elbowRidge = new THREE.Mesh(
      new THREE.TubeGeometry(elbowRidgeCurve, 16, 0.008, 6, false),
      mats.statueLight
    );
    elbowRidge.castShadow = false;
    elbowRidge.receiveShadow = false;
    statue.add(elbowRidge);
    // A short side-torso pleat and lower elbow fold create a quiet layered transition.
    const sideTorsoPleat = [
      [side * 0.48, 3.48, 0.71],
      [side * 0.57, 3.42, 0.72],
      [side * 0.66, 3.33, 0.67]
    ];
    robeFold(sideTorsoPleat, 0.01);
    const sideTorsoPleatRidge = new THREE.CatmullRomCurve3(sideTorsoPleat.map(([x, y, z]) =>
      new THREE.Vector3(x - side * 0.016, y + 0.014, z + 0.012)
    ));
    const sideTorsoPleatRidgeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(sideTorsoPleatRidge, 16, 0.006, 6, false), mats.statueLight
    );
    sideTorsoPleatRidgeMesh.castShadow = false;
    sideTorsoPleatRidgeMesh.receiveShadow = false;
    statue.add(sideTorsoPleatRidgeMesh);
    const elbowLowerFold = [
      [side * 0.56, 3.105, 0.635],
      [side * 0.66, 3.085, 0.645],
      [side * 0.75, 3.115, 0.585]
    ];
    robeFold(elbowLowerFold, 0.009);
    const elbowLowerFoldRidge = new THREE.CatmullRomCurve3(elbowLowerFold.map(([x, y, z]) =>
      new THREE.Vector3(x, y + 0.018, z + 0.01)
    ));
    const elbowLowerFoldMesh = new THREE.Mesh(
      new THREE.TubeGeometry(elbowLowerFoldRidge, 16, 0.0055, 6, false), mats.statueLight
    );
    elbowLowerFoldMesh.castShadow = false;
    elbowLowerFoldMesh.receiveShadow = false;
    statue.add(elbowLowerFoldMesh);
  }
  // Two restrained chest folds follow the robe diagonally toward the lap.
  robeFold([[-0.38,3.28,0.69],[-0.12,3.18,0.77],[0.16,3.04,0.75],[0.39,2.9,0.67]],0.018);
  robeFold([[-0.3,3.12,0.73],[-0.04,3.02,0.79],[0.22,2.88,0.73],[0.43,2.76,0.62]],0.014);
  // Fine upper-chest pleats carry the robe's drape from the neckline into the chest.
  for (const side of [-1, 1]) {
    const upperChestPleat = [
      [side * 0.14, 3.72, 0.69],
      [side * 0.2, 3.56, 0.77],
      [side * 0.28, 3.4, 0.78]
    ];
    robeFold(upperChestPleat, 0.011);
    const upperChestPleatRidge = new THREE.CatmullRomCurve3(upperChestPleat.map(([x, y, z]) =>
      new THREE.Vector3(x + side * 0.018, y + 0.012, z + 0.014)
    ));
    const upperChestPleatRidgeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(upperChestPleatRidge, 18, 0.006, 6, false), mats.statueLight
    );
    upperChestPleatRidgeMesh.castShadow = false;
    upperChestPleatRidgeMesh.receiveShadow = false;
    statue.add(upperChestPleatRidgeMesh);
  }
  // A single shoulder seam continues down the outer arm toward the resting hand.
  // Its offset ivory ridge is subtle and does not cast shadows.
  for (const side of [-1, 1]) {
    const shoulderSeam = [
      [side * 0.62, 4.02, 0.2],
      [side * 0.76, 3.82, 0.43],
      [side * 0.78, 3.55, 0.53],
      [side * 0.69, 3.12, 0.56],
      [side * 0.48, 2.88, 0.62],
      [side * 0.34, 2.78, 0.68]
    ];
    robeFold(shoulderSeam, 0.016);
    const shoulderRidge = new THREE.CatmullRomCurve3(shoulderSeam.map(([x, y, z]) =>
      new THREE.Vector3(x - side * 0.045, y + 0.018, z + 0.018)
    ));
    const ridgeMesh = new THREE.Mesh(
      new THREE.TubeGeometry(shoulderRidge, 32, 0.01, 6, false),
      mats.statueLight
    );
    ridgeMesh.castShadow = false;
    ridgeMesh.receiveShadow = false;
    statue.add(ridgeMesh);
  }
  // A raised hem and its shallow shadow groove make the lap robe read as layered stone.
  const robeHemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.82, 2.34, 0.45),
    new THREE.Vector3(-0.62, 2.16, 0.68),
    new THREE.Vector3(-0.28, 2.08, 0.82),
    new THREE.Vector3(0, 2.06, 0.85),
    new THREE.Vector3(0.28, 2.08, 0.82),
    new THREE.Vector3(0.62, 2.16, 0.68),
    new THREE.Vector3(0.82, 2.34, 0.45)
  ]);
  const robeHem = new THREE.Mesh(
    new THREE.TubeGeometry(robeHemCurve, 48, 0.032, 8, false),
    mats.statueLight
  );
  robeHem.castShadow = true;
  robeHem.receiveShadow = false;
  statue.add(robeHem);
  const robeHemGrooveCurve = new THREE.CatmullRomCurve3(
    robeHemCurve.getPoints(24).map((point) => new THREE.Vector3(point.x, point.y - 0.075, point.z - 0.018))
  );
  const robeHemGroove = new THREE.Mesh(
    new THREE.TubeGeometry(robeHemGrooveCurve, 48, 0.014, 6, false),
    mats.statueShadow
  );
  robeHemGroove.castShadow = false;
  robeHemGroove.receiveShadow = false;
  statue.add(robeHemGroove);
  // Neck, head, elongated ears and ushnisha.
  cylinder(0.28,0.32,0.42,mats.statueStone,0,4.05,0,statue,24);
  sphere(0.66,mats.statueStone,0,4.62,0.02,0.98,1.1,0.82,statue);
  // Soft cheek and chin masses turn the face from a narrow mask into a fuller, calm sculpture.
  sphere(0.25, mats.statueStone, -0.285, 4.49, 0.49, 0.9, 0.72, 0.72, statue);
  sphere(0.25, mats.statueStone, 0.285, 4.49, 0.49, 0.9, 0.72, 0.72, statue);
  sphere(0.22, mats.statueStone, 0, 4.32, 0.49, 0.82, 0.58, 0.72, statue);
  sphere(0.36,mats.statueShadow,0,5.42,0.02,0.82,0.72,0.78,statue);
  sphere(0.13,mats.statueStone,-0.62,4.55,0.02,0.55,1.2,0.62,statue);
  sphere(0.13,mats.statueStone,0.62,4.55,0.02,0.55,1.2,0.62,statue);
  // Curled hair cap: preserve the sculpted layout in one static draw batch.
  const hairCurlRows = [9, 7, 5, 3];
  const hairCurlCount = hairCurlRows.reduce((total, count) => total + count, 0);
  const hairCurlGeometry = new THREE.SphereGeometry(0.075, 24, 16);
  const hairCurls = new THREE.InstancedMesh(hairCurlGeometry, mats.statueShadow, hairCurlCount);
  const hairCurlTransform = new THREE.Object3D();
  let hairCurlIndex = 0;
  hairCurlRows.forEach((count, row) => {
    for (let k = 0; k < count; k++) {
      const x = (k - (count - 1) / 2) * 0.13;
      hairCurlTransform.position.set(x, 5.18 + row * 0.12, 0.43);
      hairCurlTransform.scale.set(1, 1, 0.85);
      hairCurlTransform.updateMatrix();
      hairCurls.setMatrixAt(hairCurlIndex++, hairCurlTransform.matrix);
    }
  });
  hairCurls.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  hairCurls.castShadow = true;
  hairCurls.receiveShadow = false;
  statue.add(hairCurls);
  // Continue the curled cap down both temples with a compact shared-mesh batch.
  const templeCurlCount = 8;
  const templeCurls = new THREE.InstancedMesh(hairCurlGeometry, mats.statueShadow, templeCurlCount);
  const templeCurlTransform = new THREE.Object3D();
  let templeCurlIndex = 0;
  for (const side of [-1, 1]) {
    for (let row = 0; row < 4; row++) {
      templeCurlTransform.position.set(side * (0.53 - row * 0.018), 5.13 - row * 0.105, 0.36 + row * 0.035);
      templeCurlTransform.scale.set(0.78, 0.82, 0.72);
      templeCurlTransform.updateMatrix();
      templeCurls.setMatrixAt(templeCurlIndex++, templeCurlTransform.matrix);
    }
  }
  templeCurls.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  templeCurls.castShadow = true;
  templeCurls.receiveShadow = false;
  statue.add(templeCurls);
  sphere(0.1,mats.statueStone,0,5.78,0.02,1,1.1,1,statue);
  // A pair of tight curl courses follows the ushnisha ellipsoid instead of floating as a flat crown row.
  const ushnishaCurlPolarAngles = [0.56, 0.98];
  const ushnishaCurlCounts = [8, 12];
  const ushnishaCurlCount = ushnishaCurlCounts.reduce((total, count) => total + count, 0);
  const ushnishaCurlGeometry = new THREE.SphereGeometry(0.045, 16, 12);
  const ushnishaCurls = new THREE.InstancedMesh(
    ushnishaCurlGeometry, mats.statueShadow, ushnishaCurlCount
  );
  const ushnishaCurlTransform = new THREE.Object3D();
  let ushnishaCurlIndex = 0;
  ushnishaCurlPolarAngles.forEach((polarAngle, ringIndex) => {
    const count = ushnishaCurlCounts[ringIndex];
    for (let curl = 0; curl < count; curl++) {
      const angle = (curl / count) * Math.PI * 2 + ringIndex * 0.13;
      const sinPolar = Math.sin(polarAngle);
      ushnishaCurlTransform.position.set(
        0.2952 * sinPolar * Math.cos(angle),
        5.42 + 0.2592 * Math.cos(polarAngle),
        0.02 + 0.2808 * sinPolar * Math.sin(angle)
      );
      ushnishaCurlTransform.scale.setScalar(0.72);
      ushnishaCurlTransform.updateMatrix();
      ushnishaCurls.setMatrixAt(ushnishaCurlIndex++, ushnishaCurlTransform.matrix);
    }
  });
  ushnishaCurls.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  ushnishaCurls.instanceMatrix.needsUpdate = true;
  ushnishaCurls.name = 'BuddhaUshnishaCurls';
  ushnishaCurls.castShadow = true;
  ushnishaCurls.receiveShadow = false;
  statue.add(ushnishaCurls);
  // The nose is modeled as a continuous stone volume first; fine lines only describe its transitions.
  sphere(0.085, mats.statueStone, 0, 4.515, 0.69, 0.62, 1.45, 0.68, statue);
  sphere(0.075, mats.statueStone, 0, 4.425, 0.725, 0.92, 0.78, 0.72, statue);
  for (const side of [-1, 1]) {
    sphere(0.052, mats.statueStone, side * 0.092, 4.435, 0.69, 0.92, 0.72, 0.68, statue);
  }
  // Calm eyes, brows, nose and lips, carved shallow into the stone.
  const statueLine=(points,radius,material=mats.statueShadow)=>{
    const curve=new THREE.CatmullRomCurve3(points.map(([x,y,z])=>new THREE.Vector3(x,y,z)));
    const mesh=new THREE.Mesh(new THREE.TubeGeometry(curve,18,radius,8,false),material);
    mesh.castShadow=true;statue.add(mesh);return mesh;
  };
  // Shallow inner-ear grooves make the elongated stone ears read as sculpted forms.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.64, 4.68, 0.105],
      [side * 0.67, 4.58, 0.145],
      [side * 0.65, 4.45, 0.13],
      [side * 0.62, 4.42, 0.105]
    ], 0.012);
    statueLine([
      [side * 0.64, 4.58, 0.15],
      [side * 0.61, 4.53, 0.16],
      [side * 0.62, 4.49, 0.145]
    ], 0.009, mats.statueLight);
  }
  // Fine temple arcs connect the curled cap to the head silhouette.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.56, 5.02, 0.49],
      [side * 0.52, 4.91, 0.55],
      [side * 0.49, 4.79, 0.57]
    ], 0.014, mats.statueLight);
  }
  for(const side of [-1,1]){
    statueLine([[side*0.43,4.75,0.59],[side*0.3,4.78,0.68],[side*0.16,4.75,0.7]],0.022);
    statueLine([[side*0.42,4.94,0.58],[side*0.28,4.99,0.65],[side*0.14,4.96,0.68]],0.025,mats.statueLight);
  }
  // Fine upper-lid folds and outer eye corners define the closed, meditative gaze.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.43, 4.79, 0.59],
      [side * 0.31, 4.81, 0.665],
      [side * 0.18, 4.79, 0.695]
    ], 0.01, mats.statueShadow);
    statueLine([
      [side * 0.45, 4.755, 0.585],
      [side * 0.39, 4.735, 0.625]
    ], 0.008, mats.statueLight);
    statueLine([
      [side * 0.49, 4.77, 0.555],
      [side * 0.53, 4.745, 0.52]
    ], 0.008, mats.statueShadow);
  }
  // Lower eyelids and cheek transitions soften the serene carved expression.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.43, 4.72, 0.59],
      [side * 0.3, 4.69, 0.665],
      [side * 0.17, 4.72, 0.69]
    ], 0.012, mats.statueLight);
    statueLine([
      [side * 0.49, 4.58, 0.52],
      [side * 0.38, 4.48, 0.62],
      [side * 0.2, 4.43, 0.68]
    ], 0.014, mats.statueShadow);
  }
  // Soft cheekbone highlights and jaw transitions give the face a gently sculpted profile.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.5, 4.625, 0.53],
      [side * 0.37, 4.565, 0.635],
      [side * 0.22, 4.535, 0.685]
    ], 0.012, mats.statueLight);
    statueLine([
      [side * 0.48, 4.36, 0.54],
      [side * 0.34, 4.245, 0.625],
      [side * 0.16, 4.205, 0.685]
    ], 0.01, mats.statueShadow);
    statueLine([
      [side * 0.31, 4.205, 0.64],
      [side * 0.2, 4.17, 0.68],
      [side * 0.08, 4.16, 0.7]
    ], 0.008, mats.statueLight);
  }
  // A restrained lower-lip crease adds definition without a pronounced smile.
  statueLine([[-0.105,4.27,0.685],[0,4.255,0.715],[0.105,4.27,0.685]],0.009,mats.statueLight);
  // Refine the nose wings and philtrum with restrained, shallow stone carving.
  for (const side of [-1, 1]) {
    statueLine([
      [side * 0.045, 4.455, 0.716],
      [side * 0.105, 4.425, 0.704],
      [side * 0.145, 4.438, 0.68]
    ], 0.012, mats.statueShadow);
    statueLine([
      [side * 0.055, 4.405, 0.718],
      [side * 0.085, 4.395, 0.714]
    ], 0.008, mats.statueShadow);
    statueLine([
      [side * 0.025, 4.385, 0.721],
      [side * 0.04, 4.355, 0.72],
      [side * 0.075, 4.337, 0.705]
    ], 0.009, mats.statueLight);
  }
  statueLine([[-0.13,4.315,0.686],[0,4.325,0.718],[0.13,4.315,0.686]],0.011,mats.statueLight);
  statueLine([[0,4.78,0.69],[0.02,4.55,0.76],[-0.06,4.48,0.72]],0.035,mats.statueLight);
  statueLine([[-0.16,4.34,0.66],[0,4.30,0.72],[0.16,4.34,0.66]],0.024,mats.statueShadow);
  // The Buddha's urna is a restrained stone relief, not a metallic jewel.
  // A shallow shadow cradle and tiny ivory rise keep the forehead mark legible at portrait scale.
  statueLine([
    [-0.026, 5.025, 0.535],
    [-0.018, 5.042, 0.545],
    [0, 5.047, 0.55],
    [0.018, 5.042, 0.545],
    [0.026, 5.025, 0.535]
  ], 0.0055, mats.statueShadow);
  statueLine([
    [-0.015, 5.047, 0.548],
    [0, 5.052, 0.553],
    [0.015, 5.047, 0.548]
  ], 0.004, mats.statueLight);
  sphere(0.019, mats.statueLight, 0, 5.03, 0.557, 0.82, 1.12, 0.48, statue);

  // Hands rest together in a meditation mudra above the crossed legs.
  // Build the palms and digits as rounded stone volumes; avoid thin tube strokes that
  // read as spokes at portrait scale. Fingers extend toward the viewer in parallel.
  for (const side of [-1, 1]) {
    sphere(0.19, mats.statueStone, side * 0.19, 2.705, 0.755, 1.12, 0.48, 0.62, statue);
    for (let finger = 0; finger < 4; finger++) {
      const x = side * (0.085 + finger * 0.052);
      const length = 0.19 - finger * 0.012;
      const z = 0.83 + (finger % 2) * 0.012;
      sphere(0.052, mats.statueLight, x, 2.665, z + length * 0.48,
        0.58, 0.52, length / 0.052, statue);
      // Small knuckle reliefs sit flush with the finger volumes.
      sphere(0.018, mats.statueStone, x, 2.69, z + 0.035, 0.82, 0.55, 0.72, statue);
    }
  }
  // The thumbs curve inward and meet softly above the joined palms.
  for (const side of [-1, 1]) {
    sphere(0.065, mats.statueLight, side * 0.115, 2.775, 0.865, 1.0, 0.72, 1.35, statue);
    sphere(0.058, mats.statueLight, side * 0.055, 2.805, 0.91, 1.0, 0.72, 1.25, statue);
  }
  sphere(0.018, mats.statueShadow, 0, 2.84, 0.925, 0.8, 0.6, 0.7, statue);
  // Fine wrist transitions and palm creases finish the joined meditation hands.
  for (const side of [-1, 1]) {
    const wristCrease = [
      [side * 0.31, 2.69, 0.82],
      [side * 0.38, 2.705, 0.817],
      [side * 0.445, 2.72, 0.79]
    ];
    statueLine(wristCrease, 0.008, mats.statueShadow);
    statueLine(wristCrease.map(([x, y, z]) => [x - side * 0.008, y + 0.014, z + 0.004]), 0.0055, mats.statueLight);
    const palmCrease = [
      [side * 0.105, 2.655, 0.795],
      [side * 0.2, 2.665, 0.806],
      [side * 0.295, 2.69, 0.795]
    ];
    statueLine(palmCrease, 0.007, mats.statueShadow);
    statueLine(palmCrease.map(([x, y, z]) => [x + side * 0.006, y + 0.012, z + 0.005]), 0.005, mats.statueLight);
  }
  // Broad carved stone aureole behind the Buddha.
  const halo = new THREE.Group(); halo.position.set(0,5.25,-8.8); world.add(halo);
  const haloStone = new THREE.MeshStandardMaterial({color:0xa59a83,roughness:0.9,metalness:0.02,side:THREE.DoubleSide});
  const haloDisc = new THREE.Mesh(new THREE.CircleGeometry(2.05,64),haloStone); halo.add(haloDisc);
  const haloRim = new THREE.Mesh(new THREE.TorusGeometry(2.05,0.12,12,96),mats.statueLight); halo.add(haloRim);
  const haloInner = new THREE.Mesh(new THREE.TorusGeometry(1.82,0.035,8,96),mats.goldBright); haloInner.position.z=0.03; halo.add(haloInner);
  // Fine outer filigree gives the aureole a finished ceremonial edge without
  // adding dozens of independent draw calls.
  const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(2.3,0.035,8,96),mats.gold);
  haloOuter.position.z = -0.025;
  halo.add(haloOuter);
  const haloBeads = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.045,8,6), mats.goldBright, 32
  );
  const haloBeadTransform = new THREE.Object3D();
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI * 2 / 32;
    haloBeadTransform.position.set(Math.cos(angle) * 2.3, Math.sin(angle) * 2.3, 0.025);
    haloBeadTransform.updateMatrix();
    haloBeads.setMatrixAt(i, haloBeadTransform.matrix);
  }
  haloBeads.instanceMatrix.setUsage(THREE.StaticDrawUsage);
  halo.add(haloBeads);
  const haloGiftAuraMaterial = new THREE.MeshBasicMaterial({
    color: 0xffd58a, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending, side: THREE.DoubleSide
  });
  const haloGiftAura = new THREE.Mesh(new THREE.TorusGeometry(2.48, 0.055, 8, 112), haloGiftAuraMaterial);
  haloGiftAura.position.z = 0.08;
  halo.add(haloGiftAura);
  const haloGlow = { intensity: 0 };
  for(let n=0;n<24;n++){
    const a=n*Math.PI/12;
    const ray=new THREE.Mesh(new THREE.ConeGeometry(0.09,0.42,8),mats.statueLight);
    ray.position.set(Math.cos(a)*2.2,Math.sin(a)*2.2,0);
    ray.rotation.z=a-Math.PI/2;halo.add(ray);
  }
  // Repeating carved flame leaves turn the plain disc into a traditional aureole.
  for(let n=0;n<12;n++){
    const a=n*Math.PI/6;
    const flameShape=new THREE.Shape();
    flameShape.moveTo(-0.13,-0.12);
    flameShape.quadraticCurveTo(-0.22,0.12,0,0.42);
    flameShape.quadraticCurveTo(0.22,0.12,0.13,-0.12);
    flameShape.quadraticCurveTo(0,-0.02,-0.13,-0.12);
    const flameMesh=new THREE.Mesh(new THREE.ShapeGeometry(flameShape),haloStone);
    flameMesh.position.set(Math.cos(a)*1.72,Math.sin(a)*1.72,0.055);
    flameMesh.rotation.z=a-Math.PI/2;
    halo.add(flameMesh);
    const vein=new THREE.Mesh(new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0,-0.08,0.07),
        new THREE.Vector3(0.015,0.08,0.07),
        new THREE.Vector3(0,0.28,0.07)
      ]),10,0.012,6,false
    ),mats.statueLight);
    vein.position.copy(flameMesh.position);
    vein.rotation.z=flameMesh.rotation.z;
    halo.add(vein);
  }

  // Ẩn ngay tượng giả? Không: giữ tượng procedural hiện sẵn trong lúc tải GLB để không bao giờ để trống bệ thờ.
  // loadClevelandBuddha() sẽ ẩn tượng procedural ngay khi tượng GLB hoàn tất.
  lotusThrone.visible = true;
  halo.visible = true;
  for (const child of statue.children) {
    child.visible = true;
  }

  // ===== KIẾN TRÚC CỘT GỖ TRUYỀN THỐNG =====

  function createTempleWoodTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 256;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');

    const w = canvas.width;
    const h = canvas.height;

    const image = ctx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const index = (y * w + x) * 4;

        const u = x / w * Math.PI * 2;
        const v = y / h;

        const distortion =
          Math.sin(v * 7 + Math.sin(u * 3)) * 0.09 +
          Math.sin(v * 16 + u * 2) * 0.028;

        const grain =
          Math.sin((u + distortion) * 34) * 5 +
          Math.sin((u + distortion) * 76) * 3 +
          Math.sin((u + distortion) * 138) * 2;

        const broad =
          Math.sin(u * 7 + v * 2) * 5 +
          Math.sin(u * 3 + v * 4) * 4;

        const noise = (Math.random() - 0.5) * 5;

        const tone = grain + broad + noise;

        image.data[index] = 105 + tone;
        image.data[index + 1] = 46 + tone * 0.55;
        image.data[index + 2] = 27 + tone * 0.35;
        image.data[index + 3] = 255;
      }
    }

    ctx.putImageData(image, 0, 0);

    // Các thớ gỗ dài
    for (let i = 0; i < 110; i++) {
      const x = Math.random() * w;

      ctx.beginPath();
      ctx.moveTo(x, 0);

      ctx.bezierCurveTo(
        x + Math.random() * 18 - 9,
        h * 0.30,
        x + Math.random() * 22 - 11,
        h * 0.65,
        x,
        h
      );

      ctx.strokeStyle =
        i % 3 === 0
          ? 'rgba(220,145,83,0.075)'
          : 'rgba(45,13,7,0.12)';

      ctx.lineWidth = Math.random() * 1.2 + 0.3;
      ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  // ===== CHẤT LIỆU GỖ =====

  const templeWoodTexture = createTempleWoodTexture();

  const templeColumnWood = new THREE.MeshStandardMaterial({
    map: templeWoodTexture,
    roughness: 0.76,
    metalness: 0.015
  });

  // ===== CHẤT LIỆU ĐÁ =====

  function createTempleStoneTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#756e61';
    ctx.fillRect(0, 0, 512, 512);

    const image = ctx.getImageData(
      0, 0, 512, 512
    );

    for (let i = 0; i < image.data.length; i += 4) {
      const noise = (Math.random() - 0.5) * 26;

      image.data[i] += noise;
      image.data[i + 1] += noise;
      image.data[i + 2] += noise;
    }

    ctx.putImageData(image, 0, 0);

    // Các mảng màu đá
    for (let i = 0; i < 180; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const r = Math.random() * 42 + 5;

      const gradient = ctx.createRadialGradient(
        x, y, 0, x, y, r
      );

      gradient.addColorStop(
        0,
        'rgba(42,36,29,0.09)'
      );

      gradient.addColorStop(
        1,
        'rgba(42,36,29,0)'
      );

      ctx.fillStyle = gradient;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 1);

    return texture;
  }

  const templeStoneTexture = createTempleStoneTexture();

  // ===== REALISTIC TEMPLE WOOD PBR =====

  const templeWoodLoader = new THREE.TextureLoader();

  function loadTempleWoodMap(file, isColor = false) {
    const texture = templeWoodLoader.load(
      `/assets/textures/temple-wood/${file}`
    );

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.repeat.set(1, 2);

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    if (isColor) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }

    return texture;
  }

  const templeWoodDiffuse = loadTempleWoodMap(
    'wood_diff.jpg',
    true
  );

  const templeWoodNormal = loadTempleWoodMap(
    'wood_normal.jpg'
  );

  const templeWoodRoughness = loadTempleWoodMap(
    'wood_rough.jpg'
  );

  const lacqueredShaft = new THREE.MeshStandardMaterial({
    color: 0x762a1c,

    map: templeWoodDiffuse,

    normalMap: templeWoodNormal,
    normalScale: new THREE.Vector2(0.20, 0.20),

    roughnessMap: templeWoodRoughness,
    roughness: 0.85,

    metalness: 0.0,

    envMapIntensity: 0.65
  });

  lacqueredShaft.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      `
      vec3 originalWoodColor = diffuseColor.rgb;

      #include <map_fragment>

      diffuseColor.rgb = mix(
        originalWoodColor,
        diffuseColor.rgb,
        0.40
      );
      `
    );

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `
      #include <roughnessmap_fragment>

      roughnessFactor = clamp(
        roughnessFactor,
        0.42,
        0.70
      );
      `
    );
  };

  lacqueredShaft.customProgramCacheKey =
    () => 'temple-lacquered-wood-v1';

  const lacqueredCapital = templeColumnWood.clone();

  lacqueredCapital.color.setHex(0xd8b7aa);
  lacqueredCapital.roughness = 0.62;
  lacqueredCapital.metalness = 0.0;

  const templeColumnStone = new THREE.MeshStandardMaterial({
    map: templeStoneTexture,
    roughness: 0.96,
    metalness: 0
  });

  const pillarFootStone = templeColumnStone.clone();

  pillarFootStone.roughness = 0.92;
  pillarFootStone.metalness = 0.0;
  pillarFootStone.envMapIntensity = 0.35;

  const templeColumnBronze = new THREE.MeshStandardMaterial({
    color: 0xa27a42,
    roughness: 0.49,
    metalness: 0.68
  });

  // ===== HÌNH DÁNG CHÂN ĐÁ =====

  const stoneBaseProfile = [
    [0.00, 0.00],
    [0.69, 0.00],
    [0.69, 0.08],
    [0.66, 0.11],
    [0.62, 0.13],
    [0.62, 0.17],
    [0.56, 0.21],
    [0.54, 0.27],
    [0.55, 0.32],
    [0.60, 0.36],
    [0.63, 0.40],
    [0.63, 0.44],
    [0.59, 0.48],
    [0.52, 0.50],
    [0.00, 0.50]
  ];

  const stoneBaseGeometry = new THREE.LatheGeometry(
    stoneBaseProfile.map(
      ([r, y]) => new THREE.Vector2(r, y)
    ),
    48
  );

  // ===== THÂN CỘT =====

  const timberColumnGeometry =
    new THREE.CylinderGeometry(
      0.425,
      0.50,
      7.60,
      48
    );

  // ===== ĐẦU CỘT =====

  const columnCapitalProfile = [
    [0.42, 0.00],
    [0.46, 0.04],
    [0.47, 0.10],
    [0.54, 0.16],
    [0.59, 0.23],
    [0.64, 0.28],
    [0.64, 0.34],
    [0.69, 0.38],
    [0.69, 0.43]
  ];

  const capitalGeometry = new THREE.LatheGeometry(
    columnCapitalProfile.map(
      ([r, y]) => new THREE.Vector2(r, y)
    ),
    48
  );

  // Vị trí 10 cột như bản gốc
  const templePillarPositions = [];

  for (const x of [-7.2, 7.2]) {
    for (const z of [-10, -4, 2, 8, 13]) {
      templePillarPositions.push({ x, z });
    }
  }

  // Dùng chung hình học để giảm draw call
  function addPillarInstances(
    geometry,
    material,
    height,
    rotate = false
  ) {
    const mesh = new THREE.InstancedMesh(
      geometry,
      material,
      templePillarPositions.length
    );

    const dummy = new THREE.Object3D();

    templePillarPositions.forEach(({ x, z }, i) => {
      dummy.position.set(x, height, z);

      dummy.rotation.set(
        0,
        rotate ? i * 1.37 : 0,
        0
      );

      dummy.updateMatrix();

      mesh.setMatrixAt(i, dummy.matrix);
    });

    mesh.instanceMatrix.setUsage(
      THREE.StaticDrawUsage
    );
    mesh.instanceMatrix.needsUpdate = true;

    mesh.castShadow = true;
    mesh.receiveShadow = true;

    world.add(mesh);

    return mesh;
  }

  // Chân đá
  addPillarInstances(
    stoneBaseGeometry,
    pillarFootStone,
    0.015
  );

  // Thân gỗ
  addPillarInstances(
    timberColumnGeometry,
    lacqueredShaft,
    4.30,
    true
  );

  // Đầu cột gỗ
  addPillarInstances(
    capitalGeometry,
    lacqueredCapital,
    7.70
  );

  // ===== ĐAI ĐỒNG TRANG TRÍ =====

  function createBronzeBand(radius, height, y) {
    const geometry = new THREE.CylinderGeometry(
      radius,
      radius,
      height,
      48
    );

    return addPillarInstances(
      geometry,
      templeColumnBronze,
      y
    );
  }

  createBronzeBand(0.514, 0.075, 0.55);
  createBronzeBand(0.505, 0.018, 0.66);
  createBronzeBand(0.440, 0.023, 7.52);
  createBronzeBand(0.450, 0.075, 7.65);
  createBronzeBand(0.652, 0.028, 8.015);

  // Keep the central sightline to the Buddha open. Full-width crossbeams and
  // the low ceiling slab previously projected as opaque black bands over the altar.
  for (const z of [-10, -4, 2, 8, 13]) {
    box(1.6,0.28,0.42,mats.wood, -7.2,8.15,z);
    box(1.6,0.28,0.42,mats.wood, 7.2,8.15,z);
  }
  // Open-air sanctuary: keep the upper sightline clear while the side pillars frame the altar.

  // Raised side galleries add a second architectural plane beyond the columns.
  // Keep them low and peripheral so the Buddha remains the dominant focal point.
  const galleryGrout = new THREE.MeshStandardMaterial({
    color: 0x575048,
    roughness: 1
  });

  for (const side of [-1, 1]) {
    const x = side * 9.15;
    box(2.35, 0.18, 25.5, mats.wood, x, -0.055, 2.2);
    box(2.2, 0.025, 25.2, galleryGrout, x, 0.0475, 2.2);
    box(0.055, 0.035, 25.0, mats.goldBright, side * 10.25, 0.1, 2.2);
  }

  // Lan can gỗ hai bên hồ.
  {
    const railWood = new THREE.MeshStandardMaterial({
      color: 0xbb8061,
      map: templeWoodDiffuse,
      normalMap: templeWoodNormal,
      normalScale: new THREE.Vector2(0.16, 0.16),
      roughnessMap: templeWoodRoughness,
      roughness: 0.82,
      metalness: 0
    });

    const railBronze = new THREE.MeshStandardMaterial({
      color: 0x967044,
      metalness: 0.62,
      roughness: 0.48
    });

    const firstZ = -10.2;
    const lastZ = 14.6;
    const bays = 8;
    const spacing = (lastZ - firstZ) / bays;
    const postWidth = 0.20;
    const beamLength = spacing - postWidth;

    for (const side of [-1, 1]) {
      const x = side * 10.18;
      const railBatchStart = world.children.length;

      for (let i = 0; i <= bays; i++) {
        const z = firstZ + i * spacing;

        // Đế đặt lên lối đá, thân trụ ăn vào đế.
        box(0.26, 0.10, 0.26, railWood, x, 0.13, z);
        box(postWidth, 0.78, postWidth, railWood, x, 0.55, z);

        // Vai gỗ và chụp đồng thấp ở đầu trụ.
        box(0.25, 0.055, 0.25, railWood, x, 0.96, z);
        cylinder(0.068, 0.10, 0.045, railBronze, x, 1.01, z, world, 16);
      }

      for (let i = 0; i < bays; i++) {
        const z = firstZ + (i + 0.5) * spacing;

        // Dựng dọc theo trục Y rồi xoay nằm ngang để vân chạy cùng chiều thanh.
        const handrail = box(0.16, beamLength, 0.11, railWood, x, 0.82, z);
        handrail.rotation.x = Math.PI / 2;

        const lowerRail = box(0.075, beamLength, 0.09, railWood, x, 0.45, z);
        lowerRail.rotation.x = Math.PI / 2;
      }
      if (decorStats.enabled) {
        decorStats.rails += batchDetails(THREE, world.children.slice(railBatchStart));
      }
    }
  }

  // ===== SÂN CHÙA MỞ RỘNG =====

  const templeCourtyard = new THREE.Group();

  world.add(templeCourtyard);

  // ===== REALISTIC PBR COURTYARD =====

  const courtyardTextureLoader =
    new THREE.TextureLoader();

  function loadCourtyardTexture(
    filename,
    isColor = false
  ) {
    const texture = courtyardTextureLoader.load(
      `/assets/textures/courtyard/${filename}`,
      undefined,
      undefined,
      error => console.error(
        'Loi texture san chua:',
        filename,
        error
      )
    );

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.repeat.set(0.48, 0.32);

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    texture.colorSpace = isColor
      ? THREE.SRGBColorSpace
      : THREE.NoColorSpace;

    return texture;
  }

  const courtyardDiffuse =
    loadCourtyardTexture(
      'stone_diff.jpg',
      true
    );

  const courtyardNormal =
    loadCourtyardTexture(
      'stone_normal.jpg'
    );

  const courtyardRoughness =
    loadCourtyardTexture(
      'stone_rough.jpg'
    );

  const courtyardMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: courtyardDiffuse,
      normalMap: courtyardNormal,
      normalScale: new THREE.Vector2(
        0.48,
        0.48
      ),
      roughnessMap: courtyardRoughness,
      roughness: 0.95,
      metalness: 0,
      envMapIntensity: 0.65
    });

  // ===== UNIQUE STONE TILE UV =====

  courtyardMaterial.onBeforeCompile = shader => {
    shader.vertexShader =
      shader.vertexShader.replace(
        '#include <uv_vertex>',
        `
        #include <uv_vertex>

        #ifdef USE_INSTANCING

          vec2 tilePosition =
            instanceMatrix[3].xz;

          float randomU = fract(
            sin(dot(
              tilePosition,
              vec2(12.9898, 78.233)
            )) * 43758.5453
          );

          float randomV = fract(
            sin(dot(
              tilePosition,
              vec2(39.3468, 11.135)
            )) * 24634.6345
          );

          vec2 tileOffset =
            vec2(randomU, randomV);

          #ifdef USE_MAP
            vMapUv += tileOffset;
          #endif

          #ifdef USE_NORMALMAP
            vNormalMapUv += tileOffset;
          #endif

          #ifdef USE_ROUGHNESSMAP
            vRoughnessMapUv += tileOffset;
          #endif

        #endif
        `
      );
  };

  courtyardMaterial.customProgramCacheKey =
    () => 'temple-courtyard-pbr-v1';

  // ===== PREMIUM TEMPLE INTERIOR STONE =====

  slabMaterial.map = courtyardDiffuse;

  slabMaterial.normalMap = courtyardNormal;

  slabMaterial.normalScale.set(
    0.24,
    0.24
  );

  slabMaterial.roughnessMap =
    courtyardRoughness;

  slabMaterial.roughness = 0.86;

  slabMaterial.metalness = 0;

  slabMaterial.bumpMap = null;

  slabMaterial.envMapIntensity = 0.72;

  slabMaterial.color.setHex(0xffffff);

  // Giữ vân đá nhẹ hơn sân ngoài
  slabMaterial.onBeforeCompile = shader => {
    courtyardMaterial.onBeforeCompile(shader);

    shader.fragmentShader =
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
        vec3 originalStoneColor = diffuseColor.rgb;

        #include <map_fragment>

        diffuseColor.rgb = mix(
          originalStoneColor,
          diffuseColor.rgb,
          0.58
        );
        `
      );
  };

  slabMaterial.customProgramCacheKey =
    () => 'temple-interior-stone-v1';

  slabMaterial.needsUpdate = true;

  // Hai lối đi sát hồ, mỗi bên lát hai dải đá so le.
  {
    const rows = 21;
    const length = 25.2;
    const rowLength = length / rows;
    const startZ = 2.2 - length / 2;
    const joint = 0.014;

    const material = new THREE.MeshStandardMaterial({
      color: 0xf3efe6,
      map: courtyardDiffuse,
      normalMap: courtyardNormal,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughnessMap: courtyardRoughness,
      roughness: 0.94,
      metalness: 0
    });

    // Dải so le có hai nửa viên ở hai đầu.
    const tiles = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      material,
      2 * (rows + rows + 1)
    );

    const tile = new THREE.Object3D();
    const tint = new THREE.Color();
    let index = 0;

    for (const side of [-1, 1]) {
      for (let strip = 0; strip < 2; strip++) {
        const x = side * 9.15 + (strip - 0.5) * 1.1;
        const offset = strip * rowLength / 2;

        for (let row = 0; row < rows + strip; row++) {
          const from = Math.max(0, row * rowLength - offset);
          const to = Math.min(length, (row + 1) * rowLength - offset);
          tile.position.set(x, 0.071, startZ + (from + to) / 2);
          tile.scale.set(1.1 - joint, 0.023, to - from - joint);
          tile.rotation.y = (row + strip) % 2 * Math.PI;
          tile.updateMatrix();

          tiles.setMatrixAt(index, tile.matrix);
          const shade = 0.90 + ((row * 7 + strip * 3 + side + 1) % 9) * 0.012;
          tiles.setColorAt(index, tint.setRGB(shade, shade, shade));
          index++;
        }
      }
    }

    tiles.instanceMatrix.needsUpdate = true;
    if (tiles.instanceColor) tiles.instanceColor.needsUpdate = true;
    tiles.receiveShadow = true;
    world.add(tiles);
  }

  // ===== REALISTIC PILLAR STONE BASE =====

  pillarFootStone.normalMap = courtyardNormal;

  pillarFootStone.normalScale.set(
    0.22,
    0.22
  );

  pillarFootStone.roughnessMap =
    courtyardRoughness;

  pillarFootStone.needsUpdate = true;

  const courtyardGrout =
    new THREE.MeshStandardMaterial({
      color: 0x39362f,
      roughness: 1,
      metalness: 0
    });

  // Lớp nền dưới gạch
  box(
    24,
    0.15,
    23,
    courtyardGrout,
    0,
    -0.15,
    29.8,
    templeCourtyard
  );

  // Gạch lát sân: hàng lẻ lệch nửa viên, hai mép vẫn thẳng.
  const courtRows = 23;
  const courtColumns = 16;
  const tilePitch = 1.5;
  const jointWidth = 0.022;
  const tileWidth = tilePitch - jointWidth;
  const courtLeft = -(courtColumns * tilePitch) / 2;

  // Mỗi hàng lẻ có hai viên nửa và 15 viên nguyên.
  const tileCount = courtRows * courtColumns + Math.floor(courtRows / 2);
  const courtTiles = new THREE.InstancedMesh(
    new THREE.BoxGeometry(tileWidth, 0.09, 0.978),
    courtyardMaterial,
    tileCount
  );

  const courtDummy = new THREE.Object3D();
  const courtColors = [
    0xfff8eb, 0xf7f1e5, 0xeee9df,
    0xfaf4e9, 0xe9e4d9, 0xf4eee2,
    0xfff9ef, 0xede8de, 0xf8f3e8
  ];

  let courtIndex = 0;

  for (let row = 0; row < courtRows; row++) {
    const staggered = row % 2 === 1;
    const pieces = staggered ? courtColumns + 1 : courtColumns;
    let left = courtLeft;

    for (let col = 0; col < pieces; col++) {
      const halfTile = staggered && (col === 0 || col === pieces - 1);
      const span = halfTile ? tilePitch / 2 : tilePitch;

      courtDummy.position.set(left + span / 2, -0.045, 18.8 + row);
      courtDummy.scale.set((span - jointWidth) / tileWidth, 1, 1);
      courtDummy.updateMatrix();
      courtTiles.setMatrixAt(courtIndex, courtDummy.matrix);

      const colorIndex = (row * 11 + col * 7 + row * col) % courtColors.length;
      courtTiles.setColorAt(courtIndex, new THREE.Color(courtColors[colorIndex]));

      left += span;
      courtIndex++;
    }
  }

  courtTiles.instanceMatrix.needsUpdate = true;
  if (courtTiles.instanceColor) {
    courtTiles.instanceColor.needsUpdate = true;
  }

  courtTiles.receiveShadow = true;

  templeCourtyard.add(courtTiles);

  // ===== NATURAL CANOPY SHADOW =====

  reportBootProgress(52, 'Đang mở sân gạch cổ & hồ sen rừng trúc…');
  await yieldToBrowser();

  function createCanopyShadowTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 512;
    canvas.height = 512;

    const ctx = canvas.getContext('2d');
    ctx.scale(0.5, 0.5);

    let seed = 87213;

    function random() {
      seed = (
        Math.imul(seed, 1664525) + 1013904223
      ) >>> 0;

      return seed / 4294967296;
    }

    ctx.clearRect(0, 0, 1024, 1024);

    for (let i = 0; i < 28; i++) {
      const side = random() > 0.5 ? 1 : -1;

      const cx =
        512 + side * (230 + random() * 300);

      const cy = random() * 1024;

      const radius = 65 + random() * 135;

      const gradient = ctx.createRadialGradient(
        cx, cy, 0,
        cx, cy, radius
      );

      gradient.addColorStop(
        0,
        'rgba(20,30,18,0.42)'
      );

      gradient.addColorStop(
        0.55,
        'rgba(20,30,18,0.20)'
      );

      gradient.addColorStop(
        1,
        'rgba(20,30,18,0)'
      );

      ctx.fillStyle = gradient;

      ctx.fillRect(
        cx - radius,
        cy - radius,
        radius * 2,
        radius * 2
      );

      // Bóng từng cụm lá mềm tự nhiên không cần ctx.filter blur nặng CPU
      for (let j = 0; j < 48; j++) {
        const angle = random() * Math.PI * 2;

        const distance =
          Math.sqrt(random()) * radius;

        const x =
          cx + Math.cos(angle) * distance;

        const y =
          cy + Math.sin(angle) * distance;

        ctx.save();

        ctx.translate(x, y);

        ctx.rotate(
          angle + (random() - 0.5) * 1.6
        );

        ctx.fillStyle =
          `rgba(18,28,16,${0.09 + random() * 0.22})`;

        ctx.beginPath();

        ctx.ellipse(
          0,
          0,
          7 + random() * 15,
          2.5 + random() * 5,
          0,
          0,
          Math.PI * 2
        );

        ctx.fill();

        ctx.restore();
      }
    }

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  const canopyShadowTexture =
    createCanopyShadowTexture();

  const canopyShadowMaterial =
    new THREE.MeshBasicMaterial({
      map: canopyShadowTexture,

      transparent: true,

      opacity: 0.28,

      depthWrite: false,

      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,

      toneMapped: false
    });

  const canopyShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(23.4, 22.4),
    canopyShadowMaterial
  );

  canopyShadow.rotation.x = -Math.PI / 2;

  canopyShadow.position.set(
    0,
    0.008,
    29.8
  );

  canopyShadow.renderOrder = 1;

  canopyShadow.raycast = () => {};

  templeCourtyard.add(canopyShadow);

  // ===== MORNING FOREST SUN RAYS =====

  function createForestRayTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 256;
    canvas.height = 1024;

    const ctx = canvas.getContext('2d');

    const horizontal = ctx.createLinearGradient(
      0, 0, 256, 0
    );

    horizontal.addColorStop(0, 'rgba(255,255,255,0)');
    horizontal.addColorStop(0.20, 'rgba(255,255,255,0.15)');
    horizontal.addColorStop(0.42, 'rgba(255,255,255,0.75)');
    horizontal.addColorStop(0.50, 'rgba(255,255,255,1)');
    horizontal.addColorStop(0.62, 'rgba(255,255,255,0.65)');
    horizontal.addColorStop(0.85, 'rgba(255,255,255,0.12)');
    horizontal.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.fillStyle = horizontal;
    ctx.fillRect(0, 0, 256, 1024);

    ctx.globalCompositeOperation = 'destination-in';

    const vertical = ctx.createLinearGradient(
      0, 0, 0, 1024
    );

    vertical.addColorStop(0, 'rgba(255,255,255,0)');
    vertical.addColorStop(0.18, 'rgba(255,255,255,0.8)');
    vertical.addColorStop(0.40, 'rgba(255,255,255,1)');
    vertical.addColorStop(0.75, 'rgba(255,255,255,0.45)');
    vertical.addColorStop(1, 'rgba(255,255,255,0)');

    ctx.fillStyle = vertical;
    ctx.fillRect(0, 0, 256, 1024);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    return texture;
  }

  const forestRayTexture = createForestRayTexture();

  const forestRays = [];

  const forestRayGroup = new THREE.Group();

  world.add(forestRayGroup);

  function addForestRay(
    x, y, z,
    width, height,
    opacity, phase
  ) {
    const geometry = new THREE.PlaneGeometry(
      width,
      height
    );

    const material = new THREE.MeshBasicMaterial({
      map: forestRayTexture,

      color: 0xffe6af,

      transparent: true,

      opacity,

      blending: THREE.AdditiveBlending,

      depthWrite: false,
      depthTest: true,

      side: THREE.DoubleSide,

      fog: false,

      toneMapped: false
    });

    const ray = new THREE.Mesh(
      geometry,
      material
    );

    ray.position.set(x, y, z);

    ray.rotation.z = 0.52;

    ray.renderOrder = 2;

    ray.raycast = () => {};

    ray.castShadow = false;
    ray.receiveShadow = false;

    forestRayGroup.add(ray);

    forestRays.push({
      mesh: ray,
      opacity,
      phase
    });
  }

  // Rừng tre bên trái
  addForestRay(-18, 7.8, 9, 3.2, 17, 0.075, 0);
  addForestRay(-15.8, 7.2, 10, 1.1, 15, 0.055, 1.5);
  addForestRay(-20, 8.5, -3, 4.2, 19, 0.060, 2.7);

  // Rừng tre bên phải
  addForestRay(17, 7.5, 5, 2.6, 16, 0.045, 3.6);
  addForestRay(19, 8.5, -5, 3.8, 18, 0.040, 4.3);

  // Khu vực sân phía trước
  if (!useLightForest) {
    addForestRay(-14, 8, 24, 3.5, 18, 0.060, 5.2);
    addForestRay(-11.8, 7.5, 25, 1.2, 16, 0.045, 6.1);
  }

  // Ngưỡng nối chính điện với sân
  {
    const width = 6.2;
    const slabCount = 3;
    const joint = 0.018;
    const slabWidth = (width - (slabCount - 1) * joint) / slabCount;

    // Thảm kết thúc ở z = 16.5, hàng gạch sân đầu tiên bắt đầu ở z ≈ 18.31.
    const startZ = 16.5;
    const endZ = 18.31;
    const depth = endZ - startZ;
    const centerZ = (startZ + endZ) / 2;

    const thresholdStone = new THREE.MeshStandardMaterial({
      color: 0xd5cabb,
      map: courtyardDiffuse,
      normalMap: courtyardNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: courtyardRoughness,
      roughness: 0.92,
      metalness: 0
    });

    box(width, 0.05, depth, courtyardGrout, 0, -0.022, centerZ, templeCourtyard);

    for (let i = 0; i < slabCount; i++) {
      const x = -width / 2 + slabWidth / 2 + i * (slabWidth + joint);
      const slab = box(
        slabWidth, 0.05, depth,
        thresholdStone,
        x, 0.014, centerZ,
        templeCourtyard
      );

      // Đảo hướng vân ở phiến giữa để ba mặt đá bớt lặp.
      if (i === 1) slab.rotation.y = Math.PI;
    }
  }

  // Viền đá hai bên sân
  for (const side of [-1, 1]) {
    box(
      0.28,
      0.25,
      23,
      mats.stone,
      side * 11.9,
      0.05,
      29.8,
      templeCourtyard
    );
  }

  // ===== HỒ NƯỚC NGOẠI CẢNH =====

  const templePond = new THREE.Group();

  world.add(templePond);

  const pondTime = {
    value: 0
  };

  // ===== MẶT HỒ TĨNH LẶNG =====

  // ===== KOI WATER WAKE DATA =====

  const koiWakeData = Array.from(
    { length: 12 },
    () => new THREE.Vector4(0, 0, 0, 0)
  );

  const pondMaterial = new THREE.ShaderMaterial({
    uniforms: {
      uTime: pondTime,

      uKoiWake: {
        value: koiWakeData
      },

      uEnvironment: pondEnvironment,

      uEnvironmentReady: pondEnvironmentReady,

      uDeepColor: {
        value: new THREE.Color(0x193c35)
      },

      uSurfaceColor: {
        value: new THREE.Color(0x395c4d)
      }
    },

    vertexShader: `
      varying vec3 vWorldPosition;

      void main() {
        vec4 worldPosition =
          modelMatrix * vec4(position, 1.0);

        vWorldPosition = worldPosition.xyz;

        gl_Position =
          projectionMatrix *
          viewMatrix *
          worldPosition;
      }
    `,

    fragmentShader: `
      uniform float uTime;
      uniform sampler2D uEnvironment;
      uniform vec4 uKoiWake[12];
      uniform float uEnvironmentReady;

      uniform vec3 uDeepColor;
      uniform vec3 uSurfaceColor;

      varying vec3 vWorldPosition;

      // ===== NATURAL POND RIPPLES =====

      vec2 pondRipple(
        vec2 p,
        vec2 center,
        float time,
        float delay,
        float duration
      ) {
        vec2 delta = p - center;

        float dist = length(delta);
        float age = mod(time + delay, duration);
        float radius = age * 0.68;
        float offset = dist - radius;

        float envelope =
          exp(-offset * offset * 4.5);

        float fadeIn =
          smoothstep(0.0, 0.35, age);

        float fadeOut =
          1.0 - smoothstep(1.2, 3.8, age);

        float ripple =
          sin(offset * 19.0) *
          envelope *
          fadeIn *
          fadeOut;

        return delta /
          max(dist, 0.001) * ripple;
      }

      // ===== NATURAL KOI WAKE =====

      vec2 calculateKoiWake(
        vec2 p,
        vec4 fish,
        float time
      ) {
        vec2 direction = fish.zw;

        if (dot(direction, direction) < 0.001) {
          return vec2(0.0);
        }

        direction = normalize(direction);

        vec2 delta = p - fish.xy;

        if (dot(delta, delta) > 6.25) {
          return vec2(0.0);
        }

        vec2 sideways = vec2(
          -direction.y,
          direction.x
        );

        float behind = -dot(delta, direction);
        float lateral = dot(delta, sideways);

        float start =
          smoothstep(0.05, 0.38, behind);

        float endFade =
          1.0 - smoothstep(0.45, 2.3, behind);

        float width =
          0.08 + max(behind, 0.0) * 0.32;

        float distanceToWake =
          abs(lateral) - width;

        float envelope = exp(
          -distanceToWake *
          distanceToWake * 48.0
        );

        float wave = sin(
          distanceToWake * 23.0 -
          time * 2.8
        );

        float strength =
          wave * envelope * start * endFade;

        return (
          sideways * sign(lateral) +
          direction * 0.32
        ) * strength;
      }

      vec2 environmentUV(vec3 direction) {
        return vec2(
          atan(direction.z, direction.x)
          * 0.15915494 + 0.5,

          asin(clamp(direction.y, -1.0, 1.0))
          * 0.31830989 + 0.5
        );
      }

      void main() {
        vec2 p = vWorldPosition.xz;

        float t = uTime * 0.35;

        float waveA =
          sin(p.x * 1.5 + p.y * 0.7 + t);

        float waveB =
          sin(p.y * 2.2 - p.x * 0.45 + t * 1.3);

        float waveC =
          sin(p.x * 4.1 + p.y * 3.2 - t);

        // Xác định hồ bên trái hoặc bên phải
        float pondSide = p.x < 0.0 ? -1.0 : 1.0;

        float timeOffset =
          pondSide > 0.0 ? 2.7 : 0.0;

        float rippleTime = uTime + timeOffset;

        vec2 ripples = vec2(0.0);

        ripples += pondRipple(
          p,
          vec2(pondSide * 13.2, -10.0),
          rippleTime,
          0.0,
          7.5
        );

        ripples += pondRipple(
          p,
          vec2(pondSide * 15.5, -4.5),
          rippleTime,
          3.2,
          9.2
        );

        ripples += pondRipple(
          p,
          vec2(pondSide * 12.8, 1.5),
          rippleTime,
          1.6,
          6.8
        );

        ripples += pondRipple(
          p,
          vec2(pondSide * 14.7, 7.5),
          rippleTime,
          4.3,
          8.4
        );

        ripples += pondRipple(
          p,
          vec2(pondSide * 13.5, 14.0),
          rippleTime,
          2.1,
          7.9
        );

        // Gợn nước nhỏ do gió
        float fineWave =
          sin(p.x * 7.3 + p.y * 5.2 + t * 2.1)
          * 0.0018;

        // ===== KOI SWIMMING RIPPLES =====

        vec2 koiWake = vec2(0.0);

        for (int i = 0; i < 12; i++) {
          koiWake += calculateKoiWake(
            p,
            uKoiWake[i],
            uTime
          );
        }

        ripples += koiWake * 0.65;

        vec3 normal = normalize(vec3(
          waveA * 0.009 +
          waveC * 0.003 +
          ripples.x * 0.028 +
          fineWave,

          1.0,

          waveB * 0.010 +
          waveC * 0.003 +
          ripples.y * 0.028 +
          fineWave
        ));

        vec3 viewDir = normalize(
          cameraPosition - vWorldPosition
        );

        vec3 reflectionDir = reflect(
          -viewDir,
          normal
        );

        vec3 reflection = texture2D(
          uEnvironment,
          environmentUV(reflectionDir)
        ).rgb;

        float fresnel = pow(
          1.0 - clamp(
            dot(normal, viewDir),
            0.0,
            1.0
          ),
          3.0
        );

        // Mỗi hồ rộng 8, dài 38; tâm ở x = ±14.25, z = 1.
        // p.x và p.y là tọa độ x và z trên mặt nước.
        float sideDistance = 4.0 - abs(abs(p.x) - 14.25);
        float endDistance = 19.0 - abs(p.y - 1.0);
        float bankDistance = max(0.0, min(sideDistance, endDistance));

        // Biên chuyển nhẹ theo bờ để màu nước không thành một dải đều.
        float bankVariation =
          0.16 * sin(p.y * 0.81 + p.x * 0.47) +
          0.09 * sin(p.x * 1.73 - p.y * 0.36);

        float deepBlend = smoothstep(
          0.15,
          2.35,
          bankDistance + bankVariation
        );

        float waterVariation =
          0.04 * sin(p.x * 0.55 + p.y * 0.30) +
          0.025 * cos(p.y * 0.65);

        vec3 water = mix(
          uSurfaceColor,
          uDeepColor,
          clamp(0.16 + 0.68 * deepBlend + waterVariation, 0.0, 1.0)
        );

        float reflectionWeight =
          (0.08 + 0.38 * fresnel) * uEnvironmentReady;

        vec3 color = mix(
          water,
          reflection * 0.34,
          reflectionWeight
        );

        color += vec3(0.003, 0.005, 0.004)
          * (waveA + waveB);

        // ===== SOFT WATER HIGHLIGHTS =====

        vec3 sunDirection = normalize(
          vec3(-22.0, 12.0, 9.0)
        );

        vec3 halfDirection = normalize(
          sunDirection + viewDir
        );

        float sunlight = pow(
          max(dot(normal, halfDirection), 0.0),
          80.0
        );

        color += vec3(
          1.0, 0.84, 0.58
        ) * sunlight * 0.18;

        // Ánh sáng nhẹ trên gợn sóng
        float rippleHighlight =
          max(
            dot(ripples, vec2(-0.8, 0.6)),
            0.0
          );

        color += vec3(
          0.018,
          0.027,
          0.025
        ) * rippleHighlight;

        // Độ trong của mặt nước
        float baseOpacity = mix(0.30, 0.48, deepBlend);
        float waterOpacity = mix(baseOpacity, 0.80, fresnel);

        gl_FragColor = vec4(color, waterOpacity);

        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,

    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    depthTest: true
  });

  const pondGeometry = new THREE.PlaneGeometry(
    8,
    38,
    48,
    128
  );

  for (const side of [-1, 1]) {
    const water = new THREE.Mesh(
      pondGeometry,
      pondMaterial
    );

    water.rotation.x = -Math.PI / 2;

    water.position.set(
      side * 14.25,
      -0.24,
      1
    );

    water.frustumCulled = false;

    templePond.add(water);
  }

  // ===== NATURAL POND BOTTOM =====

  const koiBottomMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x21483a,
      roughness: 0.98,
      metalness: 0
    });

  for (const side of [-1, 1]) {
    const bottom = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 38),
      koiBottomMaterial
    );

    bottom.rotation.x = -Math.PI / 2;

    bottom.position.set(
      side * 14.25,
      -0.79,
      1
    );

    bottom.receiveShadow = true;

    templePond.add(bottom);
  }

  // ===== ĐÁ VEN HỒ =====

  let pondSeed = 45691;

  function pondRandom() {
    pondSeed = (
      Math.imul(pondSeed, 1664525)
      + 1013904223
    ) >>> 0;

    return pondSeed / 4294967296;
  }

  const pondRockMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0
    });

  function makePondRockGeometry() {
    const geometry = new THREE.SphereGeometry(
      1, 24, 16
    );

    const positions = geometry.attributes.position;

    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i);
      const y = positions.getY(i);
      const z = positions.getZ(i);

      const deformation =
        1 +
        Math.sin(x * 4 + z * 3) * 0.12 +
        Math.cos(y * 5 - x * 2) * 0.09 +
        Math.sin(z * 7 + y * 2) * 0.055;

      positions.setXYZ(
        i,
        x * deformation,
        y * deformation,
        z * deformation
      );
    }

    geometry.computeVertexNormals();

    return geometry;
  }

  const pondRockGeometry = makePondRockGeometry();

  const pondRocks = new THREE.InstancedMesh(
    pondRockGeometry,
    pondRockMaterial,
    100
  );

  const rockDummy = new THREE.Object3D();

  let rockIndex = 0;

  for (const side of [-1, 1]) {
    for (let i = 0; i < 50; i++) {
      const size = 0.25 + pondRandom() * 0.57;

      const x = side * (
        17.65 + pondRandom() * 0.85
      );

      const z = -17 + i * 0.74;

      rockDummy.position.set(
        x,
        -0.28 + pondRandom() * 0.18,
        z
      );

      rockDummy.scale.set(
        size * 1.12,
        size * (0.45 + pondRandom() * 0.35),
        size
      );

      rockDummy.rotation.set(
        pondRandom() * 0.35,
        pondRandom() * Math.PI * 2,
        pondRandom() * 0.28
      );

      rockDummy.updateMatrix();

      pondRocks.setMatrixAt(
        rockIndex,
        rockDummy.matrix
      );

      const rockColor = new THREE.Color().setHSL(
        0.18 + pondRandom() * 0.07,
        0.085 + pondRandom() * 0.09,
        0.045 + pondRandom() * 0.065
      );

      pondRocks.setColorAt(
        rockIndex,
        rockColor
      );

      rockIndex++;
    }
  }

  pondRocks.instanceMatrix.needsUpdate = true;
  if (pondRocks.instanceColor) {
    pondRocks.instanceColor.needsUpdate = true;
  }

  pondRocks.receiveShadow = true;

  templePond.add(pondRocks);

  // ===== BỜ ĐẤT DƯỚI RỪNG TRÚC =====

  const gardenBanks = [];

  // ===== VẬT LIỆU NỀN RỪNG PBR =====

  const gardenImages = new THREE.ImageLoader();
  const compactGarden =
    performanceMode === 'saver' ||
    renderProfile.tier === 'low' ||
    window.innerWidth < 900 ||
    renderer.capabilities.maxTextureSize < 4096 ||
    (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4);

  function loadGardenTexture(file, isColor = false) {
    const texture = new THREE.Texture();
    const original = '/textures/garden/' + file;
    const ready = (image) => {
      texture.image = image;
      texture.needsUpdate = true;
    };
    if (compactGarden) {
      gardenImages.load(original.replace('.jpg', '-512.jpg'), ready, undefined,
        () => gardenImages.load(original, ready));
    } else {
      gardenImages.load(original, ready);
    }

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.repeat.set(5, 18);

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    if (isColor) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }

    return texture;
  }

  const forestColor = loadGardenTexture(
    'forest-color.jpg',
    true
  );

  const forestNormal = loadGardenTexture(
    'forest-normal.jpg'
  );

  const forestRoughness = loadGardenTexture(
    'forest-roughness.jpg'
  );

  const gardenEarthMaterial =
    new THREE.MeshStandardMaterial({
      map: forestColor,

      normalMap: forestNormal,

      roughnessMap: forestRoughness,

      normalScale: new THREE.Vector2(0.75, 0.75),

      color: 0x707965,

      roughness: 0.95,

      metalness: 0
    });

  for (const side of [-1, 1]) {
    const bankGeometry =
      new THREE.PlaneGeometry(
        14, 52, 48, 96
      );

    bankGeometry.rotateX(-Math.PI / 2);

    const pos = bankGeometry.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      const distanceFromWater =
        (x * side + 7) / 14;

      // ===== NATURAL FOREST TERRAIN =====

      const hillFactor = THREE.MathUtils.smoothstep(
        distanceFromWater,
        0.32,
        1
      );

      const largeHill =
        Math.sin(z * 0.18 + side * 1.7) * 0.48
        + Math.cos(z * 0.31 + x * 0.23) * 0.28;

      const mediumHill =
        Math.sin(x * 0.62 + z * 0.48) * 0.17
        + Math.cos(z * 0.83) * 0.09;

      const elevation =
        -0.27
        + distanceFromWater * 0.65

        + hillFactor * (
          1.15
          + largeHill
          + mediumHill
        )

        + Math.sin(z * 0.52) * 0.065
        + Math.sin(x * 1.25 + z * 0.7) * 0.045
        + Math.cos(z * 1.7) * 0.028;

      pos.setY(i, elevation);
    }

    bankGeometry.computeVertexNormals();

    const bank = new THREE.Mesh(
      bankGeometry,
      gardenEarthMaterial
    );

    bank.position.set(
      side * 24.9,
      0,
      1
    );

    bank.receiveShadow = true;

    templePond.add(bank);
    gardenBanks.push(bank);
  }

  // Bờ chắn hai đầu hồ
  for (const side of [-1, 1]) {
    for (const z of [-18.6, 20.6]) {
      const atCourtyard = z > 0;

      box(
        atCourtyard ? 6.3 : 8.8,
        0.42,
        1.3,
        gardenEarthMaterial,
        side * (atCourtyard ? 15.15 : 14.25),
        -0.36,
        z
      );
    }
  }

  // ===== NGOẠI CẢNH MODEL PBR =====

  const gardenView = new URLSearchParams(location.search).get('gardenCull') === '0'
    ? null : gardenFilter(THREE);
  const realisticGarden = new THREE.Group();

  templePond.add(realisticGarden);

  let natureSeed = 92751;

  function natureRandom() {
    natureSeed = (
      Math.imul(natureSeed, 1664525)
      + 1013904223
    ) >>> 0;

    return natureSeed / 4294967296;
  }

  // Xác định vị trí mặt đất bằng công thức toán học O(1) thay cho Raycaster (tránh 20 triệu phép cắt tam giác trên CPU)
  function getGardenGroundY(x, z) {
    const side = x >= 0 ? 1 : -1;
    const lx = x - side * 24.9;
    const lz = z - 1;
    if (Math.abs(lx) > 7.2 || Math.abs(lz) > 26.2) return -0.2;

    const distanceFromWater = (lx * side + 7) / 14;
    const hillFactor = THREE.MathUtils.smoothstep(distanceFromWater, 0.32, 1);
    const largeHill =
      Math.sin(lz * 0.18 + side * 1.7) * 0.48 +
      Math.cos(lz * 0.31 + lx * 0.23) * 0.28;
    const mediumHill =
      Math.sin(lx * 0.62 + lz * 0.48) * 0.17 +
      Math.cos(lz * 0.83) * 0.09;

    return (
      -0.27 +
      distanceFromWater * 0.65 +
      hillFactor * (1.15 + largeHill + mediumHill) +
      Math.sin(lz * 0.52) * 0.065 +
      Math.sin(lx * 1.25 + lz * 0.7) * 0.045 +
      Math.cos(lz * 1.7) * 0.028
    );
  }

  function getEntranceGroundY(wx, wz) {
    const distance = Math.max(Math.abs(wx) - 12, wz - 41, 0);
    const blend = THREE.MathUtils.smoothstep(distance, 0, 8);
    return (
      -0.16 +
      blend * (
        0.25 +
        Math.sin(wx * 0.32) * 0.18 +
        Math.cos(wz * 0.42) * 0.15 +
        Math.sin(wx * 0.8 + wz * 0.4) * 0.08
      )
    );
  }

  // Chuẩn hóa kích thước model
  function prepareNatureMesh(mesh) {
    const geometry = mesh.geometry.clone();

    geometry.applyMatrix4(mesh.matrixWorld);
    geometry.computeBoundingBox();

    const bounds = geometry.boundingBox;

    const center = bounds.getCenter(
      new THREE.Vector3()
    );

    const size = bounds.getSize(
      new THREE.Vector3()
    );

    geometry.translate(
      -center.x,
      -bounds.min.y,
      -center.z
    );

    const width = Math.max(
      size.x,
      size.z,
      0.001
    );

    geometry.scale(
      1 / width,
      1 / width,
      1 / width
    );

    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    return {
      geometry,
      material: mesh.material,
      height: size.y / width
    };
  }

  // Tạo nhiều vật thể dùng chung model
  function createNatureInstances(
    model,
    placements,
    isPlant = false
  ) {
    if (!placements.length) return;

    const material = model.material.clone();

    if (isPlant) {
      material.side = THREE.DoubleSide;
      material.roughness = 0.88;
      material.metalness = 0;

      material.color.multiplyScalar(0.78);

      if (material.transparent || material.alphaMap) {
        material.alphaTest = 0.35;
        material.transparent = false;
        material.depthWrite = true;
      }
    } else {
      material.roughness = 0.94;
      material.metalness = 0;

      material.color.multiplyScalar(0.82);
    }

    const instances = new THREE.InstancedMesh(
      model.geometry,
      material,
      placements.length
    );

    const dummy = new THREE.Object3D();

    placements.forEach((item, index) => {
      dummy.position.set(
        item.x,
        item.y,
        item.z
      );

      dummy.rotation.set(
        item.rx || 0,
        item.ry,
        item.rz || 0
      );

      dummy.scale.set(
        item.sx,
        item.sy,
        item.sz
      );

      dummy.updateMatrix();

      instances.setMatrixAt(
        index,
        dummy.matrix
      );

      const brightness = item.brightness || 1;

      instances.setColorAt(
        index,
        new THREE.Color(
          brightness,
          brightness,
          brightness
        )
      );
    });

    instances.instanceMatrix.needsUpdate = true;

    if (instances.instanceColor) {
      instances.instanceColor.needsUpdate = true;
    }

    instances.castShadow = false;
    instances.receiveShadow = false;

    instances.computeBoundingSphere();

    realisticGarden.add(instances);
    gardenView?.add(instances, !isPlant);
  }

  // ===== TẢI MODEL =====

  async function loadRealisticGarden() {
    const { GLTFLoader } = await import(
      'three/addons/loaders/GLTFLoader.js'
    );

    const natureLoader = new GLTFLoader();

    gardenBanks.forEach(bank => {
      bank.updateWorldMatrix(true, false);
    });

    // ===== ĐÁ PHỦ RÊU =====

    try {
      const rockScene = await natureLoader.loadAsync(
        '/assets/garden/rock_moss_set_01/scene.gltf'
      );

      rockScene.scene.updateMatrixWorld(true);

      const rockModels = [];

      rockScene.scene.traverse(object => {
        if (
          object.isMesh &&
          !Array.isArray(object.material)
        ) {
          rockModels.push(
            prepareNatureMesh(object)
          );
        }
      });

      console.log(
        'Số model đá đã tải:',
        rockModels.length
      );

      if (!rockModels.length) {
        throw new Error('Không tìm thấy mesh đá');
      }

      const rockPlacements = rockModels.map(
        () => []
      );

      for (const side of [-1, 1]) {
        let z = -17.7;

        while (z < 19.8) {
          const index = Math.floor(
            natureRandom() * rockModels.length
          );

          const model = rockModels[index];

          const size =
            0.76 + natureRandom() * 1.05;

          const x = side * (
            17.8 +
            Math.sin(z * 0.65) * 0.28 +
            natureRandom() * 0.38
          );

          const verticalScale =
            size * (0.70 + natureRandom() * 0.24);

          rockPlacements[index].push({
            x,

            y: -0.24 -
              model.height * verticalScale * 0.35,

            z,

            rx: (natureRandom() - 0.5) * 0.15,

            ry: natureRandom() * Math.PI * 2,

            rz: (natureRandom() - 0.5) * 0.12,

            sx: size,

            sy: verticalScale,

            sz: size * (
              0.88 + natureRandom() * 0.25
            ),

            brightness:
              0.72 + natureRandom() * 0.28
          });

          z += size * 1.24;
        }

        // Đá nhỏ xen kẽ
        for (let i = 0; i < 10; i++) {
          const index = Math.floor(
            natureRandom() * rockModels.length
          );

          const size =
            0.25 + natureRandom() * 0.53;

          const z =
            -17 + natureRandom() * 36;

          const x = side * (
            17.25 + natureRandom() * 0.65
          );

          rockPlacements[index].push({
            x,
            y: -0.29,
            z,

            ry: natureRandom() * Math.PI * 2,

            sx: size,
            sy: size * 0.82,
            sz: size,

            brightness:
              0.68 + natureRandom() * 0.28
          });
        }
      }

      // ===== NATURAL REAR POND ROCKS =====

      for (const side of [-1, 1]) {
        let distance = 10.35;

        while (distance < 18.6) {
          const index = Math.floor(
            natureRandom() * rockModels.length
          );

          const model = rockModels[index];
          const size =
            0.85 + natureRandom() * 1.35;
          const verticalScale =
            size * (0.75 + natureRandom() * 0.45);

          rockPlacements[index].push({
            x: side * distance,

            y: -0.24 -
              model.height * verticalScale * 0.32,

            z: -17.85 +
              Math.sin(distance * 1.4) * 0.25 +
              natureRandom() * 0.35,

            rx: (natureRandom() - 0.5) * 0.16,
            ry: natureRandom() * Math.PI * 2,
            rz: (natureRandom() - 0.5) * 0.16,

            sx: size,
            sy: verticalScale,
            sz: size * 0.95,

            brightness:
              0.72 + natureRandom() * 0.28
          });

          distance += size * 0.96;
        }

        // Đá nhỏ nhô khỏi mặt nước
        for (let i = 0; i < 6; i++) {
          const index = Math.floor(
            natureRandom() * rockModels.length
          );
          const size =
            0.3 + natureRandom() * 0.55;

          rockPlacements[index].push({
            x: side * (10.65 + natureRandom() * 7.2),
            y: -0.29,
            z: -17.5 + natureRandom() * 0.72,

            ry: natureRandom() * Math.PI * 2,

            sx: size,
            sy: size * 0.78,
            sz: size,

            brightness:
              0.7 + natureRandom() * 0.3
          });
        }
      }

      // Đá thấp ở mép trước hai hồ sen, từ cạnh sân ra bờ trúc.
      // Mỗi vị trí gồm khoảng cách tới trục giữa, tọa độ z và cỡ đá.
      const frontBankRocks = [
        [12.55, 19.90, 0.74],
        [13.35, 19.80, 1.08],
        [14.30, 19.94, 0.82],
        [15.35, 20.02, 0.64],
        [16.15, 19.85, 1.12],
        [17.15, 19.75, 0.92]
      ];

      for (const side of [-1, 1]) {
        frontBankRocks.forEach(([distance, z, size], i) => {
          const index = (i + (side === 1 ? 2 : 0)) % rockModels.length;
          const model = rockModels[index];
          const heightScale = size * 0.56;

          rockPlacements[index].push({
            x: side * distance,
            y: -0.24 - model.height * heightScale * 0.42,
            z: z - 0.30,
            ry: side * (0.6 + i * 1.7),
            sx: size * 1.12,
            sy: heightScale,
            sz: size * 0.82,
            brightness: 0.80 + (i % 3) * 0.05
          });
        });
      }

      if (disposed) return;

      rockModels.forEach((model, index) => {
        createNatureInstances(
          model,
          rockPlacements[index]
        );
      });

      // Chỉ ẩn đá cũ sau khi tải thành công
      pondRocks.visible = false;
      void gardenView?.loadRocks();

      console.log('Đã thay đá ven hồ bằng model PBR');

    } catch (error) {
      console.error('Lỗi tải đá:', error);

      pondRocks.visible = true;
    }

    // ===== DƯƠNG XỈ =====

    try {
      const fernScene = await natureLoader.loadAsync(
        '/assets/garden/fern_02/scene.gltf'
      );

      fernScene.scene.updateMatrixWorld(true);

      const fernModels = [];

      fernScene.scene.traverse(object => {
        if (
          object.isMesh &&
          !Array.isArray(object.material)
        ) {
          fernModels.push(
            prepareNatureMesh(object)
          );
        }
      });

      console.log(
        'Số model dương xỉ đã tải:',
        fernModels.length
      );

      if (!fernModels.length) {
        throw new Error('Không tìm thấy mesh dương xỉ');
      }

      const fernPlacements = fernModels.map(
        () => []
      );

      function addFern(x, z, size) {
        const index = Math.floor(
          natureRandom() * fernModels.length
        );

        const groundY = getGardenGroundY(x, z);

        fernPlacements[index].push({
          x,
          y: groundY - 0.035,
          z,

          ry: natureRandom() * Math.PI * 2,

          sx: size,

          sy: size * (
            0.85 + natureRandom() * 0.28
          ),

          sz: size,

          brightness:
            0.68 + natureRandom() * 0.32
        });
      }

      for (const side of [-1, 1]) {
        // Lớp gần bờ hồ
        for (let i = 0; i < 24; i++) {
          const x = side * (
            18.45 + natureRandom() * 1.65
          );

          const z =
            -17 + natureRandom() * 36;

          addFern(
            x,
            z,
            0.65 + natureRandom() * 0.85
          );
        }

        // Lớp dưới các bụi trúc
        for (let i = 0; i < 22; i++) {
          const centerX = side * (
            20.1 + natureRandom() * 4.8
          );

          const centerZ =
            -18 + natureRandom() * 38;

          const count =
            1 + Math.floor(natureRandom() * 2);

          for (let j = 0; j < count; j++) {
            addFern(
              centerX + natureRandom() * 1.3 - 0.65,

              centerZ + natureRandom() * 1.3 - 0.65,

              0.9 + natureRandom() * 1.25
            );
          }
        }

        // ===== FOREST UNDERGROWTH =====

        // Lớp cây bụi trung cảnh
        for (let i = 0; i < 18; i++) {
          addFern(
            side * (
              24.5 + natureRandom() * 4.2
            ),

            -22 + natureRandom() * 46,

            1.35 + natureRandom() * 1.65
          );
        }

        // Lớp cây bụi phía xa
        for (let i = 0; i < 16; i++) {
          addFern(
            side * (
              28.5 + natureRandom() * 3.1
            ),

            -23 + natureRandom() * 48,

            1.8 + natureRandom() * 1.8
          );
        }
      }

      if (disposed) return;

      // ===== REAR POND VEGETATION =====

      for (const side of [-1, 1]) {
        // Dương xỉ trên bờ chắn cuối hồ
        for (let i = 0; i < 10; i++) {
          const index = Math.floor(
            natureRandom() * fernModels.length
          );
          const size =
            0.85 + natureRandom() * 1.25;

          fernPlacements[index].push({
            x: side * (
              10.45 + natureRandom() * 7.7
            ),

            y: -0.185,

            z: -18.25 - natureRandom() * 0.8,

            ry: natureRandom() * Math.PI * 2,

            sx: size,
            sy: size * 0.95,
            sz: size,

            brightness:
              0.72 + natureRandom() * 0.28
          });
        }

        // Bụi cây dày ở góc cuối hồ
        for (let i = 0; i < 10; i++) {
          addFern(
            side * (18.5 + natureRandom() * 5),
            -18 + natureRandom() * 5,
            1.1 + natureRandom() * 1.7
          );
        }
      }

      // ===== THẢM THỰC VẬT HAI BÊN CỔNG =====

      function addEntranceFern(x, z, size) {
        const index = Math.floor(
          natureRandom() * fernModels.length
        );

        fernPlacements[index].push({
          x,
          y: getEntranceGroundY(x, z) - 0.025,
          z,

          ry: natureRandom() * Math.PI * 2,

          sx: size,
          sy: size * (0.8 + natureRandom() * 0.25),
          sz: size,

          brightness:
            0.68 + natureRandom() * 0.28
        });
      }

      for (const side of [-1, 1]) {
        for (let i = 0; i < 16; i++) {
          addEntranceFern(
            side * (12.5 + natureRandom() * 2.6),
            21 + natureRandom() * 20,
            0.7 + natureRandom() * 0.95
          );
        }

        for (let i = 0; i < 18; i++) {
          addEntranceFern(
            side * (15 + natureRandom() * 9),
            21 + natureRandom() * 23,
            1.3 + natureRandom() * 1.8
          );
        }
      }

      fernModels.forEach((model, index) => {
        createNatureInstances(
          model,
          fernPlacements[index],
          true
        );
      });
    } catch (error) {
      console.error(
        'Lỗi tải dương xỉ:',
        error
      );
    }
  }

  const gardenReadyPromise = loadRealisticGarden().catch(error => {
    console.error(
      'Không thể khởi tạo ngoại cảnh:',
      error
    );
  });

  // ===== ĐỊA HÌNH BAO QUANH SÂN CHÙA =====

  const entranceLandscape = new THREE.Group();

  world.add(entranceLandscape);

  const entranceGroundMaterial =
    gardenEarthMaterial.clone();

  entranceGroundMaterial.color.setHex(0x687455);

  function createEntranceGround(
    width,
    depth,
    centerX,
    centerZ
  ) {
    const geometry = new THREE.PlaneGeometry(
      width,
      depth,
      64,
      64
    );

    geometry.rotateX(-Math.PI / 2);

    const uv = geometry.attributes.uv;

    // Keep the existing 5x18 texture repeat while matching a 3-unit tile scale.
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(
        i,
        uv.getX(i) * width / 15,
        uv.getY(i) * depth / 54
      );
    }

    const pos = geometry.attributes.position;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);

      const wx = x + centerX;
      const wz = z + centerZ;

      const distance = Math.max(
        Math.abs(wx) - 12,
        wz - 41,
        0
      );

      const blend = THREE.MathUtils.smoothstep(
        distance,
        0,
        8
      );

      const height =
        -0.16 +
        blend * (
          0.25 +
          Math.sin(wx * 0.32) * 0.18 +
          Math.cos(wz * 0.42) * 0.15 +
          Math.sin(wx * 0.8 + wz * 0.4) * 0.08
        );

      pos.setY(i, height);
    }

    geometry.computeVertexNormals();

    const material = entranceGroundMaterial.clone();

    const ground = new THREE.Mesh(
      geometry,
      material
    );

    ground.position.set(centerX, 0, centerZ);

    ground.receiveShadow = true;

    entranceLandscape.add(ground);

    return ground;
  }

  for (const side of [-1, 1]) {
    createEntranceGround(
      30,
      22,
      side * 26.85,
      30.8
    );
  }

  createEntranceGround(
    84,
    30,
    0,
    56.5
  );

  // ===== NATURAL FOREST FOUNDATION =====

  const foundationGeometry =
    new THREE.PlaneGeometry(130, 150, 100, 110);

  foundationGeometry.rotateX(-Math.PI / 2);

  const foundationPos =
    foundationGeometry.attributes.position;

  const foundationColors = [];
  const foundationBaseColor = new THREE.Color(0x292c19);
  const foundationMossColor = new THREE.Color(0x414328);
  const foundationColor = new THREE.Color();

  for (let i = 0; i < foundationPos.count; i++) {
    const x = foundationPos.getX(i);
    const z = foundationPos.getZ(i);
    const worldZ = z + 15;

    const distance = Math.max(
      Math.abs(x) / 65,
      Math.abs(z) / 75
    );

    const terrain =
      Math.sin(x * 0.18) * 0.32 +
      Math.cos(worldZ * 0.15) * 0.26 +
      Math.sin(x * 0.37 + worldZ * 0.23) * 0.16;

    const terrainFactor =
      THREE.MathUtils.smoothstep(
        distance, 0.34, 0.75
      );

    const edge =
      THREE.MathUtils.smoothstep(
        distance, 0.62, 1
      );

    foundationPos.setY(
      i,
      terrain * terrainFactor - edge * 8
    );

    const noise =
      Math.sin(x * 0.31 + worldZ * 0.24) * 0.5 +
      Math.cos(x * 0.19 - worldZ * 0.33) * 0.5;

    foundationColor
      .copy(foundationBaseColor)
      .lerp(foundationMossColor, (noise + 1) * 0.5)
      .multiplyScalar(1 - edge * 0.75);

    foundationColors.push(
      foundationColor.r,
      foundationColor.g,
      foundationColor.b
    );
  }

  foundationGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      foundationColors, 3
    )
  );

  foundationGeometry.computeVertexNormals();

  const foundationMaterial =
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 1,
      metalness: 0,
      fog: false
    });

  const foundation = new THREE.Mesh(
    foundationGeometry,
    foundationMaterial
  );

  foundation.position.set(0, -0.82, 15);
  foundation.receiveShadow = true;

  entranceLandscape.add(foundation);

  // ===== VƯỜN TRÚC NGOẠI CẢNH =====

  const bambooGarden = new THREE.Group();

  world.add(bambooGarden);

  // Random cố định để mỗi lần F5 không đổi bố cục
  let bambooSeed = 7821;

  function bambooRandom() {
    bambooSeed = (
      Math.imul(bambooSeed, 1664525) + 1013904223
    ) >>> 0;

    return bambooSeed / 4294967296;
  }

  // ===== VẬT LIỆU =====

  const bambooMaterial = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.79,
    metalness: 0
  });

  const bambooNodeMaterial = new THREE.MeshStandardMaterial({
    color: 0x58613a,
    roughness: 0.92
  });

  const bambooLeafMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.87,
      metalness: 0,
      side: THREE.DoubleSide
    });

  const bambooBranchMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x455733,
      roughness: 0.89
    });

  // ===== HÌNH HỌC LÁ TRÚC =====

  function createBambooLeafGeometry() {
    const positions = [];
    const indices = [];

    const segments = compactGarden ? 6 : 10;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;

      const width =
        Math.pow(Math.sin(t * Math.PI), 0.75) * 0.065;

      const bend =
        Math.sin(t * Math.PI) * 0.12 -
        Math.pow(t, 2.4) * 0.31;

      const drift =
        Math.sin(t * 3.2) * 0.055;

      positions.push(
        -width + drift, bend, t,
        drift, bend + 0.018 * Math.sin(t * Math.PI), t,
        width + drift, bend, t
      );

      if (i < segments) {
        const a = i * 3;

        indices.push(
          a, a + 3, a + 1,
          a + 1, a + 3, a + 4,

          a + 1, a + 4, a + 2,
          a + 2, a + 4, a + 5
        );
      }
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        positions, 3
      )
    );

    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return geometry;
  }

  // ===== HÌNH HỌC DÙNG CHUNG =====

  const bambooStemGeometry =
    new THREE.CylinderGeometry(
      0.72, 1, 1, 12
    );

  const bambooJointGeometry =
    new THREE.CylinderGeometry(
      1, 1, 1, compactGarden ? 8 : 12
    );

  const bambooTwigGeometry =
    new THREE.CylinderGeometry(
      0.45, 1, 1, 6
    );

  const bambooBladeGeometry =
    createBambooLeafGeometry();

  const bambooStems = [];
  const bambooJoints = [];
  const bambooBranches = [];
  const bambooLeaves = [];

  const bambooDummy = new THREE.Object3D();

  const bambooUp = new THREE.Vector3(0, 1, 0);

  // Tạo một đoạn thân nối giữa hai điểm
  function bambooSegment(
    collection,
    start,
    end,
    radius,
    color
  ) {
    const direction = end.clone().sub(start);
    const length = direction.length();

    bambooDummy.position.copy(start)
      .add(end)
      .multiplyScalar(0.5);

    bambooDummy.quaternion.setFromUnitVectors(
      bambooUp,
      direction.normalize()
    );

    bambooDummy.scale.set(
      radius, length, radius
    );

    bambooDummy.updateMatrix();

    collection.push({
      matrix: bambooDummy.matrix.clone(),
      color
    });
  }

  // ===== NATURAL BAMBOO FOREST V2 =====

  function createBambooTree(x, z, heightScale = 1) {
    const forestDepth = THREE.MathUtils.clamp(
      (Math.abs(x) - 19) / 5,
      0,
      1
    );

    const height =
      (
        5.8 +
        bambooRandom() * 5.2 +
        forestDepth * 4.2
      ) * heightScale;

    const radius =
      (0.045 + bambooRandom() * 0.058) *
      Math.sqrt(heightScale);

    const direction = bambooRandom() * Math.PI * 2;

    const lean = 0.45 + bambooRandom() * 1.65;

    const bend = 0.15 + bambooRandom() * 0.65;

    const groundY = getGardenGroundY(x, z);

    const baseY = Number.isFinite(groundY)
      ? groundY - 0.14
      : -0.75;

    const stemColor = new THREE.Color().setHSL(
      0.205 + bambooRandom() * 0.055,
      0.32 + bambooRandom() * 0.18,
      0.095 + bambooRandom() * 0.075
    );

    function stemPoint(t) {
      const offset =
        lean * Math.pow(t, 1.8) +
        bend * Math.sin(t * Math.PI) * 0.65 +
        Math.pow(t, 4) * 0.42;

      return new THREE.Vector3(
        x + Math.cos(direction) * offset,

        baseY + height * t,

        z + Math.sin(direction) * offset
      );
    }

    // Thân tre cong và thuôn dần

    const stemSections = 5;

    for (let i = 0; i < stemSections; i++) {
      const t0 = i / stemSections;
      const t1 = (i + 1) / stemSections;

      bambooSegment(
        bambooStems,
        stemPoint(t0),
        stemPoint(t1),
        radius * Math.pow(0.72, i),
        stemColor
      );
    }

    // Các đốt tre

    const jointCount = Math.floor(
      height / (0.48 + bambooRandom() * 0.16)
    );

    for (let i = 1; i <= jointCount; i++) {
      const t = i / jointCount;

      const center = stemPoint(t);

      const r =
        radius * Math.pow(0.72, t * stemSections);

      const tangent = stemPoint(
        Math.min(1, t + 0.01)
      ).sub(
        stemPoint(Math.max(0, t - 0.01))
      ).normalize();

      bambooDummy.position.copy(center);

      bambooDummy.quaternion.setFromUnitVectors(
        bambooUp,
        tangent
      );

      bambooDummy.scale.set(
        r * 1.16,
        0.025,
        r * 1.16
      );

      bambooDummy.updateMatrix();

      bambooJoints.push({
        matrix: bambooDummy.matrix.clone()
      });

      // Phần gốc ít nhánh

      if (t < 0.27) continue;

      if (t < 0.65 && bambooRandom() < 0.45) {
        continue;
      }

      // Tán lá tập trung ở phần ngọn

      const branchCount =
        t > 0.78 && !useLightForest ? 2 : 1;

      for (let b = 0; b < branchCount; b++) {
        const angle =
          i * 2.39996 +
          b * Math.PI +
          bambooRandom() * 0.85;

        const branchLength =
          (0.70 + bambooRandom() * 1.15) *
          (t > 0.92 ? 0.55 : 1);

        const branchEnd = center.clone().add(
          new THREE.Vector3(
            Math.cos(angle) * branchLength,
            0.16 + bambooRandom() * 0.52,
            Math.sin(angle) * branchLength
          )
        );

        bambooSegment(
          bambooBranches,
          center,
          branchEnd,
          0.012
        );

        const leafCount = useLightForest
          ? 4 + Math.floor(bambooRandom() * 3)
          : 6 + Math.floor(bambooRandom() * 3);

        for (let j = 0; j < leafCount; j++) {
          const leafT =
            0.16 + bambooRandom() * 0.84;

          const leafPoint = center.clone().lerp(
            branchEnd,
            leafT
          );

          const length =
            0.35 + bambooRandom() * 0.48;

          const leafSide = j % 2 === 0 ? 1 : -1;

          bambooDummy.position.copy(leafPoint);

          bambooDummy.rotation.set(
            0.10 + bambooRandom() * 0.50,

            Math.PI / 2 - angle +
              leafSide * (
                0.30 + bambooRandom() * 0.85
              ),

            (bambooRandom() - 0.5) * 0.95,

            'YXZ'
          );

          bambooDummy.scale.set(
            length * (
              0.95 + bambooRandom() * 0.55
            ),
            length,
            length
          );

          bambooDummy.updateMatrix();

          const color = new THREE.Color().setHSL(
            0.245 + bambooRandom() * 0.065,

            0.34 + bambooRandom() * 0.20,

            0.075 +
              bambooRandom() * 0.085 +
              t * 0.025 -
              forestDepth * 0.012
          );

          bambooLeaves.push({
            matrix: bambooDummy.matrix.clone(),
            color
          });
        }
      }
    }
  }

  // Cập nhật địa hình trước khi đặt cây
  gardenBanks.forEach(bank => {
    bank.updateWorldMatrix(true, false);
  });

  // ===== BỐ TRÍ VƯỜN TRÚC =====

  for (const side of [-1, 1]) {
    for (let cluster = 0; cluster < 7; cluster++) {
      const centerX =
        side * (19.8 + bambooRandom() * 3.8);

      const centerZ =
        -15 + cluster * 4.6 + bambooRandom() * 1.6;

      const count =
        3 + Math.floor(bambooRandom() * 4);

      for (let i = 0; i < count; i++) {
        createBambooTree(
          centerX + (bambooRandom() - 0.5) * 2.3,
          centerZ + (bambooRandom() - 0.5) * 2.8
        );
      }
    }
  }

  // ===== DEEP BAMBOO FOREST =====

  // Tầng trúc phía sau hai hồ sen
  for (const side of [-1, 1]) {
    for (let cluster = 0; cluster < 4; cluster++) {
      const centerX = side * (
        11.5 + cluster * 4.4 +
        bambooRandom() * 1.8
      );

      const centerZ =
        -22 - bambooRandom() * 5;

      const count =
        2 + Math.floor(bambooRandom() * 2);

      for (let i = 0; i < count; i++) {
        createBambooTree(
          centerX + (bambooRandom() - 0.5) * 3.2,
          centerZ + (bambooRandom() - 0.5) * 3.5,
          1.05 + bambooRandom() * 0.45
        );
      }
    }
  }

  // Tầng trúc xa hai bên
  for (const side of [-1, 1]) {
    for (let cluster = 0; cluster < 4; cluster++) {
      const centerX = side * (
        26 + bambooRandom() * 4
      );

      const centerZ =
        -16 + cluster * 8.5 +
        bambooRandom() * 2;

      const count =
        2 + Math.floor(bambooRandom() * 2);

      for (let i = 0; i < count; i++) {
        createBambooTree(
          centerX + (bambooRandom() - 0.5) * 3,
          centerZ + (bambooRandom() - 0.5) * 3,
          1.1 + bambooRandom() * 0.35
        );
      }
    }
  }

  // Trúc non xen kẽ gần bờ
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      createBambooTree(
        side * (19.3 + bambooRandom() * 3.5),
        -16 + bambooRandom() * 33,
        0.42 + bambooRandom() * 0.3
      );
    }
  }

  // ===== TỐI ƯU HIỆU NĂNG =====

  function buildBambooBatch(
    geometry,
    material,
    data
  ) {
    const mesh = new THREE.InstancedMesh(
      geometry,
      material,
      data.length
    );

    data.forEach((item, index) => {
      mesh.setMatrixAt(index, item.matrix);

      if (item.color) {
        mesh.setColorAt(index, item.color);
      }
    });

    mesh.instanceMatrix.needsUpdate = true;

    if (mesh.instanceColor) {
      mesh.instanceColor.needsUpdate = true;
    }

    // Rừng trúc nằm ngoài vùng đi bộ và đã có bóng tán lá mềm (canopyShadow), tắt castShadow để tránh vẽ 2 lần hàng trăm nghìn lá trúc mỗi frame
    mesh.castShadow = false;
    mesh.receiveShadow = geometry === bambooStemGeometry;

    mesh.computeBoundingSphere();
    // Wind displaces tips in local XY by at most hypot(.103, .052).
    // Max instance scale is below 1.25, hence the 0.16 world-space margin.
    if (geometry === bambooBladeGeometry) mesh.boundingSphere.radius += 0.16;

    bambooGarden.add(mesh);

    return mesh;
  }

  function buildBambooInstances(geometry, material, data) {

    const cells = new Map();
    for (const item of data) {
      const e = item.matrix.elements;
      const key = (e[12] < 0 ? 'L' : 'R') + Math.floor((e[14] + 30) / 16);
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key).push(item);
    }
    for (const items of cells.values()) buildBambooBatch(geometry, material, items);
  }

  buildBambooInstances(
    bambooStemGeometry,
    bambooMaterial,
    bambooStems
  );

  buildBambooInstances(
    bambooJointGeometry,
    bambooNodeMaterial,
    bambooJoints
  );

  buildBambooInstances(
    bambooTwigGeometry,
    bambooBranchMaterial,
    bambooBranches
  );

  buildBambooInstances(
    bambooBladeGeometry,
    bambooLeafMaterial,
    bambooLeaves
  );

  // ===== GIÓ NHẸ TRÊN LÁ TRÚC =====

  const bambooWindTime = { value: 0 };

  bambooLeafMaterial.onBeforeCompile = shader => {
    shader.uniforms.bambooWindTime = bambooWindTime;

    shader.vertexShader = `
      uniform float bambooWindTime;
    ` + shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `
        #include <begin_vertex>

        float leafWeight = position.z * position.z;

        float windPhase =
          instanceMatrix[3].x * 0.38 +
          instanceMatrix[3].z * 0.24;

        float breeze = sin(
          bambooWindTime * 0.85 + windPhase
        );

        float flutter = sin(
          bambooWindTime * 2.4 +
          windPhase * 2.1
        );

        float gust =
          0.65 +
          0.35 * sin(bambooWindTime * 0.36);

        transformed.x +=
          (breeze * 0.085 + flutter * 0.018)
          * leafWeight * gust;

        transformed.y +=
          sin(bambooWindTime * 1.15 + windPhase)
          * 0.052 * leafWeight * gust;
      `
    );
  };

  bambooLeafMaterial.customProgramCacheKey =
    () => 'temple-bamboo-wind-v1';

  bambooLeafMaterial.needsUpdate = true;

  // ===== KIẾN TRÚC CHÍNH ĐIỆN =====

  const hallTimberTexture = new THREE.Texture();
  const timberImages = new THREE.ImageLoader();
  const setTimberImage = (image) => {
    hallTimberTexture.image = image;
    hallTimberTexture.needsUpdate = true;
  };
  timberImages.load(
    '/textures/altar-walnut-v1-q94.webp',
    setTimberImage,
    undefined,
    () => timberImages.load('/textures/altar-walnut-v1.png', setTimberImage)
  );

  hallTimberTexture.colorSpace = THREE.SRGBColorSpace;
  hallTimberTexture.wrapS = THREE.RepeatWrapping;
  hallTimberTexture.wrapT = THREE.RepeatWrapping;
  hallTimberTexture.repeat.set(3, 1);
  hallTimberTexture.anisotropy = 4;

  const hallTimber = new THREE.MeshStandardMaterial({
    map: hallTimberTexture,
    color: 0x98705a,
    roughness: 0.78,
    metalness: 0.03
  });

  const darkTimber = new THREE.MeshStandardMaterial({
    color: 0x38211b,
    roughness: 0.86
  });

  const agedBrass = new THREE.MeshStandardMaterial({
    color: 0xb38a52,
    roughness: 0.46,
    metalness: 0.48
  });

  const rearWallMaterial = new THREE.MeshStandardMaterial({
    color: 0x59342b,
    roughness: 0.92
  });

  const groupDetails = new URLSearchParams(location.search).get('archBatch') !== '0';
  const detailStats = { enabled:groupDetails, hall:0, lanterns:0 };
  const hallStart = world.children.length;

  // Vách hậu sau tượng
  box(
    20.8, 9.4, 0.3,
    rearWallMaterial,
    0, 4.5, -11.8
  );

  // Các đố gỗ dọc trên vách hậu
  for (let i = -12; i <= 12; i++) {
    box(
      0.075, 8.8, 0.14,
      hallTimber,
      i * 0.82, 4.4, -11.58
    );
  }

  // Khung gỗ ngang phía sau
  for (const y of [0.45, 1.25, 6.95, 8.25]) {
    box(
      20.8, 0.16, 0.24,
      darkTimber,
      0, y, -11.49
    );
  }

  // Hai mảng cửa gỗ trang trí sau điện
  for (const side of [-1, 1]) {
    const centerX = side * 7.25;

    box(
      4.2, 5.3, 0.12,
      hallTimber,
      centerX, 4.05, -11.34
    );

    for (let i = -5; i <= 5; i++) {
      box(
        0.055, 5.0, 0.12,
        darkTimber,
        centerX + i * 0.36, 4.05, -11.22
      );
    }

    for (const y of [1.55, 2.1, 5.95, 6.55]) {
      box(
        4.05, 0.07, 0.14,
        agedBrass,
        centerX, y, -11.19
      );
    }
  }

  // Trần chính điện
  const hallCeiling = box(
    21.4, 0.22, 27.6,
    hallTimber,
    0, 8.83, 1.65
  );

  // Tránh mái che mất nguồn sáng hiện tại
  hallCeiling.castShadow = false;

  // Xà gỗ chính
  for (const z of [-10, -7, -1, 5, 11]) {
    const beam = box(
      16.6, 0.42, 0.48,
      hallTimber,
      0, 8.17, z
    );

    beam.castShadow = false;

    box(
      16.65, 0.065, 0.5,
      agedBrass,
      0, 7.95, z
    );
  }

  // Dầm chạy dọc hai bên
  for (const side of [-1, 1]) {
    box(
      0.38, 0.42, 26.3,
      darkTimber,
      side * 7.2, 8.36, 1.4
    );

    box(
      0.22, 0.3, 26.3,
      hallTimber,
      side * 9.8, 7.95, 1.4
    );
  }

  // Tay đỡ gỗ từ thân cột ra dầm ngoài của hiên.
  {
    // Biên dạng nhìn từ phía trước. Gốc ăn vào cột,
    // đầu ngoài tựa dưới dầm ở cao độ 7.80.
    const profile = new THREE.Shape();
    profile.moveTo(0.26, 7.08);
    profile.bezierCurveTo(0.63, 7.09, 0.73, 7.25, 1.00, 7.40);
    profile.bezierCurveTo(1.36, 7.61, 1.96, 7.62, 2.38, 7.63);
    profile.lineTo(2.62, 7.69);
    profile.lineTo(2.62, 7.81);
    profile.lineTo(0.26, 7.81);
    profile.closePath();

    const depth = 0.28;
    const bracketGeometry = new THREE.ExtrudeGeometry(profile, {
      depth,
      curveSegments: 12,
      bevelEnabled: true,
      bevelSegments: 2,
      bevelSize: 0.016,
      bevelThickness: 0.016
    });
    bracketGeometry.translate(0, 0, -depth / 2);

    // Dùng chung hình học và vật liệu cho cả hai hàng cột.
    const brackets = new THREE.InstancedMesh(
      bracketGeometry,
      lacqueredCapital,
      templePillarPositions.length
    );

    const placement = new THREE.Object3D();
    templePillarPositions.forEach(({ x, z }, index) => {
      placement.position.set(x, 0, z);
      placement.rotation.y = x < 0 ? Math.PI : 0;
      placement.updateMatrix();
      brackets.setMatrixAt(index, placement.matrix);
    });

    brackets.instanceMatrix.needsUpdate = true;
    brackets.castShadow = true;
    brackets.receiveShadow = true;
    world.add(brackets);
  }

  // Các thanh gỗ nhỏ trên trần
  for (let i = -10; i <= 10; i++) {
    const rafter = box(
      0.09, 0.14, 26.8,
      darkTimber,
      i * 0.96, 8.61, 1.5
    );

    rafter.castShadow = false;
  }

  // ===== MÁI CHÙA TRUYỀN THỐNG =====

  if (groupDetails) detailStats.hall = batchDetails(THREE, world.children.slice(hallStart));
  const pagodaRoof = new THREE.Group();

  pagodaRoof.position.set(0, 0, 1.65);

  world.add(pagodaRoof);

  const roofWidth = 12.3;
  const roofDepth = 15.8;
  const roofRidge = 5.6;
  const roofBaseY = 8.72;
  const roofRise = 4.45;

  // ===== VẬT LIỆU NGÓI CỔ =====

  function createTraditionalRoofTexture() {
    const canvas = document.createElement('canvas');

    canvas.width = 1024;
    canvas.height = 1024;

    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#343b39';
    ctx.fillRect(0, 0, 1024, 1024);

    const tileWidth = 128;
    const tileHeight = 64;

    let seed = 12456;

    function roofRandom() {
      seed = (
        Math.imul(seed, 1664525) + 1013904223
      ) >>> 0;

      return seed / 4294967296;
    }

    for (let row = 0; row < 16; row++) {
      for (let col = 0; col < 8; col++) {
        const x = col * tileWidth;
        const y = row * tileHeight;

        const variation =
          Math.floor(roofRandom() * 12);

        const gradient = ctx.createLinearGradient(
          x, y,
          x, y + tileHeight
        );

        gradient.addColorStop(
          0,
          `rgb(${44 + variation},
               ${51 + variation},
               ${49 + variation})`
        );

        gradient.addColorStop(
          0.7,
          `rgb(${62 + variation},
               ${70 + variation},
               ${66 + variation})`
        );

        gradient.addColorStop(
          0.94,
          `rgb(${76 + variation},
               ${83 + variation},
               ${78 + variation})`
        );

        gradient.addColorStop(
          1,
          '#242a28'
        );

        ctx.fillStyle = gradient;

        ctx.fillRect(
          x, y,
          tileWidth,
          tileHeight
        );

        ctx.fillStyle = 'rgba(18,23,22,0.48)';

        ctx.fillRect(
          x,
          y,
          2,
          tileHeight
        );

        ctx.fillStyle = 'rgba(185,190,167,0.22)';

        ctx.fillRect(
          x,
          y + tileHeight - 4,
          tileWidth,
          2
        );
      }
    }

    for (let i = 0; i < 280; i++) {
      const x = roofRandom() * 1024;
      const y = roofRandom() * 1024;
      const radius = 3 + roofRandom() * 24;

      const gradient = ctx.createRadialGradient(
        x, y, 0,
        x, y, radius
      );

      gradient.addColorStop(
        0,
        'rgba(79,94,49,0.22)'
      );

      gradient.addColorStop(
        1,
        'rgba(79,94,49,0)'
      );

      ctx.fillStyle = gradient;

      ctx.fillRect(
        x - radius,
        y - radius,
        radius * 2,
        radius * 2
      );
    }

    const pixels = ctx.getImageData(
      0, 0, 1024, 1024
    );

    for (let i = 0; i < pixels.data.length; i += 4) {
      const noise = (roofRandom() - 0.5) * 9;

      pixels.data[i] += noise;
      pixels.data[i + 1] += noise;
      pixels.data[i + 2] += noise;
    }

    ctx.putImageData(pixels, 0, 0);

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  // ===== REALISTIC TEMPLE ROOF PBR =====

  const templeRoofLoader = new THREE.TextureLoader();

  function loadTempleRoofMap(file, isColor = false) {
    const texture = templeRoofLoader.load(
      `/assets/textures/temple-roof/${file}`
    );

    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;

    texture.repeat.set(1, 1);

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    if (isColor) {
      texture.colorSpace = THREE.SRGBColorSpace;
    }

    return texture;
  }

  const templeRoofDiffuse = loadTempleRoofMap(
    'roof_diff.jpg',
    true
  );

  const templeRoofNormal = loadTempleRoofMap(
    'roof_normal.jpg'
  );

  const templeRoofRoughness = loadTempleRoofMap(
    'roof_rough.jpg'
  );

  const templeRoofAO = loadTempleRoofMap(
    'roof_ao.jpg'
  );

  templeRoofAO.channel = 0;

  const roofTileMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xabbcc2,

      map: templeRoofDiffuse,

      normalMap: templeRoofNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),

      roughnessMap: templeRoofRoughness,
      roughness: 0.95,

      aoMap: templeRoofAO,
      aoMapIntensity: 0.55,

      metalness: 0.0,
      envMapIntensity: 0.45,

      side: THREE.DoubleSide
    });

  // Viền gỗ
  const roofFasciaMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x562619,
      roughness: 0.78,
      metalness: 0.03
    });

  // Đường nóc
  const roofRidgeMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x454e49,

      roughness: 0.91,

      metalness: 0.0,

      envMapIntensity: 0.35
    });

  // Viền đồng cổ
  const roofBronzeMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xb58b48,
      roughness: 0.48,
      metalness: 0.58
    });

  // Tính từng điểm trên mặt mái
  function getTempleRoofPoint(face, u, v) {
    const t = u * 2 - 1;

    let x;
    let z;

    if (face === 'front' || face === 'back') {
      const side = face === 'front' ? 1 : -1;

      x = t * roofWidth * (1 - v);

      z = side * (
        roofDepth * (1 - v) +
        roofRidge * v
      );
    } else {
      const side = face === 'right' ? 1 : -1;

      x = side * roofWidth * (1 - v);

      z = t * (
        roofDepth * (1 - v) +
        roofRidge * v
      );
    }

    // Độ cong mái
    const slope = Math.pow(v, 1.42);

    // Bốn góc mái vút lên
    const cornerLift =
      Math.pow(Math.abs(t), 5) *
      Math.pow(1 - v, 2) *
      1.42;

    const y =
      roofBaseY +
      roofRise * slope +
      cornerLift;

    return new THREE.Vector3(x, y, z);
  }

  // Tạo bốn mặt mái
  function buildTempleRoofFace(face) {
    const cols = 72;
    const rows = 32;

    const vertices = [];
    const indices = [];
    const uvs = [];

    for (let j = 0; j <= rows; j++) {
      const v = j / rows;

      for (let i = 0; i <= cols; i++) {
        const u = i / cols;

        const point = getTempleRoofPoint(
          face, u, v
        );

        vertices.push(
          point.x,
          point.y,
          point.z
        );

        const isFrontRoof =
          face === 'front' || face === 'back';

        const roofTextureSize = 4.5;

        const roofSlopeLength = Math.hypot(
          isFrontRoof
            ? roofDepth - roofRidge
            : roofWidth,
          roofRise
        );

        uvs.push(
          isFrontRoof
            ? point.x / roofTextureSize
            : point.z / roofTextureSize,

          v * roofSlopeLength / roofTextureSize
        );
      }
    }

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * (cols + 1) + i;
        const b = a + 1;
        const c = a + cols + 1;
        const d = c + 1;

        indices.push(
          a, b, c,
          b, d, c
        );
      }
    }

    const geometry = new THREE.BufferGeometry();

    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(
        vertices, 3
      )
    );

    geometry.setAttribute(
      'uv',
      new THREE.Float32BufferAttribute(
        uvs, 2
      )
    );

    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    const mesh = new THREE.Mesh(
      geometry,
      roofTileMaterial
    );

    // Giữ ánh sáng bên trong chính điện
    mesh.castShadow = false;
    mesh.receiveShadow = true;

    pagodaRoof.add(mesh);
  }

  const roofFaces = [
    'front',
    'back',
    'left',
    'right'
  ];

  roofFaces.forEach(buildTempleRoofFace);

  // Tạo đường cong trang trí
  function createRoofCurve(
    points,
    radius,
    material
  ) {
    const curve = new THREE.CatmullRomCurve3(
      points
    );

    const geometry = new THREE.TubeGeometry(
      curve,
      48,
      radius,
      10,
      false
    );

    const mesh = new THREE.Mesh(
      geometry,
      material
    );

    mesh.castShadow = false;
    mesh.receiveShadow = true;

    pagodaRoof.add(mesh);

    return mesh;
  }

  // Viền mái phía dưới
  for (const face of roofFaces) {
    const fasciaPoints = [];
    const bronzePoints = [];

    for (let i = 0; i <= 48; i++) {
      const point = getTempleRoofPoint(
        face,
        i / 48,
        0
      );

      fasciaPoints.push(
        new THREE.Vector3(
          point.x,
          point.y - 0.12,
          point.z
        )
      );

      bronzePoints.push(
        new THREE.Vector3(
          point.x,
          point.y - 0.255,
          point.z
        )
      );
    }

    createRoofCurve(
      fasciaPoints,
      0.165,
      roofFasciaMaterial
    );

    createRoofCurve(
      bronzePoints,
      0.027,
      roofBronzeMaterial
    );
  }

  // Bốn đường bờ nóc chạy xuống góc mái
  for (const face of ['front', 'back']) {
    for (const edge of [0, 1]) {
      const ridgePoints = [];

      for (let j = 0; j <= 36; j++) {
        const point = getTempleRoofPoint(
          face,
          edge,
          j / 36
        );

        point.y += 0.10;

        ridgePoints.push(point);
      }

      createRoofCurve(
        ridgePoints,
        0.145,
        roofRidgeMaterial
      );
    }
  }

  // Đường nóc chính
  const mainRidgePoints = [];

  for (let i = 0; i <= 40; i++) {
    const t = i / 40 * 2 - 1;

    mainRidgePoints.push(
      new THREE.Vector3(
        0,
        roofBaseY +
          roofRise +
          0.13 +
          Math.pow(Math.abs(t), 6) * 0.18,
        t * roofRidge
      )
    );
  }

  createRoofCurve(
    mainRidgePoints,
    0.21,
    roofRidgeMaterial
  );

  // Đầu đao cong tại bốn góc
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * roofWidth;
      const z = sz * roofDepth;

      const y = roofBaseY + 1.42;

      const tipPoints = [
        new THREE.Vector3(
          x - sx * 0.5,
          y - 0.12,
          z - sz * 0.5
        ),

        new THREE.Vector3(
          x,
          y,
          z
        ),

        new THREE.Vector3(
          x + sx * 0.32,
          y + 0.32,
          z + sz * 0.32
        ),

        new THREE.Vector3(
          x + sx * 0.48,
          y + 0.73,
          z + sz * 0.48
        )
      ];

      const tipCurve = new THREE.CatmullRomCurve3(tipPoints);
      const segments = 24;
      const sides = 10;
      const tipGeometry = new THREE.TubeGeometry(
        tipCurve, segments, 0.105, sides, false
      );

      const positions = tipGeometry.getAttribute('position');
      const center = new THREE.Vector3();
      const vertex = new THREE.Vector3();

      for (let ring = 0; ring <= segments; ring++) {
        const t = ring / segments;
        tipCurve.getPointAt(t, center);

        // Giữ chân đầu đao dày, thu dần về chóp.
        const scale = 1 - 0.94 * t * t;

        for (let side = 0; side <= sides; side++) {
          const index = ring * (sides + 1) + side;
          vertex.fromBufferAttribute(positions, index);
          vertex.sub(center).multiplyScalar(scale).add(center);
          positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
        }
      }

      tipGeometry.computeVertexNormals();

      const roofTip = new THREE.Mesh(tipGeometry, roofRidgeMaterial);
      roofTip.receiveShadow = true;
      pagodaRoof.add(roofTip);
    }
  }

  // ===== CÁC HÀNG NGÓI NỔI =====

  const roofRibMaterial =
    new THREE.MeshStandardMaterial({
      color: 0x454b46,
      roughness: 0.89,
      metalness: 0.0,
      envMapIntensity: 0.40
    });

  const roofRibVertices = [];
  const roofRibIndices = [];

  function addRoofRib(points) {
    const curve = new THREE.CatmullRomCurve3(
      points
    );

    const geometry = new THREE.TubeGeometry(
      curve,
      18,
      0.032,
      6,
      false
    );

    const positions = geometry.attributes.position;
    const offset = roofRibVertices.length / 3;

    for (let i = 0; i < positions.count; i++) {
      roofRibVertices.push(
        positions.getX(i),
        positions.getY(i),
        positions.getZ(i)
      );
    }

    const index = geometry.index;

    for (let i = 0; i < index.count; i++) {
      roofRibIndices.push(
        index.getX(i) + offset
      );
    }

    geometry.dispose();
  }

  for (const face of roofFaces) {
    const frontBack =
      face === 'front' || face === 'back';

    const halfSpan = frontBack
      ? roofWidth
      : roofDepth;

    const spacing = 0.37;

    for (
      let lateral = -halfSpan + 0.2;
      lateral < halfSpan;
      lateral += spacing
    ) {
      const points = [];

      const maxV = frontBack
        ? 1 - Math.abs(lateral) / roofWidth
        : Math.min(
            1,
            (roofDepth - Math.abs(lateral)) /
            (roofDepth - roofRidge)
          );

      if (maxV < 0.035) continue;

      for (let j = 0; j <= 18; j++) {
        const v = j / 18 * maxV * 0.995;

        const currentSpan = frontBack
          ? roofWidth * (1 - v)
          : roofDepth * (1 - v) + roofRidge * v;

        const u = (
          lateral / currentSpan + 1
        ) / 2;

        const point = getTempleRoofPoint(
          face,
          THREE.MathUtils.clamp(u, 0, 1),
          v
        );

        point.y += 0.035;

        points.push(point);
      }

      addRoofRib(points);
    }
  }

  const combinedRoofGeometry =
    new THREE.BufferGeometry();

  combinedRoofGeometry.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      roofRibVertices, 3
    )
  );

  combinedRoofGeometry.setIndex(roofRibIndices);
  combinedRoofGeometry.computeVertexNormals();

  const combinedRoofRibs = new THREE.Mesh(
    combinedRoofGeometry,
    roofRibMaterial
  );

  combinedRoofRibs.castShadow = false;
  combinedRoofRibs.receiveShadow = !useLightForest;

  // Tạm ẩn gờ ngói cũ ở chế độ mượt máy yếu để giảm tải bóng & hình học
  combinedRoofRibs.visible = performanceMode !== 'saver';

  pagodaRoof.add(combinedRoofRibs);

  // ===== BẢNG HIỆU CHÍNH ĐIỆN =====

  function createHallSignTexture(text) {
    const canvas = document.createElement('canvas');

    canvas.width = 1536;
    canvas.height = 384;

    const ctx = canvas.getContext('2d');

    const gradient = ctx.createLinearGradient(
      0, 0, 0, 384
    );

    gradient.addColorStop(0, '#321511');
    gradient.addColorStop(0.5, '#572019');
    gradient.addColorStop(1, '#2d120f');

    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 1536, 384);

    ctx.strokeStyle = '#bb9153';
    ctx.lineWidth = 8;

    ctx.strokeRect(
      18, 18, 1500, 348
    );

    ctx.strokeStyle = '#98703c';
    ctx.lineWidth = 3;

    ctx.strokeRect(
      35, 35, 1466, 314
    );

    for (const x of [125, 1411]) {
      ctx.save();

      ctx.translate(x, 192);

      ctx.strokeStyle = '#d8b274';
      ctx.lineWidth = 4;

      for (let i = 0; i < 8; i++) {
        ctx.rotate(Math.PI / 4);

        ctx.beginPath();

        ctx.moveTo(0, 0);

        ctx.bezierCurveTo(
          -22, -18,
          -14, -53,
          0, -68
        );

        ctx.bezierCurveTo(
          14, -53,
          22, -18,
          0, 0
        );

        ctx.stroke();
      }

      ctx.restore();
    }

    const gold = ctx.createLinearGradient(
      0, 90, 0, 300
    );

    gold.addColorStop(0, '#fff0bd');
    gold.addColorStop(0.5, '#e7bc73');
    gold.addColorStop(1, '#b7823d');

    ctx.font = 'bold 134px "Times New Roman", serif';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.shadowColor = '#160704';
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 8;

    ctx.fillStyle = gold;

    ctx.fillText(
      text,
      768,
      205,
      1100
    );

    const texture = new THREE.CanvasTexture(canvas);

    texture.colorSpace = THREE.SRGBColorSpace;

    texture.anisotropy = Math.min(
      8,
      renderer.capabilities.getMaxAnisotropy()
    );

    return texture;
  }

  const mainHallSign = new THREE.Group();

  mainHallSign.position.set(
    0, 7.18, 13.55
  );

  world.add(mainHallSign);

  const signWood = new THREE.MeshStandardMaterial({
    color: 0x461e14,
    roughness: 0.72
  });

  box(
    5.25, 1.38, 0.18,
    signWood,
    0, 0, 0,
    mainHallSign
  );

  const mainSignTexture =
    createHallSignTexture('CHÍNH ĐIỆN');

  const mainSignMaterial =
    new THREE.MeshBasicMaterial({
      map: mainSignTexture,
      toneMapped: false
    });

  const mainSignFace = new THREE.Mesh(
    new THREE.PlaneGeometry(5.1, 1.27),
    mainSignMaterial
  );

  mainSignFace.position.z = 0.095;

  mainHallSign.add(mainSignFace);

  for (const side of [-1, 1]) {
    cylinder(
      0.022,
      0.022,
      0.93,
      roofBronzeMaterial,
      side * 1.85,
      1.13,
      0,
      mainHallSign,
      10
    );
  }

  // ===== CỔNG TAM QUAN =====

  const entranceGate = new THREE.Group();

  entranceGate.position.set(0, 0, 34);

  world.add(entranceGate);

  function makeGateRoof(
    x,
    y,
    width,
    depth,
    height
  ) {
    const roof = pagodaRoof.clone(true);

    // ===== GATE ROOF SHADOW =====

    roof.traverse((child) => {
      if (!child.isMesh) return;

      if (child.material === roofTileMaterial) {
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });

    const sx = width / (roofWidth * 2);
    const sz = depth / (roofDepth * 2);
    const sy = height / roofRise;

    roof.scale.set(sx, sy, sz);

    roof.position.set(
      x,
      y - roofBaseY * sy,
      0
    );

    entranceGate.add(roof);

    return roof;
  }

  makeGateRoof(
    0,
    5.75,
    9.2,
    4.8,
    1.95
  );

  for (const side of [-1, 1]) {
    makeGateRoof(
      side * 5.85,
      4.35,
      5.9,
      4.1,
      1.25
    );
  }

  function makeGateColumn(x, z, height) {
    const foot = new THREE.Mesh(
      stoneBaseGeometry,
      pillarFootStone
    );

    foot.position.set(x, 0.01, z);
    foot.scale.set(0.85, 0.9, 0.85);

    foot.castShadow = true;
    foot.receiveShadow = true;

    entranceGate.add(foot);

    const gateShaft = cylinder(
      0.265,
      0.31,
      height - 0.38,
      lacqueredShaft,
      x,
      (height + 0.38) / 2,
      z,
      entranceGate,
      36
    );

    gateShaft.rotation.y = x * 1.37 + z * 0.73;

    cylinder(
      0.325,
      0.325,
      0.065,
      templeColumnBronze,
      x,
      0.49,
      z,
      entranceGate,
      32
    );

    cylinder(
      0.29,
      0.29,
      0.06,
      templeColumnBronze,
      x,
      height - 0.38,
      z,
      entranceGate,
      32
    );

    const capital = new THREE.Mesh(
      capitalGeometry,
      lacqueredCapital
    );

    capital.position.set(
      x,
      height - 0.32,
      z
    );

    capital.scale.set(
      0.68,
      0.78,
      0.68
    );

    entranceGate.add(capital);
  }

  for (const side of [-1, 1]) {
    for (const z of [-1.18, 1.18]) {
      makeGateColumn(
        side * 3.35,
        z,
        5.72
      );

      makeGateColumn(
        side * 8.15,
        z,
        4.32
      );
    }
  }

  for (const z of [-1.18, 1.18]) {
    box(
      7.55, 0.34, 0.38,
      templeColumnWood,
      0, 5.45, z,
      entranceGate
    );

    box(
      7.6, 0.045, 0.4,
      templeColumnBronze,
      0, 5.25, z,
      entranceGate
    );

    for (const side of [-1, 1]) {
      box(
        5.15, 0.28, 0.34,
        templeColumnWood,
        side * 5.75,
        4.12,
        z,
        entranceGate
      );

      box(
        5.15, 0.045, 0.36,
        templeColumnBronze,
        side * 5.75,
        3.95,
        z,
        entranceGate
      );
    }
  }

  for (const x of [
    -8.15, -3.35, 3.35, 8.15
  ]) {
    const height = Math.abs(x) > 5
      ? 4.12
      : 5.45;

    box(
      0.32, 0.32, 3.25,
      templeColumnWood,
      x, height, 0,
      entranceGate
    );
  }

  const gateSignTexture =
    createHallSignTexture('TIN LẮM TÂM LINH');

  const gateSignMaterial =
    new THREE.MeshBasicMaterial({
      map: gateSignTexture,
      toneMapped: false
    });

  box(
    5.7, 1.28, 0.18,
    signWood,
    0, 4.86, 1.43,
    entranceGate
  );

  const gateSign = new THREE.Mesh(
    new THREE.PlaneGeometry(5.56, 1.18),
    gateSignMaterial
  );

  gateSign.position.set(
    0, 4.86, 1.53
  );

  entranceGate.add(gateSign);

  for (const x of [-5.75, 0, 5.75]) {
    const width = x === 0 ? 5.85 : 3.8;

    box(
      width,
      0.055,
      2.8,
      templeColumnStone,
      x,
      0.012,
      0,
      entranceGate
    );
  }

  // ===== ĐÈN LỒNG LỤA TRUYỀN THỐNG =====

  const lanterns = [];
  const hangingLanterns = [];

  const lanternFrame = new THREE.MeshStandardMaterial({
    color: 0x70401f,
    roughness: 0.58,
    metalness: 0.28
  });

  const lanternGold = new THREE.MeshStandardMaterial({
    color: 0xc99748,
    roughness: 0.38,
    metalness: 0.65
  });

  const tasselMaterial = new THREE.MeshStandardMaterial({
    color: 0x9e231a,
    roughness: 0.95
  });

  // Tạo bề mặt lụa
  function createLanternSilk() {
    const size = 256;
    const fabric = document.createElement('canvas');
    const glow = document.createElement('canvas');
    fabric.width = fabric.height = size;
    glow.width = glow.height = size;

    const fabricCtx = fabric.getContext('2d');
    const glowCtx = glow.getContext('2d');
    const fabricPixels = fabricCtx.createImageData(size, size);
    const glowPixels = glowCtx.createImageData(size, size);

    for (let y = 0; y < size; y++) {
      const v = (y + 0.5) / size;
      const belly = Math.sin(Math.PI * v);
      const crossThread = Math.cos(2 * Math.PI * y / 4);

      for (let x = 0; x < size; x++) {
        const u = (x + 0.5) / size;
        const panel = 0.5 - 0.5 * Math.cos(2 * Math.PI * 16 * u);
        const longThread = Math.cos(2 * Math.PI * x / 4);
        const weave = 2.5 * crossThread + 1.5 * longThread;
        const i = (y * size + x) * 4;

        // Lụa màu hổ phách, đậm dần ở phần túm sát hai nắp.
        fabricPixels.data[i]     = 162 + 60 * belly + weave;
        fabricPixels.data[i + 1] =  70 + 61 * belly + weave;
        fabricPixels.data[i + 2] =  37 + 32 * belly + weave;
        fabricPixels.data[i + 3] = 255;

        // Lụa giữa hai nan nhận nhiều ánh sáng hơn phần sát nan.
        const light = Math.round(
          255 * (0.18 + 0.82 * belly) * (0.70 + 0.30 * panel)
        );
        glowPixels.data[i]     = light;
        glowPixels.data[i + 1] = light;
        glowPixels.data[i + 2] = light;
        glowPixels.data[i + 3] = 255;
      }
    }

    fabricCtx.putImageData(fabricPixels, 0, 0);
    glowCtx.putImageData(glowPixels, 0, 0);

    const colorMap = new THREE.CanvasTexture(fabric);
    colorMap.colorSpace = THREE.SRGBColorSpace;
    colorMap.wrapS = THREE.RepeatWrapping;

    const glowMap = new THREE.CanvasTexture(glow);
    glowMap.colorSpace = THREE.NoColorSpace;
    glowMap.wrapS = THREE.RepeatWrapping;

    return { colorMap, glowMap };
  }

  const { colorMap, glowMap } = createLanternSilk();

  const lanternSilk = new THREE.MeshStandardMaterial({
    map: colorMap,
    emissiveMap: glowMap,
    emissive: 0xffaa52,
    emissiveIntensity: 0.78,
    roughness: 0.94,
    metalness: 0,
    side: THREE.DoubleSide
  });

  // Hình dáng thân đèn
  const lanternProfile = [
    [0.155, -0.56],
    [0.240, -0.50],
    [0.335, -0.40],
    [0.405, -0.28],
    [0.448, -0.14],
    [0.460,  0.00],
    [0.448,  0.14],
    [0.405,  0.28],
    [0.335,  0.40],
    [0.240,  0.50],
    [0.155,  0.56]
  ];

  const lanternBodyGeometry = new THREE.LatheGeometry(
    lanternProfile.map(([r, y]) => new THREE.Vector2(r, y)),
    96
  );

  const silkPositions = lanternBodyGeometry.attributes.position;

  for (let i = 0; i < silkPositions.count; i++) {
    const x = silkPositions.getX(i);
    const y = silkPositions.getY(i);
    const z = silkPositions.getZ(i);
    const angle = Math.atan2(z, x);

    // Phồng nhất ở giữa hai nan, thu dần về hai nắp.
    const betweenRibs = Math.sin(8 * angle) ** 2;
    const belly = Math.max(0, 1 - (y / 0.56) ** 2);
    const scale = 1 + 0.035 * betweenRibs * belly;

    silkPositions.setXYZ(i, x * scale, y, z * scale);
  }

  lanternBodyGeometry.computeVertexNormals();

  // Dùng chung hình học của nan tre
  const ribCurve = new THREE.CatmullRomCurve3(
    lanternProfile.map(
      ([r, y]) => new THREE.Vector3(
        r + 0.004, y, 0
      )
    )
  );

  const ribGeometry = new THREE.TubeGeometry(
    ribCurve, 24, 0.006, 5, false
  );

  function makeSilkLantern(x, z) {
    const pivot = new THREE.Group();

    pivot.position.set(x, 7.96, z);

    world.add(pivot);

    // Dây treo
    cylinder(
      0.014, 0.014, 1.02,
      lanternFrame,
      0, -0.51, 0,
      pivot, 8
    );

    const lamp = new THREE.Group();

    lamp.position.y = -1.65;

    pivot.add(lamp);

    // Thân lụa
    const body = new THREE.Mesh(
      lanternBodyGeometry,
      lanternSilk
    );

    body.castShadow = false;
    body.receiveShadow = false;

    lamp.add(body);

    // 16 nan tre
    for (let i = 0; i < 16; i++) {
      const rib = new THREE.Mesh(
        ribGeometry,
        lanternFrame
      );

      rib.rotation.y = i * Math.PI * 2 / 16;
      lamp.add(rib);
    }

    // Nắp trên và dưới
    for (const side of [-1, 1]) {
      cylinder(
        0.185, 0.185, 0.075,
        lanternFrame,
        0, side * 0.57, 0,
        lamp, 32
      );

      cylinder(
        0.192, 0.192, 0.019,
        lanternGold,
        0, side * 0.545, 0,
        lamp, 32
      );

      cylinder(
        0.125, 0.125, 0.05,
        lanternGold,
        0, side * 0.625, 0,
        lamp, 24
      );
    }

    // Hạt trang trí
    sphere(
      0.055, lanternGold,
      0, -0.70, 0,
      1, 1.15, 1,
      lamp
    );

    // Tua rua: cùng buộc dưới hạt đồng, ngọn sợi rủ lệch nhẹ.
    const tasselCount = 10;
    const tieY = -0.748;

    for (let i = 0; i < tasselCount; i++) {
      const angle = i * Math.PI * 2 / tasselCount;
      const length = 0.25 + 0.055 * (0.5 + 0.5 * Math.sin(i * 2.4));
      const spread = 0.025 + 0.018 * (0.5 + 0.5 * Math.cos(i * 1.9));

      const top = new THREE.Vector3(
        Math.cos(angle) * 0.012,
        tieY,
        Math.sin(angle) * 0.012
      );

      const bottom = new THREE.Vector3(
        Math.cos(angle) * spread,
        tieY - length,
        Math.sin(angle) * spread
      );

      const midpoint = top.clone().lerp(bottom, 0.5);
      const upward = top.clone().sub(bottom);

      const thread = cylinder(
        0.009, 0.005, upward.length(),
        tasselMaterial,
        midpoint.x, midpoint.y, midpoint.z,
        lamp, 6
      );

      thread.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        upward.normalize()
      );
      thread.castShadow = false;
    }

    hangingLanterns.push({
      pivot,
      phase: x * 0.45 + z * 0.36
    });
  }

  for (const x of [-5.3, 5.3]) {
    for (const z of [-7, -1, 5, 11]) {
      makeSilkLantern(x, z);
    }
  }

  // Gộp 4 đèn lồng PointLight trong chính điện thành 1 nguồn sáng ấm trung tâm giúp PBR shader nhanh gấp ~3 lần
  const hallWarmLanternLight = new THREE.PointLight(0xffab56, 12.5, 17, 1.7);
  hallWarmLanternLight.position.set(0, 5.15, 0.5);
  hallWarmLanternLight.castShadow = false;
  world.add(hallWarmLanternLight);
  lanterns.push(hallWarmLanternLight);

  // ===== ĐÈN LỒNG CỔNG TAM QUAN =====

  function addEntranceLantern(x, y, z, scale) {
    const original = hangingLanterns[0]?.pivot;

    if (!original) return;

    const lantern = original.clone(true);
    const lightsToRemove = [];

    lantern.traverse(object => {
      if (object.isLight) {
        lightsToRemove.push(object);
      }
    });

    lightsToRemove.forEach(light => {
      light.removeFromParent();
    });

    lantern.position.set(x, y, z);

    lantern.scale.setScalar(scale);

    entranceGate.add(lantern);

    hangingLanterns.push({
      pivot: lantern,
      phase: x * 0.8 + z
    });
  }

  for (const side of [-1, 1]) {
    addEntranceLantern(
      side * 2.65,
      5.38,
      1.72,
      0.85
    );

    addEntranceLantern(
      side * 6.0,
      4.05,
      1.48,
      0.72
    );
  }

  if (groupDetails) {
    for (const {pivot} of hangingLanterns) {
      const lamp = pivot.children.find(child => child.isGroup && child.children.some(m => m.geometry === ribGeometry));
      if (lamp) detailStats.lanterns += batchDetails(THREE, lamp.children.slice(), tasselMaterial);
    }
  }

  // Brass incense burner in the front of the dais.
  const burner = new THREE.Group(); burner.position.set(0, 0.2, -5.6); world.add(burner);
  cylinder(0.62, 0.8, 0.45, mats.gold, 0, 0.45, 0, burner, 32);
  cylinder(0.72, 0.72, 0.16, mats.goldBright, 0, 0.72, 0, burner, 32);
  cylinder(0.08, 0.08, 0.9, mats.woodLight, 0, 1.28, 0, burner, 12);
  sphere(0.11, mats.redBright, 0, 1.76, 0, 1, 1, 1, burner);
  burner.visible = false;

  // Three ritual stations are modeled as actual sanctuary props, not flat HUD icons.
  // They sit just inside the side colonnade, within the fixed portrait camera frustum.
  const ritualStations = [];
  function makeRitualStation(x, z, kind) {
    const station = new THREE.Group();
    station.position.set(x, 0.16, z);
    station.userData.ritualKind = kind;
    station.userData.animation = {
      startedAt: 0, duration: 0,
      bellPivot: null, malletPivot: null, drum: null, fortuneDrum: null
    };
    world.add(station);
    // Bệ gỗ dùng chung cho chuông, mõ và ống xăm.
    // Nhóm station ở y = 0.16; đáy chân bệ hạ tới mặt sàn đá.
    box(1.52, 0.160, 1.42, daisDarkWood, 0, -0.184, 0, station);

    // Thân thu vào so với chân và mặt bệ để tạo đường bóng ở mép.
    box(1.46, 0.274, 1.36, daisWood,     0,  0.033, 0, station);

    // Vai bệ, chỉ đồng và mặt kê trên cùng.
    box(1.53, 0.040, 1.43, daisDarkWood, 0,  0.190, 0, station);
    box(1.54, 0.012, 1.44, daisBrass,    0,  0.216, 0, station);
    box(1.56, 0.068, 1.46, daisWood,     0,  0.256, 0, station);
    if (kind === 'bell') {
      // ===== TRADITIONAL TEMPLE BELL =====

      const bellBronze = new THREE.MeshStandardMaterial({
        map: agedBronzeMap,
        color: 0xe6d2ab,
        roughness: 0.56,
        metalness: 0.70,
        side: THREE.DoubleSide
      });

      const bellTrim = new THREE.MeshStandardMaterial({
        color: 0xb48a4c,
        roughness: 0.46,
        metalness: 0.8
      });

      const bellWood = new THREE.MeshStandardMaterial({
        color: 0x512719,
        roughness: 0.68
      });

      const bellDark = new THREE.MeshStandardMaterial({
        color: 0x352218,
        roughness: 0.75,
        metalness: 0.42
      });

      // Giá treo chuông
      for (const side of [-1, 1]) {
        const px = side * 0.64;

        box(
          0.13, 1.32, 0.15,
          bellWood,
          px, 0.95, 0,
          station
        );

        box(
          0.22, 0.09, 0.48,
          bellWood,
          px, 0.335, 0,
          station
        );

        box(
          0.155, 0.045, 0.175,
          bellTrim,
          px, 0.45, 0,
          station
        );

        box(
          0.155, 0.045, 0.175,
          bellTrim,
          px, 1.48, 0,
          station
        );
      }

      // Xà ngang
      box(
        1.58, 0.14, 0.2,
        bellWood,
        0, 1.64, 0,
        station
      );

      box(
        1.62, 0.035, 0.22,
        bellTrim,
        0, 1.725, 0,
        station
      );

      const bellPivot = new THREE.Group();
      bellPivot.position.set(0, 1.57, 0);
      station.add(bellPivot);

      // Quai treo
      const bellHook = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.105, 0.025, 12, 36
        ),
        bellTrim
      );

      bellHook.position.y = -0.1;
      bellPivot.add(bellHook);

      // Biên dạng chuông
      const bellProfile = [
        // Từ vòm trong xuống thành trong, vòng qua môi chuông rồi lên mặt ngoài.
        [0.000, -0.235],
        [0.100, -0.245],
        [0.205, -0.290],
        [0.270, -0.365],
        [0.298, -0.480],
        [0.312, -0.620],
        [0.326, -0.760],
        [0.345, -0.880],
        [0.374, -0.965],
        [0.401, -1.012],
        [0.419, -1.037],
        [0.433, -1.045],
        [0.46, -1.025],
        [0.465, -0.995],
        [0.445, -0.965],
        [0.405, -0.935],
        [0.375, -0.865],
        [0.355, -0.75],
        [0.342, -0.56],
        [0.33, -0.41],
        [0.312, -0.34],
        [0.28, -0.285],
        [0.23, -0.24],
        [0.16, -0.205],
        [0.085, -0.185],
        [0, -0.18]
      ].map(([r, y]) => new THREE.Vector2(r, y));

      const bellBody = new THREE.Mesh(
        new THREE.LatheGeometry(bellProfile, 80),
        bellBronze
      );

      bellBody.castShadow = true;
      bellBody.receiveShadow = true;
      bellPivot.add(bellBody);

      // Gờ nổi quanh thân
      function addBellRing(radius, y, thickness) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(
            radius, thickness, 10, 64
          ),
          bellTrim
        );

        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        bellPivot.add(ring);
      }

      addBellRing(0.452, -1.015, 0.014);
      addBellRing(0.412, -0.94, 0.009);
      addBellRing(0.37, -0.84, 0.009);
      addBellRing(0.364, -0.81, 0.006);
      addBellRing(0.34, -0.52, 0.008);
      addBellRing(0.337, -0.49, 0.006);
      addBellRing(0.311, -0.34, 0.009);

      // Núm đồng trang trí
      const bellStuds = new THREE.InstancedMesh(
        new THREE.SphereGeometry(0.024, 10, 8),
        bellTrim,
        48
      );

      const bellDummy = new THREE.Object3D();

      for (let row = 0; row < 3; row++) {
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI * 2 / 16;
          const radius = 0.343 + row * 0.005;

          bellDummy.position.set(
            Math.cos(angle) * radius,
            -0.58 - row * 0.075,
            Math.sin(angle) * radius
          );

          bellDummy.updateMatrix();

          bellStuds.setMatrixAt(
            row * 16 + i,
            bellDummy.matrix
          );
        }
      }

      bellStuds.instanceMatrix.needsUpdate = true;
      bellPivot.add(bellStuds);

      // Hạt chuông bên trong
      cylinder(
        0.018, 0.018, 0.61,
        bellDark,
        0, -0.57, 0,
        bellPivot, 12
      );

      sphere(
        0.075, bellDark,
        0, -0.91, 0,
        1, 1.25, 1,
        bellPivot
      );

      // Dùi gỗ đặt phía trước
      const bellMallet = cylinder(
        0.032, 0.032, 0.76,
        mats.woodLight,
        0, 0.355, 0.44,
        station, 16
      );

      bellMallet.rotation.z = Math.PI / 2;

      sphere(
        0.068, bellWood,
        -0.35, 0.355, 0.44,
        1.35, 1, 1,
        station
      );

      station.userData.animation.bellPivot = bellPivot;
    } else if (kind === 'woodfish') {
      // ===== TRADITIONAL WOODEN FISH =====

      const moCanvas = document.createElement('canvas');
      moCanvas.width = 1024;
      moCanvas.height = 512;

      const moCtx = moCanvas.getContext('2d');

      moCtx.fillStyle = '#803b20';
      moCtx.fillRect(0, 0, 1024, 512);

      // Thớ gỗ: có cụm sít, cụm thưa và vài đường sẫm chạy theo thân mõ.
      let grainSeed = 731;
      function nextGrain() {
        grainSeed = (Math.imul(grainSeed, 1664525) + 1013904223) >>> 0;
        return grainSeed / 4294967296;
      }

      for (let y = -16; y < 528; y += 1.3 + nextGrain() * 3.4) {
        const phase = y * 0.021;
        const dark = nextGrain() < 0.57;

        moCtx.beginPath();
        for (let x = 0; x <= 1024; x += 4) {
          const t = x / 1024 * Math.PI * 2;
          const wave =
            Math.sin(t + phase) * 7 +
            Math.sin(3 * t + phase * 0.6) * 2.5 +
            Math.sin(7 * t + phase) * 0.7;

          if (x === 0) moCtx.moveTo(x, y + wave);
          else moCtx.lineTo(x, y + wave);
        }

        moCtx.strokeStyle = dark
          ? `rgba(49,19,10,${0.09 + nextGrain() * 0.13})`
          : `rgba(224,153,94,${0.06 + nextGrain() * 0.10})`;
        moCtx.lineWidth = 0.55 + nextGrain() * 1.5;
        moCtx.stroke();
      }

      // Khe cộng hưởng phía trước
      moCtx.fillStyle = '#160a05';
      moCtx.beginPath();
      moCtx.ellipse(
        256, 264,
        145, 8,
        0, 0, Math.PI * 2
      );
      moCtx.fill();

      for (const x of [115, 397]) {
        moCtx.beginPath();
        moCtx.arc(x, 264, 13, 0, Math.PI * 2);
        moCtx.fill();
      }

      const moTexture = new THREE.CanvasTexture(moCanvas);
      moTexture.colorSpace = THREE.SRGBColorSpace;

      // Bản đồ độ cao riêng: mặt gỗ sáng, lòng khe thấp và tối.
      const grooveCanvas = document.createElement('canvas');
      grooveCanvas.width = moCanvas.width;
      grooveCanvas.height = moCanvas.height;
      const grooveCtx = grooveCanvas.getContext('2d');

      grooveCtx.fillStyle = '#ffffff';
      grooveCtx.fillRect(0, 0, grooveCanvas.width, grooveCanvas.height);

      function drawMoRecess(x, y, radiusX, radiusY) {
        grooveCtx.save();
        grooveCtx.translate(x, y);
        grooveCtx.scale(radiusX, radiusY);

        const depth = grooveCtx.createRadialGradient(0, 0, 0, 0, 0, 1);
        depth.addColorStop(0.00, '#242424');
        depth.addColorStop(0.62, '#303030');
        depth.addColorStop(0.83, '#858585');
        depth.addColorStop(1.00, '#ffffff');

        grooveCtx.fillStyle = depth;
        grooveCtx.beginPath();
        grooveCtx.arc(0, 0, 1, 0, Math.PI * 2);
        grooveCtx.fill();
        grooveCtx.restore();
      }

      // Khớp với tọa độ khe đã vẽ trong ảnh màu.
      grooveCtx.globalCompositeOperation = 'darken';
      drawMoRecess(256, 264, 150, 12);
      drawMoRecess(115, 264, 16, 16);
      drawMoRecess(397, 264, 16, 16);

      const moGrooveMap = new THREE.CanvasTexture(grooveCanvas);

      const moMaterial = new THREE.MeshStandardMaterial({
        map: moTexture,
        bumpMap: moGrooveMap,
        bumpScale: 0.012,
        roughness: 0.50,
        metalness: 0
      });

      const moVelvet = new THREE.MeshPhysicalMaterial({
        color: 0x741b2c,
        roughness: 0.96,
        metalness: 0,
        sheen: 0.55,
        sheenColor: new THREE.Color(0xa34b56),
        sheenRoughness: 0.85
      });

      const moTrim = new THREE.MeshStandardMaterial({
        color: 0xc39852,
        roughness: 0.52,
        metalness: 0.58
      });

      const moHandle = new THREE.MeshStandardMaterial({
        map: templeWoodDiffuse,
        color: 0xe2bd94,
        roughness: 0.58,
        metalness: 0
      });

      // Đệm nhung
      const moCushion = new THREE.Mesh(
        new THREE.SphereGeometry(0.57, 48, 24),
        moVelvet
      );

      moCushion.scale.set(1.12, 0.18, 0.92);
      moCushion.position.y = 0.39;
      moCushion.castShadow = true;
      moCushion.receiveShadow = true;
      station.add(moCushion);

      // Viền chỉ vàng quanh đệm
      const moBorder = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.56, 0.013, 10, 64
        ),
        moTrim
      );

      moBorder.rotation.x = Math.PI / 2;
      moBorder.scale.set(1.12, 0.92, 1);
      moBorder.position.y = 0.39;
      station.add(moBorder);

      // Thân mõ
      const moGeometry = new THREE.SphereGeometry(
        0.48, 80, 48
      );
      const moPosition = moGeometry.attributes.position;

      for (let i = 0; i < moPosition.count; i++) {
        const x = moPosition.getX(i);
        const y = moPosition.getY(i);
        const z = moPosition.getZ(i);
        const factor = 1 - y * 0.22;

        moPosition.setXYZ(
          i,
          x * factor,
          y,
          z * factor
        );
      }

      moGeometry.computeVertexNormals();

      const drum = new THREE.Mesh(
        moGeometry,
        moMaterial
      );

      drum.scale.set(1.13, 0.76, 0.94);
      drum.position.set(0, 0.795, 0);
      drum.castShadow = true;
      drum.receiveShadow = true;
      station.add(drum);

      // Vòng quai gỗ phía sau
      const moHook = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.15, 0.048, 16, 48
        ),
        moHandle
      );

      moHook.position.set(0, 0.91, -0.41);
      moHook.scale.set(1.25, 0.85, 1);
      moHook.castShadow = true;
      station.add(moHook);

      // Giá gỗ kê đuôi dùi trên mặt bệ; chốt đồng đi ngang qua cán.
      const malletPivot = new THREE.Group();
      malletPivot.position.set(0.65, 1.27, 0);
      station.add(malletPivot);

      const supportX = malletPivot.position.x;
      const axleY = malletPivot.position.y;
      const platformTop = 0.29;

      box(
        0.12, 0.055, 0.31,
        moHandle,
        supportX, platformTop + 0.0275, 0,
        station
      );

      const postBottom = platformTop + 0.055;
      const postTop = axleY + 0.04;
      const postHeight = postTop - postBottom;

      for (const z of [-0.085, 0.085]) {
        box(
          0.07, postHeight, 0.05,
          moHandle,
          supportX, postBottom + postHeight / 2, z,
          station
        );
      }

      const malletAxle = cylinder(
        0.025, 0.025, 0.25,
        moTrim,
        supportX, axleY, 0,
        station, 16
      );
      malletAxle.rotation.x = Math.PI / 2;

      const moStick = cylinder(
        0.032, 0.042, 0.71,
        moHandle,
        -0.32, 0, 0,
        malletPivot, 24
      );

      moStick.rotation.z = Math.PI / 2;

      // Đầu dùi
      sphere(
        0.11, moHandle,
        -0.65, 0, 0,
        1.08, 1, 1,
        malletPivot
      );

      // Viền đồng trên cán dùi
      const moStickRing = cylinder(
        0.045, 0.045, 0.035,
        moTrim,
        -0.51, 0, 0,
        malletPivot, 24
      );

      moStickRing.rotation.z = Math.PI / 2;

      malletPivot.rotation.z = -0.28;
      station.userData.animation.malletPivot = malletPivot;
      station.userData.animation.drum = drum;
    } else {
      // ===== TRADITIONAL FORTUNE STICK TUBE =====
      const fortuneDrum = new THREE.Group();
      fortuneDrum.position.set(0, 0.72, 0);
      station.add(fortuneDrum);

      const xamWood = new THREE.MeshStandardMaterial({
        color: 0xba5040,
        map: templeWoodDiffuse,
        normalMap: templeWoodNormal,
        normalScale: new THREE.Vector2(0.12, 0.12),
        roughnessMap: templeWoodRoughness,
        roughness: 0.72,
        metalness: 0,
        side: THREE.DoubleSide
      });

      // Chỉ lấy một phần màu vân để thân ống vẫn đọc ra là gỗ sơn son.
      xamWood.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <map_fragment>',
          `
          vec3 lacquerBase = diffuseColor.rgb;
          #include <map_fragment>
          diffuseColor.rgb = mix(lacquerBase, diffuseColor.rgb, 0.32);
          `
        );
      };

      xamWood.customProgramCacheKey = () => 'xam-lacquer-grain-v1';

      const xamGold = new THREE.MeshStandardMaterial({
        color: 0xb88a43,
        roughness: 0.43,
        metalness: 0.76
      });

      const xamInside = new THREE.MeshStandardMaterial({
        color: 0x32140b,
        roughness: 0.9,
        side: THREE.DoubleSide
      });

      const xamBamboo = new THREE.MeshStandardMaterial({
        color: 0xd9ad65,
        roughness: 0.74
      });

      const xamRed = new THREE.MeshStandardMaterial({
        color: 0xa51b12,
        roughness: 0.55
      });

      // Thân ống rỗng
      // Biên dạng đi từ chân ngoài lên miệng rồi vòng vào thành trong.
      const xamProfile = [
        [0.330, -0.430],
        [0.344, -0.425],
        [0.350, -0.409],
        [0.349, -0.385],
        [0.340, -0.365],
        [0.343, -0.280],
        [0.356,  0.290],
        [0.359,  0.370],
        [0.365,  0.400],
        [0.365,  0.421],
        [0.360,  0.432],
        [0.347,  0.438],
        [0.337,  0.434],
        [0.332,  0.424],
        [0.334,  0.403]
      ];

      const xamBody = new THREE.Mesh(
        new THREE.LatheGeometry(
          xamProfile.map(([radius, y]) => new THREE.Vector2(radius, y)),
          64
        ),
        xamWood
      );

      xamBody.castShadow = true;
      xamBody.receiveShadow = true;
      fortuneDrum.add(xamBody);

      // Lòng ống
      const xamInner = new THREE.Mesh(
        new THREE.CylinderGeometry(
          0.335, 0.315, 0.85, 64, 1, true
        ),
        xamInside
      );

      fortuneDrum.add(xamInner);

      // Đáy ống
      cylinder(
        0.34, 0.34, 0.05,
        xamInside,
        0, -0.405, 0,
        fortuneDrum, 64
      );

      // Các vòng đồng trang trí
      function addXamRing(radius, thickness, y) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(
            radius, thickness, 10, 64
          ),
          xamGold
        );

        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        fortuneDrum.add(ring);
      }

      addXamRing(0.348, 0.018, 0.43);
      addXamRing(0.358, 0.009, 0.35);
      addXamRing(0.356, 0.006, 0.31);
      addXamRing(0.343, 0.008, -0.31);
      addXamRing(0.341, 0.016, -0.41);

      // Que tre
      const xamCount = 36;

      const xamSticks = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.052, 1, 0.022),
        xamBamboo,
        xamCount
      );

      const xamTips = new THREE.InstancedMesh(
        new THREE.BoxGeometry(0.053, 0.09, 0.023),
        xamRed,
        xamCount
      );

      const xamDummy = new THREE.Object3D();

      for (let i = 0; i < xamCount; i++) {
        const angle = i * 2.399963;
        const radius = Math.sqrt(
          (i + 0.5) / xamCount
        ) * 0.215;

        const x = Math.cos(angle) * radius;
        const z = Math.sin(angle) * radius;

        const height =
          1.16 + Math.sin(i * 7.31) * 0.075;

        const tilt = 0.035 + radius * 0.27;

        const direction = new THREE.Vector3(
          Math.cos(angle) * tilt,
          1,
          Math.sin(angle) * tilt
        ).normalize();

        const base = new THREE.Vector3(x, -0.375, z);

        xamDummy.quaternion.setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          direction
        );

        xamDummy.rotateY(angle);

        xamDummy.position.copy(base)
          .addScaledVector(direction, height / 2);

        const widthScale = 0.92 + ((i * 7) % 11) * 0.014;

        xamDummy.scale.set(widthScale, height, 1);
        xamDummy.updateMatrix();
        xamSticks.setMatrixAt(i, xamDummy.matrix);

        // Đầu que sơn đỏ
        xamDummy.position.copy(base)
          .addScaledVector(direction, height + 0.045);

        xamDummy.scale.set(widthScale, 1, 1);
        xamDummy.updateMatrix();
        xamTips.setMatrixAt(i, xamDummy.matrix);
      }

      // Các sắc độ gần nhau để bó que vẫn giống tre cùng một bộ.
      const bambooTints = [
        0xfff5e3,
        0xe8cda7,
        0xf6e1bf,
        0xe3c49b,
        0xf3d5ad
      ];
      const tipTints = [0xffefe8, 0xe1c4b9, 0xf5d9cd];
      const stickTint = new THREE.Color();

      for (let i = 0; i < xamCount; i++) {
        stickTint.setHex(bambooTints[(i * 3) % bambooTints.length]);
        xamSticks.setColorAt(i, stickTint);

        stickTint.setHex(tipTints[i % tipTints.length]);
        xamTips.setColorAt(i, stickTint);
      }

      xamSticks.instanceColor.needsUpdate = true;
      xamTips.instanceColor.needsUpdate = true;
      xamSticks.instanceMatrix.needsUpdate = true;
      xamTips.instanceMatrix.needsUpdate = true;
      xamSticks.castShadow = true;
      xamTips.castShadow = true;

      fortuneDrum.add(xamSticks);
      fortuneDrum.add(xamTips);

      const selectedStickMatrix = new THREE.Matrix4();
      const selectedTipMatrix = new THREE.Matrix4();

      xamSticks.getMatrixAt(0, selectedStickMatrix);
      xamTips.getMatrixAt(0, selectedTipMatrix);

      fortuneDrum.userData.xamData = {
        sticks: xamSticks,
        tips: xamTips,
        stickMatrix: selectedStickMatrix,
        tipMatrix: selectedTipMatrix,
        tempMatrix: new THREE.Matrix4(),
        baseY: fortuneDrum.position.y
      };

      station.userData.animation.fortuneDrum = fortuneDrum;
    }
    ritualStations.push(station);
  }
  makeRitualStation(-3.75, -1.2, 'bell');
  makeRitualStation(3.75, -1.2, 'woodfish');
  makeRitualStation(3.75, -5.4, 'fortune');

  // Raycast the visible 3D props so the world itself becomes the ritual menu.
  // The existing ritual event bus remains the single source of action behavior.
  const interactiveStations = [...ritualStations];
  const ritualHitMeshes = [];
  const hitProxyMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const hitProxyBox = new THREE.Box3();
  const hitProxySize = new THREE.Vector3();
  const hitProxyCenter = new THREE.Vector3();
  for (const station of ritualStations) {
    const kind = station.userData.ritualKind;
    station.updateMatrixWorld(true);
    hitProxyBox.setFromObject(station);
    hitProxyBox.getSize(hitProxySize);
    hitProxyBox.getCenter(hitProxyCenter);
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(
        Math.max(hitProxySize.x, 0.8),
        Math.max(hitProxySize.y, 1.0),
        Math.max(hitProxySize.z, 0.8)
      ),
      hitProxyMaterial
    );
    proxy.position.copy(hitProxyCenter);
    proxy.userData.ritualKind = kind;
    world.add(proxy);
    ritualHitMeshes.push(proxy);
  }
  const ritualRaycaster = new THREE.Raycaster();
  const ritualPointer = new THREE.Vector2();
  let hoveredRitualStation = null;
  let pressedRitualStation = null;

  function ritualStationAtPointer(event) {
    if (isDressing || activeSeat || guestOffering) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ritualPointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1
    );
    ritualRaycaster.setFromCamera(ritualPointer, camera);
    const hits = ritualRaycaster.intersectObjects(ritualHitMeshes, false);
    for (const hit of hits) {
      const kind = hit?.object?.userData?.ritualKind;
      if (!kind) continue;
      if (carriedIncense && kind !== 'altarBurner') continue;
      const station = interactiveStations.find((item) => item.userData.ritualKind === kind);
      if (station) return station;
    }
    return null;
  }

  function triggerRitualStation(kind) {
    const station = ritualStations.find((item) => item.userData.ritualKind === kind);
    if (!station) return;
    const animation = station.userData.animation;
    animation.startedAt = performance.now();
    animation.duration =
      kind === 'bell' ? 1400 :
      kind === 'woodfish' ? 720 :
      3500;
  }

  function updateRitualStationAnimations(now) {
    for (const station of ritualStations) {
      const animation = station.userData.animation;
      if (!animation.startedAt) continue;
      const progress = Math.min(1, (now - animation.startedAt) / animation.duration);
      const fade = 1 - progress;
      if (animation.bellPivot) {
        animation.bellPivot.rotation.z =
          Math.sin(progress * Math.PI * 5) *
          0.115 *
          Math.exp(-progress * 3.2) *
          fade;
      }
      if (animation.malletPivot) {
        const p = Math.max(0, progress);

        let angle;

        if (p < 0.25) {
          // Nhấc dùi
          angle = -0.28 - 0.24 *
            Math.sin((p / 0.25) * Math.PI / 2);

        } else if (p < 0.45) {
          // Gõ xuống
          const t = (p - 0.25) / 0.20;
          angle = -0.52 * (1 - t * t);

        } else {
          // Dùi bật nhẹ trở lại
          const t = (p - 0.45) / 0.55;

          angle =
            -0.28 * (1 - Math.pow(1 - t, 3))
            - Math.sin(t * Math.PI * 3) *
              0.045 * (1 - t);
        }

        animation.malletPivot.rotation.z = angle;
      }
      if (animation.fortuneDrum) {
        const tube = animation.fortuneDrum;
        const data = tube.userData.xamData;

        if (data) {
          const p = Math.max(0, progress);

          const smooth = (x) => {
            x = Math.max(0, Math.min(1, x));
            return x * x * (3 - 2 * x);
          };

          // Nhấc ống xăm
          const lift =
            smooth(p / 0.12) *
            (1 - smooth((p - 0.52) / 0.15));

          // Lắc ống xăm
          const shake =
            smooth(p / 0.12) *
            (1 - smooth((p - 0.38) / 0.18));

          tube.position.y =
            data.baseY +
            lift * 0.17 +
            Math.sin(p * Math.PI * 22) * 0.025 * shake;

          tube.rotation.z =
            Math.sin(p * Math.PI * 18) * 0.23 * shake;

          tube.rotation.x =
            Math.sin(p * Math.PI * 12) * 0.12 * shake;

          tube.rotation.y =
            Math.sin(p * Math.PI * 8) * 0.08 * shake;

          // Một que xăm nhô lên
          const reveal =
            smooth((p - 0.48) / 0.20) *
            (1 - smooth((p - 0.86) / 0.14));

          const stickLift = reveal * 0.52;

          data.tempMatrix.copy(data.stickMatrix);
          data.tempMatrix.elements[13] += stickLift;

          data.sticks.setMatrixAt(0, data.tempMatrix);
          data.sticks.instanceMatrix.needsUpdate = true;

          data.tempMatrix.copy(data.tipMatrix);
          data.tempMatrix.elements[13] += stickLift;

          data.tips.setMatrixAt(0, data.tempMatrix);
          data.tips.instanceMatrix.needsUpdate = true;

          // Khôi phục trạng thái ban đầu
          if (p >= 1) {
            tube.position.y = data.baseY;
            tube.rotation.set(0, 0, 0);
          }
        }
      }
      if (progress >= 1) {
        animation.startedAt = 0;
        if (animation.bellPivot) animation.bellPivot.rotation.z = 0;
        if (animation.malletPivot)
          animation.malletPivot.rotation.z = -0.28;
        if (animation.drum) animation.drum.scale.y = 0.76;
      }
    }
  }

  function setHoveredRitualStation(station) {
    if (hoveredRitualStation === station) return;
    if (hoveredRitualStation) {
      const prevTarget = hoveredRitualStation.userData.hoverTarget || hoveredRitualStation;
      prevTarget.scale.setScalar(1);
    }
    hoveredRitualStation = station;
    if (hoveredRitualStation) {
      const nextTarget = hoveredRitualStation.userData.hoverTarget || hoveredRitualStation;
      nextTarget.scale.setScalar(hoveredRitualStation.userData.hoverScale || 1.045);
    }
    canvas.style.cursor = hoveredRitualStation ? 'pointer' : '';
  }

  function onWorldPointerMove(event) {
    if (!event.isPrimary || event.pointerType === 'touch' || orbitState.dragging || activePointers.size > 0) return;
    setHoveredRitualStation(ritualStationAtPointer(event));
  }

  function onWorldPointerDown(event) {
    if (isDressing) return;
    if (!event.isPrimary || event.button !== 0) return;
    pressedRitualStation = ritualStationAtPointer(event);
  }

  function walkToRitualStation(station) {
    const center = station.position;
    const player = guest.position;
    const candidates = [];

    // Tìm chỗ đứng quanh vật. Tâm vật có thể nằm trong vùng cản.
    for (const radius of [1.65, 2.05]) {
      for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        const x = center.x + Math.cos(angle) * radius;
        const z = center.z + Math.sin(angle) * radius;

        if (!isWalkable(x, z)) continue;

        // Tránh dừng cạnh đệm rồi hiện nhầm nút "Ngồi xuống".
        const nextToSeat = prayerSeats.some(seat =>
          Math.hypot(x - seat.position.x, z - seat.position.z) <= 0.95
        );
        if (nextToSeat) continue;

        candidates.push({
          x,
          z,
          distance: Math.hypot(x - player.x, z - player.z)
        });
      }
    }

    candidates.sort((a, b) => a.distance - b.distance);
    hasWalkTarget = false;
    walkRoute.length = 0;

    for (const goal of candidates) {
      if (!planWalkRoute(player, goal)) continue;

      walkTarget.set(goal.x, player.y, goal.z);
      held.clear();
      hasWalkTarget = true;
      return;
    }
  }

  function onWorldPointerUp(event) {
    if (orbitState.moved) {
      onWorldPointerCancel();
      return;
    }

    if (!event.isPrimary || event.button !== 0) return;
    const pressed = pressedRitualStation;
    pressedRitualStation = null;

    if (isDressing || activeSeat || guestOffering || !pressed) return;

    const station = ritualStationAtPointer(event);
    if (station !== pressed) return;

    const kind = station.userData.ritualKind;

    if (kind === 'incenseTray') {
      if (!carriedIncense) startIncenseAction('take');
      return;
    }

    if (kind === 'altarBurner') {
      if (carriedIncense) {
        startIncenseAction('offer');
      } else {
        startIncenseAction('take');
      }
      return;
    }

    if (carriedIncense) return;

    const distance = Math.hypot(
      guest.position.x - station.position.x,
      guest.position.z - station.position.z
    );

    if (distance >= stationReach || nearestHallAction() !== kind) {
      walkToRitualStation(station);
      return;
    }

    // Đi qua đúng handler của nút dưới màn hình.
    // Âm thanh, hoạt ảnh và sự kiện xin xăm chỉ chạy một lần.
    hallActionButton.click();
  }

  function onWorldPointerCancel() {
    pressedRitualStation = null;
  }

  function onWorldPointerLeave() {
    setHoveredRitualStation(null);
  }
  // Stylized human devotees replace the temporary animal crowd.
  // The avatar is deliberately built from lightweight Three.js geometry so it
  // is local, deterministic and does not depend on a third-party model host.
  const devotees = [];
  const devoteeAvatars = [];
  const allHumanAvatars = [];
  const previewParams = new URLSearchParams(
    location.search
  );

  function makeHumanAvatar(height = 1.55, hairStyle = 'long', model = 'original', npcLocks = null) {
    const isMaleModel = model === 'male';
    const root = new THREE.Group();
    // The altar is at -Z; turn the avatar away from the +Z camera so devotees face it.
    root.rotation.y = Math.PI;
    // Upper body pivots at the waist so the devotee bows naturally instead of
    // rotating the entire body around the feet (which makes the knees clip the floor).
    const upperBody = new THREE.Group();
    upperBody.position.y = 0.48;
    root.add(upperBody);
    const pink = new THREE.MeshStandardMaterial({
      color: 0xc9bba5,
      roughness: 0.95,
      metalness: 0
    });

    const denim = new THREE.MeshStandardMaterial({
      color: isMaleModel ? 0x383b37 : 0x493d35,
      roughness: 0.98,
      metalness: 0
    });
    const skin = new THREE.MeshStandardMaterial({color:0xf1c49a,roughness:0.82});
    const hair = new THREE.MeshStandardMaterial({color:0x39231d,roughness:0.9});
    const white = new THREE.MeshStandardMaterial({color:0xf2eee8,roughness:0.65});
    const shoeMaterial = new THREE.MeshStandardMaterial({
      color: isMaleModel ? 0x40372f : 0x594536,
      roughness: 0.94
    });
    // ===== ÁO LAM LIỀN THÂN =====

    const robeProfile = [
      [-0.125, 0.324],
      [-0.115, 0.327],
      [-0.080, 0.323],
      [ 0.000, 0.308],
      [ 0.100, 0.288],
      [ 0.200, 0.270],
      [ 0.280, 0.265],
      [ 0.360, 0.273],
      [ 0.430, 0.284],
      [ 0.490, 0.288],
      [ 0.535, 0.274],
      [ 0.575, 0.235],
      [ 0.605, 0.175],
      [ 0.625, 0.115]
    ];

    const robeGeometry = new THREE.LatheGeometry(
      robeProfile.map(([y, r]) =>
        new THREE.Vector2(r, y - 0.40)
      ),
      48
    );

    // Tạo nếp vải nhẹ ở phần dưới áo
    const robePos = robeGeometry.attributes.position;

    for (let i = 0; i < robePos.count; i++) {
      const x = robePos.getX(i);
      const y = robePos.getY(i);
      const z = robePos.getZ(i);

      const angle = Math.atan2(z, x);

      const strength = THREE.MathUtils.clamp(
        (-y - 0.05) / 0.48,
        0,
        1
      );

      const fold =
        1 +
        Math.sin(angle * 10) * 0.012 * strength +
        Math.sin(angle * 6) * 0.008 * strength;

      robePos.setXYZ(
        i,
        x * fold,
        y,
        z * fold * 0.72
      );
    }

    robeGeometry.computeVertexNormals();

    const torso = new THREE.Mesh(
      robeGeometry,
      pink
    );

    torso.position.y = 0.40;
    torso.castShadow = true;
    torso.receiveShadow = true;
    if (isMaleModel) {
      torso.scale.x = 1.06;
    }
    upperBody.add(torso);

    // ===== CHẤT LIỆU CHI TIẾT ÁO =====

    const robeTrimMaterial = new THREE.MeshStandardMaterial({
      color: 0xb6ad91,
      roughness: 0.95
    });

    const collarMaterial = new THREE.MeshStandardMaterial({
      color: 0xe5dfca,
      roughness: 0.94
    });

    const buttonMaterial = new THREE.MeshStandardMaterial({
      color: 0x796044,
      roughness: 0.76
    });

    const robeTrim = new THREE.Mesh(
      new THREE.TorusGeometry(
        0.324, 0.006, 8, 48
      ),
      robeTrimMaterial
    );

    robeTrim.rotation.x = Math.PI / 2;
    robeTrim.position.y = -0.505;
    robeTrim.scale.y = 0.72;

    torso.add(robeTrim);

    // Hàm tạo đường may cong
    function createRobeLine(points, radius, material) {
      const curve = new THREE.CatmullRomCurve3(
        points.map(([x, y, z]) =>
          new THREE.Vector3(x, y - 0.40, z)
        )
      );

      const mesh = new THREE.Mesh(
        new THREE.TubeGeometry(
          curve, 24, radius, 8, false
        ),
        material
      );

      mesh.castShadow = false;
      torso.add(mesh);

      return mesh;
    }

    if (isMaleModel) {
      // Cổ đứng thấp, ôm quanh chân cổ.
      const standCollar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.118, 0.148, 0.062, 32, 1, true),
        collarMaterial
      );

      standCollar.scale.z = 0.80;
      standCollar.position.y = 0.225;
      torso.add(standCollar);

      // Đường cài nối chân cổ với hàng khuy hiện có.
      createRobeLine([
        [0.000, 0.620, 0.105],
        [0.022, 0.570, 0.155],
        [0.058, 0.500, 0.197],
        [0.075, 0.395, 0.201]
      ], 0.008, robeTrimMaterial);
    } else {
      createRobeLine([
        [-0.130, 0.598, 0.093],
        [-0.105, 0.555, 0.167],
        [-0.050, 0.510, 0.203],
        [ 0.000, 0.460, 0.212],
        [ 0.075, 0.395, 0.201]
      ], 0.014, collarMaterial);

      createRobeLine([
        [0.130, 0.598, 0.093],
        [0.105, 0.555, 0.167],
        [0.055, 0.510, 0.203],
        [0.000, 0.460, 0.212]
      ], 0.014, collarMaterial);
    }

    // Đường nẹp áo
    createRobeLine([
      [0.075, 0.395, 0.201],
      [0.075, 0.300, 0.190],
      [0.075, 0.180, 0.193],
      [0.075, 0.050, 0.213],
      [0.075, -0.095, 0.231]
    ], 0.005, robeTrimMaterial);

    // Khuy áo truyền thống
    for (const [y, z] of [
      [0.365, 0.204],
      [0.265, 0.195],
      [0.165, 0.202],
      [0.065, 0.216]
    ]) {
      sphere(
        0.013,
        buttonMaterial,
        0.075, y - 0.40, z,
        1, 1, 0.65,
        torso
      );
    }

    const head = new THREE.Group(); head.position.set(0,0.80,0.02); upperBody.add(head);
    sphere(0.27,skin,0,0,0,0.88,1.08,0.78,head);
    // ===== TÓC NHÂN VẬT =====

    hair.color.setHex(0x281b19);

    hair.roughness = 0.58;

    hair.metalness = 0.0;

    hair.envMapIntensity = 0.65;

    const hairHighlight =
      new THREE.MeshStandardMaterial({
        color: 0x402925,

        roughness: 0.54,

        metalness: 0.0,

        envMapIntensity: 0.72
      });

    // Phần tóc ôm đầu
    const hairCap = sphere(
      0.285, hair,
      0, 0.105, -0.065,
      1.02, 1.08, 0.91,
      head
    );

    // Tạo lọn tóc cong và thu nhỏ dần ở đuôi
    function createHairLock(points, radius, material) {
      const curve = new THREE.CatmullRomCurve3(
        points.map(p => new THREE.Vector3(...p))
      );

      const geometry = new THREE.TubeGeometry(
        curve, 14, radius, 8, false
      );

      const positions = geometry.attributes.position;
      const center = new THREE.Vector3();
      const vertex = new THREE.Vector3();

      for (let i = 0; i <= 14; i++) {
        const t = i / 14;

        curve.getPointAt(t, center);

        const taper =
          1 - 0.68 * Math.pow(t, 3.2);

        for (let j = 0; j <= 8; j++) {
          const index = i * 9 + j;

          vertex.fromBufferAttribute(positions, index);
          vertex.sub(center).multiplyScalar(taper).add(center);

          positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
        }
      }

      positions.needsUpdate = true;
      geometry.computeVertexNormals();

      const lock = new THREE.Mesh(geometry, material);
      lock.castShadow = true;
      lock.receiveShadow = true;

      head.add(lock);
      npcLocks?.push(lock);
      return lock;
    }

    if (hairStyle === 'long') {
      // ===== SOFT LAYERED HAIR =====

      sphere(
        0.245,
        hair,
        0, -0.17, -0.135,
        1.01, 1.32, 0.72,
        head
      );

      // Lớp tóc chính

      for (let i = -5; i <= 5; i++) {
        const x = i * 0.041;

        const length =
          0.61
          - Math.abs(i) * 0.022
          + Math.sin(i * 1.65) * 0.018;

        const wave = Math.sin(i * 1.35) * 0.022;

        createHairLock([
          [x * 0.48, 0.23, -0.17],
          [x * 0.87, 0.09, -0.245],
          [x * 1.04, -0.10, -0.275],
          [x * 1.12 + wave, -0.29, -0.255],
          [x * 1.15 + wave, -0.43, -0.235],
          [
            x * 1.13 + wave * 1.5,
            -length,
            -0.25 + Math.cos(i) * 0.025
          ]
        ], 0.049, i % 4 === 0
          ? hairHighlight
          : hair
        );
      }

      // Lớp tóc bên ngoài

      for (let i = -3; i <= 3; i++) {
        const x = i * 0.055;

        createHairLock([
          [x * 0.45, 0.19, -0.22],
          [x * 0.85, 0.02, -0.285],
          [x, -0.16, -0.30],
          [x * 1.12, -0.32, -0.28],
          [
            x * 1.25,
            -0.46 + Math.abs(i) * 0.024,
            -0.265
          ]
        ], 0.032, hair);
      }

      // ===== LOTUS HAIR ACCESSORY =====

      const lotusClip = new THREE.Group();

      lotusClip.position.set(
        0.135,
        0.035,
        -0.315
      );

      lotusClip.rotation.z = -0.22;

      head.add(lotusClip);

      const clipPetalMaterial =
        new THREE.MeshStandardMaterial({
          color: 0xf2b8b5,
          roughness: 0.48,
          metalness: 0.08
        });

      const clipGoldMaterial =
        new THREE.MeshStandardMaterial({
          color: 0xd8ad58,
          roughness: 0.38,
          metalness: 0.65
        });

      const clipPetalGeometry =
        new THREE.SphereGeometry(
          1, 12, 8
        );

      for (let i = 0; i < 7; i++) {
        const angle = i / 7 * Math.PI * 2;

        const petal = new THREE.Mesh(
          clipPetalGeometry,
          clipPetalMaterial
        );

        petal.scale.set(
          0.014,
          0.032,
          0.009
        );

        petal.position.set(
          Math.sin(angle) * 0.025,
          Math.cos(angle) * 0.025,
          0
        );

        petal.rotation.z = -angle;

        lotusClip.add(petal);
      }

      const clipCenter = new THREE.Mesh(
        new THREE.SphereGeometry(
          0.017, 12, 8
        ),
        clipGoldMaterial
      );

      clipCenter.position.z = -0.012;

      lotusClip.add(clipCenter);

      // Tóc mai hai bên khuôn mặt

      for (const side of [-1, 1]) {
        createHairLock([
          [side * 0.155, 0.230, 0.090],
          [side * 0.225, 0.090, 0.105],
          [side * 0.235, -0.045, 0.115],
          [side * 0.220, -0.130, 0.130],
          [side * 0.205, -0.205, 0.145]
        ], 0.043, hair);

        createHairLock([
          [side * 0.185, 0.15, 0.045],
          [side * 0.250, 0.02, 0.035],
          [side * 0.255, -0.17, 0.025],
          [side * 0.245, -0.31, 0.065]
        ], 0.031, hair);
      }
    }

    if (hairStyle === 'bun') {
      // Tóc búi thấp
      sphere(
        0.22, hair,
        0, -0.03, -0.13,
        1.08, 1.05, 0.76,
        head
      );

      sphere(
        0.135, hair,
        0, -0.075, -0.315,
        1.08, 0.95, 0.95,
        head
      );

      // Trâm cài tóc
      const pin = cylinder(
        0.012, 0.015, 0.35,
        mats.gold,
        0, -0.035, -0.34,
        head, 10
      );

      pin.rotation.z = 1.2;

      sphere(
        0.035, mats.goldBright,
        0.155, 0.025, -0.34,
        1, 1, 1,
        head
      );
    }

    if (hairStyle === 'short') {
      // Tóc ngắn ôm gáy
      sphere(
        0.235, hair,
        0, -0.025, -0.105,
        1.08, 0.9, 0.89,
        head
      );

      for (let i = -3; i <= 3; i++) {
        const x = i * 0.052;

        createHairLock([
          [x * 0.6, 0.19, -0.18],
          [x, 0.02, -0.245],
          [x * 1.05, -0.15, -0.19],
          [x, -0.20 + 0.01 * Math.abs(i), -0.12]
        ], 0.044, hair);
      }
    }

    // ===== KHUÔN MẶT CHIBI =====

    skin.color.setHex(0xffd2ae);
    skin.roughness = 0.86;

    sphere(
      0.25, skin,
      0, 0.015, 0.055,
      0.96, 1.02, 0.81,
      head
    );

    const irisMaterial = new THREE.MeshStandardMaterial({
      color: 0x44302a,
      roughness: 0.55,
      metalness: 0
    });

    const sparkleMaterial = new THREE.MeshBasicMaterial({
      color: 0xfffaf0
    });

    const blushMaterial = new THREE.MeshStandardMaterial({
      color: 0xef9486,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      roughness: 1
    });

    const lipMaterial = new THREE.MeshStandardMaterial({
      color: 0x984e46,
      roughness: 0.9
    });

    if (isMaleModel && hairStyle === 'short') {
      // Thu gọn hai bên và chải mái chéo để lộ một bên trán.
      hairCap.scale.x *= 0.96;

      createHairLock([
        [-0.095, 0.305, 0.105],
        [-0.045, 0.280, 0.175],
        [ 0.060, 0.245, 0.195],
        [ 0.160, 0.185, 0.155]
      ], 0.054, hair);

      createHairLock([
        [-0.115, 0.280, 0.105],
        [-0.150, 0.240, 0.145],
        [-0.184, 0.185, 0.145],
        [-0.205, 0.135, 0.112]
      ], 0.039, hair);
    } else {
      for (const side of [-1, 1]) {
        createHairLock([
          [side * 0.025, 0.32, 0.09],
          [side * 0.075, 0.265, 0.175],
          [side * 0.145, 0.205, 0.19],
          [side * 0.205, 0.105, 0.13]
        ], 0.061, hair);
      }

      createHairLock([
        [-0.085, 0.30, 0.12],
        [-0.035, 0.255, 0.195],
        [0.035, 0.215, 0.228],
        [0.105, 0.16, 0.215]
      ], 0.046, hair);
    }

    const eyeWhites = [];
    const eyePupils = [];
    const eyebrows = [];

    for (const side of [-1, 1]) {
      const eyeGroup = new THREE.Group();

      eyeGroup.position.set(
        side * 0.098,
        0.028,
        0.236
      );

      head.add(eyeGroup);

      const sclera = sphere(
        0.042, white,
        0, 0, 0,
        1, 1, 0.37,
        eyeGroup
      );

      const pupil = sphere(
        0.035, irisMaterial,
        0, 0, 0.014,
        0.91, 1, 0.52,
        eyeGroup
      );

      // Điểm phản chiếu trong mắt
      sphere(
        0.0095, sparkleMaterial,
        -0.011, 0.012, 0.015,
        1, 1, 1,
        pupil
      );

      sphere(
        0.0045, sparkleMaterial,
        0.011, -0.009, 0.017,
        1, 1, 1,
        pupil
      );

      eyeWhites.push(sclera);
      eyePupils.push(pupil);

      // Lông mày
      const brow = sphere(
        0.047, hair,
        side * 0.097, 0.105, 0.222,
        1.02, 0.14, 0.18,
        head
      );

      if (isMaleModel) {
        brow.scale.x *= 1.10;
        brow.scale.y *= 1.35;
      }

      brow.rotation.z = -side * 0.12;

      eyebrows.push({
        mesh: brow,
        side
      });

      // Má hồng
      const cheek = sphere(
        0.047, blushMaterial,
        side * 0.153, -0.042, 0.205,
        1.05, 0.48, 0.16,
        head
      );

      cheek.rotation.y = side * 0.58;
      cheek.castShadow = false;

      // Tai
      sphere(
        0.044, skin,
        side * 0.235, -0.018, 0.025,
        0.7, 1, 0.65,
        head
      );
    }

    // Mũi nhỏ
    sphere(
      0.018, skin,
      0, -0.035, 0.251,
      0.83, 0.7, 0.65,
      head
    );

    // Nụ cười cong nhẹ
    const smileCurve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.041, 0.008, 0),
      new THREE.Vector3(0, -0.024, 0.005),
      new THREE.Vector3(0.041, 0.008, 0)
    );

    const smile = new THREE.Mesh(
      new THREE.TubeGeometry(
        smileCurve, 18, 0.0065, 8, false
      ),
      lipMaterial
    );

    smile.position.set(0, -0.082, 0.246);
    head.add(smile);
    const leftArm = new THREE.Group(); leftArm.position.set(-0.29,0.57,0); upperBody.add(leftArm);
    const rightArm = new THREE.Group(); rightArm.position.set(0.29,0.57,0); upperBody.add(rightArm);
    if (isMaleModel) {
      leftArm.position.x = -0.31;
      rightArm.position.x = 0.31;
    }
    const leftHand = new THREE.Group(); leftHand.position.set(0,-0.43,0.02); leftArm.add(leftHand);
    const rightHand = new THREE.Group(); rightHand.position.set(0,-0.43,0.02); rightArm.add(rightHand);
    for(const [pivot,side,hand] of [[leftArm,-1,leftHand],[rightArm,1,rightHand]]){
      // Tay áo bo tròn ở vai
      const sleeveProfile = [
        new THREE.Vector2(0.105, -0.405),
        new THREE.Vector2(0.110, -0.390),
        new THREE.Vector2(0.108, -0.340),
        new THREE.Vector2(0.100, -0.240),
        new THREE.Vector2(0.096, -0.150),
        new THREE.Vector2(0.098, -0.080),
        new THREE.Vector2(0.093, -0.040),
        new THREE.Vector2(0.078, -0.005),
        new THREE.Vector2(0.055, 0.018),
        new THREE.Vector2(0.025, 0.030),
        new THREE.Vector2(0.000, 0.033)
      ];

      const sleeve = new THREE.Mesh(
        new THREE.LatheGeometry(
          sleeveProfile, 32
        ),
        pink
      );

      sleeve.rotation.z = side * 0.10;
      sleeve.position.x = -side * 0.025;

      sleeve.castShadow = true;
      sleeve.receiveShadow = true;

      pivot.add(sleeve);

      // Viền cổ tay áo
      const cuff = new THREE.Mesh(
        new THREE.TorusGeometry(
          0.106, 0.005, 8, 32
        ),
        robeTrimMaterial
      );

      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.388;

      sleeve.add(cuff);
      // Small articulated palms and separated fingers keep the prayer gesture readable at scene scale.
      sphere(0.064,skin,0,-0.025,0,0.92,1.18,0.48,hand);
      for(let finger=0;finger<4;finger++){
        const x=(finger-1.5)*0.027;
        cylinder(0.011,0.014,0.105,skin,x,0.075,0,hand,8);
        sphere(0.013,skin,x,0.128,0,0.85,0.9,0.85,hand);
      }
      sphere(0.025,skin,side*0.066,-0.005,0.008,0.9,1.2,0.9,hand);
    }
    const leftLeg = new THREE.Group(); leftLeg.position.set(-0.13,0.48,0); root.add(leftLeg);
    const rightLeg = new THREE.Group(); rightLeg.position.set(0.13,0.48,0); root.add(rightLeg);
    const leftKnee = new THREE.Group(); leftKnee.position.y = -0.24; leftLeg.add(leftKnee);
    const rightKnee = new THREE.Group(); rightKnee.position.y = -0.24; rightLeg.add(rightKnee);
    const leftFoot = new THREE.Group(); leftFoot.position.y = -0.24; leftKnee.add(leftFoot);
    const rightFoot = new THREE.Group(); rightFoot.position.y = -0.24; rightKnee.add(rightFoot);
    for(const [upper,lower,foot,side] of [[leftLeg,leftKnee,leftFoot,-1],[rightLeg,rightKnee,rightFoot,1]]){
      cylinder(0.105,0.12,0.25,denim,0,-0.12,0,upper,12);
      cylinder(0.095, isMaleModel ? 0.103 : 0.11, 0.25, denim, 0, -0.12, 0, lower, 12);
      const shoe = sphere(
        0.13,
        shoeMaterial,
        0, -0.025, 0.09,
        1.12, 0.48, 1.65,
        foot
      );
      shoe.rotation.y=side*0.04;
    }
    root.scale.setScalar(height/1.72);
    const avatar = {
      root, upperBody, torso, head, eyeWhites, eyePupils, eyebrows, smile, leftArm, rightArm, leftHand, rightHand, leftLeg, rightLeg, leftKnee, rightKnee, leftFoot, rightFoot,
      phase: Math.random() * Math.PI * 2,
      gltfRoot: null, gltfMixer: null, gltfActions: null, gltfActionName: null,
      gltfLastTime: 0, gltfRig: null, bowing: false, bowAmount: 0, kneeling: false, kneelBlend: 0, giftReactionStartedAt: 0, giftReactionUntil: 0, giftReactionProfile: { tier: 'small', intensity: 0.55, bowAmount: 0.08, durationMs: 1800 }
    };
    allHumanAvatars.push(avatar);
    return avatar;
  }

  function playGLTFHumanAction(avatar, mode) {
    if (!avatar.gltfMixer || !avatar.gltfActions) return false;
    const clip = avatar.gltfActions[mode] || (mode !== 'idle' ? avatar.gltfActions.idle : null);
    if (!clip) {
      // Do not leave a previous walk/bow action running when this rig has no
      // clip for the requested state and no idle clip to fall back to.
      avatar.gltfCurrentAction?.stopFading().fadeOut(0.18);
      avatar.gltfCurrentAction = null;
      avatar.gltfCurrentClip = null;
      avatar.gltfActionName = null;
      return false;
    }
    const isBow = mode === 'bow' && clip === avatar.gltfActions.bow;
    const current = avatar.gltfCurrentAction;
    if (current && avatar.gltfCurrentClip === clip) {
      // Several state names can resolve to the same idle clip. Cancel any
      // interrupted fade before reusing the action, or it may keep fading out.
      current.stopFading().setEffectiveWeight(1);
      current.setLoop(isBow ? THREE.LoopOnce : THREE.LoopRepeat, isBow ? 1 : Infinity);
      current.clampWhenFinished = isBow;
      avatar.gltfActionName = mode;
      return true;
    }
    const next = avatar.gltfMixer.clipAction(clip);
    // Actions are cached by the mixer. A quick A -> B -> A transition can
    // otherwise reuse an action that still has a previous fade scheduled.
    next.stopFading().setEffectiveWeight(1);
    if (isBow) {
      next.setLoop(THREE.LoopOnce, 1);
      next.clampWhenFinished = true;
    } else {
      next.setLoop(THREE.LoopRepeat, Infinity);
      next.clampWhenFinished = false;
    }
    next.reset().fadeIn(0.18).play();
    if (current && current !== next) current.stopFading().fadeOut(0.18);
    avatar.gltfCurrentAction = next;
    avatar.gltfCurrentClip = clip;
    avatar.gltfActionName = mode;
    return true;
  }

  function applyHumanBow(avatar, amount, kneelBlend = 0) {
    avatar.bowing = amount > 0.035;
    avatar.bowAmount = amount;
    if (avatar.gltfRoot) {
      if (avatar.gltfActions?.bow) return;
      const rig = avatar.gltfRig;
      if (rig?.spine) {
        rig.spine.rotation.x = rig.spineRest.x - amount * 0.46;
      }
      if (rig?.neck) {
        rig.neck.rotation.x = rig.neckRest.x - amount * 0.12;
      }
      if (rig?.head) {
        rig.head.rotation.x = rig.headRest.x + amount * 0.16;
      }
      if (rig?.leftArm) rig.leftArm.rotation.z = rig.leftArmRest.z + amount * 0.22;
      if (rig?.rightArm) rig.rightArm.rotation.z = rig.rightArmRest.z - amount * 0.22;
      return;
    }
    const upperPose = getHumanUpperPose({ kneelBlend, bowAmount: amount });
    avatar.upperBody.rotation.x = upperPose.torsoLean;
    avatar.head.rotation.x = upperPose.headCounter;
    avatar.leftArm.rotation.x = upperPose.armReach;
    avatar.rightArm.rotation.x = upperPose.armReach;
    avatar.leftArm.rotation.z = upperPose.armOpen;
    avatar.rightArm.rotation.z = -upperPose.armOpen;
    avatar.leftHand.rotation.z = -upperPose.armOpen * 0.18;
    avatar.rightHand.rotation.z = upperPose.armOpen * 0.18;
  }

  async function upgradeDevoteesFromGLB() {
    try {
      const [{ loadGLTFAsset }, { clone }, { findBestAnimationClip }] = await Promise.all([
        import('./three-model-loader.js'),
        import('three/addons/utils/SkeletonUtils.js'),
        import('./three-animation-utils.js')
      ]);
      const asset = await loadGLTFAsset('/assets/models/devotee-selected.glb', {
        targetHeight: 1.72,
        centerXZ: true
      });
      if (disposed) { asset.dispose(); return; }
      // SkeletonUtils.clone shares immutable geometry/material/texture resources
      // with the source GLB. Keep that source attached but hidden so the single
      // scene-level disposer owns both source and avatar clones without leaks.
      asset.root.visible = false;
      world.add(asset.root);
      const animations = asset.animations || [];
      const gltfActions = findBestAnimationClip(animations);
      const replacements = allHumanAvatars.map(() => clone(asset.root));
      for (const [avatarIndex, avatar] of allHumanAvatars.entries()) {
        // Keep procedural fallback nodes attached but hidden: their primitive
        // geometry/materials may be shared with the sanctuary's cached meshes.
        // Scene teardown owns and releases these resources exactly once.
        for (const child of avatar.root.children) child.visible = false;
        const model = replacements[avatarIndex];
        avatar.root.add(model);
        avatar.gltfRoot = model;
        avatar.gltfActions = gltfActions;
        avatar.gltfMixer = animations.length ? new THREE.AnimationMixer(model) : null;
        avatar.gltfActionName = null;
        avatar.gltfCurrentAction = null;
        avatar.gltfCurrentClip = null;
        avatar.gltfLastTime = 0;
        avatar.gltfWalkBlend = 0;
        const bones = {};
        const normalizedBoneName = (value) => (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        const boneAliases = {
          spine: ['spine', 'spine01', 'spine1', 'spine02', 'spine2', 'chest', 'upperbody', 'jbipcspine', 'jbipcchest'],
          neck: ['neck', 'jbipcneck'],
          head: ['head', 'jbipchead'],
          leftArm: ['leftupperarm', 'leftarm', 'upperarmleft', 'armleft', 'upperarml', 'arml', 'lupperarm', 'larm', 'jbiplupperarm'],
          rightArm: ['rightupperarm', 'rightarm', 'upperarmright', 'armright', 'upperarmr', 'armr', 'rupperarm', 'rarm', 'jbiprupperarm'],
          leftLeg: ['leftupperleg', 'leftupleg', 'leftthigh', 'leftleg', 'upperlegleft', 'thighleft', 'upperlegl', 'thighl', 'legl', 'lupperleg', 'lthigh', 'lleg', 'jbiplupperleg'],
          leftKnee: ['leftlowerleg', 'leftcalf', 'leftshin', 'lowerlegleft', 'calfleft', 'shinleft', 'lowerlegl', 'calfl', 'shinl', 'llowerleg', 'lcalf', 'lshin', 'jbipllowerleg'],
          leftFoot: ['leftfoot', 'footleft', 'footl', 'lfoot', 'jbiplfoot'],
          rightLeg: ['rightupperleg', 'rightupleg', 'rightthigh', 'rightleg', 'upperlegright', 'thighright', 'upperlegr', 'thighr', 'legr', 'rupperleg', 'rthigh', 'rleg', 'jbiprupperleg'],
          rightKnee: ['rightlowerleg', 'rightcalf', 'rightshin', 'lowerlegright', 'calfright', 'shinright', 'lowerlegr', 'calfr', 'shinr', 'rlowerleg', 'rcalf', 'rshin', 'jbiprlowerleg'],
          rightFoot: ['rightfoot', 'footright', 'footr', 'rfoot', 'jbiprfoot']
        };
        const boneScores = {};
        model.traverse((node) => {
          if (!node.isBone) return;
          const name = normalizedBoneName(node.name);
          for (const [slot, aliases] of Object.entries(boneAliases)) {
            const aliasIndex = aliases.findIndex((alias) => name === alias || name.endsWith(alias));
            if (aliasIndex < 0) continue;
            // Prefer exact, earlier and more specific aliases over broad suffix
            // matches; traversal order must not decide which joint drives a pose.
            const exact = name === aliases[aliasIndex];
            const score = (exact ? 20000 : 10000) - aliasIndex * 100 + aliases[aliasIndex].length;
            if (score > (boneScores[slot] || 0)) {
              bones[slot] = node;
              boneScores[slot] = score;
            }
          }
        });
        avatar.gltfRig = {
          spine: bones.spine,
          neck: bones.neck,
          head: bones.head,
          leftArm: bones.leftArm,
          rightArm: bones.rightArm,
          spineRest: bones.spine?.rotation.clone(),
          neckRest: bones.neck?.rotation.clone(),
          headRest: bones.head?.rotation.clone(),
          leftArmRest: bones.leftArm?.rotation.clone(),
          rightArmRest: bones.rightArm?.rotation.clone(),
          leftLeg: bones.leftLeg,
          rightLeg: bones.rightLeg,
          leftKnee: bones.leftKnee,
          rightKnee: bones.rightKnee,
          leftFoot: bones.leftFoot,
          rightFoot: bones.rightFoot,
          leftLegRest: bones.leftLeg?.rotation.clone(),
          rightLegRest: bones.rightLeg?.rotation.clone(),
          leftKneeRest: bones.leftKnee?.rotation.clone(),
          rightKneeRest: bones.rightKnee?.rotation.clone(),
          leftFootRest: bones.leftFoot?.rotation.clone(),
          rightFootRest: bones.rightFoot?.rotation.clone()
        };

        // Report whether name-matched leg joints form usable ordered chains.
        // This is diagnostic only: do not enable world-space IK until the
        // selected asset's rest pose and bend axes have been visually checked.
        const inspectLegChain = (upper, lower, foot) => {
          const descendsFrom = (node, ancestor) => {
            for (let parent = node?.parent; parent; parent = parent.parent) {
              if (parent === ancestor) return true;
            }
            return false;
          };
          if (!upper?.isBone || !lower?.isBone || !foot?.isBone
            || !descendsFrom(lower, upper) || !descendsFrom(foot, lower)) {
            return { valid: false, upper: upper?.name || null, lower: lower?.name || null, foot: foot?.name || null };
          }
          model.updateWorldMatrix(true, true);
          const upperPosition = upper.getWorldPosition(new THREE.Vector3());
          const lowerPosition = lower.getWorldPosition(new THREE.Vector3());
          const footPosition = foot.getWorldPosition(new THREE.Vector3());
          return {
            valid: true,
            upper: upper.name,
            lower: lower.name,
            foot: foot.name,
            upperLength: Number(upperPosition.distanceTo(lowerPosition).toFixed(4)),
            lowerLength: Number(lowerPosition.distanceTo(footPosition).toFixed(4))
          };
        };
        avatar.gltfRig.leftLegChain = inspectLegChain(bones.leftLeg, bones.leftKnee, bones.leftFoot);
        avatar.gltfRig.rightLegChain = inspectLegChain(bones.rightLeg, bones.rightKnee, bones.rightFoot);
      }
      console.info(`[Temple3D] Selected devotee GLB applied to ${allHumanAvatars.length} characters; mapped clips:`,
        Object.entries(gltfActions).filter(([, clip]) => clip).map(([name, clip]) => `${name}=${clip.name}`),
        'available clips:', animations.map((clip) => ({
          name: clip.name || '(unnamed)',
          duration: Number.isFinite(clip.duration) ? Number(clip.duration.toFixed(2)) : null,
          tracks: clip.tracks.length,
          targets: [...new Set(clip.tracks.map((track) => track.name.split('.')[0]))].slice(0, 12)
        })),
        'rig:', Object.fromEntries(Object.entries(allHumanAvatars[0]?.gltfRig || {})
          .filter(([key, value]) => !key.endsWith('Rest') && value?.isBone)
          .map(([key, value]) => [key, value.name])),
        'leg chains:', {
          left: allHumanAvatars[0]?.gltfRig?.leftLegChain || { valid: false },
          right: allHumanAvatars[0]?.gltfRig?.rightLegChain || { valid: false }
        });
    } catch (error) {
      console.warn('[Temple3D] Optional devotee GLB unavailable; keeping procedural characters:', error);
    }
  }

  function applyGLTFFallbackWalk(avatar, gaitPhase, weight = 1) {
    const rig = avatar.gltfRig;
    if (!rig) return;
    const leftPose = getFootPlantingPose(gaitPhase + avatar.phase);
    const rightPose = getFootPlantingPose(gaitPhase + avatar.phase + Math.PI);
    const leftStep = leftPose.step;
    const rightStep = rightPose.step;
    const amount = 0.34 * weight;
    // Preserve the idle clip's evaluated pose when one exists. With no clips,
    // return to the captured rest pose instead of freezing on the last gait.
    const base = (bone, rest) => avatar.gltfActions?.idle ? bone?.rotation.x : rest?.x;
    if (rig.leftLeg && rig.leftLegRest) rig.leftLeg.rotation.x = base(rig.leftLeg, rig.leftLegRest) - leftStep * amount;
    if (rig.rightLeg && rig.rightLegRest) rig.rightLeg.rotation.x = base(rig.rightLeg, rig.rightLegRest) - rightStep * amount;
    if (rig.leftKnee && rig.leftKneeRest) rig.leftKnee.rotation.x = base(rig.leftKnee, rig.leftKneeRest) + leftPose.kneeFlex * weight;
    if (rig.rightKnee && rig.rightKneeRest) rig.rightKnee.rotation.x = base(rig.rightKnee, rig.rightKneeRest) + rightPose.kneeFlex * weight;
    if (rig.leftFoot && rig.leftFootRest) rig.leftFoot.rotation.x = base(rig.leftFoot, rig.leftFootRest) + leftStep * amount * 0.45 - leftPose.kneeFlex * weight * 0.65;
    if (rig.rightFoot && rig.rightFootRest) rig.rightFoot.rotation.x = base(rig.rightFoot, rig.rightFootRest) + rightStep * amount * 0.45 - rightPose.kneeFlex * weight * 0.65;
    if (rig.leftArm && rig.leftArmRest) rig.leftArm.rotation.x = base(rig.leftArm, rig.leftArmRest) + rightStep * amount * 0.62;
    if (rig.rightArm && rig.rightArmRest) rig.rightArm.rotation.x = base(rig.rightArm, rig.rightArmRest) + leftStep * amount * 0.62;
  }

  function getAvatarGiftReactionBlend(avatar, time) {
    const duration = Math.max(1, avatar.giftReactionProfile?.durationMs || 1800);
    return getGiftReactionBlend(avatar.giftReactionUntil - time, duration);
  }

  function applyGiftThankYouGesture(avatar, time) {
    if (avatar.gltfRoot) return;
    const blend = getAvatarGiftReactionBlend(avatar, time);
    if (blend === 0 && avatar.kneelBlend === 0 && avatar.bowAmount === 0) {
      avatar.upperBody.rotation.x = 0;
      avatar.leftArm.rotation.z = 0;
      avatar.rightArm.rotation.z = 0;
      avatar.leftHand.rotation.z = 0;
      avatar.rightHand.rotation.z = 0;
      return;
    }
    const upperPose = getHumanUpperPose({ kneelBlend: avatar.kneelBlend, bowAmount: avatar.bowAmount });
    // Sweep both forearms inward and upward so the palms meet at chest height.
    // Recompute from the ritual base pose every frame to avoid rotation drift.
    const profile = avatar.giftReactionProfile || { intensity: 0.55, bowAmount: 0.08 };
    const strength = blend * profile.intensity;
    avatar.upperBody.rotation.x = upperPose.torsoLean + blend * profile.bowAmount;
    const thankYouLift = strength * (0.92 + Math.sin(time * 0.007) * 0.025);
    avatar.leftArm.rotation.x = upperPose.armReach - strength * 0.08;
    avatar.rightArm.rotation.x = upperPose.armReach - strength * 0.08;
    avatar.leftArm.rotation.z = upperPose.armOpen + thankYouLift;
    avatar.rightArm.rotation.z = -upperPose.armOpen - thankYouLift;
    avatar.leftHand.rotation.z = -upperPose.armOpen * 0.18 - blend * 0.06;
    avatar.rightHand.rotation.z = upperPose.armOpen * 0.18 + blend * 0.06;
  }

  function animateHuman(avatar, time, walking = false, walkPhase = null) {
    const gaitPhase = Number.isFinite(walkPhase) ? walkPhase : time * 0.009;
    const swing = Math.sin(gaitPhase + avatar.phase);
    const leftStep = getFootPlantingStep(gaitPhase + avatar.phase);
    const rightStep = getFootPlantingStep(gaitPhase + avatar.phase + Math.PI);
    const giftReaction = getAvatarGiftReactionBlend(avatar, time) * (avatar.giftReactionProfile?.intensity || 0.55);
    // Devotees briefly turn from the altar toward the live audience, then ease back.
    avatar.root.rotation.y = Math.PI * (1 - giftReaction);
    if (avatar.gltfRoot) {
      const mode = walking ? 'walk' : avatar.bowing ? 'bow' : 'idle';
      playGLTFHumanAction(avatar, mode);
      const delta = avatar.gltfLastTime ? Math.min(0.05, Math.max(0, (time - avatar.gltfLastTime) / 1000)) : 1 / 30;
      avatar.gltfMixer?.update(delta);
      avatar.gltfLastTime = time;
      const walkTarget = walking && !avatar.gltfActions?.walk ? 1 : 0;
      const walkBlend = 1 - Math.exp(-delta / 0.16);
      avatar.gltfWalkBlend += (walkTarget - avatar.gltfWalkBlend) * walkBlend;
      if (!avatar.gltfActions?.walk) applyGLTFFallbackWalk(avatar, gaitPhase, avatar.gltfWalkBlend);
      // Apply zero as well as non-zero bow amounts so a manual bow pose always
      // blends back to rest when the ritual state ends and no bow clip exists.
      if (!avatar.gltfActions?.bow) applyHumanBow(avatar, avatar.bowing ? avatar.bowAmount : 0);
      avatar.root.position.y = walking ? 0 : Math.sin(time*0.0015+avatar.phase)*0.012;
      return;
    }
    avatar.leftArm.rotation.x = walking ? rightStep*0.42 : Math.sin(time*0.0017+avatar.phase)*0.035;
    avatar.rightArm.rotation.x = walking ? leftStep*0.42 : Math.sin(time*0.0017+avatar.phase+1)*0.035;
    const footMode = walking ? 'walk' : avatar.kneeling ? 'kneel' : 'idle';
    const leftFootPose = getHumanFootPose({ mode: footMode, phase: gaitPhase + avatar.phase, blend: footMode === 'kneel' ? avatar.kneelBlend : 1 });
    const rightFootPose = getHumanFootPose({ mode: footMode, phase: gaitPhase + avatar.phase + Math.PI, blend: footMode === 'kneel' ? avatar.kneelBlend : 1 });
    avatar.leftLeg.rotation.x = leftFootPose.hipRotationX;
    avatar.rightLeg.rotation.x = rightFootPose.hipRotationX;
    avatar.leftKnee.rotation.x = leftFootPose.kneeRotationX;
    avatar.rightKnee.rotation.x = rightFootPose.kneeRotationX;
    avatar.leftFoot.rotation.x = leftFootPose.footRotationX;
    avatar.rightFoot.rotation.x = rightFootPose.footRotationX;
    avatar.leftFoot.position.y = -0.24;
    avatar.rightFoot.position.y = -0.24;
    const breathCycle = time * 0.00135 + avatar.phase;
    const breath = Math.sin(breathCycle);
    // Keep breathing on the torso mesh so the waist pivot and kneeling feet stay planted.
    avatar.torso.scale.y = 1 + breath * 0.012;
    avatar.torso.position.y = 0.40 + breath * 0.0025;
    avatar.torso.rotation.y = giftReaction * 0.035;
    avatar.head.rotation.y = Math.sin(time*0.0011+avatar.phase)*0.035 + giftReaction * 0.2;
    avatar.head.rotation.x = Math.sin(time*0.00082+avatar.phase*0.7)*0.012 - giftReaction * 0.045;
    // A tiny alternating head tilt keeps the group feeling attentive rather than mechanically synchronized.
    avatar.head.rotation.z = Math.sin(time*0.0014+avatar.phase)*0.008 + giftReaction * Math.sin(avatar.phase) * 0.035;
    const blinkCycle = ((time * 0.001 + avatar.phase * 0.17) % 4.6 + 4.6) % 4.6;
    const blinkPulse = Math.max(0, 1 - Math.abs(blinkCycle - 0.12) / 0.12);
    const blink = Math.min(1, blinkPulse * 0.94 + avatar.kneelBlend * 0.12);
    for (let index=0; index<avatar.eyeWhites.length; index++) {
      const eyeOpen = 1 - blink * 0.9;
      avatar.eyeWhites[index].scale.y = eyeOpen;
      avatar.eyePupils[index].scale.y = eyeOpen;
      const gazeShift = Math.sin(time * 0.00065 + avatar.phase) * 0.002;
      const reactionShift = giftReaction * (index === 0 ? 0.003 : -0.003);
      avatar.eyePupils[index].position.x = gazeShift + reactionShift;
      avatar.eyePupils[index].position.y = giftReaction * 0.008;
    }
    // A subtle wider smile and attentive eyes make the thank-you readable at portrait scale.
    avatar.smile.scale.x = 1 + giftReaction * 0.2;
    avatar.smile.scale.y = 1 + giftReaction * 0.12 - avatar.bowAmount * 0.12;
    for (const eyeWhite of avatar.eyeWhites) eyeWhite.scale.x = 1 + giftReaction * 0.045;
    // Lift the brows subtly and direct the pupils toward the viewer during thanks.
    for (const { mesh, side } of avatar.eyebrows) mesh.rotation.z = -side * 0.12 + giftReaction * side * 0.035;
    avatar.root.position.y = (walking ? 0 : Math.sin(time*0.0015+avatar.phase)*0.012) - avatar.kneelBlend * 0.1;
    applyGiftThankYouGesture(avatar, time);
  }
  function mergeNpcLocks(locks) {
    for (const material of new Set(locks.map(lock => lock.material))) {
      const parts = locks.filter(lock => lock.material === material);
      if (parts.length < 2) continue;
      const first = parts[0];
      const geometry = mergeGeometries(parts.map(part => part.geometry));
      if (!geometry) continue;
      const merged = new THREE.Mesh(geometry, material);
      merged.castShadow = first.castShadow;
      merged.receiveShadow = first.receiveShadow;
      first.parent.add(merged);
      for (const part of parts) {
        part.removeFromParent();
        part.geometry.dispose();
      }
    }
  }

  function makeDevotee(x, z, scale = 1, hairStyle = 'long') {
    const group=new THREE.Group();group.position.set(x,0.02,z);group.scale.setScalar(scale);world.add(group);
    const locks = [];
    const avatar = makeHumanAvatar(1.42, hairStyle, 'original', locks);
    mergeNpcLocks(locks);
    batchDetails(THREE, avatar.leftHand.children.slice());
    batchDetails(THREE, avatar.rightHand.children.slice());
    group.add(avatar.root);
    devotees.push(group);devoteeAvatars.push(avatar);return group;
  }
  // Một khách đứng lùi phía ngoài chuông.
  const bellVisitor = makeDevotee(-4.9, 0.5, 0.98, 'bun');
  bellVisitor.rotation.y = -0.35;

  // Một khách ở phía gần bàn lễ.
  const altarVisitor = makeDevotee(-2.8, -3.1, 1.02, 'short');
  altarVisitor.rotation.y = -0.20;

  // Một khách đứng phía ngoài gian mõ, chừa lối giữa cho người chơi.
  const woodenFishVisitor = makeDevotee(4.9, 1.4, 0.95, 'long');
  woodenFishVisitor.rotation.y = 0.35;
  const mainDevotee=new THREE.Group();
  mainDevotee.visible=false;mainDevotee.position.set(0,0.05,7.5);world.add(mainDevotee);
  const mainHuman=makeHumanAvatar(1.72);mainDevotee.add(mainHuman.root);
  const devoteeState={active:false,startedAt:0,duration:2600,arrivedAt:0};

  // ===== CHẬU SEN GỐM TRUYỀN THỐNG =====

  const gardenCeramic = new THREE.MeshPhysicalMaterial({
    color: 0x466d61,
    roughness: 0.42,
    metalness: 0,
    clearcoat: 0.38,
    clearcoatRoughness: 0.26
  });

  const gardenRim = new THREE.MeshStandardMaterial({
    color: 0x937345,
    roughness: 0.48,
    metalness: 0.62
  });

  const gardenStem = new THREE.MeshStandardMaterial({
    color: 0x486438,
    roughness: 0.91
  });

  const gardenLeaf = new THREE.MeshStandardMaterial({
    color: 0x416b43,
    roughness: 0.84,
    side: THREE.DoubleSide
  });

  const gardenWater = new THREE.MeshPhysicalMaterial({
    color: 0x253e32,
    roughness: 0.18,
    metalness: 0,
    ior: 1.333
  });

  const gardenPollen = new THREE.MeshStandardMaterial({
    color: 0xe3ae43,
    roughness: 0.72
  });

  // ===== CHẬU GỐM =====

  const gardenPotProfile = [
    [0.00, 0.00],
    [0.22, 0.00],
    [0.24, 0.04],
    [0.25, 0.08],
    [0.32, 0.13],
    [0.39, 0.22],
    [0.43, 0.31],
    [0.44, 0.37],
    [0.43, 0.40],
    [0.46, 0.42],
    [0.46, 0.45],
    [0.42, 0.46],
    [0.40, 0.43],
    [0.39, 0.35],
    [0.32, 0.19],
    [0.00, 0.16]
  ];

  const gardenPotGeometry = new THREE.LatheGeometry(
    gardenPotProfile.map(
      ([r, y]) => new THREE.Vector2(r, y)
    ),
    48
  );

  // ===== CÁNH HOA SEN =====

  const gardenPetalGeometry =
    lotusPetalGeometry.clone();

  const petalPositions =
    gardenPetalGeometry.attributes.position;

  const petalColors = [];

  const petalBaseColor =
    new THREE.Color(0xffedda);

  const petalTipColor =
    new THREE.Color(0xe77f9d);

  for (let i = 0; i < petalPositions.count; i++) {
    const t = petalPositions.getY(i);

    const color = petalBaseColor.clone().lerp(
      petalTipColor,
      Math.pow(t, 1.4)
    );

    petalColors.push(
      color.r,
      color.g,
      color.b
    );
  }

  gardenPetalGeometry.setAttribute(
    'color',
    new THREE.Float32BufferAttribute(
      petalColors, 3
    )
  );

  const gardenPetalMaterial =
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.78,
      metalness: 0,
      side: THREE.DoubleSide
    });

  // ===== LÁ SEN CONG =====

  function makeGardenLeafGeometry() {
    const geometry = new THREE.CircleGeometry(
      0.26, 40
    );

    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);

      const radius = Math.hypot(x, y) / 0.26;
      const angle = Math.atan2(y, x);

      const curve =
        radius * radius * 0.045 +
        Math.sin(angle * 6) * 0.014 * radius;

      position.setZ(i, curve);
    }

    geometry.computeVertexNormals();

    return geometry;
  }

  const gardenLeafGeometry =
    makeGardenLeafGeometry();

  // ===== LÁ SEN NỔI TRÊN HỒ =====

  // ===== REALISTIC LOTUS LEAF TEXTURE =====

  reportBootProgress(72, 'Đang bài trí pháp khí & hoa sen…');
  await yieldToBrowser();

  const lotusLeafCanvas = document.createElement('canvas');

  lotusLeafCanvas.width = 256;
  lotusLeafCanvas.height = 256;

  const leafCtx = lotusLeafCanvas.getContext('2d');
  leafCtx.scale(0.5, 0.5);

  const leafGradient = leafCtx.createRadialGradient(
    256, 256, 4,
    256, 256, 256
  );

  leafGradient.addColorStop(0, '#e0e8ba');
  leafGradient.addColorStop(0.22, '#becfa8');
  leafGradient.addColorStop(0.65, '#a9be94');
  leafGradient.addColorStop(1, '#869d75');

  leafCtx.fillStyle = leafGradient;
  leafCtx.fillRect(0, 0, 512, 512);

  // Gân lá chính
  for (let i = 0; i < 24; i++) {
    const angle = i * Math.PI * 2 / 24;

    const dx = Math.cos(angle);
    const dy = Math.sin(angle);

    leafCtx.beginPath();
    leafCtx.moveTo(256, 256);

    leafCtx.quadraticCurveTo(
      256 + dx * 125 - dy * 8,
      256 + dy * 125 + dx * 8,
      256 + dx * 255,
      256 + dy * 255
    );

    leafCtx.strokeStyle =
      'rgba(235,245,190,0.42)';

    leafCtx.lineWidth = 1.6;
    leafCtx.stroke();

    // Gân lá phụ
    for (let j = 1; j <= 7; j++) {
      const distance = j * 29;

      const x = 256 + dx * distance;
      const y = 256 + dy * distance;

      for (const side of [-1, 1]) {
        const branchAngle =
          angle + side * 0.42;

        leafCtx.beginPath();
        leafCtx.moveTo(x, y);

        leafCtx.lineTo(
          x + Math.cos(branchAngle) * 28,
          y + Math.sin(branchAngle) * 28
        );

        leafCtx.strokeStyle =
          'rgba(224,240,185,0.22)';

        leafCtx.lineWidth = 0.8;
        leafCtx.stroke();
      }
    }
  }

  // Chi tiết nhỏ trên bề mặt
  for (let i = 0; i < 3600; i++) {
    leafCtx.fillStyle = Math.random() > 0.5
      ? 'rgba(255,255,210,0.14)'
      : 'rgba(35,60,20,0.13)';

    leafCtx.fillRect(
      Math.random() * 512,
      Math.random() * 512,
      2.2, 2.2
    );
  }

  const realisticLeafMap =
    new THREE.CanvasTexture(lotusLeafCanvas);

  realisticLeafMap.colorSpace =
    THREE.SRGBColorSpace;

  // ===== CURVED LOTUS LEAF =====

  const pondLeafGeometry =
    new THREE.RingGeometry(
      0, 0.26, 48, compactGarden ? 4 : 7
    );

  const pondLeafPos =
    pondLeafGeometry.attributes.position;

  for (let i = 0; i < pondLeafPos.count; i++) {
    const x = pondLeafPos.getX(i);
    const y = pondLeafPos.getY(i);

    const angle = Math.atan2(y, x);

    const distance =
      Math.sqrt(x * x + y * y) / 0.26;

    const edgeShape =
      1 +
      Math.sin(angle * 5) * 0.035 +
      Math.sin(angle * 9) * 0.018;

    const curvature =
      distance * distance * 0.022;

    const edgeWave =
      (
        Math.sin(angle * 4) * 0.012 +
        Math.sin(angle * 7) * 0.006
      ) * Math.pow(distance, 3);

    const veins =
      Math.cos(angle * 24) *
      distance * 0.0015;

    pondLeafPos.setXYZ(
      i,
      x * edgeShape,
      y * edgeShape,
      curvature + edgeWave + veins
    );
  }

  pondLeafGeometry.computeVertexNormals();

  const floatingLeafMaterial =
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: realisticLeafMap,
      roughness: 0.62,
      metalness: 0,
      side: THREE.DoubleSide
    });

  const floatingLeaves = new THREE.InstancedMesh(
    pondLeafGeometry,
    floatingLeafMaterial,
    120
  );

  const floatingLeafDummy = new THREE.Object3D();

  let floatingLeafIndex = 0;

  for (const side of [-1, 1]) {
    for (let group = 0; group < 10; group++) {
      const centerX = side * (
        11.4 + pondRandom() * 4.2
      );

      const centerZ =
        -14 + group * 3.1 + pondRandom();

      for (let i = 0; i < 6; i++) {
        const angle = pondRandom() * Math.PI * 2;

        const radius = pondRandom() * 0.85;

        const size = 0.72 + pondRandom() * 0.86;

        floatingLeafDummy.position.set(
          centerX + Math.cos(angle) * radius,
          -0.212 + pondRandom() * 0.012,
          centerZ + Math.sin(angle) * radius
        );

        floatingLeafDummy.rotation.set(
          -Math.PI / 2 + pondRandom() * 0.06,
          0,
          angle
        );

        floatingLeafDummy.scale.setScalar(size);

        floatingLeafDummy.updateMatrix();

        floatingLeaves.setMatrixAt(
          floatingLeafIndex,
          floatingLeafDummy.matrix
        );

        const leafColor = new THREE.Color().setHSL(
          0.245 + pondRandom() * 0.055,
          0.32 + pondRandom() * 0.16,
          0.14 + pondRandom() * 0.12
        );

        floatingLeaves.setColorAt(
          floatingLeafIndex,
          leafColor
        );

        floatingLeafIndex++;
      }
    }
  }

  floatingLeaves.instanceMatrix.needsUpdate = true;
  if (floatingLeaves.instanceColor) {
    floatingLeaves.instanceColor.needsUpdate = true;
  }

  floatingLeaves.receiveShadow = true;

  templePond.add(floatingLeaves);

  // ===== THÂN SEN =====

  function addGardenStem(parent, endX, endY, endZ) {
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(0, 0.26, 0),

      new THREE.Vector3(
        endX * 0.3,
        endY * 0.72,
        endZ * 0.5
      ),

      new THREE.Vector3(endX, endY, endZ)
    );

    const stem = new THREE.Mesh(
      new THREE.TubeGeometry(
        curve, 12, 0.012, 6, false
      ),
      gardenStem
    );

    parent.add(stem);
  }

  // ===== HOA SEN NHIỀU TẦNG =====

  function makeGardenFlower(
    parent, x, y, z, scale, bloom = 1
  ) {
    const flower = new THREE.Group();

    flower.position.set(x, y, z);
    flower.scale.setScalar(scale);

    parent.add(flower);

    const layers = [
      {
        count: 10,
        lean: 1.12,
        size: 0.29,
        height: 0
      },
      {
        count: 8,
        lean: 0.78,
        size: 0.265,
        height: 0.025
      },
      {
        count: 6,
        lean: 0.42,
        size: 0.22,
        height: 0.05
      }
    ];

    const petals = new THREE.InstancedMesh(
      gardenPetalGeometry,
      gardenPetalMaterial,
      24
    );

    const dummy = new THREE.Object3D();

    let index = 0;

    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i++) {
        const angle =
          i * Math.PI * 2 / layer.count +
          layerIndex * 0.32;

        dummy.position.set(
          Math.sin(angle) * 0.025,
          layer.height,
          Math.cos(angle) * 0.025
        );

        dummy.rotation.set(
          layer.lean * bloom +
          Math.sin(i * 2.1) * 0.055,
          angle,
          0,
          'YXZ'
        );

        const size =
          layer.size * (1 + Math.sin(i * 3.7) * 0.04);

        dummy.scale.set(
          size * 1.15,
          size,
          size * 0.8
        );

        dummy.updateMatrix();

        petals.setMatrixAt(
          index++,
          dummy.matrix
        );
      }
    });

    petals.instanceMatrix.needsUpdate = true;
    petals.castShadow = true;
    petals.receiveShadow = true;

    flower.add(petals);

    // Đài sen
    cylinder(
      0.064,
      0.045,
      0.075,
      gardenPollen,
      0, 0.13, 0,
      flower, 18
    );

    sphere(
      0.061,
      gardenPollen,
      0, 0.166, 0,
      1, 0.35, 1,
      flower
    );

    return flower;
  }

  // ===== TẠO CỤM SEN HOÀN CHỈNH =====

  function makeGardenLotusPot(x, z, variation) {
    const pot = new THREE.Group();

    const slabTopY = -0.13 + 0.055 / 2;
    pot.position.set(x, slabTopY, z);

    world.add(pot);

    // Chậu gốm
    const ceramic = new THREE.Mesh(
      gardenPotGeometry,
      gardenCeramic
    );

    ceramic.castShadow = true;
    ceramic.receiveShadow = true;

    pot.add(ceramic);

    // Viền miệng chậu
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(
        0.445, 0.009, 8, 40
      ),
      gardenRim
    );

    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.45;

    pot.add(rim);

    // Mặt nước
    const water = new THREE.Mesh(
      new THREE.CircleGeometry(0.397, 40),
      gardenWater
    );

    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.405;

    pot.add(water);

    // Lá sen
    for (let i = 0; i < 4; i++) {
      const angle =
        i * Math.PI / 2 + variation;

      const lx = Math.cos(angle) * 0.22;
      const lz = Math.sin(angle) * 0.22;
      const ly = 0.48 + i * 0.035;

      const leaf = new THREE.Mesh(
        gardenLeafGeometry,
        gardenLeaf
      );

      leaf.position.set(lx, ly, lz);

      leaf.rotation.set(
        -Math.PI / 2 + Math.sin(angle) * 0.2,
        Math.cos(angle) * 0.17,
        angle
      );

      leaf.scale.setScalar(
        0.85 + i * 0.055
      );

      leaf.castShadow = true;
      leaf.receiveShadow = true;

      pot.add(leaf);

      addGardenStem(pot, lx, ly, lz);
    }

    // Hoa chính
    const flowerHeight =
      0.82 + Math.sin(variation) * 0.06;

    addGardenStem(
      pot, -0.07, flowerHeight, 0
    );

    const flower = makeGardenFlower(
      pot,
      -0.07,
      flowerHeight,
      0,
      1
    );

    flower.rotation.x = 0.08 + Math.cos(variation) * 0.10;
    flower.rotation.z = -0.10 + Math.sin(variation) * 0.18;

    // Nụ sen
    addGardenStem(
      pot, 0.215, 0.92, -0.12
    );

    const bud = new THREE.Group();

    bud.position.set(0.215, 0.92, -0.12);
    bud.rotation.z = -0.14 + Math.cos(variation) * 0.12;

    pot.add(bud);

    for (let i = 0; i < 6; i++) {
      const angle = i * Math.PI / 3;

      const petal = new THREE.Mesh(
        gardenPetalGeometry,
        gardenPetalMaterial
      );

      petal.rotation.set(
        0.05,
        angle,
        0,
        'YXZ'
      );

      petal.scale.set(0.19, 0.22, 0.19);

      bud.add(petal);
    }

    pot.rotation.y = variation;
  }

  const pondFlowerLeafMaterial =
    floatingLeafMaterial.clone();

  pondFlowerLeafMaterial.color.setHex(0x86aa65);

  // ===== HOA SEN TRÊN HỒ =====

  const pondFlowers = [];

  // Các khóm gần nhau xen với khoảng nước thoáng ở mỗi bên hồ.
  const lotusRows = [
    [-11.8, -10.2, -6.6, -2.8, -1.1, 3.5, 5.3, 10.1, 12.5],
    [-11.3, -7.5, -5.8, -1.7, 1.9, 3.5, 7.9, 9.5, 12.7]
  ];
  const bloomStages = [1.08, 0.68, 0.95, 0.22, 1.12, 0.78, 0.32, 1.05, 0.86];

  for (const side of [-1, 1]) {
    const row = lotusRows[side < 0 ? 0 : 1];

    for (let i = 0; i < row.length; i++) {
      const x = side * (11.8 + pondRandom() * 3.8);
      const z = row[i] + (pondRandom() - 0.5) * 0.36;
      const bloom = bloomStages[(i + (side > 0 ? 3 : 0)) % bloomStages.length];
      const isBud = bloom < 0.4;
      const height = isBud
        ? 0.04 + pondRandom() * 0.12
        : -0.12 + pondRandom() * 0.22;
      const size = (0.72 + pondRandom() * 0.52) * (isBud ? 0.72 : 1);

      const flower = makeGardenFlower(templePond, x, height, z, size, bloom);
      flower.rotation.y = pondRandom() * Math.PI * 2;
      flower.rotation.z = (pondRandom() - 0.5) * 0.18;

      const stemBottom = -0.34;
      cylinder(
        0.012, 0.015, height - stemBottom,
        gardenStem, x, (height + stemBottom) / 2, z, templePond, 8
      );

      pondFlowers.push({
        flower,
        height,
        phase: pondRandom() * Math.PI * 2
      });

      // Mỗi khóm có một hướng tụ lá, chừa khoảng nước ở phía còn lại.
      const clusterAngle = pondRandom() * Math.PI * 2;
      const leafCount = 2 + Math.floor(pondRandom() * 3);

      for (let j = 0; j < leafCount; j++) {
        const spread = j / (leafCount - 1) - 0.5;
        const angle = clusterAngle + spread * 3.8 + (pondRandom() - 0.5) * 0.3;
        const radius = 0.30 + pondRandom() * 0.44;
        const leafSize = 0.65 + pondRandom() * 0.54;
        const leaf = new THREE.Mesh(pondLeafGeometry, pondFlowerLeafMaterial);

        leaf.receiveShadow = true;
        leaf.position.set(
          x + Math.cos(angle) * radius,
          -0.215 + j * 0.003,
          z + Math.sin(angle) * radius
        );
        leaf.rotation.set(
          -Math.PI / 2 + (pondRandom() - 0.5) * 0.045,
          0,
          angle + (pondRandom() - 0.5) * 0.9
        );
        leaf.scale.set(leafSize, leafSize * (0.86 + pondRandom() * 0.22), leafSize);
        templePond.add(leaf);
      }
    }
  }

  // ===== HOA SEN CAO CẤP TRÊN BÀN LỄ =====

  function createSacredPetalGeometry() {
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const colors = [];
    const indices = [];
    const rows = 20;
    const cols = 12;

    const baseColor = new THREE.Color(0xffedcf);
    const middleColor = new THREE.Color(0xffd6db);
    const tipColor = new THREE.Color(0xe97e9d);

    for (let i = 0; i <= rows; i++) {
      const t = i / rows;
      const width =
        Math.pow(Math.sin(Math.PI * t), 0.68) *
        0.39 *
        (0.82 + t * 0.32);

      for (let j = 0; j <= cols; j++) {
        const u = j / cols * 2 - 1;
        const x = u * width;
        const y =
          t +
          0.032 * Math.sin(t * Math.PI) *
          Math.cos(u * Math.PI);
        const z =
          0.28 * t * t +
          0.13 * u * u * Math.sin(Math.PI * t) +
          0.012 * Math.sin(u * 9) * t * t;

        vertices.push(x, y, z);

        const color = baseColor.clone();
        color.lerp(middleColor, Math.min(1, t * 1.7));
        color.lerp(tipColor, Math.pow(t, 2.5) * 0.86);

        const vein =
          Math.pow(Math.abs(Math.sin(u * 13)), 12) * 0.055;

        color.multiplyScalar(
          1 - vein - Math.abs(u) * 0.035
        );

        colors.push(color.r, color.g, color.b);
      }
    }

    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = i * (cols + 1) + j;
        const b = a + cols + 1;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }

    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(vertices, 3)
    );
    geometry.setAttribute(
      'color',
      new THREE.Float32BufferAttribute(colors, 3)
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();

    return geometry;
  }

  const sacredPetalGeometry = createSacredPetalGeometry();
  const sacredPetalMaterial = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.72,
    side: THREE.DoubleSide,
    emissive: 0xffb6bb,
    emissiveIntensity: 0.055
  });
  const sacredPollenMaterial = new THREE.MeshStandardMaterial({
    color: 0xe7ad36,
    roughness: 0.79
  });
  const sacredSeedMaterial = new THREE.MeshStandardMaterial({
    color: 0xb9ae54,
    roughness: 0.82
  });
  const sacredLeafMaterial = new THREE.MeshStandardMaterial({
    color: 0x456b3c,
    roughness: 0.76,
    side: THREE.DoubleSide
  });
  const sacredLeafVeinMaterial = new THREE.MeshStandardMaterial({
    color: 0x789550,
    roughness: 0.82
  });

  function createSacredLotus(parent, size, openness) {
    const flower = new THREE.Group();
    const layers = openness < 0.3
      ? [{ count: 8, length: 0.72, angle: 0.12, radius: 0.014 }]
      : [
          { count: 12, length: 1, angle: 1.03, radius: 0.045 },
          { count: 10, length: 0.91, angle: 0.76, radius: 0.035 },
          { count: 8, length: 0.78, angle: 0.49, radius: 0.027 },
          { count: 6, length: 0.64, angle: 0.27, radius: 0.018 }
        ];
    const petalCount = layers.reduce(
      (total, layer) => total + layer.count,
      0
    );
    const petals = new THREE.InstancedMesh(
      sacredPetalGeometry,
      sacredPetalMaterial,
      petalCount
    );
    const transform = new THREE.Object3D();
    let index = 0;

    layers.forEach((layer, layerIndex) => {
      for (let i = 0; i < layer.count; i++) {
        const angle =
          i * Math.PI * 2 / layer.count +
          layerIndex * 0.42;
        const variation =
          1 + Math.sin(i * 13.2 + layerIndex) * 0.07;
        const length = size * layer.length * variation;
        const lean =
          layer.angle * openness +
          Math.sin(i * 4.6) * 0.035;
        const radius = layer.radius * size * 4;

        transform.position.set(
          Math.sin(angle) * radius,
          layerIndex * size * 0.045,
          Math.cos(angle) * radius
        );
        transform.rotation.set(lean, angle, 0, 'YXZ');
        transform.scale.set(
          length * 0.95,
          length,
          length
        );
        transform.updateMatrix();
        petals.setMatrixAt(index++, transform.matrix);
      }
    });

    petals.instanceMatrix.needsUpdate = true;
    petals.castShadow = true;
    petals.receiveShadow = true;
    flower.add(petals);

    sphere(
      size * 0.27,
      sacredLeafMaterial,
      0,
      -size * 0.025,
      0,
      1,
      0.55,
      1,
      flower
    );

    if (openness >= 0.3) {
      sphere(
        size * 0.225,
        sacredSeedMaterial,
        0,
        size * 0.32,
        0,
        1,
        0.58,
        1,
        flower
      );

      const stamens = new THREE.InstancedMesh(
        new THREE.SphereGeometry(1, 7, 5),
        sacredPollenMaterial,
        32
      );

      for (let i = 0; i < 32; i++) {
        const angle = i * Math.PI * 2 / 32;
        const radius =
          size * (0.238 + Math.sin(i * 3.7) * 0.018);

        transform.position.set(
          Math.sin(angle) * radius,
          size * (0.30 + Math.sin(i * 2.4) * 0.035),
          Math.cos(angle) * radius
        );
        transform.rotation.set(0, 0, 0);
        transform.scale.set(
          size * 0.021,
          size * 0.074,
          size * 0.021
        );
        transform.updateMatrix();
        stamens.setMatrixAt(i, transform.matrix);
      }

      stamens.instanceMatrix.needsUpdate = true;
      flower.add(stamens);
    }

    parent.add(flower);
    return flower;
  }

  function createSacredLotusLeaf(parent, radius) {
    const geometry = new THREE.RingGeometry(
      0,
      radius,
      64,
      8
    );
    const position = geometry.attributes.position;

    for (let i = 0; i < position.count; i++) {
      const x = position.getX(i);
      const y = position.getY(i);
      const angle = Math.atan2(y, x);
      const distance = Math.hypot(x, y) / radius;
      const z =
        radius * (
          distance * distance * 0.18 +
          Math.sin(angle * 5) * distance * 0.065 +
          Math.sin(angle * 9) * distance * 0.025
        );

      position.setZ(i, z);
    }

    geometry.computeVertexNormals();

    const leaf = new THREE.Mesh(
      geometry,
      sacredLeafMaterial
    );
    const vein = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0, 0, 0.004),
          new THREE.Vector3(0, radius * 0.45, radius * 0.08),
          new THREE.Vector3(0, radius, radius * 0.18)
        ]),
        12,
        0.0018,
        5,
        false
      ),
      sacredLeafVeinMaterial
    );

    leaf.rotation.x = -Math.PI / 2;
    leaf.add(vein);
    parent.add(leaf);

    return leaf;
  }

  for (const { vase, side } of altarVases) {
    const arrangements = side < 0
      ? [
          {
            x: side * 0.135, y: 1.47, z: 0.015,
            size: 0.205, openness: 1.05, rotation: 0.24
          },
          {
            x: -side * 0.18, y: 1.24, z: 0.09,
            size: 0.155, openness: 0.76, rotation: -0.35
          },
          {
            x: -side * 0.07, y: 1.67, z: -0.085,
            size: 0.135, openness: 0.12, rotation: 0.18
          }
        ]
      : [
          {
            x: side * 0.12, y: 1.5, z: -0.025,
            size: 0.19, openness: 0.92, rotation: -0.2
          },
          {
            x: -side * 0.205, y: 1.32, z: 0.105,
            size: 0.17, openness: 0.84, rotation: 0.46
          },
          {
            x: side * 0.025, y: 1.72, z: -0.12,
            size: 0.12, openness: 0.16, rotation: -0.12
          }
        ];

    for (const item of arrangements) {
      const stemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.68, 0),
        new THREE.Vector3(
          item.x * 0.06,
          0.84,
          item.z * 0.05
        ),
        new THREE.Vector3(
          item.x * 0.54,
          0.84 + (item.y - 0.84) * 0.52,
          item.z * 0.45
        ),
        new THREE.Vector3(item.x, item.y, item.z)
      ]);
      const stem = new THREE.Mesh(
        new THREE.TubeGeometry(
          stemCurve,
          20,
          item.openness < 0.3 ? 0.007 : 0.008,
          8,
          false
        ),
        altarVaseStemMaterial
      );

      vase.add(stem);

      const flower = createSacredLotus(
        vase,
        item.size,
        item.openness
      );

      flower.position.set(item.x, item.y, item.z);
      const isBud = item.openness < 0.3;

      flower.rotation.set(
        isBud ? 0.12 : 0.32 + item.openness * 0.22,
        item.rotation + side * 0.24,
        isBud ? side * 0.08 : item.x * 1.25
      );
    }

    const leafPositions = side < 0
      ? [
          { x: side * 0.195, y: 1.065, z: 0.025, radius: 0.157 },
          { x: -side * 0.105, y: 0.985, z: 0.095, radius: 0.105 }
        ]
      : [
          { x: side * 0.22, y: 1.08, z: -0.015, radius: 0.145 },
          { x: -side * 0.14, y: 1.015, z: 0.12, radius: 0.115 }
        ];

    leafPositions.forEach((item, index) => {
      const leafStemCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.68, 0),
        new THREE.Vector3(item.x * 0.2, 0.8, item.z * 0.2),
        new THREE.Vector3(item.x * 0.7, item.y - 0.08, item.z * 0.6),
        new THREE.Vector3(item.x, item.y, item.z)
      ]);

      vase.add(new THREE.Mesh(
        new THREE.TubeGeometry(
          leafStemCurve,
          16,
          index === 0 ? 0.006 : 0.005,
          7,
          false
        ),
        altarVaseStemMaterial
      ));

      const leaf = createSacredLotusLeaf(
        vase,
        item.radius
      );

      leaf.position.set(item.x, item.y, item.z);
      leaf.rotation.x = index === 0 ? -1.06 : -0.94;
      leaf.rotation.z = side * (index === 0 ? 0.42 : -0.48);
    });
  }

  // Bố trí hai bên chính điện
  for (const x of [-6.2, 6.2]) {
    for (let z = -8; z <= 10; z += 6) {
      makeGardenLotusPot(
        x,
        z,
        x * 0.35 + z * 0.62
      );
    }
  }

  // ===== MORNING SUN DUST =====

  const dustGeometry = new THREE.BufferGeometry();

  const dustCount = renderProfile.dustCount ?? 220;
  const dustUpdateStride = renderProfile.dustUpdateStride ?? 1;
  let dustFrameCounter = 0;

  const dustPositions = new Float32Array(dustCount * 3);
  const dustOrigins = new Float32Array(dustCount * 3);
  const dustPhases = new Float32Array(dustCount);
  const dustSpeeds = new Float32Array(dustCount);
  const dustColors = new Float32Array(dustCount * 3);

  for (let i = 0; i < dustCount; i++) {
    const j = i * 3;

    const x = (Math.random() - 0.5) * 16;
    const y = 0.6 + Math.random() * 6.5;
    const z = -11 + Math.random() * 25;

    dustPositions[j] = dustOrigins[j] = x;
    dustPositions[j + 1] = dustOrigins[j + 1] = y;
    dustPositions[j + 2] = dustOrigins[j + 2] = z;

    dustPhases[i] = Math.random() * Math.PI * 2;
    dustSpeeds[i] = 0.25 + Math.random() * 0.55;

    const brightness = 0.35 + Math.random() * 0.65;

    dustColors[j] = brightness;
    dustColors[j + 1] = brightness * 0.87;
    dustColors[j + 2] = brightness * 0.62;
  }

  dustGeometry.setAttribute(
    'position',
    new THREE.BufferAttribute(dustPositions, 3)
      .setUsage(THREE.DynamicDrawUsage)
  );

  dustGeometry.setAttribute(
    'color',
    new THREE.BufferAttribute(dustColors, 3)
  );

  dustGeometry.computeBoundingSphere();
  dustGeometry.boundingSphere.radius += 1;

  // ===== BỤI ÁNH SÁNG MỀM =====

  const dustCanvas = document.createElement('canvas');

  dustCanvas.width = 64;
  dustCanvas.height = 64;

  const dustContext = dustCanvas.getContext('2d');

  const dustGradient =
    dustContext.createRadialGradient(
      32, 32, 0,
      32, 32, 32
    );

  dustGradient.addColorStop(
    0,
    'rgba(255,245,211,1)'
  );

  dustGradient.addColorStop(
    0.16,
    'rgba(255,226,166,0.75)'
  );

  dustGradient.addColorStop(
    0.45,
    'rgba(255,210,135,0.22)'
  );

  dustGradient.addColorStop(
    1,
    'rgba(255,210,135,0)'
  );

  dustContext.fillStyle = dustGradient;

  dustContext.fillRect(0, 0, 64, 64);

  const softDustTexture =
    new THREE.CanvasTexture(dustCanvas);

  softDustTexture.colorSpace =
    THREE.SRGBColorSpace;

  const dust = new THREE.Points(
    dustGeometry,
    new THREE.PointsMaterial({
      map: softDustTexture,
      color: 0xffefd2,
      vertexColors: true,
      size: 0.065,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      depthTest: true,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending
    })
  );
  world.add(dust);

  const effects = [];
  // Keep transient gift/ritual meshes bounded during high-volume live sessions.
  // Evicted effects are detached and disposed by addEffect() before insertion.
  const MAX_EFFECTS = 64;
  let raf = 0, lastFrame = 0, elapsed = 0, disposed = false;
  let ritualUntil = 0;

  // ===== REAL 3D KOI FISH =====

  const templeKoiFish = [];

  async function loadTempleKoi() {
    const { GLTFLoader } = await import(
      'three/addons/loaders/GLTFLoader.js'
    );

    const { KTX2Loader } = await import(
      'three/addons/loaders/KTX2Loader.js'
    );

    const { MeshoptDecoder } = await import(
      'meshoptimizer'
    );

    const ktx2Loader = new KTX2Loader();

    ktx2Loader.setTranscoderPath(
      '/assets/decoders/basis/'
    );

    ktx2Loader.detectSupport(renderer);

    const koiLoader = new GLTFLoader();

    koiLoader.setKTX2Loader(ktx2Loader);
    koiLoader.setMeshoptDecoder(MeshoptDecoder);

    const types = [
      'kohaku-koi',
      'ogon-koi',
      'sanke-koi'
    ];

    try {
      for (let type = 0; type < types.length; type++) {
        const name = types[type];

        try {
          const gltf = await koiLoader.loadAsync(
            `/assets/garden/koi/${name}.glb`
          );

          if (disposed) {
            disposeThreeSceneResources(gltf.scene);
            return;
          }

          let source = null;

          gltf.scene.traverse(obj => {
            if (obj.isMesh && !source) {
              source = obj;
            }
          });

          if (!source) {
            disposeThreeSceneResources(gltf.scene);
            continue;
          }

          for (const side of [-1, 1]) {
            for (let i = 0; i < 2; i++) {
              const geometry = source.geometry.clone();

              // Chuyển dữ liệu tọa độ sang Float32 để chuẩn hóa kích thước một lần duy nhất
              const original = geometry.attributes.position;
              const vertices = new Float32Array(original.count * 3);
              for (let j = 0; j < original.count; j++) {
                vertices[j * 3] = original.getX(j);
                vertices[j * 3 + 1] = original.getY(j);
                vertices[j * 3 + 2] = original.getZ(j);
              }
              geometry.setAttribute(
                'position',
                new THREE.BufferAttribute(vertices, 3)
              );

              geometry.computeBoundingBox();
              const bounds = geometry.boundingBox;
              const center = bounds.getCenter(new THREE.Vector3());
              const size = bounds.getSize(new THREE.Vector3());

              geometry.translate(-center.x, -center.y, -center.z);

              const length = 0.88 + Math.random() * 0.32;
              const scale = length / Math.max(size.x, 0.001);
              geometry.scale(scale, scale, scale);
              geometry.computeBoundingBox();
              geometry.computeBoundingSphere();

              const material = source.material.clone();
              material.roughness = 0.38;
              material.metalness = 0.04;
              material.color.multiplyScalar(1.18);
              material.envMapIntensity = 1.15;
              material.side = THREE.DoubleSide;
              material.transparent = false;

              const swimPhaseUniform = { value: 0 };
              const fishLengthUniform = { value: length };
              material.onBeforeCompile = (shader) => {
                shader.uniforms.uSwimPhase = swimPhaseUniform;
                shader.uniforms.uFishLength = fishLengthUniform;
                shader.vertexShader = shader.vertexShader
                  .replace(
                    '#include <common>',
                    `#include <common>
uniform float uSwimPhase;
uniform float uFishLength;`
                  )
                  .replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
float koiTail = clamp(0.5 - transformed.x / max(uFishLength, 0.001), 0.0, 1.0);
float koiWave = sin(uSwimPhase - koiTail * 4.2);
transformed.z += koiWave * koiTail * koiTail * uFishLength * 0.18;`
                  );
              };
              material.customProgramCacheKey = () => 'temple-koi-swim-v1';

              const fish = new THREE.Mesh(geometry, material);
              fish.castShadow = false;
              fish.receiveShadow = true;
              templePond.add(fish);

              const index = type * 2 + i;
              const phase = index * Math.PI / 3 + (side > 0 ? 0.5 : 0);

              templeKoiFish.push({
                fish,
                side,
                phase,
                length,
                swimPhaseUniform,
                centerX: side * (13.8 + Math.random() * 0.6),
                centerZ: -10 + index * 4.3,
                radiusX: 1.25 + Math.random() * 0.75,
                radiusZ: 3.1 + Math.random() * 1.6,
                speed: 0.15 + Math.random() * 0.09,
                depth: -0.50 - Math.random() * 0.07,
                tailSpeed: 3.1 + Math.random() * 1.2
              });
            }
          }

          disposeThreeObjectTree(gltf.scene);
        } catch (error) {
          console.error('Loi tai model ca koi:', name, error);
        }
      }
    } finally {
      ktx2Loader.dispose();
    }
  }

  loadTempleKoi().catch(error => {
    console.error('Loi he thong koi:', error);
  });

  // ===== NATURAL KOI SWIMMING (GPU VERTEX SHADER) =====

  function updateTempleKoi(now) {
    const time = now * 0.001;
    let wakeIndex = 0;

    for (const koi of templeKoiFish) {
      const {
        fish,
        phase,
        speed,
        centerX,
        centerZ,
        radiusX,
        radiusZ,
        depth,
        length,
        tailSpeed,
        swimPhaseUniform
      } = koi;

      const t =
        time * speed +
        phase +
        Math.sin(time * 0.19 + phase) * 0.28 +
        Math.sin(time * 0.08 + phase * 2) * 0.18;

      const x = centerX + Math.cos(t) * radiusX;
      const z = centerZ + Math.sin(t) * radiusZ;
      const y = depth + Math.sin(time * 0.72 + phase) * 0.035;

      fish.position.set(x, y, z);

      const dx = -Math.sin(t) * radiusX;
      const dz = Math.cos(t) * radiusZ;

      fish.rotation.y = Math.atan2(-dz, dx);
      fish.rotation.x = Math.sin(t + phase) * 0.045;
      swimPhaseUniform.value = time * tailSpeed + phase;

      // Cập nhật vị trí đuôi cá cho gợn nước hồ sen
      const swimLength = Math.hypot(dx, dz) || 1;
      const swimX = dx / swimLength;
      const swimZ = dz / swimLength;
      const tailOffset = length * 0.36;

      if (wakeIndex < koiWakeData.length) {
        koiWakeData[wakeIndex].set(
          x - swimX * tailOffset,
          z - swimZ * tailOffset,
          swimX,
          swimZ
        );
        wakeIndex++;
      }
    }
  }

    const guest = new THREE.Group();
  // ===== TỦ ĐỒ NHÂN VẬT =====

  const appearanceKey = 'tltl-avatar-v1';
  let activeAppearanceKey = appearanceKey;
  const hairChoices = ['long', 'short', 'bun'];
  const robePalettes = {
    male: [
      ['586b55', 'Xanh rêu'],
      ['526887', 'Chàm'],
      ['89634b', 'Nâu đất'],
      ['717575', 'Xám đá']
    ],
    original: [
      ['739b91', 'Xanh ngọc'],
      ['c9bba5', 'Kem'],
      ['b88282', 'Hồng đất'],
      ['9982a4', 'Tím khói']
    ]
  };

  const colorChoices = Object.values(robePalettes)
    .flat()
    .map(([hex]) => hex);

  function fitLookToModel(look) {
    const palette = robePalettes[look.model];
    if (!palette.some(([hex]) => hex === look.color)) {
      look.color = palette[0][0];
    }
    if (look.model === 'male') look.hair = 'short';
    return look;
  }

  let appearance = {
    model: 'original',
    hair: 'long',
    color: '739b91'
  };

  try {
    const saved = JSON.parse(
      localStorage.getItem(appearanceKey) || 'null'
    );

    if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
      if (saved.model === 'male' || saved.model === 'original') {
        appearance.model = saved.model;
      }

      if (hairChoices.includes(saved.hair)) {
        appearance.hair = saved.hair;
      }

      if (colorChoices.includes(saved.color)) {
        appearance.color = saved.color;
      }
    }
  } catch (error) {
    console.warn('[Temple3D] Could not load saved avatar appearance:', error);
  }

  fitLookToModel(appearance);

  const looksTried = new Map();
  let guestBody;
  let isDressing = false;
  let choosingBeforeEntry = false;
  let originalRotation = 0;
  let draftAppearance = { ...appearance };

  const avatarCache = new Map();

  function applyAppearance(config) {
    const model = config.model === 'male' ? 'male' : 'original';
    const hair = hairChoices.includes(config.hair) ? config.hair : 'long';
    const color = colorChoices.includes(config.color) ? config.color : '739b91';
    const cacheKey = `${model}:${hair}`;

    if (!avatarCache.has(cacheKey)) {
      avatarCache.set(cacheKey, makeHumanAvatar(1.72, hair, model));
    }

    const nextBody = avatarCache.get(cacheKey);

    if (guestBody !== nextBody) {
      if (guestBody) guest.remove(guestBody.root);
      guestBody = nextBody;
      guest.add(guestBody.root);
    }

    guestBody.torso.material.color.setHex(Number.parseInt(color, 16));
  }

  applyAppearance(appearance);

  const wardrobeBtn = document.getElementById('wardrobeBtn');
  const wardrobe = document.getElementById('wardrobe');
  const saveAppearanceBtn = document.getElementById('saveAppearance');
  const cancelAppearanceBtn = document.getElementById('cancelAppearance');

  let portraitsReady = false;

  function prepareWardrobePortraits() {
    if (portraitsReady) return;
    portraitsReady = true;

    const studio = new THREE.Scene();
    studio.background = new THREE.Color(0xc8bba2);

    const ambient = new THREE.HemisphereLight(0xfff3dc, 0xb6ab99, 2.1);
    const keyLight = new THREE.DirectionalLight(0xffead2, 2);
    keyLight.position.set(-2, 3, 4);
    studio.add(ambient, keyLight);

    const lens = new THREE.OrthographicCamera(-0.39, 0.39, 0.39, -0.39, 0.1, 8);
    lens.position.set(0.18, 0.96, 3);
    lens.lookAt(0, 0.85, 0);

    const size = 144;
    const rt = new THREE.WebGLRenderTarget(size, size, {
      type: THREE.UnsignedByteType,
      depthBuffer: true
    });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const pixels = new Uint8Array(size * size * 4);
    const portraitCanvas = document.createElement('canvas');
    portraitCanvas.width = size;
    portraitCanvas.height = size;
    const portraitCtx = portraitCanvas.getContext('2d');
    const prevTarget = renderer.getRenderTarget();

    try {
      if (portraitCtx) {
        const imageData = portraitCtx.createImageData(size, size);
        const rowBytes = size * 4;
        renderer.setRenderTarget(rt);

        for (const [model, hair] of [['male', 'short'], ['original', 'long']]) {
          const cacheKey = `${model}:${hair}`;

          if (!avatarCache.has(cacheKey)) {
            avatarCache.set(cacheKey, makeHumanAvatar(1.72, hair, model));
          }

          const bust = avatarCache.get(cacheKey).upperBody.clone(true);
          bust.position.set(0, 0, 0);
          bust.rotation.set(0, 0, 0);
          studio.add(bust);
          renderer.clear();
          renderer.render(studio, lens);
          renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);

          for (let y = 0; y < size; y++) {
            const srcOffset = (size - 1 - y) * rowBytes;
            const dstOffset = y * rowBytes;
            imageData.data.set(pixels.subarray(srcOffset, srcOffset + rowBytes), dstOffset);
          }
          portraitCtx.putImageData(imageData, 0, 0);

          const img = wardrobe.querySelector(`[data-portrait="${model}"]`);
          if (img) {
            img.src = portraitCanvas.toDataURL('image/png');
            img.hidden = false;
          }

          studio.remove(bust);
        }
      }
    } catch (error) {
      console.warn('[Temple3D] Chưa tạo được ảnh chân dung:', error);
    } finally {
      renderer.setRenderTarget(prevTarget);
      rt.dispose();
    }
  }

  function refreshWardrobe() {
    const hairOptions = wardrobe.querySelector('[data-hair]').parentElement;
    const hairHeading = hairOptions.previousElementSibling;
    const showHairOptions = draftAppearance.model !== 'male';

    hairHeading.hidden = !showHairOptions;
    hairOptions.style.display = showHairOptions ? '' : 'none';

    wardrobe.querySelectorAll('[data-model]').forEach(btn => {
      const selected = btn.dataset.model === draftAppearance.model;
      btn.classList.toggle('selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });

    wardrobe.querySelectorAll('[data-hair]')
      .forEach(btn => {
        const selected = btn.dataset.hair === draftAppearance.hair;
        btn.classList.toggle('selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
      });

    const palette = robePalettes[draftAppearance.model];
    const colorButtons = wardrobe.querySelectorAll('.colorOptions button');

    colorButtons.forEach((btn, index) => {
      const option = palette[index];
      btn.hidden = !option;
      if (!option) return;

      const [hex, label] = option;
      const selected = hex === draftAppearance.color;

      btn.dataset.color = hex;
      btn.style.background = `#${hex}`;
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.setAttribute('aria-pressed', String(selected));
      btn.classList.toggle('selected', selected);
    });

    const selectedColor = palette.find(([hex]) => hex === draftAppearance.color);
    document.getElementById('selectedRobeColor').textContent =
      selectedColor ? selectedColor[1] : '';

    prepareWardrobePortraits();
  }

  wardrobe.querySelectorAll('[data-model]').forEach(btn => {
    btn.onclick = () => {
      looksTried.set(draftAppearance.model, { ...draftAppearance });

      const model = btn.dataset.model;
      const previous = looksTried.get(model);

      draftAppearance = previous
        ? { ...previous }
        : fitLookToModel({
            model,
            hair: model === 'male' ? 'short' : 'bun',
            color: robePalettes[model][0][0]
          });

      applyAppearance(draftAppearance);
      refreshWardrobe();
    };
  });

  wardrobeBtn.hidden = false;
  wardrobeBtn.setAttribute('aria-expanded', 'false');

  wardrobeBtn.onclick = () => {
    leavePrayerSeat();
    looksTried.clear();
    originalRotation = guest.rotation.y;
    draftAppearance = { ...appearance };

    isDressing = true;
    hasWalkTarget = false;
    held.clear();
    pressedRitualStation = null;
    tapStart = null;

    wardrobe.hidden = false;
    wardrobeBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('dressing');

    refreshWardrobe();
    wardrobe.querySelector('button')?.focus?.();
  };

  wardrobe.querySelectorAll('[data-hair]')
    .forEach(btn => {
      btn.onclick = () => {
        if (!hairChoices.includes(btn.dataset.hair)) return;
        draftAppearance.hair = btn.dataset.hair;
        applyAppearance(draftAppearance);
        refreshWardrobe();
      };
    });

  wardrobe.querySelectorAll('[data-color]')
    .forEach(btn => {
      btn.onclick = () => {
        if (!colorChoices.includes(btn.dataset.color)) return;
        draftAppearance.color = btn.dataset.color;
        applyAppearance(draftAppearance);
        refreshWardrobe();
      };
    });

  function closeWardrobe() {
    isDressing = false;
    choosingBeforeEntry = false;

    saveAppearanceBtn.textContent = 'Lưu diện mạo';
    cancelAppearanceBtn.hidden = false;

    guest.rotation.y = originalRotation;

    wardrobe.hidden = true;
    wardrobeBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('dressing');

    held.clear();
    hasWalkTarget = false;
    if (!wardrobeBtn.hidden && !wardrobeBtn.disabled) {
      wardrobeBtn.focus?.();
    }
  }

  saveAppearanceBtn.onclick = () => {
    appearance = { ...draftAppearance };

    try {
      localStorage.setItem(activeAppearanceKey, JSON.stringify(appearance));
    } catch (error) {
      console.warn('[Temple3D] Diện mạo được dùng trong phiên này.', error);
    }

    closeWardrobe();
  };

  function onAccountSynced(event) {
    const email = event?.detail?.email;
    const nextKey = getScopedAppearanceKey(email);
    activeAppearanceKey = nextKey;
    if (isDressing || guestOffering || activeSeat) return;

    try {
      const saved = JSON.parse(localStorage.getItem(nextKey) || 'null');
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) {
        const nextLook = { ...appearance };
        if (saved.model === 'male' || saved.model === 'original') {
          nextLook.model = saved.model;
        }
        if (hairChoices.includes(saved.hair)) {
          nextLook.hair = saved.hair;
        }
        if (colorChoices.includes(saved.color)) {
          nextLook.color = saved.color;
        }
        fitLookToModel(nextLook);
        appearance = nextLook;
        applyAppearance(appearance);
      }
    } catch (error) {
      console.warn('[Temple3D] Không thể đồng bộ diện mạo theo tài khoản:', error);
    }
  }
  window.addEventListener('temple:account-synced', onAccountSynced);
  if (window.__SANH_SYNCED_ACCOUNT__?.email) {
    onAccountSynced({ detail: window.__SANH_SYNCED_ACCOUNT__ });
  }

  cancelAppearanceBtn.onclick = () => {
    applyAppearance(appearance);
    closeWardrobe();
  };

  function onEscapeWardrobeKeyDown(event) {
    if (event.key === 'Escape' && isDressing && !choosingBeforeEntry) {
      applyAppearance(appearance);
      closeWardrobe();
    }
  }
  window.addEventListener('keydown', onEscapeWardrobeKeyDown);

  const initialView = new URLSearchParams(
    location.search
  );

  const isArchitecturePreview =
    initialView.get('altar') === '1' ||
    initialView.get('detail') === '1' ||
    initialView.get('yard') === '1' ||
    initialView.get('front') === '1' ||
    initialView.get('avatar') === '1' ||
    initialView.get('pond') === '1';

  const initialSpawn = initialView.get('spawn');
  guest.position.set(
    0,
    0.05,
    isArchitecturePreview
      ? 5
      : initialSpawn === 'hall'
        ? 2.8
        : initialSpawn === 'courtyard'
          ? 23.5
          : 39.2
  );

  guest.rotation.y = 0;

  entranceGate.visible = !(
    initialView.get('yard') === '1' ||
    initialView.get('front') === '1'
  );

  world.add(guest);

  const held = new Set();
  const floorRay = new THREE.Raycaster();
  const floorPointer = new THREE.Vector2();
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.05);
  const walkTarget = new THREE.Vector3();
  const previousTouchAction = canvas.style.touchAction;

  let hasWalkTarget = false;
  const targetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.19, 0.24, 48),
    new THREE.MeshBasicMaterial({
      color: 0x91e8ca,
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    })
  );

  targetRing.rotation.x = -Math.PI / 2;
  targetRing.visible = false;
  world.add(targetRing);

  let tapStart = null;
  const seatControls = document.getElementById('prayerSeatControls');
  const seatButtons = Object.fromEntries(
    [...seatControls.querySelectorAll('[data-seat-action]')].map(button => [
      button.dataset.seatAction, button
    ])
  );

  const prayerSeats = [];
  const cushionGeometry = new THREE.CylinderGeometry(0.60, 0.57, 0.12, 40);
  const cushionCloth = new THREE.MeshStandardMaterial({
    color: 0x814743,
    roughness: 0.96
  });
  const seamGeometry = new THREE.TorusGeometry(0.582, 0.012, 8, 48);
  const seamCloth = new THREE.MeshStandardMaterial({
    color: 0xb18c63,
    roughness: 0.9
  });

  // Keep seat order for movement and prayer. Cull each side independently.
  const seatRows = [1.8, 4.1, 6.4, 8.7, 11.0, 13.3];
  const seatSides = [-2.20, 2.20];
  const seatBatches = Array.from({length: 4}, () => {
    const pads = new THREE.InstancedMesh(cushionGeometry, cushionCloth, 3);
    pads.castShadow = pads.receiveShadow = true;
    const seams = new THREE.InstancedMesh(seamGeometry, seamCloth, 3);
    world.add(pads, seams);
    return { pads, seams };
  });

  seatRows.forEach((z, row) => {
    seatSides.forEach((x, side) => {
      const position = new THREE.Vector3(x, 0.11, z);
      prayerSeats.push({ position });
      const { pads, seams } = seatBatches[side * 2 + Math.floor(row / 3)];
      pads.setMatrixAt(row % 3, new THREE.Matrix4().makeTranslation(x, position.y, z));
      const rim = new THREE.Matrix4().makeRotationX(Math.PI / 2);
      seams.setMatrixAt(row % 3, rim.setPosition(x, position.y + 0.05, z));
    });
  });
  for (const { pads, seams } of seatBatches) {
    pads.computeBoundingSphere();
    seams.computeBoundingSphere();
  }

  let carriedIncense = null;
  let guestOffering = null;
  let activeSeat = null;
  let prayerMode = false;
  let seatedAt = 0;
  let handsTogether = 0;
  let lastSeatFrame = 0;
  let bowStartedAt = null;
  let standingHeight = 0;
  let entryPosition = new THREE.Vector3();

  function nearbyPrayerSeat() {
    const p = guest.position;
    let nearest = null;
    let bestDistance = 1.35;

    for (const seat of prayerSeats) {
      const d = Math.hypot(p.x - seat.position.x, p.z - seat.position.z);
      if (d > bestDistance) continue;

      const occupied = devotees.some(npc =>
        npc.visible &&
        Math.hypot(npc.position.x - seat.position.x, npc.position.z - seat.position.z) < 0.9
      );
      if (occupied) continue;

      nearest = seat;
      bestDistance = d;
    }

    return nearest;
  }

  function refreshSeatControls() {
    const seated = Boolean(activeSeat);
    seatControls.hidden =
      isDressing || Boolean(carriedIncense || guestOffering) ||
      (!seated && !nearbyPrayerSeat());
    seatButtons.sit.hidden = seated;
    seatButtons.pray.hidden = !seated;
    seatButtons.bow.hidden = !seated;
    seatButtons.stand.hidden = !seated;
    seatButtons.bow.disabled = bowStartedAt !== null;
    seatButtons.pray.disabled = bowStartedAt !== null;
    seatButtons.pray.setAttribute('aria-pressed', String(prayerMode));
    seatButtons.pray.textContent = prayerMode ? 'Kết thúc cầu nguyện' : 'Cầu nguyện';
  }

  function leavePrayerSeat() {
    if (!activeSeat) return;
    activeSeat = null;
    prayerMode = false;
    bowStartedAt = null;
    guest.position.copy(entryPosition);
    guest.position.y = standingHeight;
    guestBody.kneeling = false;
    guestBody.kneelBlend = 0;
    applyHumanBow(guestBody, 0, 0);
    handsTogether = 0;
    lastSeatFrame = 0;
    guestBody.leftHand.rotation.z = 0;
    guestBody.rightHand.rotation.z = 0;
    guestBody.root.position.y = 0;
    held.clear();
    hasWalkTarget = false;
    refreshSeatControls();
  }

  seatControls.onclick = event => {
    const action = event.target.closest('[data-seat-action]')?.dataset.seatAction;
    if (!action || isDressing || carriedIncense || guestOffering) return;

    if (action === 'sit' && !activeSeat) {
      const seat = nearbyPrayerSeat();
      if (!seat) return;

      entryPosition.copy(guest.position);
      standingHeight = guest.position.y;
      activeSeat = seat;
      seatedAt = performance.now();
      lastSeatFrame = seatedAt;
      handsTogether = 0;
      guest.position.set(seat.position.x, standingHeight + 0.12, seat.position.z);
      guest.rotation.y = 0;
      held.clear();
      hasWalkTarget = false;
      targetRing.visible = false;
    } else if (activeSeat && action === 'pray' && bowStartedAt === null) {
      prayerMode = !prayerMode;
    } else if (activeSeat && action === 'bow' && bowStartedAt === null) {
      // Nếu người dùng bấm ngay khi vừa ngồi, hoàn tất nhịp hạ người trước.
      bowStartedAt = Math.max(performance.now(), seatedAt + 550);
    } else if (action === 'stand') {
      leavePrayerSeat();
    }

    refreshSeatControls();
  };

  function animatePrayerSeat(now) {
    const b = guestBody;
    const ease = THREE.MathUtils.smoothstep;
    const lerp = THREE.MathUtils.lerp;

    // Hạ người trong khoảng nửa giây.
    const settle = ease(now - seatedAt, 0, 550);
    const dt = Math.min(0.08, Math.max(0, (now - lastSeatFrame) / 1000));
    lastSeatFrame = now;

    b.kneeling = true;
    b.kneelBlend = settle;
    animateHuman(b, now, false, walkPhase);

    // Hai đầu gối ra trước, cẳng chân gập về sau.
    const hip = -0.95 * settle;
    const knee = 2.57 * settle;
    const ankle = (Math.PI - 1.62) * settle;

    b.leftLeg.rotation.x = b.rightLeg.rotation.x = hip;
    b.leftKnee.rotation.x = b.rightKnee.rotation.x = knee;
    b.leftFoot.rotation.x = b.rightFoot.rotation.x = ankle;
    b.leftFoot.position.y = b.rightFoot.position.y = -0.24;
    b.root.position.y = -0.24 * b.root.scale.y * settle;

    // Một lạy có bốn nhịp: thu tay, cúi, giữ, ngồi thẳng lại.
    let bowDepth = 0;
    let bowHands = 0;

    if (bowStartedAt !== null) {
      const seconds = Math.max(0, (now - bowStartedAt) / 1000);

      bowHands =
        ease(seconds, 0, 0.42) *
        (1 - ease(seconds, 2.40, 2.90));

      bowDepth =
        ease(seconds, 0.44, 1.26) *
        (1 - ease(seconds, 1.62, 2.40));

      if (seconds >= 2.90) bowStartedAt = null;
    }

    // Khi kết thúc cầu nguyện, tay cũng hạ xuống từ từ.
    const targetHands = Math.max(prayerMode ? 1 : 0, bowHands) * settle;
    handsTogether = lerp(
      handsTogether,
      targetHands,
      1 - Math.exp(-dt * 9)
    );

    // Mặt của mẫu hướng về +Z trong hệ tọa độ thân.
    b.upperBody.rotation.x = 0.035 * settle + 0.86 * bowDepth;
    b.head.rotation.x = 0.08 * handsTogether + 0.12 * bowDepth;

    // Khép tay theo bề rộng vai thật của mẫu Nam hoặc Nữ.
    const shoulderX = Math.abs(b.rightArm.position.x);
    const gather = Math.asin(
      THREE.MathUtils.clamp((shoulderX - 0.035) / 0.43, 0, 1)
    );

    const armPitch = lerp(-0.22 * settle, -1.82, handsTogether);

    b.leftArm.rotation.set(armPitch, 0, gather * handsTogether);
    b.rightArm.rotation.set(armPitch, 0, -gather * handsTogether);

    b.leftHand.rotation.z = -0.12 * handsTogether;
    b.rightHand.rotation.z = 0.12 * handsTogether;
  }

  // Mặc định mở thẳng cảnh Cổng Tam Quan trang nghiêm, không chặn bởi hộp thoại chọn nhân vật.
  // Chỉ mở sẵn tủ đồ khi có tham số ?wardrobe=1.
  if (!isArchitecturePreview && initialView.get('wardrobe') === '1') {
    wardrobeBtn.click();
  }

  canvas.style.touchAction = 'none';

  function onFloorPointerDown(event) {
    if (isDressing) return;
    if (!event.isPrimary || event.button !== 0) return;
    tapStart = { x: event.clientX, y: event.clientY };
  }

  function onFloorPointerCancel() {
    tapStart = null;
  }

  function onFloorPointerUp(event) {
    if (orbitState.moved) {
      onFloorPointerCancel();
      return;
    }

    if (!event.isPrimary || event.button !== 0 || !tapStart) return;

    const moved = Math.hypot(
      event.clientX - tapStart.x,
      event.clientY - tapStart.y
    );
    tapStart = null;

    const tapThreshold = event.pointerType === 'touch' ? 14 : 8;
    if (moved > tapThreshold || ritualStationAtPointer(event)) return;

    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    floorPointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      1 - ((event.clientY - rect.top) / rect.height) * 2
    );

    floorRay.setFromCamera(floorPointer, camera);

    const hit = floorRay.ray.intersectPlane(floorPlane, walkTarget);
    if (hit) {
      const seatOffsets = [[0, 1.0], [0, -1.0], [1.0, 0], [-1.0, 0]];
      for (const seat of prayerSeats) {
        if (Math.hypot(walkTarget.x - seat.position.x, walkTarget.z - seat.position.z) >= 0.85) continue;
        const occupied = devotees.some(npc =>
          npc.visible &&
          Math.hypot(npc.position.x - seat.position.x, npc.position.z - seat.position.z) < 0.9
        );
        if (occupied) continue;
        for (const [ox, oz] of seatOffsets) {
          const tx = seat.position.x + ox;
          const tz = seat.position.z + oz;
          if (isWalkable(tx, tz)) {
            walkTarget.x = tx;
            walkTarget.z = tz;
            break;
          }
        }
        break;
      }
    }
    hasWalkTarget = Boolean(hit && planWalkRoute(guest.position, walkTarget));
  }

  canvas.addEventListener('pointerdown', onFloorPointerDown);
  canvas.addEventListener('pointercancel', onFloorPointerCancel);
  canvas.addEventListener('pointerup', onFloorPointerUp);

  const walkKeys = ['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright'];
  let walkPhase = 0;

  function onWalkKeyDown(event) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const key = event.key.toLowerCase();
    if (!walkKeys.includes(key) || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    held.add(key);
  }
  function onWalkKeyUp(event) {
    held.delete(event.key.toLowerCase());
  }
  function onWindowBlur() {
    held.clear();
    activePointers.clear();
    pinchStartDistance = 0;
  }

  window.addEventListener('keydown', onWalkKeyDown);
  window.addEventListener('keyup', onWalkKeyUp);
  window.addEventListener('blur', onWindowBlur);

  // ===== GIỚI HẠN DI CHUYỂN =====

  // Tọa độ X/Z là mặt sàn. Chừa khoảng cho thân người sát vật cản.
  const guestRadius = 0.30;
  const walkCircles = [];
  const walkBoxes = [];

  function addWalkCircle(x, z, radius) {
    walkCircles.push({ x, z, radius: radius + guestRadius });
  }

  function addWalkBox(x, z, width, depth) {
    walkBoxes.push({ x, z, halfX: width / 2, halfZ: depth / 2 });
  }

  // Chân cột chính điện: lấy đúng danh sách đang dùng để dựng cột.
  for (const { x, z } of templePillarPositions) {
    addWalkCircle(x, z, 0.68);
  }

  // Tám chân cột cổng tam quan.
  for (const x of [-8.15, -3.35, 3.35, 8.15]) {
    for (const z of [32.82, 35.18]) {
      addWalkCircle(x, z, 0.57);
    }
  }

  // Chậu sen gốm trên nền, hai bên hàng cột.
  for (const x of [-6.2, 6.2]) {
    for (let z = -8; z <= 10; z += 6) {
      addWalkCircle(x, z, 0.46);
    }
  }

  // Bệ chuông, mõ, ống xăm.
  for (const station of ritualStations) {
    addWalkBox(station.position.x, station.position.z, 1.56, 1.46);
  }

  // Đệm hành lễ: vẫn đi được trên thảm đỏ, nhưng không đi xuyên qua đệm.
  for (const seat of prayerSeats) {
    addWalkCircle(seat.position.x, seat.position.z, 0.60);
  }

  // Bàn lễ và bệ tượng.
  addWalkBox(offeringTable.position.x, offeringTable.position.z, 5.72, 1.55);
  addWalkBox(0, -9.40, 11.0, 3.2);

  // Lan can hai hành lang.
  for (const side of [-1, 1]) {
    addWalkBox(side * 10.18, 2.2, 0.26, 25.1);
  }

  function isWalkable(x, z) {
    // Từ mặt trong vách hậu tới mép ngoài sân trước.
    if (z < -11.0 || z > 40.95) return false;

    // Hồ bắt đầu ở |x| = 10.25 và kéo tới z = 20.
    // Sau đầu hồ là phần sân lát rộng hơn.
    const halfWidth = z < 20.3 ? 9.94 : 11.55;
    if (Math.abs(x) > halfWidth) return false;

    for (const obstacle of walkCircles) {
      const dx = x - obstacle.x;
      const dz = z - obstacle.z;
      if (dx * dx + dz * dz < obstacle.radius ** 2) return false;
    }

    for (const obstacle of walkBoxes) {
      const dx = Math.max(Math.abs(x - obstacle.x) - obstacle.halfX, 0);
      const dz = Math.max(Math.abs(z - obstacle.z) - obstacle.halfZ, 0);
      if (dx * dx + dz * dz < guestRadius ** 2) return false;
    }

    // Tránh các khách đang đứng trong chính điện.
    for (const visitor of devotees) {
      if (visitor.visible &&
          Math.hypot(x - visitor.position.x, z - visitor.position.z) < 0.60) {
        return false;
      }
    }

    if (mainDevotee.visible &&
        Math.hypot(x - mainDevotee.position.x, z - mainDevotee.position.z) < 0.60) {
      return false;
    }

    return true;
  }

  function moveGuestSafely(position, dx, dz) {
    // Chia nhỏ bước để một khung hình chậm không làm người xuyên qua cột.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.10));
    const sx = dx / steps;
    const sz = dz / steps;

    for (let i = 0; i < steps; i++) {
      if (isWalkable(position.x + sx, position.z)) position.x += sx;
      if (isWalkable(position.x, position.z + sz)) position.z += sz;
    }
  }

  // Chỉ tìm đường khi người dùng bấm xuống nền.
  // Nếu đi thẳng được thì dùng luôn đích bấm.
  const walkRoute = [];

  function clearWalkSegment(ax, az, bx, bz) {
    const count = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 0.12));
    for (let i = 1; i <= count; i++) {
      const t = i / count;
      if (!isWalkable(ax + (bx - ax) * t, az + (bz - az) * t)) return false;
    }
    return true;
  }

  function planWalkRoute(start, goal) {
    walkRoute.length = 0;
    if (!isWalkable(goal.x, goal.z)) {
      let snapped = null;
      let bestDist = Infinity;
      for (const radius of [0.45, 0.9]) {
        for (let step = 0; step < 8; step++) {
          const angle = (step / 8) * Math.PI * 2;
          const cx = goal.x + Math.cos(angle) * radius;
          const cz = goal.z + Math.sin(angle) * radius;
          if (!isWalkable(cx, cz)) continue;
          const dist = Math.hypot(cx - start.x, cz - start.z);
          if (dist < bestDist) {
            bestDist = dist;
            snapped = { x: cx, z: cz };
          }
        }
        if (snapped) break;
      }
      if (!snapped) return false;
      goal.x = snapped.x;
      goal.z = snapped.z;
    }

    if (clearWalkSegment(start.x, start.z, goal.x, goal.z)) {
      walkRoute.push({ x: goal.x, z: goal.z });
      return true;
    }

    const MAX_BFS_NODES = 1200;
    const cell = 0.50;
    const queue = [{ x: start.x, z: start.z, parent: -1 }];
    const seen = new Set(['0,0']);
    const directions = [[0, -1], [0, 1], [-1, 0], [1, 0]];

    for (let index = 0; index < queue.length; index++) {
      const point = queue[index];

      if (Math.hypot(goal.x - point.x, goal.z - point.z) <= cell * 1.5 &&
          clearWalkSegment(point.x, point.z, goal.x, goal.z)) {
        const path = [{ x: goal.x, z: goal.z }];
        for (let j = index; j > 0; j = queue[j].parent) path.push(queue[j]);
        path.reverse();

        // Bỏ các điểm trung gian trên đoạn sàn thông thoáng.
        let from = start;
        for (let j = 0; j < path.length;) {
          let last = j;
          while (last + 1 < path.length &&
                 clearWalkSegment(from.x, from.z, path[last + 1].x, path[last + 1].z)) {
            last++;
          }
          from = path[last];
          walkRoute.push(from);
          j = last + 1;
        }
        return true;
      }

      if (queue.length >= MAX_BFS_NODES) break;

      for (const [ix, iz] of directions) {
        if (queue.length >= MAX_BFS_NODES) break;
        const x = point.x + ix * cell;
        const z = point.z + iz * cell;
        const key = `${Math.round((x - start.x) / cell)},${Math.round((z - start.z) / cell)}`;
        if (seen.has(key) || !clearWalkSegment(point.x, point.z, x, z)) continue;
        seen.add(key);
        queue.push({ x, z, parent: index });
      }
    }
    return false;
  }

  // ===== CAMERA THIRD PERSON =====

  const orbitState = {
    yaw: 0,
    pitch: 0.245,
    distance: 8.8,

    targetYaw: 0,
    targetPitch: 0.245,
    targetDistance: 8.8,

    dragging: false,
    moved: false,

    pointerId: null,

    startX: 0,
    startY: 0,

    lastX: 0,
    lastY: 0
  };

  const orbitCanvas = renderer.domElement;
  orbitCanvas.style.touchAction = 'none';

  const activePointers = new Map();
  let pinchStartDistance = 0;
  let pinchBaseTargetDistance = 8.8;

  const pondPreview = previewParams.get('pond') === '1';

  function canOrbitCamera() {
    return (
      !isDressing &&
      previewParams.get('avatar') !== '1' &&
      previewParams.get('pond') !== '1' &&
      previewParams.get('yard') !== '1' &&
      previewParams.get('front') !== '1' &&
      previewParams.get('gate') !== '1' &&
      previewParams.get('altar') !== '1' &&
      previewParams.get('detail') !== '1'
    );
  }

  function onOrbitPointerDown(event) {
    if (!canOrbitCamera()) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;

    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size >= 2) {
      const [p1, p2] = [...activePointers.values()];
      pinchStartDistance = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      pinchBaseTargetDistance = orbitState.targetDistance;
      orbitState.dragging = false;
      orbitState.moved = true;
      tapStart = null;
      pressedRitualStation = null;
      return;
    }

    if (orbitState.pointerId !== null) return;

    orbitState.dragging = true;
    orbitState.moved = false;
    orbitState.pointerId = event.pointerId;
    orbitState.startX = event.clientX;
    orbitState.startY = event.clientY;
    orbitState.lastX = event.clientX;
    orbitState.lastY = event.clientY;

    try {
      orbitCanvas.setPointerCapture(event.pointerId);
    } catch {
      // Bỏ qua nếu trình duyệt không giữ pointer capture trên sự kiện chạm giả lập
    }
  }

  function onOrbitPointerMove(event) {
    if (activePointers.has(event.pointerId)) {
      activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    }

    if (activePointers.size >= 2 && canOrbitCamera()) {
      const [p1, p2] = [...activePointers.values()];
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      if (pinchStartDistance > 0) {
        const scale = pinchStartDistance / dist;
        orbitState.targetDistance = THREE.MathUtils.clamp(
          pinchBaseTargetDistance * scale,
          3.2,
          10.5
        );
      }
      orbitState.moved = true;
      return;
    }

    if (!orbitState.dragging) return;
    if (event.pointerId !== orbitState.pointerId) return;
    if (!canOrbitCamera()) return;

    const totalX = event.clientX - orbitState.startX;
    const totalY = event.clientY - orbitState.startY;
    const dragThreshold = event.pointerType === 'touch' ? 12 : 6;

    if (Math.hypot(totalX, totalY) > dragThreshold) {
      orbitState.moved = true;
    }

    const dx = event.clientX - orbitState.lastX;
    const dy = event.clientY - orbitState.lastY;

    orbitState.lastX = event.clientX;
    orbitState.lastY = event.clientY;

    if (!orbitState.moved) return;

    orbitState.targetYaw -= dx * 0.005;
    orbitState.targetPitch = THREE.MathUtils.clamp(
      orbitState.targetPitch + dy * 0.0035,
      0.08,
      0.74
    );

    orbitCanvas.style.cursor = 'grabbing';
  }

  function stopOrbitCamera(event) {
    activePointers.delete(event.pointerId);
    let resetOrbit = false;
    if (activePointers.size === 0) {
      orbitState.dragging = false;
      orbitState.pointerId = null;
      pinchStartDistance = 0;
      resetOrbit = true;
    } else if (activePointers.size === 1 && pinchStartDistance > 0) {
      pinchStartDistance = 0;
      orbitState.dragging = false;
      orbitState.pointerId = null;
      resetOrbit = true;
    }

    if (!resetOrbit && event.pointerId !== orbitState.pointerId) {
      return;
    }

    orbitState.dragging = false;
    orbitState.pointerId = null;

    orbitCanvas.style.cursor =
      hoveredRitualStation ? 'pointer' : '';

    try {
      if (orbitCanvas.hasPointerCapture(event.pointerId)) {
        orbitCanvas.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Bỏ qua
    }
  }

  function onOrbitWheel(event) {
    if (!canOrbitCamera()) return;
    event.preventDefault();
    orbitState.targetDistance = THREE.MathUtils.clamp(
      orbitState.targetDistance + event.deltaY * 0.007,
      3.2,
      10.5
    );
  }

  orbitCanvas.addEventListener('pointerdown', onOrbitPointerDown, true);
  orbitCanvas.addEventListener('pointermove', onOrbitPointerMove, true);
  orbitCanvas.addEventListener('pointerup', stopOrbitCamera, true);
  orbitCanvas.addEventListener('pointercancel', stopOrbitCamera, true);
  orbitCanvas.addEventListener('lostpointercapture', stopOrbitCamera, true);
  orbitCanvas.addEventListener('wheel', onOrbitWheel, { passive: false });

  // Khôi phục camera
  function resetGuestCamera() {
    orbitState.targetYaw = 0;
    orbitState.targetPitch = 0.245;
    orbitState.targetDistance = 8.8;
  }

  function onResetCameraKeyDown(event) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!canOrbitCamera()) return;
    if (event.key.toLowerCase() === 'r' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      resetGuestCamera();
    }
  }
  window.addEventListener('keydown', onResetCameraKeyDown);

  // ===== TRẢI NGHIỆM BƯỚC QUA CỔNG =====

  let hasEnteredTemple = initialSpawn === 'hall';
  let entranceEffectStart = -1;
  let welcomeTimer = 0;

  const welcomeElement = document.getElementById('templeWelcome');
  const entranceReduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const originalCameraFov = camera.fov;

  function showTempleWelcomeBanner() {
    if (!welcomeElement) return;
    welcomeElement.classList.add('visible');
    clearTimeout(welcomeTimer);
    welcomeTimer = setTimeout(() => {
      welcomeElement.classList.remove('visible');
    }, 4000);
  }

  function updateTempleEntrance(now, z) {
    if (
      previewParams.get('gate') === '1' ||
      previewParams.get('yard') === '1' ||
      previewParams.get('front') === '1' ||
      previewParams.get('avatar') === '1' ||
      previewParams.get('pond') === '1' ||
      previewParams.get('altar') === '1' ||
      previewParams.get('detail') === '1'
    ) {
      return;
    }

    if (!hasEnteredTemple && z < 32.5) {
      hasEnteredTemple = true;
      entranceEffectStart = now;

      window.dispatchEvent(new CustomEvent('temple:ritual-feedback', {
        detail: { type: 'gateEntered' }
      }));

      showTempleWelcomeBanner();
    }

    if (entranceEffectStart < 0 || entranceReduceMotion) {
      return;
    }

    const progress = Math.min((now - entranceEffectStart) / 5000, 1);
    const blend = Math.sin(progress * Math.PI);

    camera.fov = originalCameraFov + blend * 6;
    camera.updateProjectionMatrix();

    if (progress >= 1) {
      camera.fov = originalCameraFov;
      camera.updateProjectionMatrix();
      entranceEffectStart = -1;
    }
  }

  // ===== GIAO DIỆN THEO VỊ TRÍ & DỊCH CHUYỂN NHANH =====

  const entranceHint = document.getElementById('hint');
  const entranceIncense = document.getElementById('incense');

  let currentGuestZone = '';

  function updateGuestZone(z) {
    let zone;

    if (z > 35.5) {
      zone = 'entrance';
    } else if (z > 18) {
      zone = 'courtyard';
    } else if (z > 5.5) {
      zone = 'hall';
    } else {
      zone = 'altar';
    }

    if (zone === currentGuestZone) return;

    currentGuestZone = zone;
    document.body.classList.toggle(
      'inside-main-hall',
      zone === 'hall' || zone === 'altar'
    );

    window.dispatchEvent(new CustomEvent('temple:zone-change', {
      detail: { zone, z }
    }));

    if (entranceIncense) {
      entranceIncense.hidden = zone !== 'altar';
    }

    renderZoneHint(zone);
  }

  function compactHints() {
    return innerWidth <= 560 || innerHeight <= 480 || matchMedia('(pointer: coarse)').matches;
  }

  function renderZoneHint(zone) {
    if (!entranceHint) return;

    switch (zone) {
      case 'entrance':
        entranceHint.textContent =
          compactHints()
            ? 'Chạm lối đi để qua cổng'
            : 'Chạm vào lối đi hoặc nhấn W để bước qua Cổng Tam Quan';
        break;

      case 'courtyard':
        entranceHint.textContent =
          compactHints() ? 'Chạm để đi · Kéo để xoay góc nhìn' : 'Kéo để xoay góc nhìn · Đi thẳng qua sân chùa vào Chính Điện';
        break;

      case 'hall':
        entranceHint.textContent =
          'Bạn đang ở trong Chính Điện · Tiến lên bàn Phật để hành lễ';
        break;

      case 'altar':
        entranceHint.textContent =
          'Chạm khay hương, lư hương, đại hồng chung, mõ gỗ hoặc ống xăm để hành lễ';
        break;
    }
  }

  function teleportGuest(target) {
    if (isDressing) closeWardrobe();
    if (activeSeat) leavePrayerSeat();
    if (carriedIncense) {
      carriedIncense.stick.scale.setScalar(1);
    }
    if (guestOffering) finishIncenseAction();
    if ((target === 'gate' || target === 'courtyard') && carriedIncense) {
      const { stick, tip } = carriedIncense;
      tip.visible = false;
      stick.scale.setScalar(1);
      const homeParent = stick.userData.homeParent || offeringDesk;
      homeParent.add(stick);
      if (stick.userData.homePos) stick.position.copy(stick.userData.homePos);
      if (stick.userData.homeQuat) stick.quaternion.copy(stick.userData.homeQuat);
      guestStickStock.push(carriedIncense);
      carriedIncense = null;
      wardrobeBtn.disabled = false;
    }
    held.clear();
    hasWalkTarget = false;
    walkRoute.length = 0;
    targetRing.visible = false;

    if (target === 'gate') {
      guest.position.set(0, 0.05, 39.2);
      guest.rotation.y = 0;
    } else if (target === 'courtyard') {
      guest.position.set(0, 0.05, 23.5);
      guest.rotation.y = 0;
    } else {
      guest.position.set(0, 0.05, 2.8);
      guest.rotation.y = 0;
      if (!hasEnteredTemple) {
        hasEnteredTemple = true;
        window.dispatchEvent(new CustomEvent('temple:ritual-feedback', {
          detail: { type: 'gateEntered' }
        }));
        showTempleWelcomeBanner();
      }
    }

    resetGuestCamera();
    orbitState.yaw = 0;
    orbitState.pitch = 0.245;
    hallHasMoved = true;
    updateGuestZone(guest.position.z);
  }

  function onTeleportEvent(event) {
    teleportGuest(event.detail?.target || 'hall');
  }
  window.addEventListener('temple:teleport', onTeleportEvent);

  // ===== BÀN DÂNG HƯƠNG CỦA NGƯỜI CHƠI =====
  const incenseShelfY = 0.61;
  const offeringSpot = new THREE.Vector3(-3.85, 0.05, -7.46);
  const pickupPitch = -1.14;
  const pickupRightRoll = -0.30;
  const pickupLeftRoll = 0.62;
  const lightPitch = -1.46;
  const lightRightRoll = -0.66;
  const lightLeftRoll = 0.20;
  const carryPitch = -1.32;
  const carryRightRoll = -0.58;
  const carryLeftRoll = 0.58;
  const shelfLean = 0.48;
  const offeringDesk = new THREE.Group();
  world.add(offeringDesk);

  const offeringWood = new THREE.MeshStandardMaterial({
    color: 0x68392c, roughness: 0.83
  });
  const offeringBronze = new THREE.MeshStandardMaterial({
    color: 0x99683c, metalness: 0.45, roughness: 0.55
  });
  const offeringAsh = new THREE.MeshStandardMaterial({
    color: 0xb1a497, roughness: 1
  });
  const offeringWax = new THREE.MeshStandardMaterial({
    color: 0xa34437, roughness: 0.78
  });
  const offeringBamboo = new THREE.MeshStandardMaterial({
    color: 0xb59767, roughness: 0.9
  });
  const guestEmberMat = new THREE.MeshBasicMaterial({ color: 0xffa14b });

  function addOfferingMesh(geometry, material, x, y, z, parent = offeringDesk) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  // Đo tầm với từ bàn tay trái/phải thật của mẫu nhân vật.
  function measureOfferingHand(pitch, roll, side = 'right') {
    const body = guestBody;
    const arm = side === 'left' ? body.leftArm : body.rightArm;
    const hand = side === 'left' ? body.leftHand : body.rightHand;
    const oldPosition = guest.position.clone();
    const oldYaw = guest.rotation.y;
    const oldRootYaw = body.root.rotation.y;
    const oldArm = arm.rotation.clone();
    const oldLean = body.upperBody.rotation.x;
    body.upperBody.rotation.x = shelfLean;

    guest.position.copy(offeringSpot);
    guest.rotation.y = 0;
    body.root.rotation.y = Math.PI;
    arm.rotation.set(pitch, 0, roll);
    guest.updateMatrixWorld(true);

    const point = hand.localToWorld(
      new THREE.Vector3(0, 0.015, 0)
    );
    world.worldToLocal(point);

    guest.position.copy(oldPosition);
    guest.rotation.y = oldYaw;
    body.root.rotation.y = oldRootYaw;
    arm.rotation.copy(oldArm);
    body.upperBody.rotation.x = oldLean;
    guest.updateMatrixWorld(true);

    return point;
  }

  const stickLength = 0.38;
  const stemGripOffset = 0.06;
  const pickupRightHand = measureOfferingHand(pickupPitch, pickupRightRoll, 'right');
  const pickupLeftHand = measureOfferingHand(pickupPitch, pickupLeftRoll, 'left');
  const pickupDir = pickupLeftHand.clone().sub(pickupRightHand).normalize();
  const pickupCenter = pickupRightHand.clone()
    .addScaledVector(pickupDir, stickLength / 2 - stemGripOffset);

  const lightRightHand = measureOfferingHand(lightPitch, lightRightRoll, 'right');
  const lightLeftHand = measureOfferingHand(lightPitch, lightLeftRoll, 'left');
  const lightDir = lightLeftHand.clone().sub(lightRightHand).normalize();
  const flamePoint = lightRightHand.clone()
    .addScaledVector(lightDir, stickLength - stemGripOffset);

  // Hộp / khay gỗ sơn son viền đồng đựng bó hương nằm ngang trên mặt gỗ.
  const stickRestY = Math.max(incenseShelfY + 0.048, pickupCenter.y - 0.008);
  const boxFloorY = stickRestY - 0.015;
  const boxBaseHeight = Math.max(0.020, boxFloorY - incenseShelfY);
  const boxLength = stickLength + 0.075;
  const boxDepth = 0.145;
  const wallHeight = 0.032;
  const wallThick = 0.014;

  const incenseBox = new THREE.Group();
  incenseBox.position.set(pickupCenter.x, incenseShelfY, pickupCenter.z);
  incenseBox.rotation.y = Math.atan2(-pickupDir.z, pickupDir.x);
  offeringDesk.add(incenseBox);

  // Chân đế thấp và thân đáy hộp gỗ.
  addOfferingMesh(
    new THREE.BoxGeometry(boxLength + 0.018, 0.008, boxDepth + 0.018),
    darkBronze,
    0, 0.004, 0,
    incenseBox
  );
  addOfferingMesh(
    new THREE.BoxGeometry(boxLength, boxBaseHeight, boxDepth),
    daisWood,
    0, boxBaseHeight / 2, 0,
    incenseBox
  );

  // Bốn thành hộp gỗ ôm lấy bó hương nằm ngang, viền chỉ vàng đồng cổ.
  const sideY = boxBaseHeight + wallHeight / 2;
  for (const side of [-1, 1]) {
    // Thành trước/sau thấp hơn nhẹ ở giữa để lộ thân hương nằm ngang.
    addOfferingMesh(
      new THREE.BoxGeometry(boxLength, wallHeight * 0.72, wallThick),
      daisWood,
      0, boxBaseHeight + wallHeight * 0.36, side * (boxDepth / 2 - wallThick / 2),
      incenseBox
    );
    addOfferingMesh(
      new THREE.BoxGeometry(boxLength, 0.0045, wallThick + 0.003),
      agedGold,
      0, boxBaseHeight + wallHeight * 0.72 + 0.002, side * (boxDepth / 2 - wallThick / 2),
      incenseBox
    );

    // Hai đầu thành trái/phải giữ gọn đầu nén hương.
    addOfferingMesh(
      new THREE.BoxGeometry(wallThick, wallHeight, boxDepth - wallThick * 2),
      daisWood,
      side * (boxLength / 2 - wallThick / 2), sideY, 0,
      incenseBox
    );
    addOfferingMesh(
      new THREE.BoxGeometry(wallThick + 0.003, 0.0045, boxDepth),
      agedGold,
      side * (boxLength / 2 - wallThick / 2), boxBaseHeight + wallHeight + 0.002, 0,
      incenseBox
    );

    // Hai thanh gác đồng cổ bên trong nâng nhẹ bó hương nằm ngang.
    addOfferingMesh(
      new THREE.CylinderGeometry(0.005, 0.006, boxDepth - wallThick * 2.4, 12),
      agedBronze,
      side * 0.115, boxBaseHeight + 0.005, 0,
      incenseBox
    ).rotation.x = Math.PI / 2;
  }

  // Lớp vải lót sẫm trong lòng hộp để bó hương nổi bật rõ nét.
  addOfferingMesh(
    new THREE.BoxGeometry(boxLength - wallThick * 2, 0.003, boxDepth - wallThick * 2),
    mats.red,
    0, boxBaseHeight + 0.0015, 0,
    incenseBox
  );

  // Đài nến đồng cổ đặt ngay bên phải hộp hương, cùng nằm trên mặt gỗ.
  const coasterHeight = 0.014;
  const candleTrayTopY = incenseShelfY + coasterHeight;
  addOfferingMesh(
    new THREE.CylinderGeometry(0.095, 0.102, coasterHeight, 32),
    daisWood,
    flamePoint.x, incenseShelfY + coasterHeight / 2, flamePoint.z
  );
  const coasterRing = addOfferingMesh(
    new THREE.TorusGeometry(0.096, 0.0035, 8, 32),
    agedGold,
    flamePoint.x, candleTrayTopY, flamePoint.z
  );
  coasterRing.rotation.x = Math.PI / 2;

  const dishTopY = candleTrayTopY + 0.044;
  const candleStandProfile = [
    [0.000, 0.000], [0.068, 0.000], [0.072, 0.008],
    [0.058, 0.015], [0.032, 0.021], [0.025, 0.029],
    [0.052, 0.036], [0.076, 0.043], [0.074, 0.048],
    [0.062, 0.045], [0.035, 0.037], [0.000, 0.036]
  ].map(([radius, y]) => new THREE.Vector2(radius, y));

  addOfferingMesh(
    new THREE.LatheGeometry(candleStandProfile, 36),
    altarBrass,
    flamePoint.x, candleTrayTopY, flamePoint.z
  );

  for (const [bandR, bandY, bandT] of [
    [0.070, candleTrayTopY + 0.008, 0.0030],
    [0.075, candleTrayTopY + 0.045, 0.0032]
  ]) {
    const ring = addOfferingMesh(
      new THREE.TorusGeometry(bandR, bandT, 8, 36),
      agedGold,
      flamePoint.x, bandY, flamePoint.z
    );
    ring.rotation.x = Math.PI / 2;
  }

  const waxBottom = dishTopY - 0.008;
  const waxTop = Math.max(waxBottom + 0.045, flamePoint.y - 0.022);
  const candleHeight = waxTop - waxBottom;

  const waxProfile = [
    [0.000, 0.000],
    [0.029, 0.000],
    [0.030, 0.060],
    [0.028, 0.840],
    [0.027, 0.960],
    [0.023, 1.000],
    [0.017, 0.950],
    [0.009, 0.920],
    [0.000, 0.920]
  ].map(([radius, t]) => new THREE.Vector2(radius, t * candleHeight));

  addOfferingMesh(
    new THREE.LatheGeometry(waxProfile, 28),
    altarWax,
    flamePoint.x, waxBottom, flamePoint.z
  );

  // Giọt sáp đỏ chảy dọc thân nến.
  for (let i = 0; i < 5; i++) {
    const angle = i * 1.32 + 0.4;
    const dripLength = 0.018 + (i % 3) * 0.012;
    const drip = addOfferingMesh(
      new THREE.SphereGeometry(0.0056, 10, 8),
      altarWax,
      flamePoint.x + Math.cos(angle) * 0.027,
      waxTop - dripLength * 0.45,
      flamePoint.z + Math.sin(angle) * 0.027
    );
    drip.scale.set(0.85, dripLength / 0.011, 0.85);
  }

  addOfferingMesh(
    new THREE.CylinderGeometry(0.0028, 0.0036, 0.024, 8),
    altarWickMaterial,
    flamePoint.x, waxTop + 0.007, flamePoint.z
  );

  const guestFlame = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: candleFireTexture,
      transparent: true,
      depthWrite: false,
      toneMapped: false
    })
  );
  guestFlame.center.set(0.5, 0.14);
  guestFlame.position.set(flamePoint.x, flamePoint.y - 0.012, flamePoint.z);
  guestFlame.scale.set(0.056, 0.118, 1);
  guestFlame.renderOrder = 10;
  offeringDesk.add(guestFlame);

  const guestFlameGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: candleGlowTexture,
      color: 0xffad56,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false
    })
  );
  guestFlameGlow.position.set(flamePoint.x, flamePoint.y + 0.022, flamePoint.z);
  guestFlameGlow.scale.set(0.30, 0.36, 1);
  guestFlameGlow.renderOrder = 9;
  offeringDesk.add(guestFlameGlow);

  const guestCandleLight = { intensity: 0 };

  // Bó 8 nén hương thanh mảnh chân đỏ nằm ngang gọn gàng trong khay gỗ.
  const UP_AXIS = new THREE.Vector3(0, 1, 0);
  const guestStickStock = [];
  const bambooLength = stickLength * 0.34;
  const powderLength = stickLength * 0.66;
  const stickGeometry = new THREE.CylinderGeometry(0.0038, 0.0038, bambooLength, 8);
  const powderGeometry = new THREE.CylinderGeometry(0.0052, 0.0052, powderLength, 8);
  const tipGeometry = new THREE.SphereGeometry(0.0058, 10, 8);

  const stickRestBase = pickupRightHand.clone()
    .addScaledVector(pickupDir, -stemGripOffset);
  stickRestBase.y = stickRestY;

  const stickSideAxis = new THREE.Vector3(-pickupDir.z, 0, pickupDir.x).normalize();
  const horizontalLayouts = [
    [-0.033, 0.000,  0.002,  0.012],
    [-0.011, 0.000, -0.003, -0.008],
    [ 0.011, 0.000,  0.001,  0.006],
    [ 0.033, 0.000, -0.002, -0.011],
    [-0.022, 0.010, -0.002,  0.009],
    [ 0.000, 0.010,  0.003, -0.006],
    [ 0.022, 0.010, -0.001,  0.010],
    [ 0.006, 0.019,  0.001, -0.005]
  ];

  function spawnStockStick([across, layerY, along, yawJitter]) {
    const stick = new THREE.Group();
    offeringDesk.add(stick);

    const dir = pickupDir.clone()
      .addScaledVector(stickSideAxis, yawJitter)
      .normalize();

    stick.position.copy(stickRestBase)
      .addScaledVector(stickSideAxis, across)
      .addScaledVector(pickupDir, along);
    stick.position.y += layerY;
    stick.quaternion.setFromUnitVectors(UP_AXIS, dir);
    stick.userData.homeParent = offeringDesk;
    stick.userData.homePos = stick.position.clone();
    stick.userData.homeQuat = stick.quaternion.clone();

    addOfferingMesh(
      stickGeometry, incenseRedMaterial, 0, bambooLength / 2, 0, stick
    );
    addOfferingMesh(
      powderGeometry, incenseStickMaterial,
      0, stickLength - powderLength / 2, 0, stick
    );
    const tip = addOfferingMesh(
      tipGeometry, incenseEmberMaterial, 0, stickLength, 0, stick
    );
    tip.castShadow = false;
    tip.visible = false;
    guestStickStock.push({ stick, tip });
  }

  function replenishIncenseStockIfNeeded() {
    if (guestStickStock.length > 0) return;
    for (const layout of horizontalLayouts) {
      spawnStockStick(layout);
    }
  }
  replenishIncenseStockIfNeeded();

  // Vòng sáng dẫn hướng và vùng chạm trực tiếp cho khay hương & lư hương chính
  const incenseTrayHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf4c978,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const incenseTrayHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.24, 0.285, 36),
    incenseTrayHaloMat
  );
  incenseTrayHalo.rotation.x = -Math.PI / 2;
  incenseTrayHalo.position.set(pickupCenter.x, incenseShelfY + 0.004, pickupCenter.z);
  offeringDesk.add(incenseTrayHalo);

  const invisibleHitMaterial = new THREE.MeshBasicMaterial({ visible: false });
  const incenseTrayProxy = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.62, 0.72),
    invisibleHitMaterial
  );
  incenseTrayProxy.position.set(
    (pickupCenter.x + flamePoint.x) * 0.5,
    incenseShelfY + 0.24,
    (pickupCenter.z + flamePoint.z) * 0.5
  );
  incenseTrayProxy.userData.ritualKind = 'incenseTray';
  offeringDesk.add(incenseTrayProxy);

  const incenseTrayStation = new THREE.Group();
  incenseTrayStation.position.copy(offeringSpot);
  incenseTrayStation.userData = {
    ritualKind: 'incenseTray',
    hoverTarget: incenseBox,
    hoverScale: 1.04
  };
  interactiveStations.push(incenseTrayStation);
  ritualHitMeshes.push(incenseTrayProxy);

  const altarBurnerHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffd584,
    transparent: true,
    opacity: 0.34,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const altarBurnerHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.38, 40),
    altarBurnerHaloMat
  );
  altarBurnerHalo.rotation.x = -Math.PI / 2;
  altarBurnerHalo.position.set(0, 1.926, 0.02);
  altarBurnerHalo.visible = false;
  offeringTable.add(altarBurnerHalo);

  const altarBurnerProxy = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 1.12, 0.96),
    invisibleHitMaterial
  );
  altarBurnerProxy.position.set(0, 2.34, 0.02);
  altarBurnerProxy.userData.ritualKind = 'altarBurner';
  offeringTable.add(altarBurnerProxy);

  const altarBurnerStation = new THREE.Group();
  altarBurnerStation.position.set(offeringTable.position.x, 0, offeringTable.position.z);
  altarBurnerStation.userData = {
    ritualKind: 'altarBurner',
    hoverTarget: incense,
    hoverScale: 1.035
  };
  interactiveStations.push(altarBurnerStation);
  ritualHitMeshes.push(altarBurnerProxy);

  const smokeData = new Float32Array(18 * 3);
  const guestSmokeGeometry = new THREE.BufferGeometry();
  guestSmokeGeometry.setAttribute(
    'position', new THREE.BufferAttribute(smokeData, 3)
  );
  const guestSmoke = new THREE.Line(
    guestSmokeGeometry,
    new THREE.LineBasicMaterial({
      color: 0xe0d9cd, transparent: true, opacity: 0.42, depthWrite: false
    })
  );
  guestSmoke.visible = false;
  guestSmoke.frustumCulled = false;
  world.add(guestSmoke);

  const plantedSticks = [];
  let totalPlantedCount = 0;
  let lastPlantedTip = null;

  // Các vị trí cắm hương trong bát tro lư đồng trên bàn Phật (hàng trước 3 nén chính).
  const burnerOrigin = new THREE.Vector3(
    offeringTable.position.x,
    1.92 + 0.52,
    offeringTable.position.z + 0.02
  );
  const burnerSlots = [
    [ 0.00,  0.11,  0.00,  0.04],
    [-0.07,  0.12,  0.05,  0.03],
    [ 0.07,  0.12, -0.05,  0.03],
    [-0.13,  0.08,  0.08,  0.02],
    [ 0.13,  0.08, -0.08,  0.02],
    [-0.04,  0.16,  0.03,  0.06],
    [ 0.04,  0.16, -0.03,  0.06],
    [ 0.00,  0.07,  0.00, -0.02]
  ];

  const rightGripPoint = new THREE.Vector3();
  const leftGripPoint = new THREE.Vector3();
  const midGripPoint = new THREE.Vector3();
  const horizStickDir = new THREE.Vector3();
  const uprightStickDir = new THREE.Vector3();
  const horizStickPos = new THREE.Vector3();
  const uprightStickPos = new THREE.Vector3();
  const horizStickQuat = new THREE.Quaternion();
  const uprightStickQuat = new THREE.Quaternion();
  const tipPosition = new THREE.Vector3();
  const gripOffset = 0.11;

  function inOfferingArea() {
    const p = guest.position;

    // Khoảng sàn trước bàn Phật trên thảm đỏ hoặc chếch trái cạnh bàn lễ.
    const frontOfAltar = Math.abs(p.x) <= 2.95 && p.z >= -5.0 && p.z <= 1.25;
    const leftOfAltar = p.x >= -4.6 && p.x <= -2.6 && p.z >= -5.6 && p.z <= -1.2;
    return frontOfAltar || leftOfAltar;
  }

  function nearIncenseTube() {
    const p = guest.position;
    const dx = p.x - offeringSpot.x;
    const dz = p.z - offeringSpot.z;

    // Dải sàn trước mặt gỗ, đủ rộng để khách tiếp cận từ bên trái.
    if (Math.abs(dx) > 1.35 || dz < -0.04 || dz > 2.1) return false;

    // Hoạt ảnh sẽ tự bước đoạn cuối tới vị trí lấy hương.
    return clearWalkSegment(p.x, p.z, offeringSpot.x, offeringSpot.z);
  }

  // Điểm đứng dâng hương chính giữa trước bàn Phật và lư hương.
  const altarOfferSpot = new THREE.Vector3(offeringTable.position.x, 0.05, -4.15);

  function startIncenseAction(kind) {
    if (guestOffering || activeSeat || isDressing) return;

    held.clear();
    hasWalkTarget = false;
    walkRoute.length = 0;
    targetRing.visible = false;
    wardrobeBtn.disabled = true;

    const target = kind === 'offer' ? altarOfferSpot : offeringSpot;
    const approachRoute = [];
    if (planWalkRoute(guest.position, target)) {
      approachRoute.push(...walkRoute);
      walkRoute.length = 0;
    } else {
      approachRoute.push({ x: target.x, z: target.z });
    }

    guestOffering = {
      kind,
      time: 0,
      target,
      approachRoute,
      approaching: true
    };
  }

  function finishIncenseAction() {
    guestOffering = null;
    held.clear();
    hasWalkTarget = false;
    applyHumanBow(guestBody, 0, 0);
    wardrobeBtn.disabled = Boolean(carriedIncense);
  }

  function placeStickInHands(uprightBlend) {
    if (!carriedIncense) return;

    guest.updateMatrixWorld(true);

    rightGripPoint.set(0, 0.015, 0);
    guestBody.rightHand.localToWorld(rightGripPoint);
    world.worldToLocal(rightGripPoint);

    leftGripPoint.set(0, 0.015, 0);
    guestBody.leftHand.localToWorld(leftGripPoint);
    world.worldToLocal(leftGripPoint);

    // Tư thế nằm ngang được đỡ bằng cả hai tay (lúc lấy và châm nến).
    horizStickDir.subVectors(leftGripPoint, rightGripPoint);
    if (horizStickDir.lengthSq() > 1e-6) {
      horizStickDir.normalize();
    } else {
      horizStickDir.copy(pickupDir);
    }
    horizStickQuat.setFromUnitVectors(UP_AXIS, horizStickDir);
    horizStickPos.copy(rightGripPoint).addScaledVector(horizStickDir, -stemGripOffset);

    // Tư thế đứng thẳng trang nghiêm giữa hai tay trước ngực (lúc cầm đi và cúi lễ).
    midGripPoint.addVectors(rightGripPoint, leftGripPoint).multiplyScalar(0.5);
    uprightStickDir.set(0, 0.96, 0.28).normalize()
      .transformDirection(guestBody.upperBody.matrixWorld);
    uprightStickQuat.setFromUnitVectors(UP_AXIS, uprightStickDir);
    uprightStickPos.copy(midGripPoint).addScaledVector(uprightStickDir, -gripOffset);

    const stick = carriedIncense.stick;
    stick.position.lerpVectors(horizStickPos, uprightStickPos, uprightBlend);
    stick.quaternion.slerpQuaternions(horizStickQuat, uprightStickQuat, uprightBlend);
  }

  function updateGuestOffering(now, dt) {
    const state = guestOffering;
    const b = guestBody;
    const smooth = THREE.MathUtils.smoothstep;
    const mix = THREE.MathUtils.lerp;
    let uprightBlend = 1;
    let holdStickInHands = Boolean(carriedIncense);

    if (state?.approaching) {
      const p = guest.position;
      const waypoint = state.approachRoute[0];

      if (!waypoint) {
        p.x = state.target.x;
        p.z = state.target.z;
        guest.rotation.y = 0;
        state.approaching = false;
      } else {
        const dx = waypoint.x - p.x;
        const dz = waypoint.z - p.z;
        const distance = Math.hypot(dx, dz);

        if (distance > 0.025) {
          const step = Math.min(distance, dt * 0.0022);
          const x = p.x, z = p.z;
          moveGuestSafely(p, dx * step / distance, dz * step / distance);

          if (step > 0 && Math.hypot(p.x - x, p.z - z) < 0.00001) {
            finishIncenseAction();
          } else {
            guest.rotation.y = Math.atan2(-dx, -dz);
            animateHuman(b, now, true);
            if (carriedIncense) {
              b.rightArm.rotation.set(carryPitch, 0, carryRightRoll);
              b.leftArm.rotation.set(carryPitch, 0, carryLeftRoll);
            }
          }
        } else {
          state.approachRoute.shift();
          if (!state.approachRoute.length) {
            p.x = state.target.x;
            p.z = state.target.z;
            guest.rotation.y = 0;
            state.approaching = false;
          }
        }
      }
    } else if (state) {
      state.time += Math.min(dt, 60) / 1000;
      const t = state.time;

      if (state.kind === 'take') {
        // Hai tay cùng đưa ra nhấc hương nằm ngang, đưa sang nến châm lửa, rồi thu về trước ngực.
        const reach = smooth(t, 0, 0.55);
        const lift = smooth(t, 0.60, 1.05);
        const light = smooth(t, 1.05, 1.65);
        const withdraw = smooth(t, 1.98, 2.65);

        b.upperBody.rotation.x = shelfLean * reach * (1 - withdraw);

        let pitch = mix(0, pickupPitch, reach);
        pitch = mix(pitch, -1.36, lift);
        pitch = mix(pitch, lightPitch, light);
        pitch = mix(pitch, carryPitch, withdraw);

        let rightRoll = mix(0, pickupRightRoll, reach);
        rightRoll = mix(rightRoll, lightRightRoll, light);
        rightRoll = mix(rightRoll, carryRightRoll, withdraw);

        let leftRoll = mix(0, pickupLeftRoll, reach);
        leftRoll = mix(leftRoll, lightLeftRoll, light);
        leftRoll = mix(leftRoll, carryLeftRoll, withdraw);

        b.rightArm.rotation.set(pitch, 0, rightRoll);
        b.leftArm.rotation.set(pitch, 0, leftRoll);

        if (t >= 0.55 && !carriedIncense && guestStickStock.length) {
          carriedIncense = guestStickStock.pop();
          holdStickInHands = true;
        }

        uprightBlend = withdraw;
        if (t >= 1.68 && carriedIncense) carriedIncense.tip.visible = true;
        if (t >= 2.70) finishIncenseAction();
      }

      if (state.kind === 'offer') {
        // Nhịp 1 (0 → 2.4s): Nâng hương hai tay và vái lễ chính giữa bàn Phật.
        // Nhịp 2 (2.4 → 3.0s): Bước sát mép bàn thờ.
        // Nhịp 3 (3.0 → 4.25s): Đưa tay lên cao và cắm nén hương vào bát tro lư đồng.
        // Nhịp 4 (4.25 → 5.1s): Hạ tay và lùi lại một bước trang nghiêm.
        const raise = smooth(t, 0, 0.55) * (1 - smooth(t, 1.95, 2.40));
        const bow = smooth(t, 0.60, 1.15) * (1 - smooth(t, 1.45, 1.95));
        const stepIn = smooth(t, 2.40, 3.00);
        const reachUp = smooth(t, 2.95, 3.65);
        const lowerArms = smooth(t, 4.25, 4.80);
        const stepBack = smooth(t, 4.40, 5.05);

        const plantZ = -4.76;
        if (t < 4.35) {
          guest.position.z = mix(altarOfferSpot.z, plantZ, stepIn);
        } else {
          guest.position.z = mix(plantZ, altarOfferSpot.z, stepBack);
        }
        guest.position.x = altarOfferSpot.x;
        guest.rotation.y = 0;

        const stepping = (t > 2.40 && t < 3.00) || (t > 4.40 && t < 5.05);
        animateHuman(b, now, stepping, t * 4.5);

        const reachFactor = reachUp * (1 - lowerArms);
        b.upperBody.rotation.x = 0.32 * bow + 0.16 * reachFactor;
        b.head.rotation.x = 0.11 * bow - 0.14 * reachFactor;

        let armPitch = mix(carryPitch, -1.88, raise);
        armPitch = mix(armPitch, -2.42, reachUp);
        armPitch = mix(armPitch, 0, lowerArms);

        let rightRoll = mix(carryRightRoll, -0.62, raise);
        rightRoll = mix(rightRoll, -0.42, reachUp);
        rightRoll = mix(rightRoll, 0, lowerArms);

        let leftRoll = mix(carryLeftRoll, 0.62, raise);
        leftRoll = mix(leftRoll, 0.42, reachUp);
        leftRoll = mix(leftRoll, 0, lowerArms);

        b.rightArm.rotation.set(armPitch, 0, rightRoll);
        b.leftArm.rotation.set(armPitch, 0, leftRoll);
        uprightBlend = 1;

        if (t >= 3.10 && carriedIncense && !state.planted) {
          if (!state.releasePos) {
            placeStickInHands(1);
            state.releasePos = carriedIncense.stick.position.clone();
            state.releaseQuat = carriedIncense.stick.quaternion.clone();

            const slot = burnerSlots[totalPlantedCount % burnerSlots.length];
            state.plantPos = new THREE.Vector3(
              burnerOrigin.x + slot[0],
              burnerOrigin.y,
              burnerOrigin.z + slot[1]
            );
            state.hoverPos = state.plantPos.clone();
            state.hoverPos.y += 0.26;
            state.plantQuat = new THREE.Quaternion().setFromEuler(
              new THREE.Euler(slot[3], 0, slot[2])
            );
          }

          holdStickInHands = false;
          const stick = carriedIncense.stick;
          const glide = smooth(t, 3.10, 3.85);
          const insert = smooth(t, 3.85, 4.25);

          if (t < 3.85) {
            stick.position.lerpVectors(state.releasePos, state.hoverPos, glide);
            stick.position.y += Math.sin(glide * Math.PI) * 0.14;
          } else {
            stick.position.lerpVectors(state.hoverPos, state.plantPos, insert);
          }
          stick.quaternion.slerpQuaternions(state.releaseQuat, state.plantQuat, glide);
          stick.scale.setScalar(mix(1, 1.45, glide));

          if (t >= 4.25) {
            stick.position.copy(state.plantPos);
            stick.quaternion.copy(state.plantQuat);
            stick.scale.setScalar(1.45);
            if (plantedSticks.length >= burnerSlots.length) {
              const oldest = plantedSticks.shift();
              if (oldest?.stick) offeringDesk.remove(oldest.stick);
            }
            plantedSticks.push(carriedIncense);
            totalPlantedCount += 1;
            lastPlantedTip = carriedIncense.tip;
            carriedIncense = null;
            state.planted = true;
            replenishIncenseStockIfNeeded();
            incenseEffect();
            window.dispatchEvent(new CustomEvent('temple:ritual-feedback', {
              detail: { type: 'incensePlanted' }
            }));
          }
        }

        if (t >= 5.10) {
          guest.position.x = altarOfferSpot.x;
          guest.position.z = altarOfferSpot.z;
          guest.rotation.y = 0;
          finishIncenseAction();
        }
      }
    } else if (carriedIncense) {
      // Hai tay giữ nén hương trang nghiêm trước ngực khi bước đi.
      b.rightArm.rotation.set(carryPitch, 0, carryRightRoll);
      b.leftArm.rotation.set(carryPitch, 0, carryLeftRoll);
      uprightBlend = 1;
    }

    // Hiệu ứng vòng sáng dẫn hướng trên khay hương và lư hương chính
    const haloPulse = 0.5 + 0.5 * Math.sin(now * 0.0034);
    const showTrayHalo = !carriedIncense && !guestOffering && guest.position.z < 9.5;
    incenseTrayHalo.visible = showTrayHalo;
    if (showTrayHalo) {
      incenseTrayHaloMat.opacity = 0.16 + haloPulse * 0.22;
      incenseTrayHalo.scale.setScalar(0.97 + haloPulse * 0.08);
    }

    const showBurnerHalo = Boolean(carriedIncense) && !guestOffering;
    altarBurnerHalo.visible = showBurnerHalo;
    if (showBurnerHalo) {
      altarBurnerHaloMat.opacity = 0.22 + haloPulse * 0.26;
      altarBurnerHalo.scale.setScalar(0.96 + haloPulse * 0.09);
    }

    // Ngọn nến trên khay hương lay nhẹ theo gió.
    const ft = now * 0.001;
    const flicker =
      1 +
      Math.sin(ft * 5.6 + 1.3) * 0.055 +
      Math.sin(ft * 9.8 + 1.3) * 0.032 +
      Math.sin(ft * 15.1 + 1.3) * 0.016;
    guestFlame.scale.set(0.056 / Math.sqrt(flicker), 0.118 * flicker, 1);
    guestFlameGlow.material.opacity = 0.38 + (flicker - 1) * 0.75;
    guestCandleLight.intensity = 0.32 * flicker;

    if (holdStickInHands && carriedIncense) placeStickInHands(uprightBlend);

    const activeSmokeTip = carriedIncense?.tip.visible
      ? carriedIncense.tip
      : lastPlantedTip;

    guestSmoke.visible = Boolean(activeSmokeTip);
    if (guestSmoke.visible) {
      activeSmokeTip.getWorldPosition(tipPosition);
      guestSmoke.position.copy(world.worldToLocal(tipPosition));

      for (let i = 0; i < 18; i++) {
        const h = i / 17;
        smokeData[i * 3] = Math.sin(now * 0.0017 - h * 6) * h * 0.045;
        smokeData[i * 3 + 1] = h * 0.32;
        smokeData[i * 3 + 2] = Math.cos(now * 0.0012 - h * 5) * h * 0.02;
      }
      guestSmokeGeometry.attributes.position.needsUpdate = true;
    }
  }

  const hallActionButton = document.getElementById('incense');
  const hallHint = document.getElementById('hint');
  const hallStartPosition = guest.position.clone();
  let hallHasMoved = false;

  const hallActions = {
    bell:          { label: 'Thỉnh chuông', type: 'ringBell' },
    woodfish:      { label: 'Gõ mõ',        type: 'strikeWoodenFish' },
    fortune:       { label: 'Xin xăm',      type: 'drawFortune' },
    takeIncense:   { label: 'Lấy hương' },
    offerIncense:  { label: 'Dâng hương' }
  };

  const stationReach = 2.45;

  function nearestHallAction() {
    if (activeSeat || guestOffering || isDressing) return '';

    const p = guest.position;

    if (carriedIncense) {
      if (inOfferingArea()) return 'offerIncense';
      return '';
    }

    if (nearIncenseTube() && guestStickStock.length) return 'takeIncense';
    if (nearbyPrayerSeat()) return '';

    let nearest = '';
    let bestDistance = stationReach;
    for (const station of ritualStations) {
      const d = Math.hypot(p.x - station.position.x, p.z - station.position.z);
      if (d < bestDistance) {
        nearest = station.userData.ritualKind;
        bestDistance = d;
      }
    }
    return nearest;
  }

  hallActionButton.onclick = () => {
    const kind = nearestHallAction();
    if (!kind) return;
    if (kind === 'takeIncense') return startIncenseAction('take');
    if (kind === 'offerIncense') return startIncenseAction('offer');

    window.dispatchEvent(new CustomEvent('temple:ritual', {
      detail: { type: hallActions[kind].type }
    }));
  };

  canvas.addEventListener('pointermove', onWorldPointerMove, { passive: true });
  canvas.addEventListener('pointerdown', onWorldPointerDown);
  canvas.addEventListener('pointerup', onWorldPointerUp);
  canvas.addEventListener('pointercancel', onWorldPointerCancel);
  canvas.addEventListener('pointerleave', onWorldPointerLeave);

  const hallWalkHint = () => compactHints()
    ? 'Chạm vào lối đi để di chuyển'
    : 'Bấm vào lối đi hoặc dùng WASD để di chuyển';

  function updateHallControls() {
    document.body.classList.toggle('seated-in-hall', Boolean(activeSeat));

    const kind = nearestHallAction();
    hallActionButton.hidden = !kind;
    if (kind && hallActionButton.textContent !== hallActions[kind].label) {
      hallActionButton.textContent = hallActions[kind].label;
    }

    if (guest.position.distanceTo(hallStartPosition) > 0.35) hallHasMoved = true;

    // Khi đang ở ngoài cổng hoặc ngoài sân chùa, giữ nguyên hướng dẫn theo vùng của updateGuestZone
    if (currentGuestZone === 'entrance' || currentGuestZone === 'courtyard') {
      return;
    }

    let text = '';

    if (!guestOffering && carriedIncense && !kind) {
      text = 'Chạm vào lư hương trên bàn Phật hoặc bước ra chính giữa để dâng hương';
    } else if (!kind && !activeSeat && !guestOffering && !isDressing && !nearbyPrayerSeat()) {
      const p = guest.position;

      if (inOfferingArea()) {
        text = 'Chạm vào khay hương bên trái bàn Phật để thắp hương hành lễ';
      } else if (p.z > 4.5) {
        text = `${hallWalkHint()} · Tiến lên bàn Phật để dâng hương, thỉnh chuông, gõ mõ, xin xăm`;
      } else {
        text = compactHints() ? 'Chạm vật phẩm hoặc bồ đoàn để hành lễ' : 'Chạm trực tiếp vào khay hương, đại hồng chung, mõ gỗ, ống xăm hoặc bồ đoàn để hành lễ';
      }
    }
    if (hallHint.textContent !== text) hallHint.textContent = text;
  }

  function updateGuest(now, dt) {
    updateGuestZone(guest.position.z);
    updateTempleEntrance(now, guest.position.z);

    if (previewParams.get('altar') === '1') {
      camera.position.set(
        0,
        3.65,
        3.8
      );

      camera.lookAt(
        0,
        3.35,
        -7.8
      );

      return;
    }

    if (previewParams.get('detail') === '1') {
      const prop = previewParams.get('prop');

      if (prop === 'bell' || prop === 'mo') {
        const isBell = prop === 'bell';
        const x = isBell ? -3.75 : 3.75;
        const offsetX = isBell ? 1.05 : 1.25;
        const cameraY = isBell ? 1.32 : 1.42;

        camera.position.set(x + offsetX, cameraY, 1.35);
        camera.lookAt(x, isBell ? 1.08 : 0.82, -1.2);
        return;
      }

      camera.position.set(
        2.45,
        2.95,
        -2.3
      );

      camera.lookAt(
        0,
        2.25,
        -7.8
      );

      return;
    }

    if (previewParams.get('gate') === '1') {
      camera.position.set(
        0,
        4.3,
        53
      );

      camera.lookAt(
        0,
        3.5,
        32
      );

      return;
    }

    if (previewParams.get('yard') === '1') {
      camera.position.set(
        12.5,
        7.8,
        42
      );

      camera.lookAt(
        0,
        4.7,
        3
      );

      return;
    }

    if (previewParams.get('front') === '1') {
      camera.position.set(
        0,
        5.5,
        39
      );

      camera.lookAt(
        0,
        5.2,
        2
      );

      return;
    }

    if (pondPreview) {
      camera.position.set(9.15, 3.1, 7.5);
      camera.lookAt(14.5, -0.15, -2.5);
      return;
    }

    if (isDressing) {
      const p = guest.position;
      const mobile = innerWidth <= 760;
      const angle = choosingBeforeEntry ? 0.22 : Math.PI / 3;
      const distance = mobile ? 5.2 : (choosingBeforeEntry ? 3.55 : 3.25);
      const sideOffset = mobile ? 0 : 0.40;
      const sin = Math.sin(angle);
      const cos = Math.cos(angle);

      // Camera nhìn chéo qua hành lang. Nhân vật quay mặt về camera.
      guest.rotation.y = Math.PI + angle;
      animateHuman(guestBody, now, false, walkPhase);

      camera.position.set(
        p.x + sin * distance,
        p.y + 1.25,
        p.z + cos * distance
      );

      camera.lookAt(
        p.x + cos * sideOffset,
        p.y + (mobile ? 0.15 : 0.85),
        p.z - sin * sideOffset
      );

      return;
    }

    if (previewParams.get('avatar') === '1') {
      const p = guest.position;

      const avatarAngle = previewParams.get('side');
      guest.rotation.y = Math.PI;

      if (avatarAngle === '1') guest.rotation.y = Math.PI * 1.5;
      if (avatarAngle === 'back') guest.rotation.y = 0;

      animateHuman(
        guestBody,
        now,
        false,
        walkPhase
      );

      camera.position.set(
        p.x,
        p.y + 1.24,
        p.z + 2.65
      );

      camera.lookAt(
        p.x,
        p.y + 0.93,
        p.z
      );

      return;
    }

    refreshSeatControls();

    if (activeSeat || guestOffering) {
      held.clear();
      hasWalkTarget = false;
      targetRing.visible = false;
    }

    const down = (a,b) => Number(held.has(a) || held.has(b));
    const inputX =
      down('d', 'arrowright') -
      down('a', 'arrowleft');

    const inputZ =
      down('s', 'arrowdown') -
      down('w', 'arrowup');

    const yaw = orbitState.yaw;

    const dx =
      inputX * Math.cos(yaw) +
      inputZ * Math.sin(yaw);

    const dz =
      -inputX * Math.sin(yaw) +
      inputZ * Math.cos(yaw);
    const magnitude = Math.hypot(dx,dz);
    const p = guest.position;
    const oldX = p.x, oldZ = p.z;
    const step = dt * 0.003;

    if (magnitude) {
      hasWalkTarget = false;

      moveGuestSafely(
        p,
        dx / magnitude * step,
        dz / magnitude * step
      );

      guest.rotation.y = Math.atan2(
        -dx,
        -dz
      );

    } else if (hasWalkTarget) {
      const waypoint = walkRoute[0];

      if (!waypoint) {
        hasWalkTarget = false;
      } else {
        const toX = waypoint.x - p.x;
        const toZ = waypoint.z - p.z;
        const remaining = Math.hypot(toX, toZ);

        if (remaining <= 0.045) {
          walkRoute.shift();
          hasWalkTarget = walkRoute.length > 0;
        } else {
          const travel = Math.min(step, remaining);
          moveGuestSafely(p, toX / remaining * travel, toZ / remaining * travel);
          guest.rotation.y = Math.atan2(-toX, -toZ);

          // Một NPC có thể vừa bước vào lối đã tính.
          if (travel > 0 && Math.hypot(p.x - oldX, p.z - oldZ) < travel * 0.05) {
            hasWalkTarget = planWalkRoute(p, walkTarget);
          }
        }
      }
    }

    targetRing.visible = hasWalkTarget;

    if (hasWalkTarget) {
      targetRing.position.set(walkTarget.x, 0.09, walkTarget.z);
      const pulse = 1 + 0.08 * Math.sin(now * 0.006);
      targetRing.scale.setScalar(pulse);
    }

    const distance = Math.hypot(p.x-oldX,p.z-oldZ);
    walkPhase += distance * 4.4;
    if (activeSeat) {
      animatePrayerSeat(now);
    } else {
      animateHuman(guestBody, now, distance > .0001, walkPhase);
    }
    updateGuestZone(guest.position.z);
    updateTempleEntrance(now, guest.position.z);

    // ===== CAMERA XOAY MƯỢT =====

    const narrow = innerWidth < innerHeight;

    const smooth =
      1 - Math.exp(-Math.min(dt, 50) * 0.012);

    orbitState.yaw = THREE.MathUtils.lerp(
      orbitState.yaw,
      orbitState.targetYaw,
      smooth
    );

    orbitState.pitch = THREE.MathUtils.lerp(
      orbitState.pitch,
      orbitState.targetPitch,
      smooth
    );

    orbitState.distance = THREE.MathUtils.lerp(
      orbitState.distance,
      orbitState.targetDistance,
      smooth
    );

    const cameraDistance =
      orbitState.distance * (narrow ? 1.13 : 1) *
      (1 + 0.30 * THREE.MathUtils.smoothstep(p.z, 28, 39.5) *
        (1 - THREE.MathUtils.smoothstep(camera.aspect, 0.50, 0.86)) *
        Math.max(0, Math.cos(orbitState.yaw)));

    const horizontalDistance =
      Math.cos(orbitState.pitch) * cameraDistance;

    const cameraX =
      p.x +
      Math.sin(orbitState.yaw) * horizontalDistance;

    const cameraY =
      p.y + 1.65 +
      Math.sin(orbitState.pitch) * cameraDistance;

    const cameraZ =
      p.z +
      Math.cos(orbitState.yaw) * horizontalDistance;

    let clampedX = cameraX;
    let clampedY = cameraY;
    let clampedZ = cameraZ;

    // Không cho camera xuyên ra sau vách hậu chính điện
    if (Math.abs(clampedX) < 11.2 && clampedZ < -11.05) {
      clampedZ = -11.05;
    }

    // Không cho camera xuyên lên trần / mái ngói khi nằm trong phạm vi mái chính điện
    if (clampedZ >= -11.4 && clampedZ <= 17.5 && Math.abs(clampedX) <= 11.6) {
      clampedY = Math.min(clampedY, 7.35);
    }

    // Không cho camera chìm xuống nền sân, mặt hồ sen hoặc gò trúc hai bên
    const minGroundY = Math.abs(clampedX) > 17.2 ? 1.85 : 0.68;
    clampedY = Math.max(clampedY, minGroundY);

    camera.position.set(
      clampedX,
      clampedY,
      clampedZ
    );

    const forwardLook = cameraDistance * 0.45;
    const gateApproach = THREE.MathUtils.smoothstep(p.z, 28, 39.5);
    const facingTemple = Math.max(0, Math.cos(orbitState.yaw));
    const lookHeight = 1.65 + 1.2 * gateApproach * facingTemple;

    camera.lookAt(
      p.x - Math.sin(orbitState.yaw) * forwardLook,
      p.y + lookHeight,
      p.z - Math.cos(orbitState.yaw) * forwardLook
    );
  }

  // Optional, local-only GLB replacement. The procedural Buddha remains the
  // default and stays visible until the rights-cleared CC0 scan loads.
  const modelParams = new URLSearchParams(location.search);
  const modelsRequested = modelParams.get('models') === '1';
  const buddhaModelRequested = true;
  if (!buddhaModelRequested && !modelsRequested) {
    window.__TEMPLE_BUDDHA_MODEL_SOURCE__ = 'custom-procedural';
  }
  const statsEnabled = modelParams.get('stats') === '1';
  let lastStatsAt = 0;
  let measuredFrames = 0;

  async function isLocalModelAvailable(url) {
    const response = await fetch(url, { method: 'HEAD', cache: 'no-store' });
    return response.ok;
  }

  function applyGiltFinish(root) {
    const processed = new Set();

    root.traverse(node => {
      if (!node.isMesh || !node.material) {
        return;
      }

      const materials = Array.isArray(node.material)
        ? node.material
        : [node.material];

      for (const material of materials) {
        if (!material || processed.has(material)) {
          continue;
        }

        processed.add(material);

        if (material.color) {
          material.color.setHex(0xb98b4c);
        }

        if ('metalness' in material) {
          material.metalness = 0.48;
        }

        if ('roughness' in material) {
          material.roughness = 0.57;
        }

        if ('envMapIntensity' in material) {
          material.envMapIntensity = 0.75;
        }

        if (material.emissive) {
          material.emissive.setHex(0x120b04);
          material.emissiveIntensity = 0.008;
        }

        if (material.normalMap) {
          material.normalScale?.set(0.85, 0.85);
        }

        material.needsUpdate = true;
      }

      node.castShadow = true;
      node.receiveShadow = true;
    });
  }

  // ===== TƯỢNG PHẬT CLEVELAND 1973.85 (TƯỢNG CHÍNH MẶC ĐỊNH) =====

  async function loadClevelandBuddha() {
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([
      import('three/addons/loaders/GLTFLoader.js'),
      import('three/addons/loaders/DRACOLoader.js')
    ]);

    const draco = new DRACOLoader();
    draco.setDecoderPath('/draco/');
    draco.setWorkerLimit(2);

    const loader = new GLTFLoader();
    loader.setDRACOLoader(draco);

    try {
      const gltf = await loader.loadAsync(
        '/assets/models/buddha-cleveland.glb'
      );

      const model = gltf.scene;

      if (disposed) {
        disposeThreeSceneResources(model);
        return;
      }

      const root = new THREE.Group();
      root.add(model);

      // ===== CHẤT LIỆU TƯỢNG PHẬT VÀNG CỔ =====

      model.traverse((obj) => {
        if (!obj.isMesh) return;

        // Tượng 407k tam giác đặt sát vách hậu trong mái điện, tắt castShadow/receiveShadow để tránh vẽ gấp đôi 407k tam giác mỗi frame
        obj.castShadow = false;
        obj.receiveShadow = false;

        const materials = Array.isArray(obj.material)
          ? obj.material
          : [obj.material];

        for (const mat of materials) {
          if (!mat || !mat.isMeshStandardMaterial) continue;

          const name = mat.name.toLowerCase();

          if (mat.map) {
            mat.map.anisotropy = Math.min(
              8,
              renderer.capabilities.getMaxAnisotropy()
            );
          }

          // Thân tượng và khuôn mặt
          if (name.includes('1973.85.a')) {
            mat.color.setRGB(1.80, 1.56, 1.18);

            mat.metalness = 0.48;
            mat.roughness = 0.82;
            mat.envMapIntensity = 1.15;

            mat.emissive.set(0xffc477);
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.28;
          }

          // Hào quang nguyên bản
          else if (name.includes('1973.85.b')) {
            mat.color.setRGB(2.4, 2.05, 1.42);

            mat.metalness = 0.56;
            mat.roughness = 0.78;
            mat.envMapIntensity = 1.2;

            mat.emissive.set(0xffb950);
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.42;
          }

          // Đài sen và chân đế
          else if (name.includes('1973.85.c')) {
            mat.color.setRGB(2.0, 1.72, 1.32);

            mat.metalness = 0.42;
            mat.roughness = 0.9;
            mat.envMapIntensity = 1.05;

            mat.emissive.set(0xffb765);
            mat.emissiveMap = mat.map;
            mat.emissiveIntensity = 0.18;
          }

          mat.needsUpdate = true;
        }
      });

      // Tự động căn chỉnh kích thước
      root.updateMatrixWorld(true);

      const bounds = new THREE.Box3().setFromObject(root);
      const size = bounds.getSize(new THREE.Vector3());

      if (!Number.isFinite(size.y) || size.y <= 0) {
        throw new Error('Kich thuoc tuong khong hop le');
      }

      const targetHeight = 5.88;
      const scale = targetHeight / size.y;

      root.scale.setScalar(scale);
      root.updateMatrixWorld(true);

      // Căn giữa và đặt đáy tượng lên bệ
      const finalBox = new THREE.Box3().setFromObject(root);
      const center = finalBox.getCenter(new THREE.Vector3());

      root.position.set(
        -center.x,
        -finalBox.min.y,
        -center.z
      );

      root.updateMatrixWorld(true);

      // Ẩn tượng và hào quang cũ
      for (const child of statue.children) {
        child.visible = false;
      }

      lotusThrone.visible = false;
      halo.visible = false;

      // Giữ đúng tỷ lệ tượng gốc
      statue.scale.set(1, 1, 1);

      statue.add(root);

      // ===== ÁNH SÁNG RIÊNG KHU VỰC TƯỢNG PHẬT =====

      const buddhaKeyLight = new THREE.SpotLight(
        0xffe2ae,
        32,
        12,
        Math.PI / 7,
        0.85,
        2
      );

      buddhaKeyLight.position.set(-1.8, 7.8, -3.8);

      buddhaKeyLight.target.position.set(
        0, 5.65, -8.25
      );

      buddhaKeyLight.castShadow = false;

      world.add(buddhaKeyLight);
      world.add(buddhaKeyLight.target);

      // Ánh sáng bù bên phải khuôn mặt

      const buddhaFillLight = new THREE.SpotLight(
        0xffe8c4,
        13,
        10,
        Math.PI / 6,
        0.9,
        2
      );

      buddhaFillLight.position.set(2.8, 6.3, -4.8);

      buddhaFillLight.target.position.set(
        0, 5.4, -8.25
      );

      buddhaFillLight.castShadow = false;

      world.add(buddhaFillLight);
      world.add(buddhaFillLight.target);

      window.__TEMPLE_BUDDHA_MODEL_SOURCE__ =
        'cleveland-1973-85';
    } finally {
      draco.dispose();
    }
  }

  async function upgradeBuddhaFromGLB() {
    if (performanceMode === 'saver') {
      lotusThrone.visible = true;
      halo.visible = true;
      for (const child of statue.children) child.visible = true;
      window.__TEMPLE_BUDDHA_MODEL_SOURCE__ = 'procedural-saver';
      return;
    }

    if (modelParams.get('fallbackBuddha') !== '1') {
      try {
        await loadClevelandBuddha();
        return;
      } catch (error) {
        console.warn(
          '[Temple3D] Chuyển sang tượng dự phòng do chưa nạp được tượng Cleveland:',
          error
        );
      }
    }

    let asset;
    let assetSource = 'procedural';
    try {
      const { loadGLTFAsset } = await import('./three-model-loader.js');
      const fallbackUrl = '/assets/models/buddha-cc0-fallback.glb';

      asset = await loadGLTFAsset(fallbackUrl, {
        targetHeight: 5.88,
        centerXZ: true
      });
      assetSource = 'mia-cc0-gilt-bronze';

      if (disposed) {
        asset.dispose();
        return;
      }

      if (assetSource === 'mia-cc0-gilt-bronze') {
        applyGiltFinish(asset.root);
        const originalCenter = new THREE.Box3()
          .setFromObject(asset.root)
          .getCenter(new THREE.Vector3());
        asset.root.scale.x *= 1.1;
        asset.root.updateMatrixWorld(true);
        const widenedCenter = new THREE.Box3()
          .setFromObject(asset.root)
          .getCenter(new THREE.Vector3());
        asset.root.position.x += originalCenter.x - widenedCenter.x;
        asset.root.position.z += originalCenter.z - widenedCenter.z;
        asset.root.updateMatrixWorld(true);
      }

      for (const child of statue.children) child.visible = false;
      statue.add(asset.root);
      lotusThrone.visible = false;
      halo.visible = true;
      window.__TEMPLE_BUDDHA_MODEL_SOURCE__ = assetSource;
    } catch (error) {
      lotusThrone.visible = true;
      halo.visible = true;
      for (const child of statue.children) child.visible = true;
      window.__TEMPLE_BUDDHA_MODEL_SOURCE__ = 'procedural';
      console.warn('[Temple3D] Optional Buddha GLB unavailable; keeping procedural statue:', error);
    }
  }

  function addEffect(object, update, duration = 1800) {
    if (effects.length >= MAX_EFFECTS) {
      const old = effects.shift(); world.remove(old.object); disposeThreeObjectTree(old.object);
    }
    world.add(object); effects.push({ object, update, elapsed: 0, duration });
  }
  function makeRing(x, y, z, color = 0xffd16b) {
    const mesh = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 8, 48),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 }));
    mesh.position.set(x, y, z); mesh.rotation.x = -Math.PI / 2;
    addEffect(mesh, (obj, dt, p) => { const s = 1 + p * 5; obj.scale.setScalar(s); obj.material.opacity = 0.85 * (1 - p); }, 1400);
  }
  function lotusBurst(count = 5) {
    for (let i = 0; i < Math.min(count, 18); i++) {
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), mats.lotus.clone());
      petal.position.set((Math.random() - 0.5) * 5, 1.2 + Math.random() * 3, -4 + Math.random() * 9);
      addEffect(petal, (obj, dt, p) => {
        obj.position.y += dt * 0.0015; obj.rotation.z += dt * 0.001;
        obj.material.opacity = 0.9 * (1 - p);
      }, 2600);
    }
  }
  function giftSparkBurst(x, y, z, count = 18, color = 0xffc45a) {
    for (let i = 0; i < count; i++) {
      const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const spark = new THREE.Mesh(new THREE.SphereGeometry(0.055 + Math.random() * 0.045, 8, 6), material);
      spark.position.set(x, y, z);
      const velocity = new THREE.Vector3(
        (Math.random() - 0.5) * 5,
        Math.random() * 4.5,
        (Math.random() - 0.5) * 4
      );
      addEffect(spark, (obj, dt, p) => {
        const step = dt * 0.001;
        obj.position.addScaledVector(velocity, step);
        velocity.y -= step * 2.4;
        obj.scale.setScalar(Math.max(0.01, 1 - p));
        obj.material.opacity = 0.95 * (1 - p);
      }, 1050);
    }
  }

  function playWorldGiftAction(action) {
    if (action === 'dragon') {
      const dragon = new THREE.Group();
      const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x2d9a54, roughness: 0.5, metalness: 0.12 });
      const goldMaterial = mats.goldBright.clone();
      for (let i = 0; i < 5; i++) {
        const segment = new THREE.Mesh(new THREE.SphereGeometry(0.28 - i * 0.025, 12, 8), bodyMaterial);
        segment.position.set(-i * 0.42, Math.sin(i * 0.8) * 0.12, 0);
        dragon.add(segment);
      }
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 14, 10), bodyMaterial);
      head.position.set(0.42, 0.05, 0); dragon.add(head);
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 8), goldMaterial);
        horn.position.set(0.3, 0.38, side * 0.18); horn.rotation.z = -0.35; dragon.add(horn);
      }
      const whisker = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 18, Math.PI), goldMaterial);
      whisker.position.set(0.58, -0.1, 0); dragon.add(whisker);
      dragon.position.set(-8, 6.2, -1.5);
      addEffect(dragon, (obj, dt, p) => {
        obj.position.x = -8 + p * 16;
        obj.position.y = 6.2 + Math.sin(p * Math.PI * 4) * 0.55;
        obj.position.z = -1.5 + Math.sin(p * Math.PI * 2) * 0.7;
        obj.rotation.z = Math.sin(p * Math.PI * 4) * 0.08;
        obj.scale.setScalar(0.72 + Math.sin(p * Math.PI) * 0.22);
        if (p > 0.72 && !obj.userData.gust) {
          obj.userData.gust = true;
          makeRing(0, 1.5, -0.2, 0x65d9a0);
          giftSparkBurst(0, 2.0, -0.2, 14, 0x65d9a0);
        }
      }, 2900);
      return;
    }
    if (action === 'rose' || action === 'lotus') {
      const bloom = new THREE.Group();
      bloom.position.set(0, 3.0, 2.5);
      const petalMaterial = mats.lotus.clone();
      for (let i = 0; i < 10; i++) {
        const angle = i * Math.PI * 2 / 10;
        const petal = new THREE.Mesh(new THREE.SphereGeometry(0.28, 10, 8), petalMaterial);
        petal.position.set(Math.cos(angle) * 0.35, Math.sin(angle) * 0.35, 0);
        petal.scale.set(1.0, 0.58, 0.48);
        petal.rotation.z = angle;
        bloom.add(petal);
      }
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), mats.goldBright.clone());
      bloom.add(heart);
      addEffect(bloom, (obj, dt, p) => {
        obj.position.y = 3.0 + p * 1.8;
        obj.rotation.z += dt * 0.0007;
        obj.scale.setScalar(0.35 + Math.sin(Math.min(1, p * 1.5) * Math.PI / 2) * 0.85);
        obj.children.forEach((petal, i) => { petal.rotation.z += dt * (i % 2 ? 0.0003 : -0.0003); });
        if (p > 0.28 && !obj.userData.petalBurst) {
          obj.userData.petalBurst = true;
          giftSparkBurst(0, 4.0, 2.5, 12, 0xf18eae);
        }
      }, 2100);
    }
  }

  function incenseEffect() {
    incenseBoostUntil = performance.now() + 6500;
  }

  function handleRitual(event) {
    if (!event || typeof event.type !== 'string') return;
    const stationKindByAction = {
      ringBell: 'bell',
      strikeWoodenFish: 'woodfish',
      drawFortune: 'fortune'
    };
    if (stationKindByAction[event.type]) triggerRitualStation(stationKindByAction[event.type]);
    ritualUntil = performance.now() + 7800;
    if (event.type === 'burnIncense') {
      incenseEffect();
      mainDevotee.visible = true;
      mainDevotee.position.z = 7.5;
      mainDevotee.scale.setScalar(1);
      mainDevotee.rotation.x = 0;
      mainHuman.upperBody.rotation.x = 0;
      mainHuman.head.rotation.x = 0;
      mainHuman.kneeling = false;
      mainHuman.kneelBlend = 0;
      applyHumanBow(mainHuman, 0);
      devoteeState.active = true;
      devoteeState.startedAt = performance.now();
      devoteeState.arrivedAt = 0;
    }
    else if (event.type === 'ringBell') { makeRing(-3.75, 1.85, -1.2, 0xffe18a); }
    else if (event.type === 'strikeWoodenFish') { makeRing(3.75, 0.9, -1.2); }
    else if (event.type === 'sendPrayer') lotusBurst(8);
    else if (event.type === 'offerGift') lotusBurst(Math.min(18, 5 + Math.ceil((event.coins || 10) / 10)));
    else if (event.type === 'grandCeremony') { lotusBurst(18); for (let i = 0; i < 5; i++) makeRing(0, 0.2 + i * 0.2, -7); }
    else if (event.type === 'drawFortune') { lotusBurst(5); makeRing(3.75, 0.85, -5.4, 0xffdf83); }
    start();
  }
  function onTempleRitual(event) { handleRitual(event.detail); }
  // A gift can arrive while the altar is empty; listen to the effect lifecycle,
  // not the character-interruption signal, so every started gift renders once.
  function applyGiftReactionProfile(profile) {
    const resolved = profile || { tier: 'small', intensity: 0.55, bowAmount: 0.08, durationMs: 1800 };
    const now = performance.now();
    for (const avatar of allHumanAvatars) {
      const wasActive = avatar.giftReactionUntil > now;
      if (!wasActive) {
        // Phase-based delay creates a soft wave through the congregation without randomness per gift.
        const phase = ((avatar.phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        avatar.giftReactionStartedAt = now + (phase / (Math.PI * 2)) * 420;
        avatar.giftReactionUntil = avatar.giftReactionStartedAt + resolved.durationMs;
      } else {
        avatar.giftReactionUntil = Math.max(avatar.giftReactionUntil, avatar.giftReactionStartedAt + resolved.durationMs);
      }
      if (resolved.intensity >= (avatar.giftReactionProfile?.intensity || 0)) avatar.giftReactionProfile = resolved;
    }
  }
  function onTempleGiftAction(event) {
    const action = event.detail?.action;
    if (!['dragon', 'rose', 'lotus'].includes(action)) return;
    playWorldGiftAction(action);
    applyGiftReactionProfile(event.detail?.reactionProfile);
  }
  function onTempleGiftReaction(event) {
    // Combo frames update gratitude intensity without replaying the 3D gift effect.
    applyGiftReactionProfile(event.detail?.reactionProfile);
  }
  window.addEventListener('temple:ritual', onTempleRitual);
  window.addEventListener('temple:gift-action', onTempleGiftAction);
  window.addEventListener('temple:gift-reaction', onTempleGiftReaction);

  function createShadowClock(balanced) {
    let nextActive = -Infinity;
    let last = -Infinity;
    let activeUntil = -Infinity;
    let x, y, z, turn, visible;
    return (now, actor, active) => {
      const p = actor.position;
      const jump = visible !== actor.visible ||
        Math.hypot(p.x - x, p.y - y, p.z - z) > 0.5;
      if (active || x !== p.x || y !== p.y || z !== p.z ||
          turn !== actor.rotation.y || visible !== actor.visible) {
        activeUntil = now + 350;
      }
      x = p.x;
      y = p.y;
      z = p.z;
      turn = actor.rotation.y;
      visible = actor.visible;
      if (now > activeUntil) {
        if (now - last < 100) return false;
        nextActive = -Infinity;
      } else if (balanced) {
        // Keep a steady 24 Hz shadow schedule even on uneven frame times.
        const interval = 1000 / 24;
        if (!jump && now + 0.01 < nextActive) return false;
        nextActive = jump || now - nextActive >= interval
          ? now + interval : nextActive + interval;
      }
      last = now;
      return true;
    };
  }

  // Keep ambient shadows moving while the player is idle.
  const balancedShadows = modelParams.get('shadows') === 'balanced';
  let shadowDue = createShadowClock(balancedShadows);
  const fullShadows = modelParams.get('shadows') === 'full';
  let shadowRefreshes = 0;
  renderer.shadowMap.autoUpdate = fullShadows;

  function frame(now) {
    if (disposed || document.hidden) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    if (
      renderProfile.tier === 'low' &&
      now - lastFrame < 33
    ) return;
    const dt = Math.min(50, now - (lastFrame || now));
    lastFrame = now; elapsed += dt;
    bambooWindTime.value = now * 0.001;

    // ===== MOVING CANOPY SHADOW =====

    const canopyTime = now * 0.001;

    // ===== BREATHING FOREST LIGHT =====

    for (const ray of forestRays) {
      const variation =
        0.90 +
        Math.sin(
          canopyTime * 0.32 + ray.phase
        ) * 0.065 +
        Math.sin(
          canopyTime * 0.17 + ray.phase
        ) * 0.035;

      ray.mesh.material.opacity =
        ray.opacity * variation;
    }

    canopyShadow.position.x =
      Math.sin(canopyTime * 0.37) * 0.13 +
      Math.sin(canopyTime * 0.71) * 0.035;

    canopyShadow.position.z =
      29.8 +
      Math.sin(canopyTime * 0.29) * 0.09;

    canopyShadowMaterial.opacity =
      0.26 +
      Math.sin(canopyTime * 0.42) * 0.022;

    pondTime.value = now * 0.001;
    updateTempleKoi(now);
    pondFlowers.forEach(({ flower, height, phase }) => {
      const t = now * 0.001;

      const floatWave =
        Math.sin(t * 0.85 + phase) * 0.009 +
        Math.cos(t * 1.23 + phase) * 0.004;

      flower.position.y = height + floatWave;

      flower.rotation.x =
        Math.sin(t * 0.63 + phase) * 0.035;

      if (flower.userData.restTilt === undefined) {
        flower.userData.restTilt = flower.rotation.z;
      }

      flower.rotation.z =
        flower.userData.restTilt +
        Math.cos(t * 0.52 + phase) * 0.025;
    });
    halo.rotation.z = Math.sin(elapsed * 0.00016) * 0.025;
    lotusThrone.rotation.y = Math.sin(elapsed * 0.00022) * 0.025;
    devoteeAvatars.forEach((avatar) => animateHuman(avatar, now, false));
    if (devoteeState.active) {
      const travel = Math.min(1, (now - devoteeState.startedAt) / devoteeState.duration);
      const eased = travel * travel * (3 - 2 * travel);
      // Use eased world-space distance, matching the actual translation below.
      const walkPhase = (eased * 11.2 / 2.2) * Math.PI * 2;
      if (travel >= 1 && !devoteeState.arrivedAt) devoteeState.arrivedAt = now;
      const ritualPose = getRitualPoseState({
        travel,
        elapsedAfterArrival: devoteeState.arrivedAt ? now - devoteeState.arrivedAt : 0,
        remainingMs: ritualUntil - now
      });
      mainHuman.kneelBlend = ritualPose.kneelBlend;
      mainHuman.kneeling = ritualPose.kneelBlend > 0.035;
      animateHuman(mainHuman, now, ritualPose.walking, walkPhase);
      mainDevotee.position.z = 7.5 - eased * 11.2;
      mainDevotee.scale.setScalar(1 - eased * 0.18);
      // The same eased timeline drives the procedural bow and GLB bow state.
      applyHumanBow(mainHuman, ritualPose.bowAmount, ritualPose.kneelBlend);
      applyGiftThankYouGesture(mainHuman, now);
      if (now > ritualUntil) {
        devoteeState.active = false;
        mainHuman.kneeling = false;
        mainHuman.kneelBlend = 0;
        applyHumanBow(mainHuman, 0);
        mainDevotee.visible = false;
      }
    }
    // Ánh sáng đèn dao động nhẹ
    lanterns.forEach((light, i) => {
      light.intensity =
        12.5 +
        Math.sin(now * 0.0018 + i * 1.7) * 0.38 +
        Math.sin(now * 0.0031 + i) * 0.12;
    });

    // Đèn đung đưa theo gió
    hangingLanterns.forEach(({ pivot, phase }) => {
      pivot.rotation.z =
        Math.sin(now * 0.00085 + phase) * 0.022;

      pivot.rotation.x =
        Math.sin(now * 0.00061 + phase) * 0.012;
    });
    const congregationGiftGlow = allHumanAvatars.reduce((peak, avatar) => Math.max(
      peak,
      getAvatarGiftReactionBlend(avatar, now) * (avatar.giftReactionProfile?.intensity || 0.55)
    ), 0);
    const specialGiftGlow = allHumanAvatars.reduce((peak, avatar) => Math.max(
      peak,
      avatar.giftReactionProfile?.tier === 'special' ? getAvatarGiftReactionBlend(avatar, now) : 0
    ), 0);
    const auraPulse = specialGiftGlow * (0.94 + Math.sin(elapsed * 0.008) * 0.06);
    lotusSparkMaterial.opacity = auraPulse * 0.88;
    if (auraPulse > 0.001) {
      for (let i = 0; i < lotusSparkCount; i++) {
        const progress = (lotusSparkPhases[i] + elapsed * 0.00001 * lotusSparkSpeeds[i]) % 1;
        const angle = lotusSparkPhases[i] * Math.PI * 2 + elapsed * 0.0007 * lotusSparkSpeeds[i];
        const radius = lotusSparkRadii[i] * (1 - progress * 0.58);
        const offset = i * 3;
        lotusSparkPositions[offset] = Math.cos(angle) * radius;
        lotusSparkPositions[offset + 1] = 0.32 + progress * 3.55;
        lotusSparkPositions[offset + 2] = Math.sin(angle) * radius;
      }
      lotusSparkGeometry.attributes.position.needsUpdate = true;
    }
    // Parent-group scaling opens both instanced petal tiers without rewriting
    // per-petal matrices or allocating objects in the render loop.
    lotusPetalRings.forEach((ring, index) => {
      const opening = auraPulse * (index === 0 ? 0.13 : 0.09);
      ring.scale.set(1 + opening, 1, 1 + opening);
    });
    haloGiftAuraMaterial.opacity = auraPulse * 0.42;
    haloGiftAura.scale.setScalar(1 + auraPulse * 0.12);
    lotusGiftAuraMaterial.opacity = auraPulse * 0.34;
    lotusGiftAura.scale.setScalar(1 + auraPulse * 0.18);
    // ===== ÁNH SÁNG CHÍNH ĐIỆN =====

    haloGlow.intensity =
      3.8 + auraPulse * 4.5;

    statueRimLight.intensity =
      0.56 + auraPulse * 0.48;

    mats.goldBright.emissiveIntensity =
      0.075 + auraPulse * 0.12;

    mats.statueStone.emissiveIntensity =
      0.012 + auraPulse * 0.018;

    buddhaLight.intensity =
      6.8 +
      Math.sin(elapsed * 0.0011) * 0.12 +
      congregationGiftGlow * 1.2;

    altarFill.intensity =
      6.5 +
      Math.sin(elapsed * 0.0034) * 0.32 +
      congregationGiftGlow * 1.5;

    updateRitualStationAnimations(now);
    offeringFlames.forEach((flame) => {
      const t = elapsed * 0.001;
      const phase = flame.userData.phase;

      const flicker =
        1 +
        Math.sin(t * 5.2 + phase) * 0.055 +
        Math.sin(t * 9.3 + phase) * 0.035 +
        Math.sin(t * 14.5 + phase) * 0.018;

      const wind =
        Math.sin(t * 2.1 + phase) * 0.055 +
        Math.sin(t * 4.6 + phase) * 0.025;

      flame.scale.set(
        0.105 / Math.sqrt(flicker),
        0.22 * flicker,
        1
      );

      flame.material.rotation = wind;

      const glow = flame.userData.glow;

      if (glow) {
        glow.material.opacity = 0.42 * flicker;

        glow.scale.set(
          0.63 * flicker,
          0.75 * flicker,
          1
        );
      }

      const light = flame.userData.light;

      if (light) {
        light.intensity = 0.38 * flicker;
        light.position.x = -wind * 0.08;
      }
    });
    offeringGlow.intensity =
      1.65 +
      Math.sin(elapsed * 0.008) * 0.12 +
      Math.sin(elapsed * 0.013) * 0.06;
    updateIncenseWisps(now);
    // ===== FLOATING MORNING DUST =====

    const dustTime = now * 0.001;

    dust.rotation.y =
      Math.sin(dustTime * 0.065) * 0.08;

    dust.position.x =
      Math.sin(dustTime * 0.17) * 0.12;

    dust.position.y =
      Math.sin(dustTime * 0.32) * 0.14;

    dust.position.z =
      Math.cos(dustTime * 0.13) * 0.08;

    // Chuyển động ánh nắng buổi sáng
    rayTime.value = dustTime;

    dustFrameCounter += 1;
    if (dustFrameCounter % dustUpdateStride === 0) {
      for (let i = 0; i < dustCount; i++) {
        const j = i * 3;

        const phase = dustPhases[i];
        const speed = dustSpeeds[i];
        const t = dustTime * speed;

        dustPositions[j] =
          dustOrigins[j] +
          Math.sin(t + phase) * 0.25 +
          Math.cos(t * 0.43 + phase) * 0.12;

        dustPositions[j + 1] =
          dustOrigins[j + 1] +
          Math.sin(t * 0.67 + phase) * 0.32;

        dustPositions[j + 2] =
          dustOrigins[j + 2] +
          Math.cos(t * 0.72 + phase) * 0.19;
      }

      dustGeometry.attributes.position.needsUpdate = true;
    }

    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i]; effect.elapsed += dt;
      const p = Math.min(1, effect.elapsed / effect.duration);
      effect.update(effect.object, dt, p);
      if (p >= 1) { world.remove(effect.object); disposeThreeObjectTree(effect.object); effects.splice(i, 1); }
    }
    updateGuest(now, dt);

    const modelPreview = ['altar', 'detail', 'pond', 'front', 'yard', 'avatar']
      .some(key => previewParams.get(key) === '1');

    if (!isDressing && !modelPreview) {
      updateGuestOffering(now, dt);
      updateHallControls();
    }

    gardenView?.update(camera);
    const refreshShadow = fullShadows || shadowDue(now, guest, Boolean(
      guestOffering || activeSeat || bowStartedAt !== null ||
      devoteeState.active || now < ritualUntil || effects.length
    ));
    if (refreshShadow) renderer.shadowMap.needsUpdate = true;
    if (statsEnabled && (refreshShadow || renderer.shadowMap.needsUpdate)) shadowRefreshes++;
    const adapt = adaptiveGovernor.recordFrame(now);
    if (adapt.changed) {
      renderer.setPixelRatio(adapt.pixelRatio);
      renderer.setSize(innerWidth, innerHeight, false);
    }
    renderer.render(scene, camera);
    if (statsEnabled) measuredFrames++;
    if (statsEnabled && now - lastStatsAt >= 5000) {
      const info = renderer.info;
      console.info('[Temple3D] GPU frame stats', {
        decor: { ...decorStats },
        batching: { ...detailStats },
        garden: gardenView?.stats() ?? 'off',
        fps: lastStatsAt ? +(1000 * measuredFrames / (now-lastStatsAt)).toFixed(1) : null,
        shadowMode: fullShadows ? 'full' : balancedShadows ? 'balanced' : 'adaptive',
        shadowRefreshes,
        renderedFrames: measuredFrames,
        drawCalls: info.render.calls,
        triangles: info.render.triangles,
        geometries: info.memory.geometries,
        textures: info.memory.textures,
        activeEffects: effects.length,
        pixelRatio: renderer.getPixelRatio()
      });
      shadowRefreshes = 0;
      measuredFrames = 0;
      lastStatsAt = now;
    }
    if (!effects.length && now > ritualUntil && elapsed > 60000) elapsed = 0;
  }
  let pagePaused = false;
  function start() {
    if (!disposed && !pagePaused && !document.hidden && !raf && window.__TEMPLE_3D_READY__) {
      raf = requestAnimationFrame(frame);
    }
  }
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    lastFrame = lastStatsAt = measuredFrames = shadowRefreshes = 0;
    adaptiveGovernor.reset();
    shadowDue = createShadowClock(balancedShadows);
    onWindowBlur();
  }
  let resourcesDisposed = false;
  function releaseWorldResources() {
    if (resourcesDisposed) return;
    resourcesDisposed = true;
    clearTimeout(welcomeTimer);
    window.removeEventListener('temple:ritual', onTempleRitual);
    window.removeEventListener('temple:gift-action', onTempleGiftAction);
    window.removeEventListener('temple:gift-reaction', onTempleGiftReaction);
    window.removeEventListener('temple:teleport', onTeleportEvent);
    window.removeEventListener('temple:account-synced', onAccountSynced);
    window.removeEventListener('keydown', onEscapeWardrobeKeyDown);
    window.removeEventListener('keydown', onWalkKeyDown);
    window.removeEventListener('keyup', onWalkKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('keydown', onResetCameraKeyDown);
    orbitCanvas.removeEventListener('pointerdown', onOrbitPointerDown, true);
    orbitCanvas.removeEventListener('pointermove', onOrbitPointerMove, true);
    orbitCanvas.removeEventListener('pointerup', stopOrbitCamera, true);
    orbitCanvas.removeEventListener('pointercancel', stopOrbitCamera, true);
    orbitCanvas.removeEventListener('lostpointercapture', stopOrbitCamera, true);
    orbitCanvas.removeEventListener('wheel', onOrbitWheel);
    canvas.removeEventListener('pointermove', onWorldPointerMove);
    canvas.removeEventListener('pointerdown', onWorldPointerDown);
    canvas.removeEventListener('pointerup', onWorldPointerUp);
    canvas.removeEventListener('pointercancel', onWorldPointerCancel);
    canvas.removeEventListener('pointerleave', onWorldPointerLeave);
    canvas.removeEventListener('pointerdown', onFloorPointerDown);
    canvas.removeEventListener('pointerup', onFloorPointerUp);
    canvas.removeEventListener('pointercancel', onFloorPointerCancel);
    canvas.style.touchAction = previousTouchAction;
    canvas.style.cursor = '';
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('resize', onWindowResize);
    for (const effect of effects.splice(0)) {
      world.remove(effect.object);
      disposeThreeObjectTree(effect.object);
    }
    for (const entry of avatarCache.values()) {
      if (entry && entry !== guestBody && entry.root) {
        disposeThreeSceneResources(entry.root);
      }
    }
    avatarCache.clear();
    gardenView?.dispose();
    disposeThreeSceneResources(scene);
    renderer.dispose();
  }
  function onVisibilityChange() { if (document.hidden) stop(); else start(); }
  function onWindowResize() {
    if (disposed) return;
    if (currentGuestZone === 'entrance' || currentGuestZone === 'courtyard') {
      renderZoneHint(currentGuestZone);
    }
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
  }
  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('resize', onWindowResize);
  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    disposed = true;
    stop();
    releaseWorldResources();
    canvas.hidden = true;
    stage.classList.remove('temple-3d-mode');
    window.__TEMPLE_3D_READY__ = false;
    window.dispatchEvent(new CustomEvent('temple:3d-unavailable', {
      detail: { reason: 'context-lost' }
    }));
  });
  window.addEventListener('pagehide', event => {
    pagePaused = true;
    stop();

    // Trình duyệt đang giữ nguyên trang để người dùng bấm Back.
    if (event.persisted) return;

    disposed = true;
    releaseWorldResources();
  });

  window.addEventListener('pageshow', event => {
    if (event.persisted && !disposed) {
      pagePaused = false;
      start();
    }
  });

  let buddhaLoadPromise = Promise.resolve();
  if (modelsRequested || buddhaModelRequested) {
    window.__TEMPLE_BUDDHA_MODEL_SOURCE__ = 'loading';
    buddhaLoadPromise = upgradeBuddhaFromGLB();
  }

  // Luôn đợi nạp xong tôn tượng Phật Cleveland (7.5 MB đã nén tối ưu) và ngoại cảnh trước khi mở màn che
  // để không bao giờ nháy tượng giả màu trắng hay giật lag sau khi vào sảnh
  reportBootProgress(82, 'Đang thỉnh tôn tượng Phật & hoàn thiện ngoại cảnh…');
  await Promise.race([
    Promise.all([buddhaLoadPromise, gardenReadyPromise]),
    new Promise((resolve) => setTimeout(resolve, 6500))
  ]);

  if (disposed) return;
  reportBootProgress(90, 'Đang hoàn thiện ánh sáng & đổ bóng…');
  await yieldToBrowser();
  if (typeof renderer.compileAsync === 'function') {
    await Promise.race([
      renderer.compileAsync(scene, camera).catch(() => {}),
      new Promise((resolve) => setTimeout(resolve, 2200))
    ]);
  } else {
    renderer.compile(scene, camera);
  }
  if (disposed) return;

  updateGuestZone(guest.position.z);
  reportBootProgress(100, 'Chánh điện đã sẵn sàng');
  canvas.hidden = false;
  window.__TEMPLE_3D_READY__ = true;
  window.dispatchEvent(new Event('temple:3d-ready'));
  start();
  if (modelsRequested) {
    void upgradeDevoteesFromGLB();
  }
}

