import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import { FighterProfile, JointPose, WeaponType } from '../types';
import { WeaponTrail } from './WeaponTrail';

export const DEFAULT_POSE: JointPose = {
  hipY: 0.96,
  hipZ: 0,
  torsoPitch: 0.08,
  torsoYaw: 0.36,
  torsoRoll: 0,
  headPitch: -0.04,
  headYaw: -0.30,
  // Off-hand in crisp athletic martial-arts guard/counterweight (never awkward or folded into chest!)
  lShoulderX: -0.22,
  lShoulderY: 0.14,
  lShoulderZ: 0.24,
  lElbowX: -0.52,
  // Weapon hand poised forward cleanly
  rShoulderX: -0.34,
  rShoulderY: -0.14,
  rShoulderZ: -0.18,
  rElbowX: -0.58,
  weaponPitch: 0.22,
  weaponRoll: 0.0,
  weaponYaw: 0.0,
  lHipX: -0.26,
  lHipZ: 0.08,
  lKneeX: 0.36,
  rHipX: 0.22,
  rHipZ: -0.08,
  rKneeX: 0.30
};

type BoneKey =
  | 'hips'
  | 'spine'
  | 'chest'
  | 'neck'
  | 'head'
  | 'lUpperArm'
  | 'lLowerArm'
  | 'lHand'
  | 'rUpperArm'
  | 'rLowerArm'
  | 'rHand'
  | 'lUpperLeg'
  | 'lLowerLeg'
  | 'rUpperLeg'
  | 'rLowerLeg';

interface BoundBone {
  node: THREE.Object3D;
  restLocal: THREE.Quaternion;
  restWorld: THREE.Quaternion;
  restWorldInv: THREE.Quaternion;
  restPos: THREE.Vector3;
}

interface TrackedMaterial {
  mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial;
  baseColor: THREE.Color;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
}

const sharedLoader = new GLTFLoader();
sharedLoader.register((parser) => new VRMLoaderPlugin(parser));

// In-memory binary cache for all downloaded .glb/.vrm files so switching warriors or rematching is INSTANT!
const glbBufferCache = new Map<string, ArrayBuffer>();
const glbInflight = new Map<string, Promise<ArrayBuffer>>();
const glbProgressListeners = new Map<string, Set<(pct: number) => void>>();
const glbLastProgress = new Map<string, number>();

async function fetchGlbWithRetry(
  url: string,
  onProgress?: (pct: number) => void,
  retries = 2
): Promise<ArrayBuffer> {
  const cached = glbBufferCache.get(url);
  if (cached) {
    onProgress?.(100);
    return cached;
  }

  if (onProgress) {
    let set = glbProgressListeners.get(url);
    if (!set) {
      set = new Set();
      glbProgressListeners.set(url, set);
    }
    set.add(onProgress);
    const prev = glbLastProgress.get(url);
    if (prev !== undefined) onProgress(prev);
  }

  let promise = glbInflight.get(url);
  if (!promise) {
    promise = (async () => {
      let lastErr: unknown;
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          const res = await fetch(url, { cache: 'force-cache' }).catch(() => fetch(url));
          if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);

          const total = Number(res.headers.get('content-length') || 0);
          let buf: ArrayBuffer;

          if (res.body && total > 0) {
            const reader = res.body.getReader();
            const chunks: Uint8Array[] = [];
            let received = 0;
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              if (value) {
                chunks.push(value);
                received += value.byteLength;
                const pct = Math.min(96, Math.round((received / total) * 96));
                glbLastProgress.set(url, pct);
                glbProgressListeners.get(url)?.forEach((fn) => fn(pct));
              }
            }
            const merged = new Uint8Array(received);
            let offset = 0;
            for (const c of chunks) {
              merged.set(c, offset);
              offset += c.byteLength;
            }
            buf = merged.buffer;
          } else {
            buf = await res.arrayBuffer();
          }

          glbBufferCache.set(url, buf);
          glbLastProgress.set(url, 100);
          glbProgressListeners.get(url)?.forEach((fn) => fn(100));
          glbInflight.delete(url);
          glbProgressListeners.delete(url);
          return buf;
        } catch (err) {
          lastErr = err;
          if (attempt < retries) {
            await new Promise((r) => setTimeout(r, 500 * (attempt + 1)));
          }
        }
      }
      glbInflight.delete(url);
      glbProgressListeners.delete(url);
      throw lastErr;
    })();
    glbInflight.set(url, promise);
  }

  return promise;
}

/** Gently warm the browser & RAM cache for the remaining roster models in the background */
export function preloadWarriorModels(urls: string[]): void {
  const queue = urls.filter((u) => !glbBufferCache.has(u) && !glbInflight.has(u));
  const next = () => {
    const url = queue.shift();
    if (!url) return;
    fetchGlbWithRetry(url, undefined, 1)
      .catch(() => {})
      .finally(() => {
        setTimeout(next, 250);
      });
  };
  setTimeout(next, 450);
}

const Q_RIGHT_DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI * 0.48);
const Q_RIGHT_DOWN_INV = Q_RIGHT_DOWN.clone().invert();
const Q_LEFT_DOWN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI * 0.48);
const Q_LEFT_DOWN_INV = Q_LEFT_DOWN.clone().invert();

export class FighterRig {
  public readonly root = new THREE.Group();
  private readonly modelContainer = new THREE.Group();
  private modelWrapper: THREE.Group | null = null;
  private vrm: VRM | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clipActions = new Map<string, THREE.AnimationAction>();
  private activeClipKey: string | null = null;
  private bones: Partial<Record<BoneKey, BoundBone>> = {};
  private trackedMats: TrackedMaterial[] = [];
  private modelScale = 1;
  private disposed = false;

  // Live 3D model streaming / readiness state for UI loaders
  public isModelReady = false;
  public loadProgress = 0;
  public loadError = false;
  public onLoadUpdate?: () => void;

  // Dynamically calibrated rest-arm lowering quaternions (handles BOTH A-pose MPFB2 and T-pose Mixamo/VRM!)
  private rightDownQ = Q_RIGHT_DOWN.clone();
  private rightDownQInv = Q_RIGHT_DOWN_INV.clone();
  private leftDownQ = Q_LEFT_DOWN.clone();
  private leftDownQInv = Q_LEFT_DOWN_INV.clone();

  // Weapons & ribbon trails
  private weaponSocket = new THREE.Group();
  private offhandSocket = new THREE.Group();
  private weaponBaseMarker = new THREE.Object3D();
  private weaponTipMarker = new THREE.Object3D();
  private offhandBaseMarker = new THREE.Object3D();
  private offhandTipMarker = new THREE.Object3D();
  private bladeEdgeMat: THREE.MeshStandardMaterial;
  private accentMat: THREE.MeshStandardMaterial;
  private glowCoreMat: THREE.MeshBasicMaterial;
  public mainTrail: WeaponTrail;
  public offhandTrail: WeaponTrail | null = null;

  // Dynamic Shadow Aura & contact shadow
  private shadowAuraLight: THREE.PointLight;
  private contactShadow: THREE.Mesh;
  private shadowGlowColor: THREE.Color;
  private bladeGlowColor: THREE.Color;
  private shadowBlend = 0;
  private activeLoadToken = 0;

  // Reusable math scratch objects (zero per-frame GC churn)
  private tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private tmpQ1 = new THREE.Quaternion();
  private tmpQ2 = new THREE.Quaternion();
  private tmpQ3 = new THREE.Quaternion();
  private tmpBase = new THREE.Vector3();
  private tmpTip = new THREE.Vector3();
  private tmpShadowDark = new THREE.Color(0x050712);

