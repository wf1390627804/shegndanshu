import * as THREE from 'three';

const MINI_BOX_VS = /* glsl */ `
out vec3 v_worldPos;
out vec3 v_worldNormal;
out vec2 v_uv;
out vec3 v_localPos;

void main() {
  v_uv = uv;
  v_localPos = position;
  vec4 wp = modelMatrix * vec4(position, 1.0);
  v_worldPos = wp.xyz;
  v_worldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const MINI_BOX_FS = /* glsl */ `
uniform float u_time;
uniform float u_hover;
uniform float u_open;
uniform vec3 u_boxColor;
uniform vec3 u_glowColor;
uniform vec3 u_ribbonColor;

in vec3 v_worldPos;
in vec3 v_worldNormal;
in vec2 v_uv;
in vec3 v_localPos;

out vec4 fragColor;

void main() {
  vec3 N = normalize(v_worldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - v_worldPos);

  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.2);

  vec3 keyDir = normalize(vec3(0.36, 0.88, -0.45));
  vec3 fillDir = normalize(vec3(-0.55, 0.42, 0.60));
  float diff = 0.42 + 0.58 * max(dot(N, keyDir), 0.0) + 0.18 * max(dot(N, fillDir), 0.0);

  vec2 weaveUv = v_uv * 12.0;
  float weave = 0.93 + 0.07 * sin(weaveUv.x * 3.14159 + weaveUv.y * 3.14159)
                       * sin(weaveUv.x * 3.14159 - weaveUv.y * 3.14159);

  float sheenPos = fract(u_time * 0.42) * 2.4 - 0.7;
  float sheen = exp(-pow((v_uv.x + v_uv.y - sheenPos) * 4.2, 2.0)) * (0.14 + 0.52 * u_hover);
  float topGlow = smoothstep(-0.1, 0.55, v_localPos.y) * u_open * 0.52;

  vec3 col = u_boxColor * diff * weave
           + u_glowColor * fresnel * (0.62 + 0.65 * u_hover)
           + u_ribbonColor * (sheen + topGlow + fresnel * u_hover * 0.35);

  fragColor = vec4(col, 1.0);
}
`;

const MINI_RIBBON_FS = /* glsl */ `
uniform float u_time;
uniform float u_hover;
uniform float u_open;
uniform vec3 u_ribbonColor;
uniform vec3 u_glowColor;

in vec3 v_worldPos;
in vec3 v_worldNormal;
in vec2 v_uv;

out vec4 fragColor;

void main() {
  vec3 N = normalize(v_worldNormal);
  vec3 V = normalize(cameraPosition - v_worldPos);
  vec3 keyDir = normalize(vec3(0.4, 0.88, -0.45));
  vec3 H = normalize(keyDir + V);

  float diff = 0.58 + 0.42 * max(dot(N, keyDir), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 20.0) * 1.1;
  float shimmer = 0.5 + 0.5 * sin(v_uv.x * 10.0 + v_uv.y * 8.0 - u_time * (2.0 + u_hover * 1.5));
  float boost = 1.0 + 0.32 * u_hover + 0.38 * u_open;

  vec3 col = u_ribbonColor * (diff * 0.92 + shimmer * 0.22) * boost
           + vec3(1.0, 0.96, 0.88) * spec * (1.0 + 0.45 * u_hover)
           + u_glowColor * 0.14;

  fragColor = vec4(col, 1.0);
}
`;

const MINI_CORE_FS = /* glsl */ `
uniform float u_open;
uniform vec3 u_ribbonColor;
uniform vec3 u_glowColor;

in vec2 v_uv;
out vec4 fragColor;

