import assert from 'node:assert/strict';
import test from 'node:test';
import { BlessingFinale } from '../src/ui/BlessingFinale.js';
import { Controls } from '../src/ui/Controls.js';
import { sanitizeManifest } from '../supabase/functions/tree-share/validation.mjs';

test('keeps optional firework text in shared blessings and bounds both fields', () => {
  const shareId = '12345678-1234-4123-8123-123456789abc';
  const blessing = { to: '给你', lines: ['圣诞快乐'] };
  const manifest = { photos: [], files: [], blessing };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, blessing);

  manifest.blessing = {
    ...blessing,
    sender: '  小雪  ',
    fireworkText: '  愿你 天天开心' + '！'.repeat(24),
  };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, {
    ...blessing,
    sender: '小雪',
    fireworkText: ('愿你 天天开心' + '！'.repeat(24)).slice(0, 24),
  });

  manifest.blessing = { ...blessing, sender: '雪'.repeat(20), fireworkText: ' ' };
  assert.deepEqual(sanitizeManifest(manifest, shareId).blessing, {
    ...blessing,
    sender: '雪'.repeat(16),
  });
});

test('the show without photos mixes single and consecutive bursts half a second apart', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const noop = () => {};
  let frame;
  globalThis.requestAnimationFrame = (render) => { frame = render; return 1; };
  globalThis.cancelAnimationFrame = () => { frame = null; };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.requestAnimationFrame;
    delete globalThis.cancelAnimationFrame;
  });

  for (const [width, height, count, minRadius] of [[390, 844, 8, 90], [1280, 720, 10, 155]]) {
    let now = 0;
    let radius = 0;
    const flashes = new Map();
    const ctx = {
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: () => ({ width: 30 }),
      getImageData: () => ({ data: [] }),
      setTransform: noop, clearRect: noop, fillRect: noop, fillText: noop, strokeText: noop,
      beginPath: noop, moveTo: noop, lineTo: noop, stroke: noop,
      drawImage(_sprite, left, top, diameter) {
        const x = Math.round(left + diameter / 2);
        const y = Math.round(top + diameter / 2);
        if (diameter >= 40 && !flashes.has(`${x},${y}`)) flashes.set(`${x},${y}`, { x, y, now });
        if (now === 1080 && this.strokeStyle === '#ffc877') {
          const first = flashes.values().next().value;
          radius = Math.max(radius, Math.hypot(x - first.x, y - first.y));
        }
      },
    };
    const canvas = { getContext: () => ctx, setAttribute: noop };
    globalThis.window = { innerWidth: width, innerHeight: height, matchMedia: () => ({ matches: false }) };
    globalThis.document = { createElement: () => canvas };
    const finale = new BlessingFinale(canvas, () => ({ accent: '#ffd082', textColor: '#fff7e2' }));
    const complete = t.mock.fn();
    Controls.prototype.playFireworksWithoutPhotos.call({ finale, blessing: {} }, complete);

    for (; frame && now <= 15000; now += 40) frame(now);

    const sideBursts = [...flashes.values()].filter((flash) => flash.x !== width / 2);
    assert.equal(sideBursts.length, count);
    assert.ok(radius > minRadius, `Burst radius ${radius} should exceed ${minRadius}`);
    for (let index = 1; index < sideBursts.length; index++) {
      const gap = sideBursts[index].now - sideBursts[index - 1].now;
      assert.ok(gap >= 460 && gap <= 540, `Unexpected gap of ${gap} ms`);
    }
    const sides = sideBursts.map(({ x }) => x < width / 2 ? 'L' : 'R').join('');
    for (const pattern of ['LL', 'RR', 'LRL', 'RLR']) {
      assert.ok(sides.includes(pattern), `Missing ${pattern} in ${sides}`);
    }
    assert.equal(complete.mock.callCount(), 1);
  }
});

function mockElement() {
  const classes = new Set(['hidden']);
  let html = '';
  return {
    children: [],
    textContent: '',
    get innerHTML() { return html; },
    set innerHTML(v) {
      html = String(v);
      if (html === '') this.children = [];
    },
    attributes: {},
    classList: {
      add: tMockFn((...names) => names.forEach((n) => classes.add(n))),
      remove: tMockFn((...names) => names.forEach((n) => classes.delete(n))),
      toggle: tMockFn((name, force) => {
        if (force === undefined) {
          if (classes.has(name)) classes.delete(name);
          else classes.add(name);
          return classes.has(name);
        }
        if (force) classes.add(name);
        else classes.delete(name);
        return Boolean(force);
      }),
      contains: (name) => classes.has(name),
    },
    setAttribute(k, v) { this.attributes[k] = v; },
    appendChild(child) { this.children.push(child); },
    remove() {},
  };
}

let tMockFn;

