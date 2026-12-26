import * as THREE from 'three';

interface TrailSample {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  age: number;
}

export class WeaponTrail {
  private readonly maxSamples = 18;
  private samples: TrailSample[] = [];
  private geometry: THREE.BufferGeometry;
  private material: THREE.ShaderMaterial;
  public mesh: THREE.Mesh;
  private positions: Float32Array;
  private uvs: Float32Array;

  constructor(colorHex: number) {
    this.positions = new Float32Array(this.maxSamples * 2 * 3);
    this.uvs = new Float32Array(this.maxSamples * 2 * 2);

    const indices: number[] = [];
    for (let i = 0; i < this.maxSamples - 1; i++) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }

    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.geometry.setAttribute('uv', new THREE.BufferAttribute(this.uvs, 2));
    this.geometry.setIndex(indices);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(colorHex) },
        uCoreColor: { value: new THREE.Color(0xffffff) },
        uOpacity: { value: 0.95 }
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform vec3 uCoreColor;
        uniform float uOpacity;
        varying vec2 vUv;
        void main() {
          // vUv.x = 0 at leading blade edge, 1 at trailing tail
          // vUv.y = 0 at base, 1 at blade tip
          float tailFade = pow(1.0 - vUv.x, 1.65);
          float tipBright = smoothstep(0.05, 0.92, vUv.y);
          float core = smoothstep(0.68, 1.0, vUv.y) * pow(1.0 - vUv.x, 2.2);
          vec3 col = mix(uColor, uCoreColor, core * 0.85);
          float alpha = tailFade * (0.28 + 0.72 * tipBright) * uOpacity;
          gl_FragColor = vec4(col * 1.45, alpha);
        }
      `
    });

    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }

  public setColor(hex: number): void {
    (this.material.uniforms.uColor.value as THREE.Color).setHex(hex);
  }

  public clear(): void {
    this.samples = [];
    this.geometry.setDrawRange(0, 0);
  }

  public update(dt: number, emitting: boolean, basePos: THREE.Vector3, tipPos: THREE.Vector3): void {
    const maxAge = 0.19;
    for (let i = this.samples.length - 1; i >= 0; i--) {
      this.samples[i].age += dt;
      if (this.samples[i].age > maxAge) {
        this.samples.splice(i, 1);
      }
    }

    if (emitting) {
      this.samples.unshift({
        base: basePos.clone(),
        tip: tipPos.clone(),
        age: 0
      });
      if (this.samples.length > this.maxSamples) {
        this.samples.length = this.maxSamples;
      }
    }

    const count = this.samples.length;
    if (count < 2) {
      this.geometry.setDrawRange(0, 0);
      return;
    }

    for (let i = 0; i < count; i++) {
      const s = this.samples[i];
      const u = i / (count - 1);
      const pIdx = i * 6;
      this.positions[pIdx] = s.base.x;
      this.positions[pIdx + 1] = s.base.y;
      this.positions[pIdx + 2] = s.base.z;
      this.positions[pIdx + 3] = s.tip.x;
      this.positions[pIdx + 4] = s.tip.y;
      this.positions[pIdx + 5] = s.tip.z;

      const uIdx = i * 4;
      this.uvs[uIdx] = u;
      this.uvs[uIdx + 1] = 0;
      this.uvs[uIdx + 2] = u;
      this.uvs[uIdx + 3] = 1;
    }

    (this.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    (this.geometry.getAttribute('uv') as THREE.BufferAttribute).needsUpdate = true;
    this.geometry.setDrawRange(0, (count - 1) * 6);
  }
}

