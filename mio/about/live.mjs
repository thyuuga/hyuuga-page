// A square close-up of the upper 1/1.8 of the rig, or the whole figure.
// Keep the top aligned with the still image in both views.
export function framePortrait(player, full) {
  const zoom = full ? 1 : 1.8;
  player.view.zoom = zoom;
  player.view.y = player.canvas.clientHeight * (zoom - 1) / 2;
}

// The eyes sit slightly right of center, 13% down the original canvas.
// Limit diagonal head tilt when the pointer moves far outside the portrait.
export function gazeAt(rect, zoom, x, y) {
  const clamp = value => Math.max(-1, Math.min(1, value));
  return [
    .72 * clamp(((x - rect.left) / rect.width - .5 - .025 * zoom) * 2),
    .52 * clamp((.13 * zoom - (y - rect.top) / rect.height) * 2),
  ];
}

function initLive(section) {
  const stage = section.querySelector('.live-stage');
  const canvas = stage.querySelector('canvas');
  const framing = section.querySelector('.live-framing');
  const toggle = section.querySelector('.live-toggle');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = motion.matches;
  let visible = false;
  let full = false;
  let player;
  let state = 'idle';
  let returnTimer;

  function showLabel(container, name) {
    for (const label of container.querySelectorAll('[data-i18n]')) {
      label.hidden = label.dataset.i18n !== 'mio.live.' + name;
    }
  }

  function controls() {
    const action = state === 'error' ? 'retry' : paused ? 'play' : 'pause';
    toggle.hidden = state !== 'ready' && state !== 'error' && !paused;
    toggle.dataset.action = action;
    showLabel(toggle, action);
    showLabel(section.querySelector('.live-status'), state);
  }

  function resetGaze() {
    clearTimeout(returnTimer);
    player?.lookAt(0, 0);
  }

  function sync() {
    controls();
    if (!player) return;
    if (visible && !paused && !document.hidden) {
      if (!player.animation) player.start();
    } else {
      player.stop();
      resetGaze();
    }
  }

  function fail(error) {
    console.warn('Mio Live2D:', error);
    player?.dispose();
    player = null;
    stage.classList.remove('is-ready');
    state = 'error';
    controls();
  }

  async function load() {
    if (state === 'loading' || player || paused || document.hidden) return;
    state = 'loading';
    controls();
    try {
      if (!canvas.getContext('webgl') || !window.WebAssembly) throw new Error('WebGL or WebAssembly unavailable');
      const { P2LPlayer } = await import('./psd2live/p2l.js');
      const asset = name => new URL('./psd2live/' + name, import.meta.url);
      player = await P2LPlayer.create(canvas, asset('p2l_runtime.wasm'), asset('Mio-Quiet-PSD2Live.p2lrt'));
      framePortrait(player, full);
      player.update(0);
      player.draw();
      state = 'ready';
      stage.classList.add('is-ready');
      sync();
    } catch (error) {
      fail(error);
    }
  }

  function follow(event) {
    if (!player?.animation || event.target.closest('button')) return;
    clearTimeout(returnTimer);
    player.lookAt(...gazeAt(canvas.getBoundingClientRect(), player.view.zoom, event.clientX, event.clientY));
  }

  section.addEventListener('pointermove', follow);
  section.addEventListener('pointerdown', follow);
  section.addEventListener('pointerleave', event => {
    if (event.pointerType !== 'touch') resetGaze();
  });
  section.addEventListener('pointerup', event => {
    if (event.pointerType === 'touch') returnTimer = setTimeout(resetGaze, 1400);
  });
  section.addEventListener('pointercancel', resetGaze);
  window.addEventListener('blur', resetGaze);

  function reframe() {
    if (!player) return;
    framePortrait(player, full);
    if (!player.animation) player.draw();
  }
  new ResizeObserver(reframe).observe(stage);
  framing.hidden = false;
  framing.addEventListener('click', () => {
    full = !full;
    stage.classList.toggle('is-full', full);
    showLabel(framing, full ? 'close' : 'full');
    resetGaze();
    reframe();
  });
  toggle.addEventListener('click', () => {
    paused = toggle.dataset.action === 'pause';
    if (!player) load();
    sync();
  });

  function refresh() {
    if (visible && state === 'idle') load();
    sync();
  }
  document.addEventListener('visibilitychange', refresh);
  motion.addEventListener('change', () => {
    paused = motion.matches;
    refresh();
  });
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    fail(new Error('WebGL context lost'));
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    refresh();
  }).observe(stage);
  controls();
}

if (typeof document !== 'undefined') initLive(document.querySelector('#live2d'));