void main() {
  if (u_open <= 0.02) discard;
  vec2 c = v_uv * 2.0 - 1.0;
  float glow = exp(-dot(c, c) * 2.8) * u_open;
  vec3 col = mix(u_glowColor, u_ribbonColor, 0.65) * glow * 2.4;
  fragColor = vec4(col, glow);
}
`;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutBack = (t) => {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

// 默认相机位于 -Z 侧（yaw = -PI/2），5 个礼盒按约 32° 均匀弧度错落环绕树脚，互不重叠。
export const TREE_GIFT_PRESETS = [
  {
    id: 'gift-rose',
    pos: [-3.25, 0.06, -1.55],
    rotY: -0.42,
    size: [1.08, 0.72, 0.92],
    boxColor: [0.56, 0.20, 0.36],
    glowColor: [1.42, 0.74, 1.08],
    ribbonColor: [2.25, 1.78, 0.98],
    fireworkHex: '#ff9ec9',
    accentHex: '#ffe0a3',
  },
  {
    id: 'gift-amethyst',
    pos: [-1.85, 0.06, -3.05],
    rotY: -0.22,
    size: [0.96, 0.94, 0.96],
    boxColor: [0.34, 0.15, 0.62],
    glowColor: [1.35, 0.76, 2.25],
    ribbonColor: [2.32, 1.82, 0.96],
    fireworkHex: '#d59eff',
    accentHex: '#ffe3a8',
  },
  {
    id: 'gift-ivory',
    pos: [0.05, 0.06, -3.65],
    rotY: 0.14,
    size: [0.84, 1.08, 0.84],
    boxColor: [0.76, 0.68, 0.56],
    glowColor: [1.55, 1.32, 0.95],
    ribbonColor: [1.95, 0.62, 0.92],
    fireworkHex: '#ffd78a',
    accentHex: '#fff4d4',
  },
  {
    id: 'gift-berry',
    pos: [1.95, 0.06, -3.00],
    rotY: 0.32,
    size: [0.98, 0.82, 0.92],
    boxColor: [0.50, 0.12, 0.28],
    glowColor: [1.52, 0.58, 0.92],
    ribbonColor: [2.30, 1.82, 1.02],
    fireworkHex: '#ff99b8',
    accentHex: '#ffd891',
  },
  {
    id: 'gift-indigo',
    pos: [3.35, 0.06, -1.45],
    rotY: 0.52,
    size: [1.02, 0.68, 0.88],
    boxColor: [0.18, 0.22, 0.54],
    glowColor: [0.86, 1.12, 2.15],
    ribbonColor: [2.12, 1.78, 1.15],
    fireworkHex: '#a8d4ff',
    accentHex: '#f6d6ff',
  },
];

export class TreeGifts {
  constructor() {
    this.group = new THREE.Group();
    this.group.visible = false;
    this.items = [];
    this.hitMeshes = [];
    this.disposables = [];
    this.hoveredIndex = -1;
    this.appearProgress = 0;
    this._mouthWorld = new THREE.Vector3();

    this._buildAll();
  }

  _track(res) {
    this.disposables.push(res);
    return res;
  }

  _buildAll() {
    TREE_GIFT_PRESETS.forEach((preset, index) => {
      const [w, h, d] = preset.size;
      const lidW = w + 0.10;
      const lidH = Math.min(0.24, h * 0.28);
      const lidD = d + 0.10;
      const strapW = Math.min(w, d) * 0.18;

      const uniforms = {
        u_time: { value: 0 },
        u_hover: { value: 0 },
        u_open: { value: 0 },
        u_boxColor: { value: new THREE.Vector3(...preset.boxColor) },
        u_glowColor: { value: new THREE.Vector3(...preset.glowColor) },
        u_ribbonColor: { value: new THREE.Vector3(...preset.ribbonColor) },
      };

      const boxMat = this._track(new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: MINI_BOX_VS,
        fragmentShader: MINI_BOX_FS,
        depthTest: true,
        depthWrite: true,
      }));

      const ribbonMat = this._track(new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: MINI_BOX_VS,
        fragmentShader: MINI_RIBBON_FS,
        depthTest: true,
        depthWrite: true,
        side: THREE.DoubleSide,
      }));

      const coreMat = this._track(new THREE.ShaderMaterial({
        glslVersion: THREE.GLSL3,
        uniforms,
        vertexShader: MINI_BOX_VS,
        fragmentShader: MINI_CORE_FS,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }));

      const root = new THREE.Group();
      root.position.set(...preset.pos);
      root.rotation.y = preset.rotY;
      root.scale.setScalar(0.001);
      this.group.add(root);

      const pivot = new THREE.Group();
      root.add(pivot);

      // 盒身
      const body = new THREE.Mesh(this._track(new THREE.BoxGeometry(w, h, d)), boxMat);
      body.position.y = h * 0.5;
      body.renderOrder = -1;
      pivot.add(body);

      // 盒身十字丝带
      const strapA = new THREE.Mesh(this._track(new THREE.BoxGeometry(strapW, h + 0.01, d + 0.02)), ribbonMat);
      strapA.position.y = h * 0.5;
      strapA.renderOrder = 0;
      pivot.add(strapA);

      const strapB = new THREE.Mesh(this._track(new THREE.BoxGeometry(w + 0.02, h + 0.01, strapW)), ribbonMat);
      strapB.position.y = h * 0.5;
      strapB.renderOrder = 0;
      pivot.add(strapB);

      // 盒口内发光面片（开盖时闪耀）
      const corePlane = new THREE.Mesh(this._track(new THREE.PlaneGeometry(w * 0.92, d * 0.92)), coreMat);
      corePlane.rotation.x = -Math.PI * 0.5;
      corePlane.position.y = h + 0.01;
      corePlane.renderOrder = 1;
      pivot.add(corePlane);

      // 后铰链盒盖（朝树心方向向后掀开）
      const lidHinge = new THREE.Group();
      lidHinge.position.set(0, h - 0.02, lidD * 0.5);
      pivot.add(lidHinge);

      const lidAnchor = new THREE.Group();
      lidAnchor.position.set(0, lidH * 0.5, -lidD * 0.5);
      lidHinge.add(lidAnchor);

      const lidMesh = new THREE.Mesh(this._track(new THREE.BoxGeometry(lidW, lidH, lidD)), boxMat);
      lidMesh.renderOrder = -1;
      lidAnchor.add(lidMesh);

      const lidStrapA = new THREE.Mesh(this._track(new THREE.BoxGeometry(strapW + 0.01, lidH + 0.02, lidD + 0.02)), ribbonMat);
      lidStrapA.renderOrder = 0;
      lidAnchor.add(lidStrapA);

      const lidStrapB = new THREE.Mesh(this._track(new THREE.BoxGeometry(lidW + 0.02, lidH + 0.02, strapW + 0.01)), ribbonMat);
      lidStrapB.renderOrder = 0;
      lidAnchor.add(lidStrapB);

      // 迷你立体蝴蝶结
      const bow = new THREE.Group();
      bow.position.set(0, lidH * 0.5 + 0.02, 0);
      lidAnchor.add(bow);

      const knot = new THREE.Mesh(this._track(new THREE.SphereGeometry(0.085, 14, 10)), ribbonMat);
      knot.scale.set(1.05, 0.75, 1.05);
      bow.add(knot);

      const loopGeom = this._track(new THREE.TorusGeometry(0.15, 0.04, 10, 22));
      for (let i = 0; i < 4; i++) {
        const loop = new THREE.Mesh(loopGeom, ribbonMat);
        const a = (i * Math.PI) / 2 + Math.PI / 4;
        loop.rotation.y = a;
        loop.rotation.x = Math.PI * 0.34;
        loop.position.set(Math.sin(a) * 0.12, 0.08, Math.cos(a) * 0.12);
        loop.scale.set(1.15, 0.72, 0.65);
        bow.add(loop);
      }

      // 较宽松的拾取包围盒，便于点击
      const hitMat = this._track(new THREE.MeshBasicMaterial({ visible: false }));
      const hitMesh = new THREE.Mesh(
        this._track(new THREE.BoxGeometry(w + 0.45, h + lidH + 0.45, d + 0.45)),
        hitMat
      );
      hitMesh.position.y = (h + lidH) * 0.5;
      hitMesh.userData.giftIndex = index;
      pivot.add(hitMesh);
      this.hitMeshes.push(hitMesh);

      this.items.push({
        index,
        preset,
        root,
        pivot,
        lidHinge,
        hitMesh,
        uniforms,
        mouthHeight: h + lidH * 0.4,
        hoverAmount: 0,
        wiggleTimer: 0,
        openState: 'closed', // 'closed' | 'opening' | 'holding' | 'closing'
        openTimer: 0,
        openProgress: 0,
        openedCount: 0,
      });
    });
  }

  setHoveredIndex(index) {
    const next = typeof index === 'number' && index >= 0 && index < this.items.length ? index : -1;
    if (next !== this.hoveredIndex && next >= 0) {
      this.items[next].wiggleTimer = 0.55;
    }
    this.hoveredIndex = next;
  }

  raycastIndex(raycaster) {
    if (!this.group.visible || this.appearProgress < 0.35) return -1;
    this.group.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(this.hitMeshes, false);
    if (!hits.length) return -1;
    const idx = hits[0].object?.userData?.giftIndex;
    return typeof idx === 'number' ? idx : -1;
  }

  triggerOpen(index) {
    const item = this.items[index];
    if (!item || !this.group.visible) return null;
    item.openState = 'opening';
    item.openTimer = 0;
    item.openedCount += 1;
    item.wiggleTimer = 0;

    this.group.updateMatrixWorld(true);
    this._mouthWorld.set(0, item.mouthHeight, 0);
    item.pivot.localToWorld(this._mouthWorld);

    return {
      index,
      id: item.preset.id,
      worldPos: this._mouthWorld.clone(),
      fireworkHex: item.preset.fireworkHex,
      accentHex: item.preset.accentHex,
      openedCount: item.openedCount,
    };
  }

  reset() {
    this.appearProgress = 0;
    this.hoveredIndex = -1;
    for (const item of this.items) {
      item.hoverAmount = 0;
      item.wiggleTimer = 0;
      item.openState = 'closed';
      item.openTimer = 0;
      item.openProgress = 0;
      item.lidHinge.rotation.x = 0;
      item.root.scale.setScalar(0.001);
      item.uniforms.u_hover.value = 0;
      item.uniforms.u_open.value = 0;
    }
    this.group.visible = false;
  }

  update(dt, elapsed, active) {
    if (active) {
      this.appearProgress = Math.min(1, this.appearProgress + dt * 1.45);
    } else {
      this.appearProgress = Math.max(0, this.appearProgress - dt * 3.8);
      if (this.hoveredIndex !== -1) this.hoveredIndex = -1;
    }

    this.group.visible = this.appearProgress > 0.005;
    if (!this.group.visible) return;

    for (const item of this.items) {
      const delay = item.index * 0.09;
      const localAppear = clamp((this.appearProgress - delay) / Math.max(0.1, 1 - delay * 0.7), 0, 1);
      const scale = Math.max(0.001, easeOutBack(localAppear));
      item.root.scale.setScalar(scale);

      item.uniforms.u_time.value = elapsed + item.index * 1.3;

      const targetHover = active && this.hoveredIndex === item.index ? 1 : 0;
      item.hoverAmount += (targetHover - item.hoverAmount) * (1 - Math.exp(-dt * 10));
      item.uniforms.u_hover.value = item.hoverAmount;

      // 盖子开合周期：弹开(0.45s) -> 保持敞开(3.2s) -> 柔和合拢待再次拆开(0.65s)
      if (item.openState === 'opening') {
        item.openTimer += dt;
        item.openProgress = clamp(item.openTimer / 0.45, 0, 1);
        if (item.openProgress >= 1) {
          item.openState = 'holding';
          item.openTimer = 0;
        }
      } else if (item.openState === 'holding') {
        item.openTimer += dt;
        item.openProgress = 1;
        if (item.openTimer >= 3.2) {
          item.openState = 'closing';
          item.openTimer = 0;
        }
      } else if (item.openState === 'closing') {
        item.openTimer += dt;
        item.openProgress = 1 - clamp(item.openTimer / 0.65, 0, 1);
        if (item.openProgress <= 0) {
          item.openState = 'closed';
          item.openProgress = 0;
        }
      }

      item.uniforms.u_open.value = item.openProgress;
      // 正向绕 +X 旋转使后铰链盖朝树身方向向后弹开
      const lidAngle = Math.PI * 0.68 * easeOutBack(item.openProgress);
      item.lidHinge.rotation.x = lidAngle;

      // 悬停轻晃与微抬
      let rotZ = 0;
      if (item.wiggleTimer > 0 && item.openState === 'closed') {
        item.wiggleTimer = Math.max(0, item.wiggleTimer - dt);
        const decay = item.wiggleTimer / 0.55;
        rotZ = Math.sin(item.wiggleTimer * 30.0) * 0.11 * decay;
      }
      const bob = Math.sin(elapsed * 2.2 + item.index * 1.4) * 0.025 + item.hoverAmount * 0.11;
      item.pivot.position.y = bob;
      item.pivot.rotation.z = rotZ;
    }
  }

  dispose() {
    for (const res of this.disposables) {
      res.dispose?.();
    }
    this.disposables = [];
  }
}
