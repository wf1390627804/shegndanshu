export const GIFT_WISHES = [
  '愿你爱吃的那家店永远不排队',
  '愿你今晚睡个好觉，明早被阳光温柔叫醒',
  '愿你每次出门都刚好赶上绿灯和好天气',
  '愿你攒下的好运，都在这个冬天悄悄兑现',
  '愿你买到的每颗草莓都甜到心里',
  '愿你手机永远满电，生活永远有光',
  '愿你不必赶路，也能遇见最美的风景',
  '愿你永远被偏爱，也永远有随时出发的自由',
];

const LAUNCH_SECONDS = 0.64;
const BURST_SECONDS = 2.05;
const WISH_HOLD_SECONDS = 4.35;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

function makeSparkSprite(color) {
  if (typeof document === 'undefined') return null;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 44;
  const ctx = sprite.getContext?.('2d');
  if (!ctx) return null;
  const grad = ctx.createRadialGradient(22, 22, 0, 22, 22, 22);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.14, '#fff8e8');
  grad.addColorStop(0.32, color);
  grad.addColorStop(0.62, color + '44');
  grad.addColorStop(1, color + '00');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 44, 44);
  return sprite;
}

function createBurstSparks(mainHex, accentHex) {
  const sparks = [];
  // 外层绚丽主花环
  const outerCount = 86;
  for (let i = 0; i < outerCount; i++) {
    const angle = (i / outerCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
    const speed = 0.52 + Math.random() * 0.56;
    sparks.push({
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 4.5 + Math.random() * 4.5,
      life: 1.18 + Math.random() * 0.72,
      seed: Math.random(),
      color: i % 3 === 0 ? accentHex : mainHex,
      isAccent: i % 3 === 0,
      inner: false,
    });
  }
  // 内层细碎金粉星心
  const innerCount = 44;
  for (let i = 0; i < innerCount; i++) {
    const angle = (i / innerCount) * Math.PI * 2 + Math.random() * 0.25;
    const speed = 0.18 + Math.random() * 0.34;
    sparks.push({
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: 3.2 + Math.random() * 3.4,
      life: 0.95 + Math.random() * 0.65,
      seed: Math.random(),
      color: '#fff3cf',
      isAccent: true,
      inner: true,
    });
  }
  return sparks;
}

export class GiftFireworkShow {
  constructor(canvas, wishLayer, onSound = () => {}) {
    this.canvas = canvas;
    this.wishLayer = wishLayer;
    this.onSound = onSound;
    this.shots = [];
    this.wishCursor = 0;
    this.frame = 0;
    this.lastNow = 0;
    this.width = 0;
    this.height = 0;
    this.spriteCache = new Map();
  }

  _getSprite(hex) {
    if (!this.spriteCache.has(hex)) {
      this.spriteCache.set(hex, makeSparkSprite(hex));
    }
    return this.spriteCache.get(hex);
  }

  nextWish() {
    const text = GIFT_WISHES[this.wishCursor % GIFT_WISHES.length];
    this.wishCursor += 1;
    return text;
  }

  _pickBurstTarget(startNormX, width, height) {
    const compact = width <= 820;
    const minX = compact ? 0.28 : 0.24;
    const maxX = compact ? 0.72 : 0.76;
    let targetX = clamp(startNormX + (Math.random() - 0.5) * 0.08, minX, maxX);

    // 避开屏幕上方已有祝福文字与树顶星尖，垂直错层排布
    const candidateYs = compact ? [0.20, 0.30, 0.39] : [0.16, 0.26, 0.36];
    let targetY = candidateYs[0];
    let bestScore = -Infinity;
    for (const cy of candidateYs) {
      let minDist = 1;
      for (const s of this.shots) {
        if (!s.wishRemoved) {
          const d = Math.hypot((s.burstNormX - targetX) * 0.6, s.burstNormY - cy);
          if (d < minDist) minDist = d;
        }
      }
      if (minDist > bestScore) {
        bestScore = minDist;
        targetY = cy;
      }
    }

    // 如果连点过多仍然接近，轻微左右错开
    if (bestScore < 0.08) {
      targetX = clamp(targetX + (targetX > 0.5 ? -0.14 : 0.14), minX, maxX);
    }
    return { burstNormX: targetX, burstNormY: targetY + (Math.random() - 0.5) * 0.025 };
  }

  launch({
    screenX = 0.5,
    screenY = 0.76,
    fireworkHex = '#d59eff',
    accentHex = '#ffe0a3',
    wish = null,
  } = {}) {
    const w = this.canvas?.clientWidth || globalThis.window?.innerWidth || 1280;
    const h = this.canvas?.clientHeight || globalThis.window?.innerHeight || 800;
    const text = wish || this.nextWish();
    const startNormX = clamp(screenX, 0.08, 0.92);
    const startNormY = clamp(screenY, 0.25, 0.94);
    const { burstNormX, burstNormY } = this._pickBurstTarget(startNormX, w, h);
    const pan = clamp((burstNormX - 0.5) * 1.5, -0.75, 0.75);

    const shot = {
      age: 0,
      startNormX,
      startNormY,
      burstNormX,
      burstNormY,
      curveOffset: (burstNormX - startNormX) * 0.35 + (Math.random() - 0.5) * 0.04,
      fireworkHex,
      accentHex,
      wishText: text,
      sparks: createBurstSparks(fireworkHex, accentHex),
      launched: false,
      bursted: false,
      chimed: false,
      wishShown: false,
      wishEl: null,
      wishRemoved: false,
      pan,
    };

    this.shots.push(shot);
    if (this.canvas) this.canvas.hidden = false;
    this._emitLaunch(shot);
    this._ensureLoop();
    return shot;
  }

  _emitLaunch(shot) {
    if (shot.launched) return;
    shot.launched = true;
    this.onSound('launch', { pan: shot.pan, big: false });
  }

  _spawnWishEl(shot) {
    if (shot.wishShown || !this.wishLayer || typeof document === 'undefined') return;
    shot.wishShown = true;

    const el = document.createElement('div');
    el.className = 'gift-wish-banner';
    el.style.left = `${(shot.burstNormX * 100).toFixed(2)}%`;
    el.style.top = `${(shot.burstNormY * 100).toFixed(2)}%`;
    el.style.setProperty('--wish-glow', shot.fireworkHex);
    el.style.setProperty('--wish-accent', shot.accentHex);

    const leftStar = document.createElement('span');
    leftStar.className = 'gift-wish-star';
    leftStar.textContent = '✦';

    const label = document.createElement('span');
    label.className = 'gift-wish-text';
    label.textContent = shot.wishText;

    const rightStar = document.createElement('span');
    rightStar.className = 'gift-wish-star';
    rightStar.textContent = '✦';

    el.append(leftStar, label, rightStar);
    this.wishLayer.appendChild(el);
    shot.wishEl = el;
  }

  _removeWishEl(shot) {
    if (shot.wishRemoved) return;
    shot.wishRemoved = true;
    shot.wishEl?.remove();
    shot.wishEl = null;
  }

  _ensureLoop() {
    if (this.frame || typeof globalThis.requestAnimationFrame !== 'function') return;
    this.lastNow = 0;
    const tick = (now) => {
      const dt = this.lastNow ? Math.min(0.08, (now - this.lastNow) / 1000) : 0.016;
      this.lastNow = now;
      this.step(dt);
      if (this.shots.length > 0) {
        this.frame = globalThis.requestAnimationFrame(tick);
      } else {
        this.frame = 0;
        if (this.canvas) this.canvas.hidden = true;
      }
    };
    this.frame = globalThis.requestAnimationFrame(tick);
  }

  step(dt) {
    const ctx = this.canvas?.getContext?.('2d') || null;
    const w = this.canvas?.clientWidth || globalThis.window?.innerWidth || 1280;
    const h = this.canvas?.clientHeight || globalThis.window?.innerHeight || 800;

    if (ctx && this.canvas && (w !== this.width || h !== this.height)) {
      this.width = w;
      this.height = h;
      const dpr = Math.min(globalThis.window?.devicePixelRatio || 1, 1.5);
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    if (ctx) {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
    }

    const totalLife = LAUNCH_SECONDS + WISH_HOLD_SECONDS;
    const remaining = [];

    for (const shot of this.shots) {
      shot.age += dt;
      if (shot.age >= totalLife) {
        this._removeWishEl(shot);
        continue;
      }

      const sx = shot.startNormX * w;
      const sy = shot.startNormY * h;
      const bx = shot.burstNormX * w;
      const by = shot.burstNormY * h;

      if (shot.age < LAUNCH_SECONDS) {
        if (ctx) this._drawRocket(ctx, shot, sx, sy, bx, by, w);
      } else {
        if (!shot.bursted) {
          shot.bursted = true;
          this.onSound('burst', { pan: shot.pan, big: true });
        }
        const burstAge = shot.age - LAUNCH_SECONDS;
        if (burstAge >= 0.10 && !shot.chimed) {
          shot.chimed = true;
          this.onSound('chime');
          this._spawnWishEl(shot);
        }
        if (shot.wishEl) {
          const fadeOut = clamp((WISH_HOLD_SECONDS - burstAge) / 0.85, 0, 1);
          const popIn = easeOutCubic(clamp((burstAge - 0.10) / 0.35, 0, 1));
          const driftY = burstAge * 6.5;
          shot.wishEl.style.opacity = (popIn * fadeOut).toFixed(3);
          shot.wishEl.style.transform = `translate(-50%, calc(-50% - ${driftY.toFixed(1)}px)) scale(${(0.86 + 0.14 * popIn).toFixed(3)})`;
        }
        if (ctx && burstAge < BURST_SECONDS) {
          this._drawBurst(ctx, shot, bx, by, burstAge, w, h);
        }
      }

      remaining.push(shot);
    }

    this.shots = remaining;
  }

  _drawRocket(ctx, shot, sx, sy, bx, by, w) {
    const t = easeOutCubic(shot.age / LAUNCH_SECONDS);
    const ctrlX = (sx + bx) * 0.5 + shot.curveOffset * w;
    const ctrlY = Math.min(sy, by) - Math.abs(sy - by) * 0.12;
    const posAt = (u) => {
      const inv = 1 - u;
      return [
        inv * inv * sx + 2 * inv * u * ctrlX + u * u * bx,
        inv * inv * sy + 2 * inv * u * ctrlY + u * u * by,
      ];
    };

    const [hx, hy] = posAt(t);
    const [tx, ty] = posAt(Math.max(0, t - 0.16));

    ctx.strokeStyle = shot.accentHex;
    ctx.lineWidth = 2.1;
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx, hy);
    ctx.stroke();

    const mainSprite = this._getSprite(shot.fireworkHex);
    const accentSprite = this._getSprite(shot.accentHex);
    for (let i = 0; i < 7; i++) {
      const u = Math.max(0, t - i * 0.025);
      const [px, py] = posAt(u);
      const sprite = i % 2 === 0 ? accentSprite : mainSprite;
      if (!sprite) continue;
      const r = (10.5 - i * 1.1) * (0.75 + 0.35 * t);
      ctx.globalAlpha = (1 - i * 0.13) * 0.92;
      ctx.drawImage(sprite, px - r, py - r, r * 2, r * 2);
    }
  }

  _drawBurst(ctx, shot, bx, by, age, w, h) {
    const radius = Math.min(w * 0.24, h * 0.32, 235);
    const travel = radius * (1 - Math.exp(-age * 3.1));
    const tailTravel = radius * (1 - Math.exp(-Math.max(0, age - 0.10) * 3.1));
    const gravity = age * age * 46;

    const mainSprite = this._getSprite(shot.fireworkHex);
    const accentSprite = this._getSprite(shot.accentHex);
    const ivorySprite = this._getSprite('#fff3cf');

    // 爆心闪光 + 轻柔扩散光环
    const flash = 1 - clamp(age / 0.26, 0, 1);
    if (flash > 0 && accentSprite) {
      const r = 24 + 54 * (1 - flash);
      ctx.globalAlpha = flash * 0.92;
      ctx.drawImage(accentSprite, bx - r, by - r, r * 2, r * 2);
    }
    const ringAlpha = (1 - clamp(age / 0.55, 0, 1)) * 0.36;
    if (ringAlpha > 0.01) {
      ctx.strokeStyle = shot.accentHex;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = ringAlpha;
      ctx.beginPath();
      ctx.arc(bx, by, radius * 0.62 * easeOutCubic(age / 0.55), 0, Math.PI * 2);
      ctx.stroke();
    }

    for (const sp of shot.sparks) {
      if (age >= sp.life) continue;
      const fade = clamp((sp.life - age) / 0.62, 0, 1);
      const twinkle = 0.72 + 0.28 * Math.cos(sp.seed * 36 + age * 26);
      const alpha = fade * twinkle;

      const px = bx + sp.vx * travel;
      const py = by + sp.vy * travel + gravity;
      const tx = bx + sp.vx * tailTravel;
      const ty = by + sp.vy * tailTravel + Math.max(0, age - 0.10) ** 2 * 46;

      if (!sp.inner) {
        ctx.strokeStyle = sp.color;
        ctx.lineWidth = 1.35;
        ctx.globalAlpha = alpha * 0.52;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(px, py);
        ctx.stroke();
      }

      const sprite = sp.inner ? ivorySprite : (sp.isAccent ? accentSprite : mainSprite);
      if (sprite) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(sprite, px - sp.size, py - sp.size, sp.size * 2, sp.size * 2);
      }
    }
  }

  cancel() {
    if (this.frame && typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(this.frame);
    }
    this.frame = 0;
    for (const shot of this.shots) {
      this._removeWishEl(shot);
    }
    this.shots = [];
    if (this.canvas) {
      const ctx = this.canvas.getContext?.('2d');
      if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.canvas.hidden = true;
    }
  }
}