function mockOpening(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  tMockFn = (...args) => t.mock.fn(...args);
  globalThis.document = { createElement: () => mockElement() };
  globalThis.localStorage = { getItem: () => null };
  globalThis.requestAnimationFrame = (cb) => { if (typeof cb === 'function') cb(); return 1; };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.localStorage;
    delete globalThis.requestAnimationFrame;
  });

  const controls = Object.assign(Object.create(Controls.prototype), {
    blessing: { to: '雪', lines: ['祝福', ''], sender: '星河' },
    blessingModal: mockElement(),
    introPoetry: mockElement(),
    greetingCard: mockElement(),
    cardCoverTo: mockElement(),
    poetryToEl: mockElement(),
    poetryLinesEl: mockElement(),
    poetrySenderEl: mockElement(),
    btnCardToggle: mockElement(),
    btnCardToggleLabel: mockElement(),
    btnToolbarCard: mockElement(),
    giftPrompt: mockElement(),
    cardState: 'hidden',
    cardOpenedOnce: false,
    typingFinished: true,
    poetryRunId: 0,
    poetryTimers: [],
    sound: { playSfx: t.mock.fn() },
    experience: {
      mode: 'TREE',
      introCompleted: true,
      introStage: 'COMPLETE',
      photoFireworks: { playing: false },
      cancelCountdown() {},
      setMode(mode) { this.mode = mode; },
      photoWall: { items: [] },
      startCountdown: t.mock.fn(),
      startPhotoFireworks: t.mock.fn(),
    },
    finale: { cancel() {}, play: t.mock.fn() },
    syncModeUI() {},
    startFireworks: t.mock.fn(),
    _preloadBlessingFonts: async () => true,
    _waitForBlessingFonts: async () => true,
  });
  return controls;
}

test('shows a closed greeting card first and does not expose blessing lines or auto-fade until clicked', async (t) => {
  const controls = mockOpening(t);
  controls.showClosedCard();

  assert.equal(controls.cardState, 'closed');
  assert.equal(controls.introPoetry.classList.contains('hidden'), false);
  assert.equal(controls.greetingCard.classList.contains('is-open'), false);
  assert.equal(controls.cardCoverTo.textContent, '雪');
  assert.equal(controls.poetryLinesEl.children.length, 0);

  t.mock.timers.tick(10000);
  assert.equal(controls.cardState, 'closed');
  assert.equal(controls.finale.play.mock.callCount(), 0);
});

test('opening the greeting card plays flip sound, types blessing and sender, and stays open until closed', async (t) => {
  const controls = mockOpening(t);
  controls.showClosedCard();
  await controls.openGreetingCard();

  assert.equal(controls.cardState, 'open');
  assert.equal(controls.cardOpenedOnce, true);
  assert.equal(controls.greetingCard.classList.contains('is-open'), true);
  assert.equal(controls.sound.playSfx.mock.calls[0].arguments[0], 'flip');

  const line = controls.poetryLinesEl.children[0];
  t.mock.timers.tick(470);
  assert.equal(line.textContent, '祝');
  t.mock.timers.tick(35);
  assert.equal(line.textContent, '祝福');
  t.mock.timers.tick(80);
  assert.equal(controls.poetrySenderEl.textContent, 'From: 星河');
  assert.equal(controls.typingFinished, true);

  // Stays open instead of auto-fading
  t.mock.timers.tick(6000);
  assert.equal(controls.cardState, 'open');
  assert.equal(controls.finale.play.mock.callCount(), 0);

  // Closing docks the card right back beside the tree instead of hiding it completely
  controls.closeGreetingCard();
  assert.equal(controls.cardState, 'closed');
  assert.equal(controls.greetingCard.classList.contains('is-open'), false);
  assert.equal(controls.introPoetry.classList.contains('is-docked'), true);
  assert.equal(controls.introPoetry.classList.contains('is-open-stage'), false);
  assert.equal(controls.introPoetry.classList.contains('hidden'), false);
});

test('clicking inside the open card during typing finishes typing immediately', async (t) => {
  const controls = mockOpening(t);
  await controls.openGreetingCard();

  assert.equal(controls.typingFinished, false);
  controls._finishCardTypingImmediately();
  assert.equal(controls.typingFinished, true);
  assert.equal(controls.poetryToEl.textContent, '雪');
  assert.equal(controls.poetryLinesEl.children[0].textContent, '祝福');
  assert.equal(controls.poetrySenderEl.textContent, 'From: 星河');
});

test('triggerCardFireworks hides the card and plays blessing finale or photo fireworks on demand', async (t) => {
  const controls = mockOpening(t);
  await controls.openGreetingCard();
  controls.triggerCardFireworks();

  assert.equal(controls.cardState, 'hidden');
  assert.equal(controls.startFireworks.mock.callCount(), 1);

  controls.experience.photoWall.items.push({ dataUrl: 'uploaded-photo' });
  await controls.openGreetingCard();
  controls.triggerCardFireworks();
  assert.equal(controls.finale.play.mock.callCount(), 1);
  const completeOpening = controls.finale.play.mock.calls[0].arguments[1];
  completeOpening();
  assert.equal(controls.experience.startPhotoFireworks.mock.callCount(), 1);
});
