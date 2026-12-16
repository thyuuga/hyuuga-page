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

// Same critically damped spring as the exported eye tracker, in seconds.
function spring() {
  let value = 0, velocity = 0;
  return (target, dt) => {
    velocity += (120 * (target - value) - 2 * Math.sqrt(120) * velocity) * dt;
    value += velocity * dt;
    return value;
  };
}

// Let the eyes handle small glances. Ease the neck into larger turns.
function neckTarget(value) {
  const t = Math.min(1, Math.max(0, (Math.abs(value) - .06) / .20));
  return value * t * t * (3 - 2 * t);
}

export function createGaze(player) {
  // Retain native blinks, breathing (including resting head motion) and hair
  // physics. Native LOOK couples eye, head and body motion on the same frame.
  player.behaviors(1 | 2);
  const eyeX = spring(), eyeY = spring(), headX = spring(), headY = spring();
  let x = 0, y = 0, goalX = 0, goalY = 0;
  let lead = 0, tracking = false, still = 0, anchorX = 0, anchorY = 0;
  let engaged = false, cooldown = 0, tiltTime = Infinity, tiltSide = 1;

  function lookAt(nextX, nextY) {
    x = nextX;
    y = nextY;
    if (!engaged || Math.hypot(x - anchorX, y - anchorY) > .06) {
      anchorX = x;
      anchorY = y;
      still = 0;
    }
    engaged = true;
  }

  function reset() {
    engaged = tracking = false;
    x = y = goalX = goalY = lead = still = 0;
  }

  function update(dt) {
    // A brief pass across the canvas should not queue a delayed head turn.
    // Once following, move continuously until the pointer settles again.
    const steps = Math.max(1, Math.ceil(dt * 120 - 1e-6));
    const step = dt / steps;
    let ex, ey, hx, hy;
    for (let i = 0; i < steps; i++) {
      ex = eyeX(x, step);
      ey = eyeY(y, step);
      const nx = neckTarget(x), ny = neckTarget(y);
      if (engaged) still += step;
      if (!tracking) {
        lead = Math.hypot(nx - goalX, ny - goalY) > .025 ? lead + step : 0;
        tracking = lead >= .12;
      }
      if (tracking) {
        goalX = nx;
        goalY = ny;
        if (still > .25) {
          tracking = false;
          lead = 0;
        }
      }
      hx = headX(goalX, step);
      hy = headY(goalY, step);
    }

    // One small, independent tilt after sustained attention, never on a loop.
    cooldown -= dt;
    tiltTime += dt;
    if (engaged && still >= 3.5 && still - dt < 3.5 && cooldown <= 0) {
      tiltSide *= -1;
      tiltTime = 0;
      cooldown = 15;
    }
    const tilt = tiltTime < 2.4 ? tiltSide * 1.6 * Math.sin(Math.PI * tiltTime / 2.4) ** 2 : 0;

    player.setParameter('ParamEyeBallX', ex);
    player.setParameter('ParamEyeBallY', ey);
    player.setParameter('ParamAngleX', 30 * .75 * hx);
    player.setParameter('ParamAngleY', 20 * .80 * hy);
    player.setParameter('ParamAngleZ', -30 * .40 * hx * hy + tilt);
    player.setParameter('ParamBodyAngleX', 3.3 * .80 * hx);
  }
  return { lookAt, reset, update };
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
  let player, gaze;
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
    gaze?.reset();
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
    player = gaze = null;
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
      gaze = createGaze(player);
      // Run before physics on the existing player clock, including pause/resume.
      const update = player.update.bind(player);
      player.update = dt => {
        gaze.update(dt);
        update(dt);
      };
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
    gaze.lookAt(...gazeAt(canvas.getBoundingClientRect(), player.view.zoom, event.clientX, event.clientY));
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
