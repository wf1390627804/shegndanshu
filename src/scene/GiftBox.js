import * as THREE from 'three';

const BOX_W = 2.14;
const BOX_H = 1.66;
const BOX_D = 2.14;
const LID_W = 2.30;
const LID_H = 0.40;
const LID_D = 2.30;
const BASE_Y = 0.36;

const BOX_VS = /* glsl */ `
uniform float u_time;
uniform float u_dissolve;

out vec3 v_worldPos;
out vec3 v_worldNormal;
out vec2 v_uv;
out vec3 v_localPos;

void main() {
  v_uv = uv;
  v_localPos = position;
  vec3 pos = position;
  if (u_dissolve > 0.001) {
    float lift = pow(u_dissolve, 1.4) * 0.65;
    pos.y += lift;
    pos.xz *= 1.0 + u_dissolve * 0.14;
  }
  vec4 wp = modelMatrix * vec4(pos, 1.0);
  v_worldPos = wp.xyz;
  v_worldNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const BOX_FS = /* glsl */ `
uniform float u_time;
uniform float u_open;
uniform float u_dissolve;
uniform float u_hover;
uniform vec3 u_boxColor;
uniform vec3 u_boxGlow;
uniform vec3 u_goldColor;
uniform bool u_isInner;

in vec3 v_worldPos;
in vec3 v_worldNormal;
in vec2 v_uv;
in vec3 v_localPos;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main() {
  float noise = hash21(floor(v_uv * 28.0) + floor(v_localPos.xz * 7.0));
  if (u_dissolve > 0.001) {
    float cut = u_dissolve * 1.18 - (v_localPos.y * 0.12 + 0.08);
    if (noise < cut) discard;
  }

  vec3 N = normalize(v_worldNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - v_worldPos);

  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.35);

  // 顶部与斜侧模拟星光照明，营造深紫丝绒立体层次
  vec3 keyDir = normalize(vec3(0.42, 0.85, 0.52));
  vec3 rimDir = normalize(vec3(-0.65, 0.35, -0.58));
  float diff = 0.38 + 0.62 * max(dot(N, keyDir), 0.0);
  float backRim = pow(max(dot(N, rimDir), 0.0), 2.0) * 0.45;

  // 细腻丝绒菱格暗纹
  vec2 weaveUv = v_uv * 16.0;
  float weave = 0.92 + 0.08 * sin(weaveUv.x * 3.14159 + weaveUv.y * 3.14159)
                       * sin(weaveUv.x * 3.14159 - weaveUv.y * 3.14159);

  // 悬停时的流光扫过
  float sheenPos = fract(u_time * 0.45) * 2.6 - 0.8;
  float sheen = exp(-pow((v_uv.x + v_uv.y - sheenPos) * 4.5, 2.0)) * (0.20 + 0.55 * u_hover);

  // 开盒瞬间从箱内溢出的暖金紫光
  float innerGlow = u_isInner
    ? (0.65 + 1.15 * u_open)
    : (smoothstep(0.0, 0.8, u_open) * smoothstep(-0.3, 0.85, v_localPos.y) * 0.42);

  vec3 col = u_boxColor * diff * weave;
  col += u_boxGlow * (fresnel * (0.72 + 0.48 * u_hover) + backRim);
  col += u_goldColor * (sheen + innerGlow * 0.58 + fresnel * u_hover * 0.28);

  if (u_dissolve > 0.001) {
    float edgeDist = noise - (u_dissolve * 1.18 - (v_localPos.y * 0.12 + 0.08));
    float edgeSpark = exp(-edgeDist * 28.0) * step(0.0, edgeDist);
    col += u_goldColor * edgeSpark * 2.6;
  }

  float alpha = 1.0 - smoothstep(0.72, 1.0, u_dissolve);
  fragColor = vec4(col, alpha);
}
`;

const RIBBON_BOX_FS = /* glsl */ `
uniform float u_time;
uniform float u_open;
uniform float u_dissolve;
uniform float u_hover;
uniform vec3 u_goldColor;
uniform vec3 u_boxGlow;

