import * as THREE from 'three';

interface Spark {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface RingWave {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  maxScale: number;
}

interface DustPuff {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

interface SlashCross {
  group: THREE.Group;
  age: number;
  life: number;
  maxScale: number;
}

interface Afterimage {
  mesh: THREE.Mesh;
  age: number;
  life: number;
}

export class VfxManager {
  private group = new THREE.Group();
  private sparks: Spark[] = [];
  private rings: RingWave[] = [];
  private dust: DustPuff[] = [];
  private slashes: SlashCross[] = [];
  private afterimages: Afterimage[] = [];
  private flashLight: THREE.PointLight;
  private flashTimer = 0;

  private sparkGeo = new THREE.BoxGeometry(0.032, 0.032, 0.24);
  private ringGeo = new THREE.RingGeometry(0.45, 0.56, 36);
  private dustGeo = new THREE.SphereGeometry(0.14, 8, 8);
  private slashGeo = new THREE.PlaneGeometry(1.5, 0.14);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.flashLight = new THREE.PointLight(0xffffff, 0, 10, 1.5);
    this.group.add(this.flashLight);
  }

  public spawnHitSparks(pos: THREE.Vector3, colorHex: number, count = 16, speed = 7.5): void {
    this.triggerFlash(pos, colorHex, 5.5, 0.11);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 1,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.position.copy(pos);

      const angle = Math.random() * Math.PI * 2;
      const elev = (Math.random() - 0.35) * Math.PI * 0.7;
      const spd = speed * (0.45 + Math.random() * 0.9);
      const vel = new THREE.Vector3(
        Math.cos(angle) * Math.cos(elev) * spd,
        Math.sin(elev) * spd + 1.8,
        Math.sin(angle) * Math.cos(elev) * spd * 0.55
      );

      mesh.lookAt(pos.clone().add(vel));
      this.group.add(mesh);
      this.sparks.push({
        mesh,
        vel,
        age: 0,
        life: 0.24 + Math.random() * 0.26
      });
    }
  }

  public spawnSlashFlash(pos: THREE.Vector3, colorHex: number, heavy = false): void {
    const g = new THREE.Group();
    g.position.copy(pos);
    g.position.z += 0.35;

    const lines = heavy ? 2 : 1;
    for (let i = 0; i < lines; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const plane = new THREE.Mesh(this.slashGeo, mat);
      plane.rotation.z = (i === 0 ? 0.55 : -0.75) + (Math.random() - 0.5) * 0.5;
      g.add(plane);
    }

    this.group.add(g);
    this.slashes.push({
      group: g,
      age: 0,
      life: heavy ? 0.22 : 0.15,
      maxScale: heavy ? 1.85 : 1.25
    });
  }

