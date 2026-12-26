import * as THREE from 'three';
import { ArenaConfig } from '../types';

interface BambooStalk {
  group: THREE.Group;
  phase: number;
  speed: number;
  amp: number;
}

interface LanternLight {
  light: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

export class ArenaBuilder {
  private root = new THREE.Group();
  private skyMat: THREE.ShaderMaterial | null = null;
  private ambientLight!: THREE.HemisphereLight;
  private keyLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fillLight!: THREE.DirectionalLight;
  private lanterns: LanternLight[] = [];
  private bambooStalks: BambooStalk[] = [];
  private sunbeams: THREE.Mesh[] = [];
  private petals!: THREE.Points;
  private petalVelocities: Float32Array = new Float32Array(0);
  private fireflies!: THREE.Points;
  private fireflyPhases: Float32Array = new Float32Array(0);
  private moonMesh: THREE.Mesh | null = null;
  private moonHalo: THREE.Sprite | null = null;
  private currentConfig!: ArenaConfig;
  private shadowAmount = 0;

  private texLoader = new THREE.TextureLoader();
  private mossyGroundTex: THREE.Texture | null = null;
  private woodPlanksTex: THREE.Texture | null = null;
  private bambooBarkTex: THREE.CanvasTexture | null = null;
  private goldenBambooTex: THREE.CanvasTexture | null = null;

  private normalSkyTop = new THREE.Color();
  private normalSkyMid = new THREE.Color();
  private normalSkyBottom = new THREE.Color();
  private normalFog = new THREE.Color();
  private normalKeyColor = new THREE.Color();
  private normalRimColor = new THREE.Color();

  private readonly eclipseTop = new THREE.Color(0x02030a);
  private readonly eclipseMid = new THREE.Color(0x090b20);
  private readonly eclipseBottom = new THREE.Color(0x161238);
  private readonly eclipseFog = new THREE.Color(0x070918);
  private readonly eclipseRim = new THREE.Color(0x38bdf8);

  constructor(private scene: THREE.Scene) {
    this.scene.add(this.root);
    this.preloadTextures();
  }

  private preloadTextures(): void {
    this.mossyGroundTex = this.texLoader.load('./textures/ground_mossy.jpg');
    this.mossyGroundTex.wrapS = THREE.RepeatWrapping;
    this.mossyGroundTex.wrapT = THREE.RepeatWrapping;
    this.mossyGroundTex.repeat.set(5, 3);
    this.mossyGroundTex.colorSpace = THREE.SRGBColorSpace;
    this.mossyGroundTex.anisotropy = 8;

    this.woodPlanksTex = this.texLoader.load('./textures/wood_planks.jpg');
    this.woodPlanksTex.wrapS = THREE.RepeatWrapping;
    this.woodPlanksTex.wrapT = THREE.RepeatWrapping;
    this.woodPlanksTex.repeat.set(4, 2);
    this.woodPlanksTex.colorSpace = THREE.SRGBColorSpace;
    this.woodPlanksTex.anisotropy = 8;

    this.bambooBarkTex = this.createBambooTexture('#4d6b34', '#7ea149', '#2b3d1e');
    this.goldenBambooTex = this.createBambooTexture('#8d8442', '#bfb462', '#524921');
  }