in vec3 v_worldPos;
in vec3 v_worldNormal;
in vec2 v_uv;
in vec3 v_localPos;

out vec4 fragColor;

float hash21(vec2 p) {
  p = fract(p * vec2(234.12, 567.89));
  p += dot(p, p + 34.56);
  return fract(p.x * p.y);
}

void main() {
  float noise = hash21(floor(v_uv * 24.0) + floor(v_localPos.xz * 8.0));
  if (u_dissolve > 0.001) {
    float cut = u_dissolve * 1.16 - 0.04;
    if (noise < cut) discard;
  }

  vec3 N = normalize(v_worldNormal);
  vec3 V = normalize(cameraPosition - v_worldPos);
  float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);
  float fresnel = pow(1.0 - ndotv, 2.0);

  vec3 keyDir = normalize(vec3(0.45, 0.88, 0.55));
  vec3 H = normalize(keyDir + V);
  float diff = 0.55 + 0.45 * max(dot(N, keyDir), 0.0);
  float spec = pow(max(dot(N, H), 0.0), 22.0) * 1.15;

  float flow = 0.5 + 0.5 * sin(v_uv.x * 12.0 + v_uv.y * 8.0 - u_time * (1.8 + u_hover * 1.6));
  float boost = 1.0 + 0.28 * u_hover + 0.35 * sin(u_open * 3.14159);

  vec3 col = u_goldColor * (diff * 0.92 + flow * 0.24) * boost
           + vec3(1.0, 0.95, 0.86) * spec * (1.0 + 0.4 * u_hover)
           + u_boxGlow * fresnel * 0.25;

  if (u_dissolve > 0.001) {
    float edgeDist = noise - (u_dissolve * 1.16 - 0.04);
    col += vec3(1.2, 1.05, 0.82) * exp(-edgeDist * 24.0) * 1.8;
  }

  float alpha = 1.0 - smoothstep(0.76, 1.0, u_dissolve);
  fragColor = vec4(col, alpha);
}
`;

const BEAM_VS = /* glsl */ `
out vec2 v_uv;
void main() {
  v_uv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const BEAM_FS = /* glsl */ `
uniform float u_time;
uniform float u_beam;
uniform vec3 u_goldColor;
uniform vec3 u_boxGlow;

in vec2 v_uv;
out vec4 fragColor;

void main() {
  if (u_beam <= 0.001) discard;
  float vFade = smoothstep(0.0, 0.16, v_uv.y) * pow(1.0 - v_uv.y, 1.45);
  float rays = 0.58 + 0.42 * sin(v_uv.x * 37.699 + u_time * 2.2)
                    * cos(v_uv.x * 18.849 - u_time * 1.3);
  float core = vFade * (0.48 + 0.52 * rays) * u_beam;
  vec3 col = mix(u_boxGlow, u_goldColor, 0.58 + 0.32 * (1.0 - v_uv.y)) * core * 1.55;
  fragColor = vec4(col, core);
}
`;

const DUST_VS = /* glsl */ `
uniform float u_time;
uniform float u_pixelScale;
uniform float u_open;
uniform float u_dissolve;
uniform float u_hover;

attribute float aPhase;
attribute float aSpeed;
attribute float aSize;
attribute float aKind;

out float v_alpha;
out float v_kind;

void main() {
  vec3 p = position;
  float angle = u_time * aSpeed + aPhase;
  float c = cos(angle);
  float s = sin(angle);
  p.xz = mat2(c, -s, s, c) * p.xz;
  p.y += sin(u_time * 1.4 + aPhase * 3.0) * 0.14;

  // 开盒与消散时微尘向上螺旋喷涌散开
  float burst = max(u_open * 0.55, u_dissolve);
  if (burst > 0.001) {
    float swirl = burst * (2.6 + aSpeed * 1.8);
    p.xz = mat2(cos(swirl), -sin(swirl), sin(swirl), cos(swirl)) * (p.xz * (1.0 + burst * 1.8));
    p.y += burst * (2.4 + fract(aPhase * 7.13) * 3.4);
  }

  vec4 clip = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  gl_Position = clip;
  float sz = aSize * u_pixelScale * (1.0 + 0.35 * u_hover) / max(clip.w, 0.1);
  gl_PointSize = clamp(sz, 1.5, 22.0);
  v_alpha = (0.55 + 0.45 * sin(u_time * 2.8 + aPhase * 6.0)) * (1.0 - smoothstep(0.65, 1.0, u_dissolve));
  v_kind = aKind;
}
`;

const DUST_FS = /* glsl */ `
uniform vec3 u_goldColor;
uniform vec3 u_boxGlow;

in float v_alpha;
in float v_kind;
out vec4 fragColor;

void main() {
  if (v_alpha <= 0.01) discard;
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float rr = dot(p, p);
  if (rr > 1.0) discard;
  float glow = exp(-rr * 8.5);
  vec3 col = mix(u_boxGlow * 1.35, u_goldColor * 1.5, v_kind);
  fragColor = vec4(col * glow * v_alpha, glow * v_alpha);
}
`;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutBack = (t) => {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

export class GiftBox {
  constructor(initialTheme) {
    this.group = new THREE.Group();
    this.group.position.set(0, BASE_Y, 0);

    this.pivotGroup = new THREE.Group();
    this.group.add(this.pivotGroup);

    this.hoverAmount = 0;
    this.isHovered = false;
    this.wiggleTimer = 0;
    this.lastWiggleTriggered = false;

    this.uniforms = {
      u_time: { value: 0 },
      u_open: { value: 0 },
      u_dissolve: { value: 0 },
      u_hover: { value: 0 },
      u_boxColor: { value: new THREE.Vector3(0.28, 0.14, 0.48) },
      u_boxGlow: { value: new THREE.Vector3(1.15, 0.65, 1.95) },
      u_goldColor: { value: new THREE.Vector3(2.15, 1.68, 0.92) },
      u_isInner: { value: false },
    };

    this.boxMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: BOX_VS,
      fragmentShader: BOX_FS,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: THREE.FrontSide,
    });

    this.innerCoreMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: { ...this.uniforms, u_isInner: { value: true } },
      vertexShader: BOX_VS,
      fragmentShader: BOX_FS,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: THREE.BackSide,
    });

    this.ribbonMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.uniforms,
      vertexShader: BOX_VS,
      fragmentShader: RIBBON_BOX_FS,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      side: THREE.DoubleSide,
    });

    this.beamUniforms = {
      u_time: this.uniforms.u_time,
      u_beam: { value: 0 },
      u_goldColor: this.uniforms.u_goldColor,
      u_boxGlow: this.uniforms.u_boxGlow,
    };

    this.beamMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.beamUniforms,
      vertexShader: BEAM_VS,
      fragmentShader: BEAM_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });

    this.dustUniforms = {
      u_time: this.uniforms.u_time,
      u_pixelScale: { value: 500 },
      u_open: this.uniforms.u_open,
      u_dissolve: this.uniforms.u_dissolve,
      u_hover: this.uniforms.u_hover,
      u_goldColor: this.uniforms.u_goldColor,
      u_boxGlow: this.uniforms.u_boxGlow,
    };

    this.dustMat = new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3,
      uniforms: this.dustUniforms,
      vertexShader: DUST_VS,
      fragmentShader: DUST_FS,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.disposables = [];
    this._buildGeometry();
    this.setThemeColors(initialTheme);
  }

  _track(geom) {
    this.disposables.push(geom);
    return geom;
  }

  _buildGeometry() {
    // 1. 盒体（外壳 + 内壁发光衬里）
    const bodyGeom = this._track(new THREE.BoxGeometry(BOX_W, BOX_H, BOX_D));
    const bodyMesh = new THREE.Mesh(bodyGeom, this.boxMat);
    bodyMesh.position.y = BOX_H * 0.5;
    bodyMesh.renderOrder = -2;
    this.pivotGroup.add(bodyMesh);

    const innerMesh = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(BOX_W * 0.96, BOX_H * 0.96, BOX_D * 0.96)),
      this.innerCoreMat
    );
    innerMesh.position.y = BOX_H * 0.5;
    innerMesh.renderOrder = -2;
    this.pivotGroup.add(innerMesh);

    // 盒身十字香槟金丝带
    const strapThickness = 0.025;
    const strapW = 0.28;
    const strapA = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(strapW, BOX_H + 0.01, BOX_D + strapThickness)),
      this.ribbonMat
    );
    strapA.position.y = BOX_H * 0.5;
    strapA.renderOrder = -1;
    this.pivotGroup.add(strapA);

    const strapB = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(BOX_W + strapThickness, BOX_H + 0.01, strapW)),
      this.ribbonMat
    );
    strapB.position.y = BOX_H * 0.5;
    strapB.renderOrder = -1;
    this.pivotGroup.add(strapB);

    // 2. 盒盖铰链组（以后上沿为轴向后掀开）
    this.lidHinge = new THREE.Group();
    this.lidHinge.position.set(0, BOX_H - 0.04, -LID_D * 0.5);
    this.pivotGroup.add(this.lidHinge);

    const lidAnchor = new THREE.Group();
    lidAnchor.position.set(0, LID_H * 0.5, LID_D * 0.5);
    this.lidHinge.add(lidAnchor);

    const lidMesh = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(LID_W, LID_H, LID_D)),
      this.boxMat
    );
    lidMesh.renderOrder = -2;
    lidAnchor.add(lidMesh);

    const lidStrapA = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(strapW + 0.02, LID_H + 0.025, LID_D + 0.03)),
      this.ribbonMat
    );
    lidStrapA.renderOrder = -1;
    lidAnchor.add(lidStrapA);

    const lidStrapB = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(LID_W + 0.03, LID_H + 0.025, strapW + 0.02)),
      this.ribbonMat
    );
    lidStrapB.renderOrder = -1;
    lidAnchor.add(lidStrapB);

    // 3. 顶部立体双层蝴蝶结 + 中心丝带结 + 垂落飘带
    const bowGroup = new THREE.Group();
    bowGroup.position.set(0, LID_H * 0.5 + 0.03, 0);
    lidAnchor.add(bowGroup);

    const knot = new THREE.Mesh(
      this._track(new THREE.SphereGeometry(0.15, 20, 14)),
      this.ribbonMat
    );
    knot.scale.set(1.05, 0.78, 1.05);
    knot.renderOrder = -1;
    bowGroup.add(knot);

    const loopGeom = this._track(new THREE.TorusGeometry(0.28, 0.068, 14, 32));
    for (let i = 0; i < 4; i++) {
      const loop = new THREE.Mesh(loopGeom, this.ribbonMat);
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      loop.rotation.y = angle;
      loop.rotation.x = Math.PI * 0.34;
      loop.position.set(Math.sin(angle) * 0.22, 0.14, Math.cos(angle) * 0.22);
      loop.scale.set(1.18, 0.74, 0.65);
      loop.renderOrder = -1;
      bowGroup.add(loop);
    }

    const tailGeom = this._track(new THREE.BoxGeometry(0.16, 0.018, 0.62));
    for (const sign of [-1, 1]) {
      const tail = new THREE.Mesh(tailGeom, this.ribbonMat);
      tail.position.set(sign * 0.26, 0.02, 0.26);
      tail.rotation.y = sign * 0.52;
      tail.rotation.x = 0.05;
      tail.renderOrder = -1;
      bowGroup.add(tail);
    }

    // 4. 盒口溢出的紫金星光光柱
    const beamGeom = this._track(new THREE.CylinderGeometry(1.55, 0.78, 4.4, 32, 1, true));
    this.beamMesh = new THREE.Mesh(beamGeom, this.beamMat);
    this.beamMesh.position.set(0, BOX_H + 1.95, 0);
    this.beamMesh.renderOrder = 1;
    this.pivotGroup.add(this.beamMesh);

    // 5. 围绕礼盒漂浮的星光微尘
    const dustCount = 340;
    const dustPos = new Float32Array(dustCount * 3);
    const dustPhase = new Float32Array(dustCount);
    const dustSpeed = new Float32Array(dustCount);
    const dustSize = new Float32Array(dustCount);
    const dustKind = new Float32Array(dustCount);

    for (let i = 0; i < dustCount; i++) {
      const r = 1.35 + ((i * 73) % 100) / 100 * 1.45;
      const a = (i / dustCount) * Math.PI * 2 * 5.3;
      dustPos[i * 3] = Math.cos(a) * r;
      dustPos[i * 3 + 1] = 0.15 + ((i * 37) % 100) / 100 * 2.55;
      dustPos[i * 3 + 2] = Math.sin(a) * r;
      dustPhase[i] = ((i * 19) % 100) / 100 * Math.PI * 2;
      dustSpeed[i] = 0.22 + ((i * 29) % 100) / 100 * 0.35;
      dustSize[i] = 0.075 + ((i * 41) % 100) / 100 * 0.125;
      dustKind[i] = i % 3 === 0 ? 1.0 : 0.0;
    }

    const dustGeom = this._track(new THREE.BufferGeometry());
    dustGeom.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustGeom.setAttribute('aPhase', new THREE.BufferAttribute(dustPhase, 1));
    dustGeom.setAttribute('aSpeed', new THREE.BufferAttribute(dustSpeed, 1));
    dustGeom.setAttribute('aSize', new THREE.BufferAttribute(dustSize, 1));
    dustGeom.setAttribute('aKind', new THREE.BufferAttribute(dustKind, 1));

    this.dustPoints = new THREE.Points(dustGeom, this.dustMat);
    this.dustPoints.frustumCulled = false;
    this.dustPoints.renderOrder = 2;
    this.pivotGroup.add(this.dustPoints);

    // 6. 用于鼠标拾取/点击的不可见包围盒
    this.hitMat = new THREE.MeshBasicMaterial({ visible: false });
    this.hitMesh = new THREE.Mesh(
      this._track(new THREE.BoxGeometry(3.4, 3.2, 3.4)),
      this.hitMat
    );
    this.hitMesh.position.y = 1.25;
    this.pivotGroup.add(this.hitMesh);
  }

  setThemeColors(theme) {
    if (!theme) return;
    const p3 = theme.palette?.[3] || [1.06, 0.6, 2.12];
    const p0 = theme.palette?.[0] || [2.24, 1.56, 3.1];
    const star = theme.starBody || [3.5, 2.46, 1.48];
    if (theme.id === 'violetNebula') {
      // 紫金主调下保持丝绒暮紫盒身 + 温润香槟金丝带
      this.uniforms.u_boxColor.value.set(0.30, 0.13, 0.56);
      this.uniforms.u_boxGlow.value.set(1.28, 0.68, 2.15);
      this.uniforms.u_goldColor.value.set(2.35, 1.82, 0.96);
    } else {
      this.uniforms.u_boxColor.value.set(p3[0] * 0.28, p3[1] * 0.28, p3[2] * 0.28);
      this.uniforms.u_boxGlow.value.set(p0[0] * 0.58, p0[1] * 0.58, p0[2] * 0.58);
      this.uniforms.u_goldColor.value.set(star[0] * 0.68, star[1] * 0.68, star[2] * 0.68);
    }
  }

  setHovered(hovered) {
    const next = Boolean(hovered);
    if (next && !this.isHovered) {
      this.wiggleTimer = 0.65;
    }
    this.isHovered = next;
  }

  raycastHit(raycaster) {
    if (!this.group.visible) return false;
    this.group.updateMatrixWorld(true);
    return raycaster.intersectObject(this.hitMesh, false).length > 0;
  }

  update(dt, elapsed, pixelScale, { stage, openProgress = 0, dissolveProgress = 0 }) {
    const visible = stage === 'GIFT_IDLE' || stage === 'GIFT_OPENING' || (stage === 'TREE_GROWING' && dissolveProgress < 0.995);
    this.group.visible = visible;
    if (!visible) return;

    this.uniforms.u_time.value = elapsed;
    this.uniforms.u_open.value = openProgress;
    this.uniforms.u_dissolve.value = dissolveProgress;
    this.dustUniforms.u_pixelScale.value = pixelScale;

    const targetHover = stage === 'GIFT_IDLE' && this.isHovered ? 1 : 0;
    this.hoverAmount += (targetHover - this.hoverAmount) * (1 - Math.exp(-dt * 9.0));
    this.uniforms.u_hover.value = this.hoverAmount;

    // 待机呼吸浮动 + 悬停调皮轻晃
    const idleFloat = stage === 'GIFT_IDLE' ? Math.sin(elapsed * 2.1) * 0.065 + this.hoverAmount * 0.12 : 0;
    let wiggleRotZ = 0;
    let wiggleRotX = 0;
    if (this.wiggleTimer > 0 && stage === 'GIFT_IDLE') {
      this.wiggleTimer = Math.max(0, this.wiggleTimer - dt);
      const decay = this.wiggleTimer / 0.65;
      wiggleRotZ = Math.sin(this.wiggleTimer * 28.0) * 0.08 * decay;
      wiggleRotX = Math.cos(this.wiggleTimer * 22.0) * 0.05 * decay;
    } else if (stage === 'GIFT_IDLE') {
      // 隔几秒自然轻微抖动提醒里面有惊喜
      const pulse = Math.sin(elapsed * 1.15);
      if (pulse > 0.96) {
        wiggleRotZ = Math.sin(elapsed * 26.0) * 0.032 * (pulse - 0.96) / 0.04;
      }
    }

    this.pivotGroup.position.y = idleFloat;
    this.pivotGroup.rotation.set(wiggleRotX, elapsed * (stage === 'GIFT_IDLE' ? 0.24 : 0.10), wiggleRotZ);

    // 盒盖向后弹性掀开
    const lidAngle = -Math.PI * 0.72 * easeOutBack(openProgress);
    this.lidHinge.rotation.x = lidAngle;

    // 盒缝与盒口光柱强度：待机时微呼吸，开盒瞬间爆发，生长中段回落
    const idleAura = stage === 'GIFT_IDLE' ? 0.09 + 0.05 * Math.sin(elapsed * 2.4) + this.hoverAmount * 0.12 : 0;
    const openBeam = smoothstep(0.08, 0.55, openProgress) * (1.0 - smoothstep(0.35, 0.95, dissolveProgress));
    this.beamUniforms.u_beam.value = Math.max(idleAura, openBeam * 1.15);

    // 消散阶段关闭深度写入避免半透明边缘遮挡底层星盘
    const writing = dissolveProgress < 0.08;
    this.boxMat.depthWrite = writing;
    this.innerCoreMat.depthWrite = writing;
    this.ribbonMat.depthWrite = writing;
  }

  dispose() {
    for (const geom of this.disposables) {
      geom.dispose();
    }
    this.disposables = [];
    this.boxMat.dispose();
    this.innerCoreMat.dispose();
    this.ribbonMat.dispose();
    this.beamMat.dispose();
    this.dustMat.dispose();
    this.hitMat?.dispose();
  }
}
