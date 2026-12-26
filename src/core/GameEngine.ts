import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import {
  ArenaId,
  Difficulty,
  FighterId,
  GameMode,
  HudState,
  MatchPhase,
  WeaponType
} from '../types';
import { ARENAS } from '../data/arenas';
import { FIGHTER_LIST, FIGHTERS } from '../data/fighters';
import { buildLoadoutProfile } from '../data/weapons';
import { ArenaBuilder } from '../graphics/ArenaBuilder';
import { preloadWarriorModels } from '../graphics/FighterRig';
import { VfxManager } from '../graphics/VfxManager';
import { FighterController } from '../combat/FighterController';
import { AIController } from '../combat/AIController';
import { InputManager } from './InputManager';
import { SoundEngine } from '../audio/SoundEngine';

export interface MatchSettings {
  mode: GameMode;
  difficulty: Difficulty;
  arenaId: ArenaId;
  p1Id: FighterId;
  p2Id: FighterId;
  p1Weapon: WeaponType;
  p2Weapon: WeaponType;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;

  private arena: ArenaBuilder;
  private vfx: VfxManager;
  public readonly sound = new SoundEngine();
  private input = new InputManager();

  private p1!: FighterController;
  private p2!: FighterController;
  private ai1 = new AIController();
  private ai2 = new AIController();

  private settings: MatchSettings = {
    mode: 'ai',
    difficulty: 'ronin',
    arenaId: 'bamboo-village',
    p1Id: 'akane',
    p2Id: 'kuro',
    p1Weapon: 'glaive',
    p2Weapon: 'katana'
  };
  private customModelUrls: { 1?: string; 2?: string } = {};

  // Live 3D Armory Pedestal Showcase state (active during phase === 'title')
  private pedestalGroup = new THREE.Group();
  private pedestalOuterRing!: THREE.Mesh;
  private pedestalInnerRing!: THREE.Mesh;
  private pedestalGlowDisc!: THREE.Mesh;
  private pedestalSpotLight!: THREE.SpotLight;
  private previewSlot: 1 | 2 = 1;
  private showcaseYaw = 0.28;
  private showcaseSpinPause = 0;

  private phase: MatchPhase = 'title';
  private phaseTimer = 0;
  private round = 1;
  private roundClock = 99;
  private winnerSlot: 1 | 2 | null = null;
  private bannerText = '';
  private bannerSubtext = '';
  private bannerTone: 'gold' | 'crimson' | 'shadow' | 'neutral' = 'gold';

  private paused = false;
  private hitStopTimer = 0;
  private slowMoTimer = 0;
  private slowMoScale = 1;
  private shakeIntensity = 0;
  private cameraPunchZoom = 0;
  private cameraPunchX = 0;
  private shadowFlashAlpha = 0;

  private camPos = new THREE.Vector3(0, 2.35, 8.6);
  private camLook = new THREE.Vector3(0, 1.3, 0);

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;

  private onHudUpdate: (state: HudState) => void;
  private onShadowFlashCallback?: () => void;

  constructor(
    container: HTMLElement,
    onHudUpdate: (state: HudState) => void,
    onShadowFlashCallback?: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onShadowFlashCallback = onShadowFlashCallback;

    this.scene = new THREE.Scene();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 140);
    this.camera.position.copy(this.camPos);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance'
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.88;
    container.appendChild(this.renderer.domElement);