  private createBambooTexture(base: string, highlight: string, node: string): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, node);
    grad.addColorStop(0.28, base);
    grad.addColorStop(0.55, highlight);
    grad.addColorStop(0.85, base);
    grad.addColorStop(1, node);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 512);

    // Subtle organic fibrous vertical lines
    for (let i = 0; i < 160; i++) {
      const x = Math.random() * 256;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,230,0.06)' : 'rgba(15,25,10,0.09)';
      ctx.fillRect(x, 0, 1 + Math.random() * 2, 512);
    }

    // Authentic bamboo culm rings
    for (const y of [128, 256, 384, 504]) {
      ctx.fillStyle = 'rgba(22, 28, 14, 0.72)';
      ctx.fillRect(0, y - 5, 256, 7);
      ctx.fillStyle = 'rgba(235, 240, 195, 0.42)';
      ctx.fillRect(0, y + 2, 256, 4);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public build(config: ArenaConfig): void {
    this.clear();
    this.currentConfig = config;
    this.normalSkyTop.setHex(config.skyTop);
    this.normalSkyMid.setHex(config.skyMid);
    this.normalSkyBottom.setHex(config.skyBottom);
    this.normalFog.setHex(config.fogColor);
    this.normalKeyColor.setHex(config.keyLightColor);
    this.normalRimColor.setHex(config.rimLightColor);

    this.scene.fog = new THREE.FogExp2(config.fogColor, config.fogDensity);
    this.scene.background = new THREE.Color(config.skyTop);

    this.buildSkyAndMoon(config);
    this.buildLighting(config);

    if (config.id === 'bamboo-village') {
      this.buildBambooVillageArena(config);
    } else {
      this.buildDistantMountains(config);
      this.buildBridgeDeck(config);
      this.buildHeroArchitecture(config);
      this.buildLanterns(config);
    }
    this.buildAtmosphericParticles(config);
  }

  private clear(): void {
    while (this.root.children.length > 0) {
      this.root.remove(this.root.children[0]);
    }
    this.lanterns = [];
    this.bambooStalks = [];
    this.sunbeams = [];
    this.skyMat = null;
    this.moonMesh = null;
    this.moonHalo = null;
  }

  private createGlowTexture(innerHex: string, outerHex: string): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, innerHex);
    grad.addColorStop(0.28, outerHex);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    tex.needsUpdate = true;
    return tex;
  }

  private buildSkyAndMoon(config: ArenaConfig): void {
    const skyGeo = new THREE.SphereGeometry(75, 32, 24);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(config.skyTop) },
        uMid: { value: new THREE.Color(config.skyMid) },
        uBottom: { value: new THREE.Color(config.skyBottom) }
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBottom;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          float t1 = smoothstep(-0.08, 0.24, h);
          float t2 = smoothstep(0.22, 0.78, h);
          vec3 col = mix(uBottom, uMid, t1);
          col = mix(col, uTop, t2);
          gl_FragColor = vec4(col, 1.0);
        }
      `
    });
    this.root.add(new THREE.Mesh(skyGeo, this.skyMat));

    const isCrimson = config.id === 'crimson-shrine';
    const isVillage = config.id === 'bamboo-village';
    const moonRadius = isVillage ? 4.8 : isCrimson ? 6.2 : 5.4;
    const moonY = isVillage ? 8.2 : isCrimson ? 5.2 : 7.0;

    if (!isVillage) {
      const moonGeo = new THREE.CircleGeometry(moonRadius, 48);
      const moonMat = new THREE.MeshBasicMaterial({
        color: config.moonColor,
        fog: false
      });
      this.moonMesh = new THREE.Mesh(moonGeo, moonMat);
      this.moonMesh.position.set(0, moonY, -34);
      this.root.add(this.moonMesh);
    }

    const glowCol = new THREE.Color(config.moonGlow);
    const glowTex = this.createGlowTexture(
      isVillage ? 'rgba(220,245,210,0.28)' : 'rgba(255,255,255,0.68)',
      `rgba(${Math.round(glowCol.r * 255)}, ${Math.round(glowCol.g * 255)}, ${Math.round(glowCol.b * 255)}, ${isVillage ? 0.12 : 0.38})`
    );
    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false
    });
    this.moonHalo = new THREE.Sprite(haloMat);
    this.moonHalo.position.set(0, moonY, isVillage ? -22 : -34.2);
    this.moonHalo.scale.set(moonRadius * (isVillage ? 3.2 : 5.2), moonRadius * (isVillage ? 2.6 : 4.6), 1);
    this.root.add(this.moonHalo);
  }

  private buildLighting(config: ArenaConfig): void {
    this.ambientLight = new THREE.HemisphereLight(
      config.keyLightColor,
      config.floorColor,
      config.isDaylight ? 0.68 : 0.65
    );
    this.root.add(this.ambientLight);

    this.keyLight = new THREE.DirectionalLight(config.keyLightColor, config.keyLightIntensity);
    this.keyLight.position.set(4, 14, 9);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 1;
    this.keyLight.shadow.camera.far = 38;
    this.keyLight.shadow.camera.left = -12;
    this.keyLight.shadow.camera.right = 12;
    this.keyLight.shadow.camera.top = 9;
    this.keyLight.shadow.camera.bottom = -4;
    this.keyLight.shadow.bias = -0.0004;
    this.root.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(config.rimLightColor, config.rimLightIntensity);
    this.rimLight.position.set(0, 9.5, -11);
    this.root.add(this.rimLight);

    this.fillLight = new THREE.DirectionalLight(
      config.isDaylight ? 0x6b8e78 : config.lanternColor,
      config.isDaylight ? 0.42 : 0.5
    );
    this.fillLight.position.set(-9, 5, 7);
    this.root.add(this.fillLight);
  }

  // ================= SHADOW FIGHT 4: MISTY BAMBOO VILLAGE =================
  private buildBambooVillageArena(config: ArenaConfig): void {
    // 1. Rich Photorealistic Damp Mossy Dojo Earth Ground
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.mossyGroundTex,
      bumpMap: this.mossyGroundTex,
      bumpScale: 0.06,
      roughness: 0.72,
      metalness: 0.08
    });
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(42, 28), groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, 0, -3);
    ground.receiveShadow = true;
    this.root.add(ground);

    // 2. Weathered Wooden Walkway Planks in foreground (iconic Shadow Fight 4 detail!)
    const plankMat = new THREE.MeshStandardMaterial({
      map: this.woodPlanksTex,
      bumpMap: this.woodPlanksTex,
      bumpScale: 0.05,
      roughness: 0.78,
      metalness: 0.06
    });
    const plankOffsets = [-4.6, -2.1, -0.35, 1.35, 3.6, 5.8];
    plankOffsets.forEach((px, i) => {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.07, 2.35), plankMat);
      plank.position.set(px, 0.02, 2.15 + (i % 2) * 0.16);
      plank.rotation.y = (i % 3 - 1) * 0.06;
      plank.receiveShadow = true;
      plank.castShadow = true;
      this.root.add(plank);
    });

    // 3. Dark Jagged Mossy Boulders framing the combat lane
    const rockMat = new THREE.MeshStandardMaterial({
      map: this.mossyGroundTex,
      color: 0x3b443b,
      roughness: 0.92,
      metalness: 0.04
    });
    const rocks = [
      { x: -6.2, z: -2.0, s: 0.52 },
      { x: -3.2, z: -2.3, s: 0.34 },
      { x: -0.9, z: -2.5, s: 0.38 },
      { x: 1.8, z: -2.4, s: 0.36 },
      { x: 4.5, z: -2.1, s: 0.46 },
      { x: 6.8, z: -1.9, s: 0.58 }
    ];
    for (const r of rocks) {
      const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 0), rockMat);
      stone.scale.set(1.35, 0.58, 0.95);
      stone.position.set(r.x, r.s * 0.22, r.z);
      stone.rotation.set(0.3, r.x * 1.4, 0.15);
      stone.receiveShadow = true;
      stone.castShadow = true;
      this.root.add(stone);
    }

    // 4. Dense Multi-Layered Green & Golden Bamboo Forest + Cross-Lashed Fence!
    const greenMat = new THREE.MeshStandardMaterial({
      map: this.bambooBarkTex,
      roughness: 0.46,
      metalness: 0.08
    });
    const goldMat = new THREE.MeshStandardMaterial({
      map: this.goldenBambooTex,
      roughness: 0.52,
      metalness: 0.06
    });
    const ropeMat = new THREE.MeshStandardMaterial({
      color: 0x8b7355,
      roughness: 0.92
    });

    // Back dense bamboo wall (leaving a misty sunlit gap right in the upper-center!)
    for (let i = 0; i < 58; i++) {
      const t = i / 57;
      const x = -13.5 + t * 27;
      const isCenterGap = Math.abs(x) < 1.9;
      const z = isCenterGap
        ? -7.6 - Math.random() * 4.0
        : -3.4 - Math.random() * 5.8;
      const radius = 0.095 + Math.random() * 0.065;
      const height = 10.5 + Math.random() * 5.5;
      const mat = i % 3 === 0 ? goldMat : greenMat;

      const group = new THREE.Group();
      group.position.set(x, 0, z);
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.88, radius, height, 10), mat);
      stalk.position.y = height * 0.5;
      stalk.castShadow = z > -5.5;
      stalk.receiveShadow = true;
      group.add(stalk);

      // Natural organic tilt angles (just like the angled stalks in Shadow Fight 4!)
      group.rotation.z = (Math.random() - 0.5) * 0.19;
      group.rotation.x = (Math.random() - 0.5) * 0.08;
      this.root.add(group);
      this.bambooStalks.push({
        group,
        phase: i * 0.77,
        speed: 0.7 + (i % 5) * 0.14,
        amp: 0.012 + (i % 3) * 0.004
      });
    }

    // Low Cross-Lashed Bamboo Palisade Fence & Braided Ropes behind the arena
    for (let x = -9.5; x <= 9.5; x += 2.35) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 2.3, 10), goldMat);
      post.position.set(x, 1.05, -2.95);
      post.rotation.z = (Math.sin(x * 1.7) * 0.12);
      post.castShadow = true;
      this.root.add(post);
    }
    for (const yBar of [0.85, 1.55]) {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 21, 10), goldMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, yBar, -2.85);
      this.root.add(rail);
    }
    // Draped braided hemp rope sag curves along the fence
    for (let seg = -3; seg <= 2; seg++) {
      const startX = seg * 3.0;
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(startX, 1.25, -2.65),
        new THREE.Vector3(startX + 1.5, 0.72, -2.55),
        new THREE.Vector3(startX + 3.0, 1.25, -2.65)
      ]);
      const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.04, 6, false), ropeMat);
      this.root.add(rope);
    }

    // 5. Two Weathered Traditional Thatched Dojo Huts nestled into the bamboo grove
    this.buildVillageHut(-6.8, -5.8, 0.28, plankMat);
    this.buildVillageHut(6.4, -5.5, -0.32, plankMat);

    // 6. Subtle moody forest mist shafts (restrained so they add depth without washing out fighters!)
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xcfe8c4,
      transparent: true,
      opacity: 0.025,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const beamSpecs = [
      { x: -1.2, rotZ: -0.16, rTop: 0.7, rBot: 2.8 },
      { x: 1.0, rotZ: 0.10, rTop: 0.8, rBot: 3.1 }
    ];
    for (const b of beamSpecs) {
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, 13.5, 16, 1, true), beamMat.clone());
      beam.position.set(b.x, 5.5, -5.8);
      beam.rotation.z = b.rotZ;
      this.root.add(beam);
      this.sunbeams.push(beam);
    }

    void config;
  }

  private buildVillageHut(x: number, z: number, rotY: number, wallMat: THREE.Material): void {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;

    const thatchMat = new THREE.MeshStandardMaterial({
      map: this.woodPlanksTex,
      color: 0x3b3424,
      roughness: 0.96
    });
    const shojiMat = new THREE.MeshStandardMaterial({
      color: 0x526149,
      emissive: 0x2a3822,
      emissiveIntensity: 0.25,
      roughness: 0.82
    });
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x261f18,
      roughness: 0.85
    });

    // Hut wooden base wall
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 3.6), wallMat);
    wall.position.y = 1.6;
    g.add(wall);

    // Traditional gridded shoji window
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.35, 0.12), shojiMat);
    win.position.set(0, 1.9, 1.81);
    g.add(win);

    for (let i = -2; i <= 2; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.38, 0.15), beamMat);
      bar.position.set(i * 0.34, 1.9, 1.82);
      g.add(bar);
    }

    // Steep rustic thatched gable roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(3.7, 3.6, 4), thatchMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = 4.6;
    g.add(roof);

    this.root.add(g);
  }

  // ================= MOONLIT DOJO & CRIMSON SHRINE ARENAS =================
  private buildDistantMountains(config: ArenaConfig): void {
    const createRidge = (z: number, yBase: number, height: number, colorHex: number, seed: number) => {
      const shape = new THREE.Shape();
      const width = 95;
      shape.moveTo(-width, -10);
      const steps = 42;
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const x = -width + u * width * 2;
        const n =
          Math.sin(u * 14 + seed) * 0.45 +
          Math.sin(u * 29 + seed * 2.3) * 0.25 +
          Math.cos(u * 7 - seed) * 0.3;
        const centerDip = 1 - 0.35 * Math.exp(-Math.pow(x / 14, 2));
        const y = yBase + (n * 0.5 + 0.5) * height * centerDip;
        shape.lineTo(x, y);
      }
      shape.lineTo(width, -10);
      shape.closePath();

      const mesh = new THREE.Mesh(
        new THREE.ShapeGeometry(shape),
        new THREE.MeshBasicMaterial({ color: colorHex, fog: true })
      );
      mesh.position.z = z;
      this.root.add(mesh);
    };

    const farCol = new THREE.Color(config.skyMid).lerp(new THREE.Color(0x05070e), 0.52).getHex();
    const midCol = new THREE.Color(config.fogColor).lerp(new THREE.Color(0x04060b), 0.62).getHex();
    createRidge(-31, 0.2, 11.5, farCol, 1.2);
    createRidge(-21, -0.6, 7.8, midCol, 4.7);

    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 60),
      new THREE.MeshStandardMaterial({
        color: config.id === 'moonlit-dojo' ? 0x07101f : 0x1a0c12,
        roughness: 0.16,
        metalness: 0.72
      })
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, -1.65, -10);
    this.root.add(water);
  }

  private buildBridgeDeck(config: ArenaConfig): void {
    const deckMat = new THREE.MeshStandardMaterial({
      map: this.woodPlanksTex,
      bumpMap: this.woodPlanksTex,
      bumpScale: 0.04,
      color: config.id === 'moonlit-dojo' ? 0x7085a8 : 0x997074,
      roughness: 0.38,
      metalness: 0.2
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 5.4), deckMat);
    deck.position.set(0, -0.25, 0);
    deck.receiveShadow = true;
    this.root.add(deck);

    const trimMat = new THREE.MeshStandardMaterial({
      color: config.id === 'moonlit-dojo' ? 0x1d2536 : 0x3b181b,
      roughness: 0.45,
      metalness: 0.35
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc99a45,
      roughness: 0.3,
      metalness: 0.8
    });

    for (const zSign of [-1, 1]) {
      const curb = new THREE.Mesh(new THREE.BoxGeometry(20.4, 0.24, 0.28), trimMat);
      curb.position.set(0, 0.04, zSign * 2.68);
      curb.receiveShadow = true;
      curb.castShadow = true;
      this.root.add(curb);
    }

    const railBarTop = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.1, 0.12), trimMat);
    railBarTop.position.set(0, 1.08, -2.65);
    this.root.add(railBarTop);

    const railBarMid = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.07, 0.09), trimMat);
    railBarMid.position.set(0, 0.58, -2.65);
    this.root.add(railBarMid);

    for (let x = -9.5; x <= 9.5; x += 2.375) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.32, 0.18), trimMat);
      post.position.set(x, 0.62, -2.65);
      post.castShadow = true;
      this.root.add(post);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.24), goldTrimMat);
      cap.position.set(x, 1.3, -2.65);
      this.root.add(cap);
    }
  }

  private buildHeroArchitecture(config: ArenaConfig): void {
    if (config.id === 'moonlit-dojo') {
      this.buildPagoda(-9.5, -1.2, -13.5, 1.15);
      this.buildPagoda(10.8, -1.4, -17.5, 0.82);

      const positions = [
        { x: -10.2, z: -4.2, s: 1.15 },
        { x: -8.6, z: -5.1, s: 1.0 },
        { x: -7.1, z: -6.2, s: 1.1 },
        { x: 6.6, z: -6.4, s: 1.05 },
        { x: 8.2, z: -5.2, s: 1.12 },
        { x: 9.7, z: -4.6, s: 1.18 }
      ];
      positions.forEach((p, idx) => this.buildNightBamboo(p.x, p.z, p.s, idx));
    } else {
      this.buildToriiGate(0, -0.7, -11.6, 0.84);
      this.buildToriiGate(-9.2, -1.0, -15.5, 0.62);
      this.buildToriiGate(9.2, -1.0, -15.5, 0.62);
    }
  }

  private buildPagoda(x: number, y: number, z: number, scale: number): void {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x0c1322, roughness: 0.85 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x131d33, roughness: 0.65, metalness: 0.2 });
    const windowMat = new THREE.MeshBasicMaterial({ color: 0xffb35c });

    for (let tier = 0; tier < 4; tier++) {
      const w = 3.4 - tier * 0.55;
      const tierY = tier * 1.9;
      const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 1.45, w * 0.72), bodyMat);
      core.position.y = tierY + 0.75;
      group.add(core);

      const win = new THREE.Mesh(new THREE.BoxGeometry(w * 0.42, 0.44, w * 0.74), windowMat);
      win.position.y = tierY + 0.78;
      group.add(win);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 0.85, 4), roofMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.y = tierY + 1.65;
      group.add(roof);
    }

    const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.1, 2.2, 8), roofMat);
    spire.position.y = 4 * 1.9 + 1.4;
    group.add(spire);
    this.root.add(group);
  }

  private buildToriiGate(x: number, y: number, z: number, scale: number): void {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.scale.setScalar(scale);

    const vermilion = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.42, metalness: 0.15 });
    const darkCap = new THREE.MeshStandardMaterial({ color: 0x160c10, roughness: 0.5, metalness: 0.3 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.3, metalness: 0.85 });

    for (const sx of [-1, 1]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 1.2, 14), darkCap);
      base.position.set(sx * 3.1, 0.6, 0);
      group.add(base);

      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.39, 7.6, 16), vermilion);
      pillar.position.set(sx * 3.0, 4.4, 0);
      pillar.rotation.z = sx * 0.025;
      group.add(pillar);
    }

    const nuki = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.42, 0.36), vermilion);
    nuki.position.set(0, 6.75, 0);
    group.add(nuki);

    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.52, 0.65), vermilion);
    kasagi.position.set(0, 8.15, 0);
    group.add(kasagi);

    const kasagiTop = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.24, 0.78), darkCap);
    kasagiTop.position.set(0, 8.5, 0);
    group.add(kasagiTop);

    const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.35, 0.22), darkCap);
    plaque.position.set(0, 7.42, 0.08);
    group.add(plaque);

    const plaqueTrim = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.45, 0.16), goldMat);
    plaqueTrim.position.set(0, 7.42, 0.04);
    group.add(plaqueTrim);

    this.root.add(group);
  }

  private buildNightBamboo(x: number, z: number, scale: number, seed: number): void {
    const group = new THREE.Group();
    group.position.set(x, -1.6, z);
    const mat = new THREE.MeshStandardMaterial({
      map: this.bambooBarkTex,
      color: 0x3b6355,
      roughness: 0.5
    });
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.11 * scale, 0.14 * scale, 11.5 * scale, 10), mat);
    stalk.position.y = 5.75 * scale;
    group.add(stalk);
    this.root.add(group);
    this.bambooStalks.push({ group, phase: seed * 1.13, speed: 0.9, amp: 0.02 });
  }

  private buildLanterns(config: ArenaConfig): void {
    const positions = [
      { x: -6.8, z: -2.65 },
      { x: 6.8, z: -2.65 },
      { x: -2.4, z: -2.65 },
      { x: 2.4, z: -2.65 }
    ];
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x1b171b, roughness: 0.7 });
    const paperMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: config.lanternColor,
      emissiveIntensity: 2.2,
      roughness: 0.4
    });

    positions.forEach((pos, idx) => {
      const g = new THREE.Group();
      g.position.set(pos.x, 1.3, pos.z);

      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 1.25, 8), woodMat);
      post.position.y = 0.62;
      g.add(post);

      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.48, 0.36), paperMat);
      lantern.position.y = 1.45;
      g.add(lantern);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.24, 4), woodMat);
      cap.rotation.y = Math.PI / 4;
      cap.position.y = 1.82;
      g.add(cap);

      if (idx < 2) {
        const light = new THREE.PointLight(config.lanternColor, 3.4, 13, 1.7);
        light.position.set(0, 1.5, 0.7);
        g.add(light);
        this.lanterns.push({ light, baseIntensity: 3.4, phase: idx * 2.4 });
      }

      this.root.add(g);
    });
  }

  private buildAtmosphericParticles(config: ArenaConfig): void {
    const count = 95;
    const positions = new Float32Array(count * 3);
    this.petalVelocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = Math.random() * 10;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 12 - 1.5;
      this.petalVelocities[i * 3] = -0.55 - Math.random() * 0.6;
      this.petalVelocities[i * 3 + 1] = -0.28 - Math.random() * 0.38;
      this.petalVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.3;
    }

    const petalGeo = new THREE.BufferGeometry();
    petalGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const petalTex = this.createGlowTexture('rgba(255,255,255,0.95)', 'rgba(255,255,255,0.2)');
    const petalMat = new THREE.PointsMaterial({
      color: config.petalColor,
      map: petalTex,
      size: config.isDaylight ? 0.16 : 0.22,
      transparent: true,
      opacity: config.isDaylight ? 0.72 : 0.85,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.petals = new THREE.Points(petalGeo, petalMat);
    this.root.add(this.petals);

    const fCount = 40;
    const fPos = new Float32Array(fCount * 3);
    this.fireflyPhases = new Float32Array(fCount);
    for (let i = 0; i < fCount; i++) {
      fPos[i * 3] = (Math.random() - 0.5) * 16;
      fPos[i * 3 + 1] = 0.25 + Math.random() * 3.8;
      fPos[i * 3 + 2] = (Math.random() - 0.5) * 7 - 1.0;
      this.fireflyPhases[i] = Math.random() * Math.PI * 2;
    }
    const fGeo = new THREE.BufferGeometry();
    fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    const fMat = new THREE.PointsMaterial({
      color: config.isDaylight ? 0xfff8c9 : config.lanternColor,
      map: petalTex,
      size: 0.13,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    this.fireflies = new THREE.Points(fGeo, fMat);
    this.root.add(this.fireflies);
  }

  public update(dt: number, elapsed: number, targetShadowAmount: number): void {
    this.shadowAmount += (targetShadowAmount - this.shadowAmount) * Math.min(1, dt * 5.2);
    const s = this.shadowAmount;

    if (this.skyMat) {
      (this.skyMat.uniforms.uTop.value as THREE.Color).lerpColors(this.normalSkyTop, this.eclipseTop, s);
      (this.skyMat.uniforms.uMid.value as THREE.Color).lerpColors(this.normalSkyMid, this.eclipseMid, s);
      (this.skyMat.uniforms.uBottom.value as THREE.Color).lerpColors(this.normalSkyBottom, this.eclipseBottom, s);
    }
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.color.lerpColors(this.normalFog, this.eclipseFog, s);
    }
    this.keyLight.intensity = this.currentConfig.keyLightIntensity * (1 - s * 0.65);
    this.rimLight.color.lerpColors(this.normalRimColor, this.eclipseRim, s);
    this.rimLight.intensity = this.currentConfig.rimLightIntensity * (1 + s * 0.48);
    this.ambientLight.intensity = (this.currentConfig.isDaylight ? 1.15 : 0.78) * (1 - s * 0.7);

    if (this.moonMesh) {
      const mMat = this.moonMesh.material as THREE.MeshBasicMaterial;
      mMat.color.setHex(this.currentConfig.moonColor).lerp(new THREE.Color(0x38bdf8), s * 0.65);
    }
    for (const beam of this.sunbeams) {
      (beam.material as THREE.MeshBasicMaterial).opacity = 0.025 * (1 - s * 0.85);
    }

    for (const b of this.bambooStalks) {
      b.group.rotation.x = Math.sin(elapsed * b.speed + b.phase) * b.amp;
    }

    for (const l of this.lanterns) {
      const flicker = Math.sin(elapsed * 7.2 + l.phase) * 0.16 + Math.sin(elapsed * 13.7 + l.phase) * 0.08;
      l.light.intensity = (l.baseIntensity + flicker) * (1 - s * 0.5);
    }

    const pAttr = this.petals.geometry.getAttribute('position') as THREE.BufferAttribute;
    const pArr = pAttr.array as Float32Array;
    for (let i = 0; i < pAttr.count; i++) {
      const i3 = i * 3;
      pArr[i3] += (this.petalVelocities[i3] + Math.sin(elapsed * 1.4 + i) * 0.25) * dt;
      pArr[i3 + 1] += this.petalVelocities[i3 + 1] * dt;
      pArr[i3 + 2] += Math.cos(elapsed * 1.1 + i) * 0.16 * dt;

      if (pArr[i3 + 1] < -0.5 || pArr[i3] < -13) {
        pArr[i3] = 9 + Math.random() * 6;
        pArr[i3 + 1] = 6 + Math.random() * 5;
        pArr[i3 + 2] = (Math.random() - 0.5) * 11 - 1.5;
      }
    }
    pAttr.needsUpdate = true;

    const fAttr = this.fireflies.geometry.getAttribute('position') as THREE.BufferAttribute;
    const fArr = fAttr.array as Float32Array;
    for (let i = 0; i < fAttr.count; i++) {
      const i3 = i * 3;
      fArr[i3 + 1] += Math.sin(elapsed * 1.8 + this.fireflyPhases[i]) * 0.2 * dt;
      fArr[i3] += Math.cos(elapsed * 0.9 + this.fireflyPhases[i]) * 0.16 * dt;
    }
    fAttr.needsUpdate = true;
  }
}
