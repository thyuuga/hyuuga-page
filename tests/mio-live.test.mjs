import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { framePortrait, gazeAt } from '../mio/about/live.mjs';
import { P2LPlayer } from '../mio/about/psd2live/p2l.js';

const rect = { left: 100, top: 50, width: 500, height: 500 };

test('both views keep the top of the rig fixed and measure gaze from the eyes', () => {
  const player = { canvas: { clientHeight: rect.height }, view: {} };
  framePortrait(player, false);
  assert.deepEqual(player.view, { zoom: 1.8, y: 200 });
  const center = gazeAt(rect, player.view.zoom, 372.5, 167);
  assert(center.every(n => Math.abs(n) < 1e-6));
  framePortrait(player, true);
  assert.deepEqual(player.view, { zoom: 1, y: 0 });
  assert.deepEqual(gazeAt(rect, 1, -500, 950), [-.72, -.52]);
  assert.deepEqual(gazeAt(rect, 1, 1500, -500), [.72, .52]);
});

test('the shipped Mio rig blinks, breathes and smoothly turns toward the pointer', async () => {
  // Only GPU setup is skipped. Run the shipped WebAssembly simulation and model together.
  class HeadlessPlayer extends P2LPlayer { setupGl() {} }
  const asset = name => readFileSync(new URL('../mio/about/psd2live/' + name, import.meta.url));
  const { instance } = await WebAssembly.instantiate(asset('p2l_runtime.wasm'), {});
  const player = new HeadlessPlayer(null, instance.exports, asset('Mio-Quiet-PSD2Live.p2lrt'));
  const value = id => player.parameterValues()[player.parameters.indexOf(id)];
  const breath = [];
  let blink = false;
  for (let i = 0; i < 600; i++) {
    player.update(1 / 60);
    breath.push(value('ParamBreath'));
    if (value('ParamEyeLOpen') < .1 && value('ParamEyeROpen') < .1) blink = true;
  }
  assert(blink);
  assert(Math.max(...breath) - Math.min(...breath) > .5);
  for (const direction of [1, -1]) {
    player.lookAt(...gazeAt(rect, 1.8, 350 + 300 * direction, 167));
    player.update(1 / 60);
    assert(value('ParamEyeBallX') * direction < .2);
    for (let i = 0; i < 50; i++) player.update(1 / 60);
    assert(value('ParamEyeBallX') * direction > .5);
    assert(value('ParamAngleX') * direction > 10);
  }
  player.lookAt(0, 0);
  for (let i = 0; i < 60; i++) player.update(1 / 60);
  assert(Math.abs(value('ParamEyeBallX')) < .01);
});