    // Subtle PBR environment reflections (kept restrained so characters stay rich and never wash out white!)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // High-threshold bloom so ONLY glowing blades, sparks & Shadow Form bloom — never skin or cloth!
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), 0.22, 0.4, 0.92);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.arena = new ArenaBuilder(this.scene);
    this.vfx = new VfxManager(this.scene);
    this.buildShowcasePedestal();

    this.applySceneSelection(this.settings);
    this.enterTitleMode();

    window.addEventListener('resize', this.onResize);
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public getSettings(): MatchSettings {
    return { ...this.settings };
  }

  public getPhase(): MatchPhase {
    return this.phase;
  }

  public setPaused(p: boolean): void {
    this.paused = p;
  }

  public isPaused(): boolean {
    return this.paused;
  }

  private buildShowcasePedestal(): void {
    // Dark carved volcanic obsidian dais matching KAGEBLADE's blood-moon & forged-steel aesthetic
    const daisMat = new THREE.MeshStandardMaterial({
      color: 0x130c0f,
      roughness: 0.40,
      metalness: 0.58
    });
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(1.06, 1.24, 0.14, 16), daisMat);
    dais.position.y = 0.07;
    dais.receiveShadow = true;
    dais.castShadow = true;
    this.pedestalGroup.add(dais);

    // Brushed forged-steel bevel trim ring
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xd4d4d8,
      roughness: 0.24,
      metalness: 0.92
    });
    const trim = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.022, 10, 48), trimMat);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.14;
    this.pedestalGroup.add(trim);

    // Outer rotating blood-moon crimson rune ring
    const outerRingMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
    this.pedestalOuterRing = new THREE.Mesh(new THREE.RingGeometry(1.16, 1.26, 48), outerRingMat);
    this.pedestalOuterRing.rotation.x = -Math.PI / 2;
    this.pedestalOuterRing.position.y = 0.04;
    this.pedestalGroup.add(this.pedestalOuterRing);

    // Inner imperial gold rune ring
    const innerRingMat = new THREE.MeshBasicMaterial({
      color: 0xeab354,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide
    });
    this.pedestalInnerRing = new THREE.Mesh(new THREE.RingGeometry(0.76, 0.81, 12), innerRingMat);
    this.pedestalInnerRing.rotation.x = -Math.PI / 2;
    this.pedestalInnerRing.position.y = 0.146;
    this.pedestalGroup.add(this.pedestalInnerRing);

    // Warm crimson blood-moon energy aura disc on the pedestal top
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = 256;
    glowCanvas.height = 256;
    const ctx = glowCanvas.getContext('2d')!;
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
    grad.addColorStop(0, 'rgba(225, 29, 72, 0.56)');
    grad.addColorStop(0.55, 'rgba(185, 28, 28, 0.20)');
    grad.addColorStop(1, 'rgba(185, 28, 28, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    this.pedestalGlowDisc = new THREE.Mesh(
      new THREE.PlaneGeometry(2.4, 2.4),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(glowCanvas),
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.pedestalGlowDisc.rotation.x = -Math.PI / 2;
    this.pedestalGlowDisc.position.y = 0.15;
    this.pedestalGroup.add(this.pedestalGlowDisc);

    // Focused hero key spotlight + subtle crimson back-rim light illuminating armor & steel
    this.pedestalSpotLight = new THREE.SpotLight(0xfff1e6, 28, 12, Math.PI * 0.24, 0.55, 1.4);
    this.pedestalSpotLight.position.set(1.4, 4.4, 2.8);
    this.pedestalSpotLight.target.position.set(0, 1.0, 0);
    const crimsonRim = new THREE.PointLight(0xe11d48, 8, 6.5, 1.6);
    crimsonRim.position.set(-1.3, 1.85, -1.5);
    this.pedestalGroup.add(this.pedestalSpotLight, this.pedestalSpotLight.target, crimsonRim);

    this.scene.add(this.pedestalGroup);
  }

  public getPreviewSlot(): 1 | 2 {
    return this.previewSlot;
  }

  public setPreviewSlot(slot: 1 | 2): void {
    this.previewSlot = slot;
    this.showcaseYaw = 0.28;
    this.showcaseSpinPause = 1.4;
    this.syncShowcaseVisibility();
    this.emitHud();
  }

  public rotateShowcase(deltaRad: number): void {
    if (this.phase !== 'title') return;
    this.showcaseYaw += deltaRad;
    this.showcaseSpinPause = 2.6;
  }

  private syncShowcaseVisibility(): void {
    const onTitle = this.phase === 'title';
    this.pedestalGroup.visible = onTitle;
    if (this.p1 && this.p2) {
      this.p1.rig.root.visible = !onTitle || this.previewSlot === 1;
      this.p2.rig.root.visible = !onTitle || this.previewSlot === 2;
    }
  }

  public updatePreviewSelection(partial: Partial<MatchSettings>): void {
    const next: MatchSettings = { ...this.settings, ...partial };
    // Switching warrior defaults to their signature weapon unless an explicit weapon was also passed
    if (partial.p1Id && partial.p1Id !== this.settings.p1Id && !partial.p1Weapon) {
      next.p1Weapon = FIGHTERS[partial.p1Id].weapon;
    }
    if (partial.p2Id && partial.p2Id !== this.settings.p2Id && !partial.p2Weapon) {
      next.p2Weapon = FIGHTERS[partial.p2Id].weapon;
    }

    const arenaChanged = next.arenaId !== this.settings.arenaId;
    const p1FighterChanged = next.p1Id !== this.settings.p1Id;
    const p2FighterChanged = next.p2Id !== this.settings.p2Id;
    const p1WeaponChanged = next.p1Weapon !== this.settings.p1Weapon;
    const p2WeaponChanged = next.p2Weapon !== this.settings.p2Weapon;

    this.settings = next;

    if (arenaChanged) {
      this.arena.build(ARENAS[this.settings.arenaId]);
    }
    if (p1FighterChanged || p2FighterChanged) {
      this.rebuildFighters();
      this.p1.resetForRound(-2.4, 1);
      this.p2.resetForRound(2.4, -1);
      this.showcaseYaw = 0.28;
      this.showcaseSpinPause = 1.2;
      if (this.phase === 'title') {
        const activeF = this.previewSlot === 1 ? this.p1 : this.p2;
        this.vfx.spawnHitSparks(new THREE.Vector3(0, 0.9, 0.2), activeF.profile.palette.bladeGlow, 14, 5.5);
      }
    } else {
      if (p1WeaponChanged) {
        const prof = buildLoadoutProfile(FIGHTERS[this.settings.p1Id], this.settings.p1Weapon);
        this.p1.profile = prof;
        this.p1.rig.setWeapon(this.settings.p1Weapon, this.scene, prof);
        if (this.phase === 'title' && this.previewSlot === 1) {
          this.sound.playWeaponEquip(this.settings.p1Weapon);
          this.vfx.spawnHitSparks(new THREE.Vector3(0.32, 1.15, 0.25), prof.palette.bladeGlow, 18, 6.0);
        }
      }
      if (p2WeaponChanged) {
        const prof = buildLoadoutProfile(FIGHTERS[this.settings.p2Id], this.settings.p2Weapon);
        this.p2.profile = prof;
        this.p2.rig.setWeapon(this.settings.p2Weapon, this.scene, prof);
        if (this.phase === 'title' && this.previewSlot === 2) {
          this.sound.playWeaponEquip(this.settings.p2Weapon);
          this.vfx.spawnHitSparks(new THREE.Vector3(0.32, 1.15, 0.25), prof.palette.bladeGlow, 18, 6.0);
        }
      }
    }
    this.syncShowcaseVisibility();
    this.emitHud();
  }

  private applySceneSelection(settings: MatchSettings): void {
    this.arena.build(ARENAS[settings.arenaId]);
    this.rebuildFighters();
  }

  public loadCustomCharacter(slot: 1 | 2, file: File): void {
    const prev = this.customModelUrls[slot];
    if (prev) URL.revokeObjectURL(prev);
    const url = URL.createObjectURL(file);
    this.customModelUrls[slot] = url;
    const isVrm = file.name.toLowerCase().endsWith('.vrm');
    const fighter = slot === 1 ? this.p1 : this.p2;
    fighter.rig.loadModel(url, isVrm);
  }

  private rosterPreloadTriggered = false;

  private rebuildFighters(): void {
    if (this.p1) this.p1.rig.dispose(this.scene);
    if (this.p2) this.p2.rig.dispose(this.scene);
    const p1Profile = buildLoadoutProfile(FIGHTERS[this.settings.p1Id], this.settings.p1Weapon);
    const p2Profile = buildLoadoutProfile(FIGHTERS[this.settings.p2Id], this.settings.p2Weapon);
    this.p1 = new FighterController(1, p1Profile, this.scene, this.customModelUrls[1]);
    this.p2 = new FighterController(2, p2Profile, this.scene, this.customModelUrls[2]);

    const handleRigUpdate = () => {
      if (!this.rosterPreloadTriggered && this.p1.rig.isModelReady && this.p2.rig.isModelReady) {
        this.rosterPreloadTriggered = true;
        preloadWarriorModels(FIGHTER_LIST.map((f) => f.modelUrl));
      }
      this.emitHud();
    };
    this.p1.rig.onLoadUpdate = handleRigUpdate;
    this.p2.rig.onLoadUpdate = handleRigUpdate;
    this.syncShowcaseVisibility();
    this.emitHud();
  }

  public retryFailedModels(): void {
    if (this.p1.rig.loadError) {
      const url = this.customModelUrls[1] || this.p1.profile.modelUrl;
      this.p1.rig.loadModel(url, url.toLowerCase().endsWith('.vrm'));
    }
    if (this.p2.rig.loadError) {
      const url = this.customModelUrls[2] || this.p2.profile.modelUrl;
      this.p2.rig.loadModel(url, url.toLowerCase().endsWith('.vrm'));
    }
  }

  public enterTitleMode(): void {
    this.phase = 'title';
    this.paused = false;
    this.round = 1;
    this.winnerSlot = null;
    this.bannerText = '';
    this.bannerSubtext = '';
    this.showcaseYaw = 0.28;
    this.showcaseSpinPause = 1.2;
    this.vfx.clear();
    this.p1.roundsWon = 0;
    this.p2.roundsWon = 0;
    this.p1.resetForRound(-2.3, 1);
    this.p2.resetForRound(2.3, -1);
    this.sound.setMusicScene('armory');
    this.syncShowcaseVisibility();
    this.emitHud();
  }

  public startMatch(partial?: Partial<MatchSettings>): void {
    this.sound.unlock();
    if (partial) {
      this.updatePreviewSelection(partial);
    }
    this.paused = false;
    this.round = 1;
    this.winnerSlot = null;
    this.p1.roundsWon = 0;
    this.p2.roundsWon = 0;
    this.sound.setArenaMusic(this.settings.arenaId);
    this.beginRound(false);
    this.syncShowcaseVisibility();
  }

  private beginRound(keepShadow: boolean): void {
    this.vfx.clear();
    this.hitStopTimer = 0;
    this.slowMoTimer = 0;
    this.slowMoScale = 1;
    this.roundClock = 99;
    this.p1.resetForRound(-2.6, 1, keepShadow);
    this.p2.resetForRound(2.6, -1, keepShadow);

    if (this.settings.mode === 'practice') {
      this.p1.shadow = 100;
      this.phase = 'fighting';
      this.phaseTimer = 0;
      this.bannerText = 'PRACTICE DOJO';
      this.bannerSubtext = 'INFINITE VITALITY · SHADOW CHARGED';
      this.bannerTone = 'shadow';
      setTimeout(() => {
        if (this.phase === 'fighting' && this.bannerText === 'PRACTICE DOJO') {
          this.bannerText = '';
          this.bannerSubtext = '';
          this.emitHud();
        }
      }, 1700);
      this.sound.playRoundCall();
    } else {
      this.phase = 'intro';
      this.phaseTimer = 0;
      this.bannerText = `ROUND ${this.round}`;
      this.bannerSubtext = `${this.p1.profile.name}  VS  ${this.p2.profile.name}`;
      this.bannerTone = 'gold';
      this.sound.setArenaMusic(this.settings.arenaId);
      this.sound.playRoundCall();
    }
    this.emitHud();
  }

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  private loop = (now: number): void => {
    this.rafId = requestAnimationFrame(this.loop);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.step(rawDt);
    }

    this.composer.render();
  };

  private step(rawDt: number): void {
    // Hit-stop micro-freeze for razor-sharp blade impacts
    if (this.hitStopTimer > 0) {
      this.hitStopTimer -= rawDt;
      this.updateCamera(rawDt);
      return;
    }

    // Dramatic slow-motion KO time dilation
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) {
        this.slowMoScale = 1;
      }
    }

    const dt = rawDt * this.slowMoScale;
    this.elapsed += dt;

    const anyShadow = this.p1.shadowActive || this.p2.shadowActive;
    const lowHpClimax =
      this.phase === 'fighting' && (this.p1.hp <= 32 || this.p2.hp <= 32);
    this.arena.update(dt, this.elapsed, anyShadow ? 1 : 0);
    this.vfx.update(dt);
    this.sound.tickMusic(anyShadow, lowHpClimax);

    const combatEvents = {
      onHitStop: (sec: number) => {
        this.hitStopTimer = Math.max(this.hitStopTimer, sec);
      },
      onCameraShake: (amt: number) => {
        this.shakeIntensity = Math.max(this.shakeIntensity, amt);
      },
      onCameraPunch: (zoom: number, targetX: number) => {
        this.cameraPunchZoom = Math.max(this.cameraPunchZoom, zoom);
        this.cameraPunchX = targetX;
      },
      onShadowFlash: () => {
        this.shadowFlashAlpha = 1;
        this.onShadowFlashCallback?.();
      }
    };

    if (this.phase === 'title') {
      // Live 3D Armory Pedestal Showcase — hero stands center-stage holding their live-equipped weapon!
      if (this.showcaseSpinPause > 0) {
        this.showcaseSpinPause = Math.max(0, this.showcaseSpinPause - rawDt);
      } else {
        this.showcaseYaw += rawDt * 0.24;
      }

      const activeFighter = this.previewSlot === 1 ? this.p1 : this.p2;
      activeFighter.rig.updateShowcase(rawDt, this.elapsed, this.showcaseYaw, 0.14);

      // Animate glowing blood-moon crimson & warrior-accent pedestal rune rings!
      this.pedestalOuterRing.rotation.z = this.elapsed * 0.45;
      this.pedestalInnerRing.rotation.z = -this.elapsed * 0.65;
      (this.pedestalOuterRing.material as THREE.MeshBasicMaterial).color.setHex(0xef4444);
      (this.pedestalInnerRing.material as THREE.MeshBasicMaterial).color.setHex(
        activeFighter.profile.palette.accent
      );
    } else {
      this.stepMatch(dt, combatEvents);
    }

    if (this.shadowFlashAlpha > 0) {
      this.shadowFlashAlpha = Math.max(0, this.shadowFlashAlpha - rawDt * 3.5);
    }

    this.updateCamera(rawDt);

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.032) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private stepMatch(
    dt: number,
    combatEvents: {
      onHitStop: (sec: number) => void;
      onCameraShake: (amt: number) => void;
      onCameraPunch: (zoom: number, targetX: number) => void;
      onShadowFlash: () => void;
    }
  ): void {
    this.phaseTimer += dt;

    if (this.phase === 'intro') {
      // Wait cleanly for both 3D warriors to finish streaming before starting the ROUND countdown!
      if (!this.p1.rig.isModelReady || !this.p2.rig.isModelReady) {
        this.phaseTimer = 0;
        return;
      }
      const idle = this.input.sample(1, false);
      void idle;
      const blank1 = this.ai1.compute(0, this.p1, this.p2, 'apprentice');
      void blank1;
      const empty = {
        left: false, right: false, up: false, down: false,
        light: false, heavy: false, kick: false, block: false, dash: false, shadow: false,
        lightPressed: false, heavyPressed: false, kickPressed: false, upPressed: false,
        dashPressed: false, shadowPressed: false, blockPressed: false
      };
      this.p1.update(dt, this.elapsed, empty, this.p2, false, false, this.vfx, this.sound, combatEvents, this.settings.arenaId);
      this.p2.update(dt, this.elapsed, empty, this.p1, false, false, this.vfx, this.sound, combatEvents, this.settings.arenaId);

      if (this.phaseTimer >= 1.15 && this.bannerText !== 'FIGHT!') {
        this.bannerText = 'FIGHT!';
        this.bannerSubtext = '';
        this.bannerTone = 'crimson';
        this.sound.playFightCall();
        this.emitHud();
      }
      if (this.phaseTimer >= 1.78) {
        this.phase = 'fighting';
        this.phaseTimer = 0;
        this.bannerText = '';
        this.bannerSubtext = '';
        this.emitHud();
      }
      return;
    }

    if (this.phase === 'fighting') {
      if (!this.p1.rig.isModelReady || !this.p2.rig.isModelReady) {
        return;
      }
      const isPractice = this.settings.mode === 'practice';
      const allowArrowsP1 = this.settings.mode !== 'versus';
      const p1Input = this.input.sample(1, allowArrowsP1);
      const p2Input =
        this.settings.mode === 'versus'
          ? this.input.sample(2, false)
          : isPractice
            ? this.ai2.compute(dt, this.p2, this.p1, 'apprentice', false)
            : this.ai2.compute(dt, this.p2, this.p1, this.settings.difficulty, false);

      this.p1.update(dt, this.elapsed, p1Input, this.p2, true, isPractice, this.vfx, this.sound, combatEvents, this.settings.arenaId);
      this.p2.update(dt, this.elapsed, p2Input, this.p1, true, isPractice, this.vfx, this.sound, combatEvents, this.settings.arenaId);

      if (isPractice) {
        if (this.p1.shadow < 100 && !this.p1.shadowActive) {
          this.p1.shadow = Math.min(100, this.p1.shadow + dt * 24);
        }
        return;
      }

      this.roundClock = Math.max(0, this.roundClock - dt);

      if (this.p1.hp <= 0 || this.p2.hp <= 0 || this.roundClock <= 0) {
        this.finishRound();
      }
      return;
    }

    if (this.phase === 'round-over' || this.phase === 'match-over') {
      const empty = {
        left: false, right: false, up: false, down: false,
        light: false, heavy: false, kick: false, block: false, dash: false, shadow: false,
        lightPressed: false, heavyPressed: false, kickPressed: false, upPressed: false,
        dashPressed: false, shadowPressed: false, blockPressed: false
      };
      this.p1.update(dt, this.elapsed, empty, this.p2, false, false, this.vfx, this.sound, combatEvents, this.settings.arenaId);
      this.p2.update(dt, this.elapsed, empty, this.p1, false, false, this.vfx, this.sound, combatEvents, this.settings.arenaId);

      if (this.phase === 'round-over' && this.phaseTimer >= 2.5) {
        this.round += 1;
        this.beginRound(true);
      }
    }
  }

  private finishRound(): void {
    const isKO = this.p1.hp <= 0 || this.p2.hp <= 0;
    let roundWinner: 1 | 2;
    if (this.p1.hp === this.p2.hp) {
      roundWinner = 1;
    } else {
      roundWinner = this.p1.hp > this.p2.hp ? 1 : 2;
    }

    if (roundWinner === 1) {
      this.p1.roundsWon += 1;
      if (this.p1.state !== 'ko') {
        this.p1.state = 'victory';
        this.p1.stateTimer = 0;
        this.p1.vx *= 0.12;
      }
    } else {
      this.p2.roundsWon += 1;
      if (this.p2.state !== 'ko') {
        this.p2.state = 'victory';
        this.p2.stateTimer = 0;
        this.p2.vx *= 0.12;
      }
    }

    const winnerName = roundWinner === 1 ? this.p1.profile.name : this.p2.profile.name;

    if (isKO) {
      this.slowMoScale = 0.28;
      this.slowMoTimer = 1.25;
      this.sound.playKO();
    } else {
      this.sound.playTaiko(false);
    }

    if (this.p1.roundsWon >= 2 || this.p2.roundsWon >= 2) {
      this.phase = 'match-over';
      this.phaseTimer = 0;
      this.winnerSlot = roundWinner;
      this.bannerText = `${winnerName} WINS`;
      this.bannerSubtext = isKO ? 'DECISIVE SHADOW VICTORY' : 'TIME EXPIRED · DECISION';
      this.bannerTone = 'gold';
      this.sound.setMusicScene('silent');
      this.sound.playVictoryStinger(roundWinner === 1);
    } else {
      this.phase = 'round-over';
      this.phaseTimer = 0;
      this.bannerText = isKO ? 'K.O.' : 'TIME UP';
      this.bannerSubtext = `${winnerName} TAKES ROUND ${this.round}`;
      this.bannerTone = 'crimson';
    }
    this.emitHud();
  }

  private updateCamera(rawDt: number): void {
    const midX = (this.p1.x + this.p2.x) * 0.5;
    const dist = Math.abs(this.p1.x - this.p2.x);

    let targetX: number;
    let targetY: number;
    let targetZ: number;
    let lookX: number;
    let lookY: number;

    if (this.phase === 'title') {
      // Centered heroic Armory Pedestal camera framing the warrior + weapon cleanly between both UI panels
      targetX = 0;
      targetY = 1.48 + Math.sin(this.elapsed * 0.7) * 0.03;
      targetZ = 3.85;
      lookX = 0;
      lookY = 1.08;
    } else if (this.phase === 'round-over' || this.phase === 'match-over') {
      const focusFighter = this.p1.hp >= this.p2.hp ? this.p1 : this.p2;
      targetX = focusFighter.x * 0.82;
      targetY = 1.58;
      targetZ = 4.35;
      lookX = focusFighter.x;
      lookY = 1.15;
    } else {
      // Tight, imposing Shadow Fight 4 hero combat framing!
      const desiredZ = THREE.MathUtils.clamp(4.75 + dist * 0.54, 4.75, 7.6) - this.cameraPunchZoom;
      targetX = THREE.MathUtils.clamp(midX * 0.88, -4.5, 4.5);
      if (this.cameraPunchZoom > 0.05) {
        targetX = THREE.MathUtils.lerp(targetX, this.cameraPunchX, 0.3);
      }
      targetY = 1.72 + Math.max(this.p1.y, this.p2.y) * 0.24;
      targetZ = desiredZ;
      lookX = targetX;
      lookY = 1.12 + Math.max(this.p1.y, this.p2.y) * 0.14;
    }

    const lerpRate = Math.min(1, rawDt * 6.5);
    this.camPos.x += (targetX - this.camPos.x) * lerpRate;
    this.camPos.y += (targetY - this.camPos.y) * lerpRate;
    this.camPos.z += (targetZ - this.camPos.z) * lerpRate;
    this.camLook.x += (lookX - this.camLook.x) * lerpRate;
    this.camLook.y += (lookY - this.camLook.y) * lerpRate;

    // Decay punch & screen shake smoothly
    this.cameraPunchZoom = Math.max(0, this.cameraPunchZoom - rawDt * 3.8);
    let sx = 0;
    let sy = 0;
    if (this.shakeIntensity > 0.002) {
      sx = (Math.random() - 0.5) * this.shakeIntensity;
      sy = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity *= Math.pow(0.0008, rawDt);
    } else {
      this.shakeIntensity = 0;
    }

    this.camera.position.set(this.camPos.x + sx, this.camPos.y + sy, this.camPos.z);
    this.camera.lookAt(this.camLook.x + sx * 0.4, this.camLook.y + sy * 0.4, 0);
  }

  private emitHud(): void {
    const activePreview = this.previewSlot === 1 ? this.p1 : this.p2;
    const duelReady = this.p1.rig.isModelReady && this.p2.rig.isModelReady;
    const duelProgress = Math.round((this.p1.rig.loadProgress + this.p2.rig.loadProgress) * 0.5);

    this.onHudUpdate({
      phase: this.phase,
      round: this.round,
      timer: Math.ceil(this.roundClock),
      p1: this.p1.getHudData(),
      p2: this.p2.getHudData(),
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      bannerTone: this.bannerTone,
      winnerSlot: this.winnerSlot,
      loading: {
        previewReady: activePreview.rig.isModelReady,
        previewProgress: activePreview.rig.loadProgress,
        previewName: activePreview.profile.name,
        previewError: activePreview.rig.loadError,
        duelReady,
        duelProgress
      }
    });
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.renderer.dispose();
  }
}