  public spawnShockwave(pos: THREE.Vector3, colorHex: number, maxScale = 2.6, life = 0.36): void {
    this.triggerFlash(pos, colorHex, 8.5, 0.18);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.95,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.ringGeo, mat);
    mesh.position.copy(pos);
    mesh.position.z += 0.3;
    mesh.scale.setScalar(0.25);
    this.group.add(mesh);
    this.rings.push({ mesh, age: 0, life, maxScale });
  }

  public spawnDust(pos: THREE.Vector3, count = 6, colorHex = 0x94a3b8): void {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.35,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(this.dustGeo, mat);
      mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.45,
        0.08 + Math.random() * 0.14,
        pos.z + (Math.random() - 0.5) * 0.35
      );
      const vel = new THREE.Vector3(
        (Math.random() - 0.5) * 1.8,
        0.5 + Math.random() * 0.8,
        (Math.random() - 0.5) * 0.9
      );
      this.group.add(mesh);
      this.dust.push({ mesh, vel, age: 0, life: 0.38 + Math.random() * 0.2 });
    }
  }

  public spawnShadowWisp(pos: THREE.Vector3, colorHex: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(this.dustGeo, mat);
    mesh.scale.setScalar(0.55 + Math.random() * 0.45);
    mesh.position.set(
      pos.x + (Math.random() - 0.5) * 0.65,
      0.15 + Math.random() * 1.45,
      pos.z + (Math.random() - 0.5) * 0.4
    );
    this.group.add(mesh);
    this.dust.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.4, 1.4 + Math.random() * 0.9, 0),
      age: 0,
      life: 0.42 + Math.random() * 0.25
    });
  }

  public spawnAfterimage(x: number, y: number, colorHex: number): void {
    const geo = new THREE.CapsuleGeometry(0.28, 1.05, 6, 12);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y + 0.95, 0);
    this.group.add(mesh);
    this.afterimages.push({ mesh, age: 0, life: 0.28 });
  }

  private triggerFlash(pos: THREE.Vector3, colorHex: number, intensity: number, duration: number): void {
    this.flashLight.position.set(pos.x, pos.y, pos.z + 1.0);
    this.flashLight.color.setHex(colorHex);
    this.flashLight.intensity = intensity;
    this.flashTimer = duration;
  }

  public clear(): void {
    for (const s of this.sparks) this.group.remove(s.mesh);
    for (const r of this.rings) this.group.remove(r.mesh);
    for (const d of this.dust) this.group.remove(d.mesh);
    for (const sl of this.slashes) this.group.remove(sl.group);
    for (const a of this.afterimages) this.group.remove(a.mesh);
    this.sparks = [];
    this.rings = [];
    this.dust = [];
    this.slashes = [];
    this.afterimages = [];
    this.flashLight.intensity = 0;
  }

  public update(dt: number): void {
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flashLight.intensity = Math.max(0, this.flashLight.intensity * (1 - dt * 14));
      if (this.flashTimer <= 0) this.flashLight.intensity = 0;
    }

    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.life) {
        this.group.remove(s.mesh);
        (s.mesh.material as THREE.Material).dispose();
        this.sparks.splice(i, 1);
        continue;
      }
      s.vel.y -= 15.5 * dt;
      s.vel.multiplyScalar(1 - dt * 2.2);
      s.mesh.position.addScaledVector(s.vel, dt);
      s.mesh.lookAt(s.mesh.position.clone().add(s.vel));
      const t = 1 - s.age / s.life;
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = t;
      s.mesh.scale.set(t, t, 0.5 + t * 1.4);
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.group.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.rings.splice(i, 1);
        continue;
      }
      const p = r.age / r.life;
      const eased = 1 - Math.pow(1 - p, 3);
      r.mesh.scale.setScalar(0.25 + eased * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.92;
    }

    for (let i = this.dust.length - 1; i >= 0; i--) {
      const d = this.dust[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.group.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.dust.splice(i, 1);
        continue;
      }
      d.mesh.position.addScaledVector(d.vel, dt);
      const p = d.age / d.life;
      d.mesh.scale.setScalar(0.65 + p * 1.35);
      (d.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.36;
    }

    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.age += dt;
      if (sl.age >= sl.life) {
        this.group.remove(sl.group);
        sl.group.traverse((obj) => {
          if (obj instanceof THREE.Mesh) (obj.material as THREE.Material).dispose();
        });
        this.slashes.splice(i, 1);
        continue;
      }
      const p = sl.age / sl.life;
      const scale = 0.55 + Math.sin(p * Math.PI * 0.65) * sl.maxScale;
      sl.group.scale.set(scale, 1 - p * 0.72, 1);
      sl.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          (obj.material as THREE.MeshBasicMaterial).opacity = 1 - p;
        }
      });
    }

    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const a = this.afterimages[i];
      a.age += dt;
      if (a.age >= a.life) {
        this.group.remove(a.mesh);
        a.mesh.geometry.dispose();
        (a.mesh.material as THREE.Material).dispose();
        this.afterimages.splice(i, 1);
        continue;
      }
      const p = a.age / a.life;
      (a.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.38;
      a.mesh.scale.setScalar(1 + p * 0.14);
    }
  }
}

