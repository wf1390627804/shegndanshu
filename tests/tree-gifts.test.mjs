import assert from 'node:assert/strict';
import test from 'node:test';
import { GiftFireworkShow, GIFT_WISHES } from '../src/ui/GiftFireworkShow.js';
import { TreeGifts, TREE_GIFT_PRESETS } from '../src/scene/TreeGifts.js';

function createFakeDom() {
  const makeNode = (tag) => ({
    tag,
    className: '',
    textContent: '',
    hidden: false,
    children: [],
    style: {
      vars: {},
      setProperty(k, v) { this.vars[k] = v; },
    },
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); },
    remove() { this.removed = true; },
    getContext() { return null; },
  });
  return {
    createElement: makeNode,
    makeNode,
  };
}

test('TreeGifts creates 5 base gift boxes, opens lid on click, and closes smoothly for replay', () => {
  const gifts = new TreeGifts();
  assert.equal(gifts.items.length, TREE_GIFT_PRESETS.length);
  assert.equal(gifts.items.length, 5);
  assert.equal(gifts.group.visible, false);

  // Appear smoothly when active
  for (let i = 0; i < 40; i++) {
    gifts.update(0.05, i * 0.05, true);
  }
  assert.equal(gifts.group.visible, true);
  assert.ok(gifts.items[0].root.scale.x > 0.95);

  // Trigger open on box 0
  const opened = gifts.triggerOpen(0);
  assert.ok(opened);
  assert.equal(opened.index, 0);
  assert.equal(opened.openedCount, 1);

  // Lid swings open then holds
  gifts.update(0.5, 2.5, true);
  assert.ok(gifts.items[0].lidHinge.rotation.x > 1.5);

  // After holding > 3.2s and closing > 0.65s, box closes cleanly again
  gifts.update(3.4, 5.9, true);
  gifts.update(0.8, 6.7, true);
  assert.equal(gifts.items[0].openState, 'closed');
  assert.equal(gifts.items[0].openProgress, 0);

  gifts.dispose();
});

test('GiftFireworkShow launches rocket from box, plays launch/burst/chime sounds, and reveals curated wishes starting with user example', (t) => {
  const fakeDom = createFakeDom();
  globalThis.document = fakeDom;
  globalThis.window = { innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1 };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.window;
  });

  const canvas = fakeDom.makeNode('canvas');
  const wishLayer = fakeDom.makeNode('div');
  const sounds = [];
  const show = new GiftFireworkShow(canvas, wishLayer, (type, detail) => sounds.push({ type, detail }));

  const first = show.launch({ screenX: 0.35, screenY: 0.78, fireworkHex: '#ff9ec9', accentHex: '#ffe0a3' });
  assert.equal(first.wishText, '愿你爱吃的那家店永远不排队');
  assert.equal(first.wishText, GIFT_WISHES[0]);
  assert.equal(sounds.length, 1);
  assert.equal(sounds[0].type, 'launch');

  // Step through launch into detonation + wish reveal
  show.step(0.65);
  assert.equal(sounds.some((s) => s.type === 'burst'), true);
  show.step(0.15);
  assert.equal(sounds.some((s) => s.type === 'chime'), true);
  assert.equal(wishLayer.children.length, 1);
  assert.equal(wishLayer.children[0].children[1].textContent, '愿你爱吃的那家店永远不排队');

  // Launching a second box concurrently gets the next wish and cleans up cleanly on cancel
  const second = show.launch({ screenX: 0.55, screenY: 0.76 });
  assert.equal(second.wishText, GIFT_WISHES[1]);
  assert.notEqual(second.wishText, first.wishText);

  show.cancel();
  assert.equal(show.shots.length, 0);
  assert.equal(canvas.hidden, true);
  assert.equal(wishLayer.children[0].removed, true);
});