  constructor(public profile: FighterProfile, scene: THREE.Scene, customModelUrl?: string) {
    const p = profile.palette;
    this.shadowGlowColor = new THREE.Color(p.shadowGlow);
    this.bladeGlowColor = new THREE.Color(p.bladeGlow);

    this.accentMat = new THREE.MeshStandardMaterial({
      color: p.accent,
      roughness: 0.24,
      metalness: 0.88,
      emissive: p.accent,
      emissiveIntensity: 0.14
    });

    this.bladeEdgeMat = new THREE.MeshStandardMaterial({
      color: 0xeaf2fb,
      roughness: 0.12,
      metalness: 0.95,
      emissive: p.bladeGlow,
      emissiveIntensity: 0.55
    });

    this.glowCoreMat = new THREE.MeshBasicMaterial({
      color: p.bladeGlow
    });

    this.root.add(this.modelContainer);

    // Subtle grounded contact shadow disc so fighters sit firmly on the muddy dojo earth
    const shadowTex = this.createContactShadowTexture();
    this.contactShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.45, 1.45),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false
      })
    );
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.y = 0.015;
    this.root.add(this.contactShadow);

    this.shadowAuraLight = new THREE.PointLight(p.shadowGlow, 0, 6.2, 1.7);
    this.shadowAuraLight.position.set(0, 1.15, 0.45);
    this.root.add(this.shadowAuraLight);

    this.buildWeaponMeshes();

    this.mainTrail = new WeaponTrail(p.bladeGlow);
    scene.add(this.mainTrail.mesh);
    if (profile.weapon === 'twinblades') {
      this.offhandTrail = new WeaponTrail(p.bladeGlow);
      scene.add(this.offhandTrail.mesh);
    }
    scene.add(this.root);

    const urlToLoad = customModelUrl || profile.modelUrl;
    const isVrm = customModelUrl
      ? customModelUrl.toLowerCase().endsWith('.vrm')
      : profile.modelFormat === 'vrm';
    this.loadModel(urlToLoad, isVrm);
  }

  private createContactShadowTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    g.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
    g.addColorStop(0.55, 'rgba(0, 0, 0, 0.35)');
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }

  public loadModel(url: string, isVrm: boolean): void {
    const token = ++this.activeLoadToken;
    this.isModelReady = false;
    this.loadError = false;
    this.loadProgress = glbBufferCache.has(url) ? 96 : 4;
    this.onLoadUpdate?.();

    const finishGltf = (gltf: { scene: THREE.Group; userData?: Record<string, unknown>; animations?: THREE.AnimationClip[] }) => {
      if (this.disposed || token !== this.activeLoadToken) return;
      this.attachLoadedModel(
        gltf.scene,
        (gltf.userData?.vrm as VRM | undefined) ?? null,
        isVrm,
        gltf.animations || []
      );
      this.isModelReady = true;
      this.loadProgress = 100;
      this.loadError = false;
      this.onLoadUpdate?.();
    };

    const failLoad = (err: unknown) => {
      if (this.disposed || token !== this.activeLoadToken) return;
      console.error('Failed to load 3D character model:', url, err);
      this.loadError = true;
      this.onLoadUpdate?.();
    };

    // Blob URLs (custom user imports) load directly via GLTFLoader; hosted models use our cached streaming fetcher!
    if (url.startsWith('blob:')) {
      sharedLoader.load(
        url,
        (gltf) => finishGltf(gltf),
        (ev) => {
          if (this.disposed || token !== this.activeLoadToken) return;
          if (ev.total > 0) {
            this.loadProgress = Math.min(96, Math.round((ev.loaded / ev.total) * 96));
            this.onLoadUpdate?.();
          }
        },
        failLoad
      );
      return;
    }

    fetchGlbWithRetry(url, (pct) => {
      if (this.disposed || token !== this.activeLoadToken) return;
      if (pct > this.loadProgress) {
        this.loadProgress = Math.min(97, pct);
        this.onLoadUpdate?.();
      }
    })
      .then((buffer) => {
        if (this.disposed || token !== this.activeLoadToken) return;
        this.loadProgress = 98;
        this.onLoadUpdate?.();
        // Copy buffer slice because GLTFLoader.parse may transfer/detach ArrayBuffers
        sharedLoader.parse(
          buffer.slice(0),
          '',
          (gltf) => finishGltf(gltf),
          failLoad
        );
      })
      .catch(failLoad);
  }

  public loadExternalAnimation(url: string, stateKey: string): void {
    sharedLoader.load(
      url,
      (gltf) => {
        if (this.disposed || !this.mixer || !gltf.animations?.length) return;
        const clip = gltf.animations[0];
        this.registerAnimationClip(stateKey, clip);
      },
      undefined,
      (err) => {
        console.error('Failed to load animation GLB:', url, err);
      }
    );
  }

  private registerAnimationClip(stateKey: string, rawClip: THREE.AnimationClip): void {
    if (!this.mixer) return;
    // Strip root XZ position translation tracks so FighterController owns exact combat spacing
    const filteredTracks = rawClip.tracks.filter(
      (t) => !(/hips\.position$/i.test(t.name) || /mixamorig:?hips\.position$/i.test(t.name))
    );
    const clip = new THREE.AnimationClip(rawClip.name || stateKey, rawClip.duration, filteredTracks);
    const action = this.mixer.clipAction(clip);
    const isLoop = stateKey === 'idle' || stateKey === 'walk-forward' || stateKey === 'walk-back' || stateKey === 'block';
    action.setLoop(isLoop ? THREE.LoopRepeat : THREE.LoopOnce, isLoop ? Infinity : 1);
    action.clampWhenFinished = !isLoop;
    this.clipActions.set(stateKey, action);
  }

  private clearCurrentModel(): void {
    if (this.mixer) {
      this.mixer.stopAllAction();
      this.mixer = null;
    }
    this.clipActions.clear();
    this.activeClipKey = null;
    if (this.modelWrapper) {
      this.modelContainer.remove(this.modelWrapper);
      this.modelWrapper = null;
    }
    this.vrm = null;
    this.bones = {};
    this.trackedMats = [];
  }

  private attachLoadedModel(
    loadedScene: THREE.Object3D,
    vrm: VRM | null,
    isVrm: boolean,
    animations: THREE.AnimationClip[] = []
  ): void {
    this.clearCurrentModel();
    this.vrm = vrm;

    // Normalize the model in pure isolated identity space (NOT attached to this.root yet!)
    // so root's current worldX / facing rotation NEVER pollutes bounding-box centering or rest bones.
    const wrapper = new THREE.Group();
    if (vrm) {
      VRMUtils.rotateVRM0(vrm);
      wrapper.add(vrm.scene);
    } else {
      wrapper.add(loadedScene);
    }

    wrapper.updateMatrixWorld(true);

    // Enable crisp shadows + clone materials for independent Shadow Form tinting
    wrapper.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        obj.frustumCulled = false;

        const handleMat = (m: THREE.Material): THREE.Material => {
          const cloned = m.clone();
          if (
            cloned instanceof THREE.MeshStandardMaterial ||
            cloned instanceof THREE.MeshPhysicalMaterial
          ) {
            // Balanced PBR reflection intensity so skin & cloth stay rich and never wash out white!
            cloned.envMapIntensity = 0.36;
            this.trackedMats.push({
              mat: cloned,
              baseColor: cloned.color.clone(),
              baseEmissive: cloned.emissive.clone(),
              baseEmissiveIntensity: cloned.emissiveIntensity
            });
          }
          return cloned;
        };

        if (Array.isArray(obj.material)) {
          obj.material = obj.material.map(handleMat);
        } else if (obj.material) {
          obj.material = handleMat(obj.material);
        }
      }
    });

    // Measure height in isolated identity space and normalize to heroic 1.84m
    const box = new THREE.Box3().setFromObject(wrapper);
    const size = box.getSize(new THREE.Vector3());
    const targetHeight = 1.84;
    const scale = size.y > 0.05 ? targetHeight / size.y : 1;
    this.modelScale = scale;
    wrapper.scale.setScalar(scale);
    wrapper.updateMatrixWorld(true);

    const centerWrapper = () => {
      wrapper.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(wrapper);
      const c = b.getCenter(new THREE.Vector3());
      wrapper.position.x -= c.x;
      wrapper.position.z -= c.z;
      wrapper.position.y -= b.min.y;
      wrapper.updateMatrixWorld(true);
    };
    centerWrapper();

    // Map humanoid bones (VRM normalized bones OR universal Mixamo/Blender/Unity name matcher)
    const rawMap = vrm ? this.extractVrmBones(vrm) : this.extractGlbBones(wrapper);

    // Auto-detect facing direction in pure identity space (+Z forward has Left at +X, Right at -X)
    const lArmNode = rawMap.lUpperArm;
    const rArmNode = rawMap.rUpperArm;
    if (lArmNode && rArmNode && !vrm) {
      const lp = new THREE.Vector3();
      const rp = new THREE.Vector3();
      lArmNode.getWorldPosition(lp);
      rArmNode.getWorldPosition(rp);
      if (lp.x < rp.x) {
        wrapper.rotation.y = Math.PI;
        centerWrapper();
      }
    }

    // Fine-center XZ onto actual hips bone so pivot is dead-center on the Z=0 fighting plane
    if (rawMap.hips) {
      const hp = new THREE.Vector3();
      rawMap.hips.getWorldPosition(hp);
      wrapper.position.x -= hp.x;
      wrapper.position.z -= hp.z;
      wrapper.updateMatrixWorld(true);
    }

    // Record exact rest-pose local & character-space world quaternions while wrapper is at identity!
    for (const key of Object.keys(rawMap) as BoneKey[]) {
      const node = rawMap[key];
      if (!node) continue;
      const worldQ = new THREE.Quaternion();
      node.getWorldQuaternion(worldQ);
      this.bones[key] = {
        node,
        restLocal: node.quaternion.clone(),
        restWorld: worldQ,
        restWorldInv: worldQ.clone().invert(),
        restPos: node.position.clone()
      };
    }

    // Auto-calibrate exact arm-down rotation from rest pose (supports A-pose MPFB2 AND T-pose Mixamo/VRM!)
    const downAxis = new THREE.Vector3(0, -1, 0);
    if (this.bones.rUpperArm && this.bones.rLowerArm) {
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      this.bones.rUpperArm.node.getWorldPosition(p0);
      this.bones.rLowerArm.node.getWorldPosition(p1);
      const v = p1.sub(p0);
      if (v.lengthSq() > 1e-6) {
        this.rightDownQ.setFromUnitVectors(v.normalize(), downAxis);
        this.rightDownQInv.copy(this.rightDownQ).invert();
      }
    } else {
      this.rightDownQ.copy(Q_RIGHT_DOWN);
      this.rightDownQInv.copy(Q_RIGHT_DOWN_INV);
    }
    if (this.bones.lUpperArm && this.bones.lLowerArm) {
      const p0 = new THREE.Vector3();
      const p1 = new THREE.Vector3();
      this.bones.lUpperArm.node.getWorldPosition(p0);
      this.bones.lLowerArm.node.getWorldPosition(p1);
      const v = p1.sub(p0);
      if (v.lengthSq() > 1e-6) {
        this.leftDownQ.setFromUnitVectors(v.normalize(), downAxis);
        this.leftDownQInv.copy(this.leftDownQ).invert();
      }
    } else {
      this.leftDownQ.copy(Q_LEFT_DOWN);
      this.leftDownQInv.copy(Q_LEFT_DOWN_INV);
    }

    // Attach weapons directly to the real 3D clenched fists (always mount BOTH sockets so live weapon
    // switching to/from Twin Kodachi in the Armory works instantaneously!)
    this.mountWeaponOnBone(this.bones.rHand, this.weaponSocket, this.rightDownQInv, true, wrapper);
    this.mountWeaponOnBone(this.bones.lHand, this.offhandSocket, this.leftDownQInv, false, wrapper);

    // Now safely attach normalized, dead-centered wrapper into this.modelContainer!
    this.modelContainer.add(wrapper);
    this.modelWrapper = wrapper;
    this.root.updateMatrixWorld(true);

    // Initialize AnimationMixer & auto-bind any embedded Mixamo / Blender combat clips!
    this.mixer = new THREE.AnimationMixer(vrm ? vrm.scene : loadedScene);
    const clipMatchers: [string, RegExp][] = [
      ['light1', /slash|attack_?1|light_?1|combo_?1|punch/i],
      ['light2', /slash_?2|attack_?2|light_?2|combo_?2/i],
      ['light3', /slash_?3|attack_?3|finisher|spin/i],
      ['heavy', /heavy|cleave|overhead|smash/i],
      ['kick', /kick|sweep/i],
      ['block', /block|guard|parry/i],
      ['hitstun', /hit|react|damage|stagger/i],
      ['ko', /death|die|knockdown|fall|ko/i],
      ['victory', /victory|win|salute|taunt/i]
    ];
    for (const clip of animations) {
      for (const [key, re] of clipMatchers) {
        if (re.test(clip.name) && !this.clipActions.has(key)) {
          this.registerAnimationClip(key, clip);
        }
      }
    }

    // Apply initial stance pose cleanly
    this.applyPose(DEFAULT_POSE);
    void isVrm;
  }

  public syncAnimationClip(clipKey: string | null, dt: number): boolean {
    if (!this.mixer) return false;
    const action = clipKey ? this.clipActions.get(clipKey) : undefined;
    if (!action) {
      if (this.activeClipKey) {
        const prev = this.clipActions.get(this.activeClipKey);
        prev?.fadeOut(0.12);
        this.activeClipKey = null;
      }
      return false;
    }
    if (this.activeClipKey !== clipKey) {
      if (this.activeClipKey) {
        this.clipActions.get(this.activeClipKey)?.fadeOut(0.1);
      }
      action.reset().fadeIn(0.1).play();
      this.activeClipKey = clipKey;
    }
    this.mixer.update(dt);
    return true;
  }

  private mountWeaponOnBone(
    handBone: BoundBone | undefined,
    socket: THREE.Group,
    armDownInv: THREE.Quaternion,
    isRight: boolean,
    wrapper: THREE.Object3D
  ): void {
    if (!handBone) {
      this.modelContainer.add(socket);
      socket.scale.setScalar(1);
      return;
    }

    // Prefer exact Blender-authored `weapon_socket_r` / `weapon_socket_l` bone centered inside the clenched fist!
    const socketBoneName = isRight ? /^weapon_socket_r$/i : /^weapon_socket_l$/i;
    let dedicatedSocket: THREE.Object3D | null = null;
    wrapper.traverse((o) => {
      if (!dedicatedSocket && socketBoneName.test(o.name)) dedicatedSocket = o;
    });

    if (dedicatedSocket) {
      const targetNode = dedicatedSocket as THREE.Object3D;
      const adapter = new THREE.Group();
      // In Blender, weapon_socket's +Y points straight out the thumb/index side of the fist (blade axis)
      // and +Z points out the front of the knuckles (cutting edge). Weapons inside `socket` were rotated +PI/2
      // around X so their length runs along +Z; rotating adapter -PI/2 around X aligns weapon +Y 1-to-1 with fist +Y!
      adapter.rotation.x = -Math.PI / 2;

      const wsScale = new THREE.Vector3();
      targetNode.getWorldScale(wsScale);
      const avgScale = (wsScale.x + wsScale.y + wsScale.z) / 3;
      adapter.scale.setScalar(avgScale > 0.0001 ? 1 / avgScale : 1 / Math.max(0.001, this.modelScale));

      adapter.position.set(0, 0, 0);
      socket.position.set(0, 0, 0);
      socket.rotation.set(0, 0, 0);
      adapter.add(socket);
      targetNode.add(adapter);
      return;
    }

    // Fallback for custom user-imported .glb / .vrm models without dedicated weapon_socket bones
    const adapter = new THREE.Group();
    adapter.quaternion.copy(handBone.restWorldInv).multiply(armDownInv);

    const handWorldScale = new THREE.Vector3();
    handBone.node.getWorldScale(handWorldScale);
    const avgScale = (handWorldScale.x + handWorldScale.y + handWorldScale.z) / 3;
    adapter.scale.setScalar(avgScale > 0.0001 ? 1 / avgScale : 1 / Math.max(0.001, this.modelScale));

    const knuckleRe = isRight ? /^middle_01_r$|righthandmiddle1$/i : /^middle_01_l$|lefthandmiddle1$/i;
    let palmCenterLocal = new THREE.Vector3(0, 0.05, 0);
    let foundKnuckle: THREE.Object3D | null = null;
    wrapper.traverse((o) => {
      if (!foundKnuckle && knuckleRe.test(o.name)) foundKnuckle = o;
    });
    if (foundKnuckle) {
      const kp = new THREE.Vector3();
      (foundKnuckle as THREE.Object3D).getWorldPosition(kp);
      handBone.node.worldToLocal(kp);
      palmCenterLocal.copy(kp).multiplyScalar(0.8);
    }

    adapter.position.copy(palmCenterLocal);
    socket.position.set(0, 0, 0);
    socket.rotation.set(0, 0, 0);
    adapter.add(socket);
    handBone.node.add(adapter);
  }

  private extractVrmBones(vrm: VRM): Partial<Record<BoneKey, THREE.Object3D>> {
    const h = vrm.humanoid;
    const get = (name: Parameters<typeof h.getNormalizedBoneNode>[0]) =>
      h.getNormalizedBoneNode(name) ?? undefined;
    return {
      hips: get('hips'),
      spine: get('spine'),
      chest: get('chest') ?? get('upperChest'),
      neck: get('neck'),
      head: get('head'),
      lUpperArm: get('leftUpperArm'),
      lLowerArm: get('leftLowerArm'),
      lHand: get('leftHand'),
      rUpperArm: get('rightUpperArm'),
      rLowerArm: get('rightLowerArm'),
      rHand: get('rightHand'),
      lUpperLeg: get('leftUpperLeg'),
      lLowerLeg: get('leftLowerLeg'),
      rUpperLeg: get('rightUpperLeg'),
      rLowerLeg: get('rightLowerLeg')
    };
  }

  private extractGlbBones(root: THREE.Object3D): Partial<Record<BoneKey, THREE.Object3D>> {
    const all: THREE.Object3D[] = [];
    root.traverse((o) => {
      if (o instanceof THREE.Bone || o.type === 'Bone' || /mixamorig|hips|spine|arm|leg|hand|head/i.test(o.name)) {
        all.push(o);
      }
    });

    const find = (patterns: RegExp[]): THREE.Object3D | undefined => {
      for (const re of patterns) {
        const hit = all.find((o) => re.test(o.name));
        if (hit) return hit;
      }
      return undefined;
    };

    return {
      hips: find([/^pelvis$/i, /mixamorig:?hips$/i, /^hips$/i]),
      spine: find([/^spine_?0?1$/i, /mixamorig:?spine$/i, /^spine$/i]),
      chest: find([/^spine_?0?3$/i, /^spine_?0?2$/i, /mixamorig:?spine2$/i, /mixamorig:?spine1$/i, /chest/i]),
      neck: find([/^neck_?0?1$/i, /mixamorig:?neck$/i, /^neck$/i]),
      head: find([/^head$/i, /mixamorig:?head$/i]),
      lUpperArm: find([/^upperarm_l$/i, /mixamorig:?leftarm$/i, /left_?upper_?arm/i, /upper_?arm\.l/i, /^leftarm$/i]),
      lLowerArm: find([/^lowerarm_l$/i, /mixamorig:?leftforearm$/i, /left_?lower_?arm/i, /forearm\.l/i, /^leftforearm$/i]),
      lHand: find([/^hand_l$/i, /mixamorig:?lefthand$/i, /left_?hand$/i, /hand\.l$/i]),
      rUpperArm: find([/^upperarm_r$/i, /mixamorig:?rightarm$/i, /right_?upper_?arm/i, /upper_?arm\.r/i, /^rightarm$/i]),
      rLowerArm: find([/^lowerarm_r$/i, /mixamorig:?rightforearm$/i, /right_?lower_?arm/i, /forearm\.r/i, /^rightforearm$/i]),
      rHand: find([/^hand_r$/i, /mixamorig:?righthand$/i, /right_?hand$/i, /hand\.r$/i]),
      lUpperLeg: find([/^thigh_l$/i, /mixamorig:?leftupleg$/i, /left_?upper_?leg/i, /thigh\.l/i]),
      lLowerLeg: find([/^calf_l$/i, /mixamorig:?leftleg$/i, /left_?lower_?leg/i, /shin\.l/i, /calf\.l/i]),
      rUpperLeg: find([/^thigh_r$/i, /mixamorig:?rightupleg$/i, /right_?upper_?leg/i, /thigh\.r/i]),
      rLowerLeg: find([/^calf_r$/i, /mixamorig:?rightleg$/i, /right_?lower_?leg/i, /shin\.r/i, /calf\.r/i])
    };
  }

  private static sharedTsukaTex: THREE.CanvasTexture | null = null;
  private static sharedDamascusTex: THREE.CanvasTexture | null = null;
  private static sharedWoodTex: THREE.CanvasTexture | null = null;

  private static getWeaponTextures(): {
    tsuka: THREE.CanvasTexture;
    damascus: THREE.CanvasTexture;
    wood: THREE.CanvasTexture;
  } {
    if (!FighterRig.sharedTsukaTex) {
      // Authentic Japanese diamond silk Tsuka-ito handle wrap with red under-samegawa rayskin
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#3d0c11';
      ctx.fillRect(0, 0, 128, 256);
      // Rayskin pebble dots
      ctx.fillStyle = '#5e1a22';
      for (let i = 0; i < 220; i++) {
        ctx.fillRect((i * 37) % 128, (i * 73) % 256, 2, 2);
      }
      // Criss-cross black silk diamond wrap (Tsuka-ito)
      ctx.strokeStyle = '#121014';
      ctx.lineWidth = 11;
      for (let y = -128; y < 384; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(128, y + 64);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(128, y);
        ctx.lineTo(0, y + 64);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 2;
      for (let y = -128; y < 384; y += 28) {
        ctx.beginPath();
        ctx.moveTo(0, y - 3);
        ctx.lineTo(128, y + 61);
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 3);
      FighterRig.sharedTsukaTex = tex;
    }

    if (!FighterRig.sharedDamascusTex) {
      // Forged Japanese Damascus folded steel + wavy tempered Hamon edge line
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 256, 0);
      g.addColorStop(0, '#f8fafc');
      g.addColorStop(0.35, '#cbd5e1');
      g.addColorStop(0.55, '#64748b');
      g.addColorStop(1, '#334155');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      // Folded Damascus ripples
      for (let i = 0; i < 48; i++) {
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.16)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let y = 0; y <= 256; y += 16) {
          const x = i * 5.5 + Math.sin(y * 0.08 + i * 0.6) * 8;
          if (y === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      FighterRig.sharedDamascusTex = tex;
    }

    if (!FighterRig.sharedWoodTex) {
      // Lacquered crimson-ebony hardwood pole grain
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 256;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#4a1215';
      ctx.fillRect(0, 0, 128, 256);
      for (let x = 0; x < 128; x += 4) {
        ctx.fillStyle = x % 8 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(180,60,50,0.12)';
        ctx.fillRect(x, 0, 2, 256);
      }
      const tex = new THREE.CanvasTexture(c);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(2, 4);
      FighterRig.sharedWoodTex = tex;
    }

    return {
      tsuka: FighterRig.sharedTsukaTex,
      damascus: FighterRig.sharedDamascusTex,
      wood: FighterRig.sharedWoodTex
    };
  }

  private buildWeaponMeshes(): void {
    const tex = FighterRig.getWeaponTextures();
    const hiltMat = new THREE.MeshStandardMaterial({
      map: tex.tsuka,
      bumpMap: tex.tsuka,
      bumpScale: 0.008,
      roughness: 0.78,
      metalness: 0.08
    });
    const poleMat = new THREE.MeshStandardMaterial({
      map: tex.wood,
      bumpMap: tex.wood,
      bumpScale: 0.006,
      roughness: 0.36,
      metalness: 0.22
    });
    const darkSteelMat = new THREE.MeshStandardMaterial({
      color: 0x262d3a,
      map: tex.damascus,
      roughness: 0.26,
      metalness: 0.92
    });
    const forgedBladeMat = this.bladeEdgeMat;
    forgedBladeMat.map = tex.damascus;
    forgedBladeMat.bumpMap = tex.damascus;
    forgedBladeMat.bumpScale = 0.003;
    forgedBladeMat.needsUpdate = true;

    if (this.profile.weapon === 'glaive') {
      // ULTRA-DETAILED Tempest Twin-Tipped Energy Glaive (matching Akane's key art!)
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 1.58, 16), poleMat);
      shaft.position.y = 0.22;
      g.add(shaft);

      // Wrapped leather center grip sleeve + ornate gold ferrule rings
      const centerGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.0205, 0.0205, 0.36, 16), hiltMat);
      centerGrip.position.y = 0.04;
      g.add(centerGrip);

      for (let i = -3; i <= 4; i++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.023, 0.005, 8, 18), this.accentMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 0.22 + i * 0.175;
        g.add(ring);
      }

      // Sculpted curved twin energy glaive blade heads (metallic claw housing + curved cyan plasma edge!)
      const makeGlaiveHead = (yPos: number, dir: 1 | -1, scale: number) => {
        const head = new THREE.Group();
        head.position.y = yPos;
        head.scale.set(scale, dir * scale, scale);

        // Stepped ornate golden collar + twin side dragon-fins
        const collar1 = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.023, 0.09, 14), this.accentMat);
        collar1.position.y = 0.02;
        head.add(collar1);
        const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.034, 0.007, 8, 18), this.accentMat);
        collarRing.rotation.x = Math.PI / 2;
        collarRing.position.y = 0.065;
        head.add(collarRing);

        // Dark forged steel curved spine mount
        const spineShape = new THREE.Shape();
        spineShape.moveTo(0.0, 0.05);
        spineShape.quadraticCurveTo(0.025, 0.20, -0.025, 0.38);
        spineShape.lineTo(0.015, 0.26);
        spineShape.quadraticCurveTo(0.042, 0.14, 0.024, 0.05);
        spineShape.closePath();
        const spineGeo = new THREE.ExtrudeGeometry(spineShape, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 2 });
        spineGeo.translate(0, 0, -0.007);
        spineGeo.rotateY(Math.PI / 2);
        head.add(new THREE.Mesh(spineGeo, darkSteelMat));

        // Sweeping glowing cyan plasma blade edge
        const edgeShape = new THREE.Shape();
        edgeShape.moveTo(-0.012, 0.07);
        edgeShape.quadraticCurveTo(-0.068, 0.24, -0.055, 0.54);
        edgeShape.lineTo(-0.008, 0.42);
        edgeShape.quadraticCurveTo(0.018, 0.22, 0.008, 0.07);
        edgeShape.closePath();
        const edgeGeo = new THREE.ExtrudeGeometry(edgeShape, { depth: 0.007, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 2 });
        edgeGeo.translate(0, 0, -0.0035);
        edgeGeo.rotateY(Math.PI / 2);
        head.add(new THREE.Mesh(edgeGeo, forgedBladeMat));

        // Inner glowing energy plasma core vein
        const coreGeo = new THREE.ExtrudeGeometry(edgeShape, { depth: 0.009, bevelEnabled: false });
        coreGeo.translate(0, 0, -0.0045);
        coreGeo.scale(0.68, 0.84, 1.0);
        coreGeo.translate(-0.012, 0.04, 0);
        coreGeo.rotateY(Math.PI / 2);
        head.add(new THREE.Mesh(coreGeo, this.glowCoreMat));

        // Angled golden guard wing-fins
        for (const sgn of [-1, 1]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.13, 0.036), this.accentMat);
          fin.position.set(0, 0.09, sgn * 0.034);
          fin.rotation.x = sgn * 0.32;
          head.add(fin);
        }
        return head;
      };

      g.add(makeGlaiveHead(0.98, 1, 1.15));
      g.add(makeGlaiveHead(-0.56, -1, 0.72));

      g.rotation.x = Math.PI / 2;
      this.weaponSocket.add(g);

      this.weaponBaseMarker.position.set(0, 0.96, 0);
      this.weaponTipMarker.position.set(0, 1.64, 0);
      g.add(this.weaponBaseMarker, this.weaponTipMarker);
    } else if (this.profile.weapon === 'katana') {
      // ULTRA-DETAILED Kurogane Katana (diamond tsuka-ito hilt, kashira, menuki, pierced tsuba, habaki, forged fuller blade!)
      const g = new THREE.Group();

      // Oval diamond-wrapped Tsuka hilt
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.019, 0.30, 16), hiltMat);
      hilt.scale.set(0.82, 1.0, 1.18);
      hilt.position.y = -0.05;
      g.add(hilt);

      // Brass Kashira pommel cap + Fuchi collar + golden Menuki grip ornaments
      const kashira = new THREE.Mesh(new THREE.CylinderGeometry(0.020, 0.018, 0.028, 16), this.accentMat);
      kashira.scale.set(0.84, 1.0, 1.20);
      kashira.position.y = -0.205;
      g.add(kashira);

      const fuchi = new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.019, 0.024, 16), this.accentMat);
      fuchi.scale.set(0.86, 1.0, 1.22);
      fuchi.position.y = 0.088;
      g.add(fuchi);

      for (const sgn of [-1, 1]) {
        const menuki = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 8, 8), this.accentMat);
        menuki.scale.set(0.55, 1.4, 0.9);
        menuki.position.set(sgn * 0.015, -0.04 + sgn * 0.025, 0);
        g.add(menuki);
      }

      // Ornate spoked Golden Tsuba handguard (rim + inner plate + spokes)
      const tsubaRim = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.0075, 10, 24), this.accentMat);
      tsubaRim.rotation.x = Math.PI / 2;
      tsubaRim.position.y = 0.104;
      g.add(tsubaRim);
      const tsubaCore = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.009, 20), darkSteelMat);
      tsubaCore.position.y = 0.104;
      g.add(tsubaCore);
      for (let a = 0; a < 4; a++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.010, 0.012, 0.098), this.accentMat);
        spoke.position.y = 0.104;
        spoke.rotation.y = (a * Math.PI) / 4;
        g.add(spoke);
      }

      // Brass Habaki blade collar (centered cleanly over blade root)
      const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.036, 0.042), this.accentMat);
      habaki.position.set(0, 0.125, 0.002);
      g.add(habaki);

      // Continuous curved forged Damascus steel Katana blade
      // rotateY(-PI/2) maps shape +X -> +Z (FORWARD cutting edge) and -X -> -Z (BACKWARD samurai curve!)
      const shape = new THREE.Shape();
      shape.moveTo(-0.015, 0.12);                         // back spine root (mune)
      shape.quadraticCurveTo(-0.032, 0.74, -0.105, 1.36); // concave back spine curving BACKWARD (-Z) to tip
      shape.lineTo(-0.056, 1.25);                         // sharp kissaki diagonal tip bevel facing FORWARD (+Z)
      shape.quadraticCurveTo(0.008, 0.70, 0.020, 0.12);   // convex razor cutting edge (ha) facing FORWARD (+Z)
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.0075,
        bevelEnabled: true,
        bevelThickness: 0.0022,
        bevelSize: 0.0022,
        bevelSegments: 2
      });
      bladeGeo.translate(0, 0, -0.00375);
      bladeGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(bladeGeo, forgedBladeMat));

      // Dark forged spine fuller strip (bo-hi) tucked along the BACK spine (-Z), leaving bright edge in FRONT (+Z)!
      const spineStrip = new THREE.Shape();
      spineStrip.moveTo(-0.014, 0.14);
      spineStrip.quadraticCurveTo(-0.028, 0.70, -0.092, 1.28);
      spineStrip.lineTo(-0.082, 1.27);
      spineStrip.quadraticCurveTo(-0.018, 0.69, -0.003, 0.14);
      spineStrip.closePath();
      const bohiGeo = new THREE.ExtrudeGeometry(spineStrip, { depth: 0.0095, bevelEnabled: false });
      bohiGeo.translate(0, 0, -0.00475);
      bohiGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(bohiGeo, darkSteelMat));

      g.rotation.x = Math.PI / 2;
      this.weaponSocket.add(g);

      this.weaponBaseMarker.position.set(0, 0.16, 0);
      this.weaponTipMarker.position.set(0, 1.36, -0.105);
      g.add(this.weaponBaseMarker, this.weaponTipMarker);
    } else if (this.profile.weapon === 'odachi') {
      // ULTRA-DETAILED Raikiri Storm-Forged War Odachi (wrapped two-handed hilt, wing crossguard, Damascus blade + amber lightning vein!)
      const g = new THREE.Group();
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.022, 0.46, 16), hiltMat);
      hilt.scale.set(0.84, 1.0, 1.18);
      hilt.position.y = -0.08;
      g.add(hilt);

      const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.020, 0.044, 12), this.accentMat);
      pommel.position.y = -0.32;
      g.add(pommel);
      const pommelSpike = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.04, 6), this.accentMat);
      pommelSpike.rotation.x = Math.PI;
      pommelSpike.position.y = -0.36;
      g.add(pommelSpike);

      // Ornate winged iron & bronze war crossguard
      const tsuba = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.024, 0.17), this.accentMat);
      tsuba.position.y = 0.14;
      g.add(tsuba);
      for (const sgn of [-1, 1]) {
        const wing = new THREE.Mesh(new THREE.ConeGeometry(0.020, 0.065, 4), darkSteelMat);
        wing.position.set(0, 0.165, sgn * 0.082);
        wing.rotation.x = sgn * -0.45;
        g.add(wing);
      }

      const habaki = new THREE.Mesh(new THREE.BoxGeometry(0.020, 0.045, 0.058), this.accentMat);
      habaki.position.set(0, 0.17, 0.004);
      g.add(habaki);

      // rotateY(-PI/2) maps shape +X -> +Z (FORWARD cutting edge) and -X -> -Z (BACKWARD curve!)
      const shape = new THREE.Shape();
      shape.moveTo(-0.024, 0.15);
      shape.quadraticCurveTo(-0.052, 0.94, -0.168, 1.78);
      shape.lineTo(-0.098, 1.62);
      shape.quadraticCurveTo(0.008, 0.88, 0.034, 0.15);
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.012,
        bevelEnabled: true,
        bevelThickness: 0.003,
        bevelSize: 0.003,
        bevelSegments: 2
      });
      bladeGeo.translate(0, 0, -0.006);
      bladeGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(bladeGeo, forgedBladeMat));

      // Glowing storm-lightning energy vein inlaid down the Odachi fuller (back-center)!
      const veinShape = new THREE.Shape();
      veinShape.moveTo(-0.012, 0.22);
      veinShape.quadraticCurveTo(-0.032, 0.86, -0.118, 1.50);
      veinShape.lineTo(-0.106, 1.48);
      veinShape.quadraticCurveTo(-0.018, 0.86, 0.002, 0.22);
      veinShape.closePath();
      const veinGeo = new THREE.ExtrudeGeometry(veinShape, { depth: 0.014, bevelEnabled: false });
      veinGeo.translate(0, 0, -0.007);
      veinGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(veinGeo, this.glowCoreMat));

      g.rotation.x = Math.PI / 2;
      this.weaponSocket.add(g);

      this.weaponBaseMarker.position.set(0, 0.22, 0);
      this.weaponTipMarker.position.set(0, 1.78, -0.168);
      g.add(this.weaponBaseMarker, this.weaponTipMarker);
    } else if (this.profile.weapon === 'naginata') {
      // ULTRA-DETAILED Golden Dragon Imperial Naginata (hardwood shaft, spiral gold bindings, butt-spike, dragon sleeve, layered tassel, ornate curved blade!)
      const g = new THREE.Group();
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.021, 1.56, 16), poleMat);
      shaft.position.y = 0.24;
      g.add(shaft);

      // Butt-cap spike (Ishizuki) + spiral golden ferrule rings
      const buttCap = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.11, 8), this.accentMat);
      buttCap.rotation.x = Math.PI;
      buttCap.position.y = -0.58;
      g.add(buttCap);
      for (let i = 0; i < 6; i++) {
        const band = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0045, 8, 16), this.accentMat);
        band.rotation.x = Math.PI / 2;
        band.position.y = -0.35 + i * 0.26;
        g.add(band);
      }

      // Sculpted ornate golden dragon-collar sleeve
      const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.025, 0.14, 14), this.accentMat);
      collar.position.y = 1.04;
      g.add(collar);
      const collarRing = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.008, 8, 18), this.accentMat);
      collarRing.rotation.x = Math.PI / 2;
      collarRing.position.y = 1.11;
      g.add(collarRing);

      // Layered flowing crimson silk tassel cluster
      const tasselMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
      for (let ti = -1; ti <= 1; ti++) {
        const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.23, 10), tasselMat);
        tassel.position.set(ti * 0.018, 0.90, -0.048);
        tassel.rotation.x = 0.30;
        tassel.rotation.z = ti * -0.14;
        g.add(tassel);
      }

      // Sweeping Imperial curved Naginata blade + ornate golden spine ridge
      // rotateY(-PI/2): wide convex belly faces FORWARD (+Z), spine sweeps gracefully BACKWARD (-Z)!
      const shape = new THREE.Shape();
      shape.moveTo(-0.022, 1.10);
      shape.quadraticCurveTo(-0.048, 1.50, -0.145, 1.94);
      shape.lineTo(-0.052, 1.78);
      shape.quadraticCurveTo(0.028, 1.46, 0.032, 1.10);
      shape.closePath();

      const bladeGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.010,
        bevelEnabled: true,
        bevelThickness: 0.0025,
        bevelSize: 0.0025,
        bevelSegments: 2
      });
      bladeGeo.translate(0, 0, -0.005);
      bladeGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(bladeGeo, forgedBladeMat));

      const goldRidge = new THREE.Shape();
      goldRidge.moveTo(-0.024, 1.10);
      goldRidge.quadraticCurveTo(-0.038, 1.40, -0.092, 1.68);
      goldRidge.lineTo(-0.076, 1.65);
      goldRidge.quadraticCurveTo(-0.022, 1.38, -0.004, 1.10);
      goldRidge.closePath();
      const grGeo = new THREE.ExtrudeGeometry(goldRidge, { depth: 0.013, bevelEnabled: false });
      grGeo.translate(0, 0, -0.0065);
      grGeo.rotateY(-Math.PI / 2);
      g.add(new THREE.Mesh(grGeo, this.accentMat));

      g.rotation.x = Math.PI / 2;
      this.weaponSocket.add(g);

      this.weaponBaseMarker.position.set(0, 1.10, 0);
      this.weaponTipMarker.position.set(0, 1.94, -0.145);
      g.add(this.weaponBaseMarker, this.weaponTipMarker);
    } else {
      // ULTRA-DETAILED Eclipse Twin Kodachi (smooth curved ExtrudeGeometry shadow blades + glowing rune fuller + ring pommels!)
      const makeBlade = (reverse: boolean, baseM: THREE.Object3D, tipM: THREE.Object3D) => {
        const g = new THREE.Group();
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.22, 14), hiltMat);
        hilt.scale.set(0.84, 1.0, 1.15);
        g.add(hilt);

        // Ninja tactical ring pommel
        const ringPommel = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.005, 8, 16), this.accentMat);
        ringPommel.position.y = -0.132;
        g.add(ringPommel);

        // Clawed angular shinobi handguard
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.016, 0.092), this.accentMat);
        guard.position.y = 0.11;
        g.add(guard);

        // Smooth curved forged Kodachi blade
        // rotateY(-PI/2): convex cutting edge faces FORWARD (+Z), spine & tip curve gracefully BACKWARD (-Z)!
        const kShape = new THREE.Shape();
        kShape.moveTo(-0.012, 0.12);
        kShape.quadraticCurveTo(-0.024, 0.52, -0.068, 0.92);
        kShape.lineTo(-0.032, 0.83);
        kShape.quadraticCurveTo(0.008, 0.50, 0.018, 0.12);
        kShape.closePath();

        const kGeo = new THREE.ExtrudeGeometry(kShape, {
          depth: 0.007,
          bevelEnabled: true,
          bevelThickness: 0.002,
          bevelSize: 0.002,
          bevelSegments: 2
        });
        kGeo.translate(0, 0, -0.0035);
        kGeo.rotateY(-Math.PI / 2);
        g.add(new THREE.Mesh(kGeo, forgedBladeMat));

        // Glowing shadow-rune fuller inlaid along the back-center spine of each Kodachi!
        const runeShape = new THREE.Shape();
        runeShape.moveTo(-0.008, 0.16);
        runeShape.quadraticCurveTo(-0.018, 0.48, -0.052, 0.78);
        runeShape.lineTo(-0.044, 0.77);
        runeShape.quadraticCurveTo(-0.008, 0.48, 0.002, 0.16);
        runeShape.closePath();
        const rGeo = new THREE.ExtrudeGeometry(runeShape, { depth: 0.009, bevelEnabled: false });
        rGeo.translate(0, 0, -0.0045);
        rGeo.rotateY(-Math.PI / 2);
        g.add(new THREE.Mesh(rGeo, this.glowCoreMat));

        // Standard right-hand grip points UP (+Y) with cutting edge FORWARD (+Z).
        // Reverse left-hand shinobi grip rotates 180° around Z so blade points DOWN (-Y)
        // while KEEPING the convex cutting edge facing FORWARD (+Z) and spine curving BACKWARD (-Z)!
        if (reverse) {
          g.rotation.set(Math.PI / 2, 0, Math.PI);
        } else {
          g.rotation.set(Math.PI / 2, 0, 0);
        }
        baseM.position.set(0, 0.14, 0);
        tipM.position.set(0, 0.92, -0.068);
        g.add(baseM, tipM);
        return g;
      };

      this.weaponSocket.add(makeBlade(false, this.weaponBaseMarker, this.weaponTipMarker));
      this.offhandSocket.add(makeBlade(true, this.offhandBaseMarker, this.offhandTipMarker));
    }

    this.weaponSocket.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    this.offhandSocket.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
  }

  private applyCharQuat(key: BoneKey, charQuat: THREE.Quaternion): void {
    const b = this.bones[key];
    if (!b) return;
    // Exact universal bone rotation: local = restLocal * (restWorldInv * Q_char * restWorld)
    this.tmpQ3.copy(b.restWorldInv).multiply(charQuat).multiply(b.restWorld);
    b.node.quaternion.copy(b.restLocal).multiply(this.tmpQ3);
  }

  private applyCharEuler(key: BoneKey, x: number, y: number, z: number): void {
    this.tmpEuler.set(x, y, z, 'YXZ');
    this.tmpQ1.setFromEuler(this.tmpEuler);
    this.applyCharQuat(key, this.tmpQ1);
  }

  public resetScarf(worldX: number, worldY: number, facing: 1 | -1): void {
    this.root.position.set(worldX, worldY, 0);
    this.root.rotation.y = facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    this.root.updateMatrixWorld(true);
  }

  public applyPose(pose: JointPose): void {
    // Hip crouch / bounce offset
    if (this.modelWrapper) {
      const hipDeltaY = (pose.hipY - 0.96) * 0.92;
      this.modelContainer.position.y = Math.max(-0.55, hipDeltaY);
      this.modelContainer.position.z = pose.hipZ ?? 0;
    }

    // Split torso twist/lean smoothly across spine & chest for athletic natural curve!
    this.applyCharEuler('spine', pose.torsoPitch * 0.45, pose.torsoYaw * 0.45, pose.torsoRoll * 0.45);
    this.applyCharEuler('chest', pose.torsoPitch * 0.55, pose.torsoYaw * 0.55, pose.torsoRoll * 0.55);
    this.applyCharEuler('head', pose.headPitch, pose.headYaw, 0);

    // Upper arms: lower from rest pose (A-pose or T-pose) first, then apply martial arts shoulder swing in character space
    this.tmpEuler.set(pose.rShoulderX, pose.rShoulderY, pose.rShoulderZ, 'YXZ');
    this.tmpQ1.setFromEuler(this.tmpEuler).multiply(this.rightDownQ);
    this.applyCharQuat('rUpperArm', this.tmpQ1);

    this.tmpEuler.set(pose.lShoulderX, pose.lShoulderY, pose.lShoulderZ, 'YXZ');
    this.tmpQ1.setFromEuler(this.tmpEuler).multiply(this.leftDownQ);
    this.applyCharQuat('lUpperArm', this.tmpQ1);

    // Elbows: conjugate character-space hinge bend by arm-down transform so elbows bend naturally!
    this.tmpEuler.set(pose.rElbowX, 0, 0, 'YXZ');
    this.tmpQ2.setFromEuler(this.tmpEuler);
    this.tmpQ1.copy(this.rightDownQInv).multiply(this.tmpQ2).multiply(this.rightDownQ);
    this.applyCharQuat('rLowerArm', this.tmpQ1);

    this.tmpEuler.set(pose.lElbowX, 0, 0, 'YXZ');
    this.tmpQ2.setFromEuler(this.tmpEuler);
    this.tmpQ1.copy(this.leftDownQInv).multiply(this.tmpQ2).multiply(this.leftDownQ);
    this.applyCharQuat('lLowerArm', this.tmpQ1);

    // Weapon wrist articulation — rotate the REAL 3D WRIST BONES (`rHand` & `lHand`) so clenched fists
    // and the weapons locked inside `weapon_socket_r` / `weapon_socket_l` move as solid connected pieces!
    const wPitch = Math.max(-0.55, Math.min(0.65, pose.weaponPitch * 0.55));
    const wYaw = Math.max(-0.45, Math.min(0.45, pose.weaponYaw * 0.55));
    const wRoll = Math.max(-0.45, Math.min(0.45, pose.weaponRoll * 0.55));
    if (this.bones.rHand) {
      this.tmpEuler.set(wPitch, wYaw, wRoll, 'YXZ');
      this.tmpQ2.setFromEuler(this.tmpEuler);
      this.tmpQ1.copy(this.rightDownQInv).multiply(this.tmpQ2).multiply(this.rightDownQ);
      this.applyCharQuat('rHand', this.tmpQ1);
      this.weaponSocket.rotation.set(0, 0, 0);
    } else {
      this.weaponSocket.rotation.set(pose.weaponPitch, pose.weaponYaw, pose.weaponRoll);
    }

    if (this.bones.lHand) {
      const oPitch = Math.max(-0.55, Math.min(0.65, (pose.offhandPitch ?? 0) * 0.55));
      const oYaw = Math.max(-0.45, Math.min(0.45, (pose.offhandYaw ?? 0) * 0.55));
      const oRoll = Math.max(-0.45, Math.min(0.45, (pose.offhandRoll ?? 0) * 0.55));
      this.tmpEuler.set(oPitch, oYaw, oRoll, 'YXZ');
      this.tmpQ2.setFromEuler(this.tmpEuler);
      this.tmpQ1.copy(this.leftDownQInv).multiply(this.tmpQ2).multiply(this.leftDownQ);
      this.applyCharQuat('lHand', this.tmpQ1);
      this.offhandSocket.rotation.set(0, 0, 0);
    }

    // Legs & knees
    this.applyCharEuler('lUpperLeg', pose.lHipX, 0, pose.lHipZ);
    this.applyCharEuler('lLowerLeg', pose.lKneeX, 0, 0);
    this.applyCharEuler('rUpperLeg', pose.rHipX, 0, pose.rHipZ);
    this.applyCharEuler('rLowerLeg', pose.rKneeX, 0, 0);
  }

  public updateVisuals(
    dt: number,
    elapsed: number,
    worldX: number,
    worldY: number,
    facing: 1 | -1,
    shadowActive: boolean,
    trailActive: boolean,
    trailColor?: number,
    hitFlash = 0,
    combatMood: 'neutral' | 'attack' | 'hit' | 'victory' = 'neutral',
    offhandTrailActive?: boolean
  ): void {
    this.root.position.set(worldX, worldY, 0);
    // Contact shadow stays pinned on the ground plane even while jumping
    this.contactShadow.position.y = Math.max(0.015, 0.015 - worldY);
    const jumpFade = Math.max(0.18, 1 - worldY * 0.28);
    this.contactShadow.scale.setScalar(jumpFade);

    const targetRotY = facing === 1 ? Math.PI / 2 : -Math.PI / 2;
    let diff = targetRotY - this.root.rotation.y;
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    this.root.rotation.y += diff * Math.min(1, dt * 18);

    // Smooth Shadow Form shader/material morph across every real skinned mesh!
    const targetShadow = shadowActive ? 1 : 0;
    this.shadowBlend += (targetShadow - this.shadowBlend) * Math.min(1, dt * 7);
    const s = this.shadowBlend;

    for (const entry of this.trackedMats) {
      entry.mat.color.lerpColors(entry.baseColor, this.tmpShadowDark, s * 0.9);
      entry.mat.emissive.lerpColors(entry.baseEmissive, this.shadowGlowColor, Math.max(s, hitFlash));
      entry.mat.emissiveIntensity =
        entry.baseEmissiveIntensity * (1 - s) + s * 0.55 + hitFlash * 0.72;
    }

    this.bladeEdgeMat.emissive.lerpColors(this.bladeGlowColor, this.shadowGlowColor, s);
    this.bladeEdgeMat.emissiveIntensity = 0.55 + s * 1.8 + (trailActive ? 0.9 : 0);
    this.shadowAuraLight.intensity = s * (3.6 + Math.sin(elapsed * 12) * 0.7);

    // Update live VRM hair/cloth spring physics and facial combat expressions!
    if (this.vrm) {
      if (this.vrm.expressionManager) {
        this.vrm.expressionManager.setValue('angry', combatMood === 'attack' || shadowActive ? 0.85 : 0);
        this.vrm.expressionManager.setValue('surprised', combatMood === 'hit' ? 0.85 : 0);
        this.vrm.expressionManager.setValue('happy', combatMood === 'victory' ? 0.8 : 0);
        const blink = Math.sin(elapsed * 0.85) > 0.985 ? 1 : 0;
        this.vrm.expressionManager.setValue('blink', combatMood === 'neutral' ? blink : 0);
      }
      this.vrm.update(dt);
    }

    this.root.updateMatrixWorld(true);

    // Update glowing weapon slash ribbon trails
    const activeTrailCol = shadowActive
      ? this.profile.palette.shadowGlow
      : trailColor ?? this.profile.palette.bladeGlow;
    this.mainTrail.setColor(activeTrailCol);
    this.weaponBaseMarker.getWorldPosition(this.tmpBase);
    this.weaponTipMarker.getWorldPosition(this.tmpTip);
    this.mainTrail.update(dt, trailActive, this.tmpBase, this.tmpTip);

    if (this.offhandTrail) {
      this.offhandTrail.setColor(activeTrailCol);
      this.offhandBaseMarker.getWorldPosition(this.tmpBase);
      this.offhandTipMarker.getWorldPosition(this.tmpTip);
      this.offhandTrail.update(dt, offhandTrailActive ?? trailActive, this.tmpBase, this.tmpTip);
    }
  }

  public setWeapon(weapon: WeaponType, scene: THREE.Scene, updatedProfile?: FighterProfile): void {
    if (updatedProfile) {
      this.profile = updatedProfile;
    } else {
      this.profile = { ...this.profile, weapon };
    }

    // Clear previous weapon meshes from both fist sockets
    while (this.weaponSocket.children.length > 0) {
      this.weaponSocket.remove(this.weaponSocket.children[0]);
    }
    while (this.offhandSocket.children.length > 0) {
      this.offhandSocket.remove(this.offhandSocket.children[0]);
    }

    this.buildWeaponMeshes();

    if (weapon === 'twinblades' && !this.offhandTrail) {
      this.offhandTrail = new WeaponTrail(this.profile.palette.bladeGlow);
      scene.add(this.offhandTrail.mesh);
    } else if (weapon !== 'twinblades' && this.offhandTrail) {
      scene.remove(this.offhandTrail.mesh);
      this.offhandTrail = null;
    }
  }

  public updateShowcase(dt: number, elapsed: number, yaw: number, pedestalY = 0.14): void {
    const breathe = Math.sin(elapsed * 2.1);
    const w = this.profile.weapon;

    // Heroic Armory showcase stance tailored per weapon so the blade/polearm & clenched fist look epic!
    const showcasePose: JointPose = {
      ...DEFAULT_POSE,
      hipY: 0.96 + breathe * 0.014,
      torsoPitch: 0.04 + breathe * 0.012,
      torsoYaw: w === 'twinblades' ? 0.14 : 0.24,
      torsoRoll: 0,
      headPitch: -0.02,
      headYaw: w === 'twinblades' ? -0.10 : -0.20,
      lShoulderX: w === 'twinblades' ? -0.34 : -0.18,
      lShoulderY: w === 'twinblades' ? 0.22 : 0.16,
      lShoulderZ: w === 'twinblades' ? 0.34 : 0.22,
      lElbowX: w === 'twinblades' ? -0.62 : -0.44,
      rShoulderX: w === 'glaive' || w === 'naginata' ? -0.42 : -0.32,
      rShoulderY: -0.18,
      rShoulderZ: w === 'odachi' ? -0.30 : -0.22,
      rElbowX: w === 'odachi' ? -0.44 : -0.58,
      weaponPitch: w === 'glaive' || w === 'naginata' ? 0.12 : 0.24,
      weaponRoll: 0.0,
      weaponYaw: 0.0,
      lHipX: -0.16,
      lHipZ: 0.09,
      lKneeX: 0.20,
      rHipX: 0.14,
      rHipZ: -0.09,
      rKneeX: 0.16
    };

    this.applyPose(showcasePose);
    this.root.position.set(0, pedestalY, 0);
    this.root.rotation.y = yaw;
    this.contactShadow.position.y = 0.015;
    this.contactShadow.scale.setScalar(0.85);

    this.shadowBlend += (0 - this.shadowBlend) * Math.min(1, dt * 8);
    for (const entry of this.trackedMats) {
      entry.mat.color.copy(entry.baseColor);
      entry.mat.emissive.copy(entry.baseEmissive);
      entry.mat.emissiveIntensity = entry.baseEmissiveIntensity;
    }
    this.bladeEdgeMat.emissive.copy(this.bladeGlowColor);
    this.bladeEdgeMat.emissiveIntensity = 0.65 + Math.sin(elapsed * 3.0) * 0.12;
    this.shadowAuraLight.intensity = 0;

    if (this.vrm) {
      this.vrm.update(dt);
    }
    this.root.updateMatrixWorld(true);
    this.mainTrail.update(dt, false, this.tmpBase, this.tmpTip);
    if (this.offhandTrail) {
      this.offhandTrail.update(dt, false, this.tmpBase, this.tmpTip);
    }
  }

  public dispose(scene: THREE.Scene): void {
    this.disposed = true;
    scene.remove(this.root);
    scene.remove(this.mainTrail.mesh);
    if (this.offhandTrail) scene.remove(this.offhandTrail.mesh);
  }
}
