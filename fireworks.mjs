// Each shell has a burst time in seconds, a colour, and (x, y, radius) for
// landscape and portrait. Keep the centre of the sky clear for the greeting.
const shells = [
  [0.08, '#ffb75b', [.18, .29, .24], [.17, .14, .25]],
  [0.43, '#ff708f', [.81, .25, .21], [.85, .16, .22]],
  [0.95, '#81cdff', [.76, .51, .13], [.85, .53, .16]],
  [1.35, '#ff8792', [.24, .50, .14], [.12, .52, .19]],
  [1.88, '#ffbd68', [.91, .42, .17], [.94, .35, .13]],
  [2.26, '#78d6ff', [.09, .43, .18], [.12, .18, .18]],
  [2.65, '#ffb05a', [.82, .27, .25], [.81, .13, .27]],
  [2.98, '#ffa5bf', [.22, .23, .20], [.20, .53, .20]],
];

// Reuse a small, soft light for the head of each spark and the flash at ignition.
function makeGlow(color) {
  const light = document.createElement('canvas');
  light.width = light.height = 64;
  const ctx = light.getContext('2d');
  const glow = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#fffde6');
  glow.addColorStop(.10, '#fff4cc');
  glow.addColorStop(.19, color);
  glow.addColorStop(.40, color + '50');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 64, 64);
  return light;
}

function makeShell([time, color, landscape, portrait]) {
  const sparks = [];
  for (const [count, radius] of [[84, 1], [55, .78], [30, .46]]) {
    for (let i = 0; i < count; i++) {
      const angle = (i + Math.random() * .6) * 2 * Math.PI / count;
      const speed = radius * (.70 + Math.random() * .36);
      sparks.push({
        dx: Math.cos(angle) * speed, dy: Math.sin(angle) * speed,
        life: 1.1 + Math.random() * .9, phase: Math.random() * Math.PI * 2,
        trail: .3 + Math.random() * .7, gravity: .12 + Math.random() * .1,
      });
    }
  }
  const ripples = Array.from({ length: 220 }, () => ({
    x: Math.random() - Math.random(), y: Math.random(), length: Math.random() * .14,
  }));
  return { time, color, landscape, portrait, sparks, ripples, glow: makeGlow(color) };
}

function drawLaunch(ctx, glow, distance, age) {
  const y = distance * (age / .58) ** 2;
  for (let i = 0; i < 24; i++) {
    const size = i === 0 ? 14 : 4;
    ctx.globalAlpha = (1 - i / 24) * Math.min(1, (age + .58) * 10);
    ctx.drawImage(glow, -size / 2 + Math.sin(i * 4) * i * .09,
      y - size / 2 + i * distance * .008, size, size);
  }
}

function drawBurst(ctx, shell, radius, age) {
  const { glow, sparks, color } = shell;
  const flash = radius * (1 + age * .65);
  ctx.globalAlpha = .58 * Math.exp(-age * 2.9);
  ctx.drawImage(glow, -flash, -flash, flash * 2, flash * 2);

  // Drag slows the radial expansion while gravity bends the fading trails.
  const distance = radius * (1 - Math.exp(-2.8 * age));
  const drop = radius * age * age;
  ctx.strokeStyle = color;
  ctx.fillStyle = '#ffe8ae';
  ctx.lineWidth = Math.max(.65, radius / 200);
  for (const spark of sparks) {
    if (age >= spark.life) continue;
    const { dx, dy, life, phase, trail, gravity } = spark;
    const x = dx * distance, y = dy * distance + gravity * drop;
    const fade = Math.min(1, (life - age) * 1.4);
    const flicker = .78 + .32 * Math.sin(phase + age * 18);
    const tail = Math.max(.04, age - trail * .56);
    ctx.globalAlpha = fade * flicker * .56;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let t = age - .06; t > tail; t -= .06) {
      const r = radius * (1 - Math.exp(-2.8 * t));
      ctx.lineTo(dx * r, dy * r + radius * gravity * t * t);
    }
    ctx.stroke();

    // Leave individual golden embers at fixed points along the flight path.
    for (let t = .045 + phase * .01; t < age; t += .066) {
      const elapsed = age - t;
      if (elapsed > trail) continue;
      const r = radius * (1 - Math.exp(-2.8 * t));
      const shimmer = Math.sin(t * 107 + phase * 5 + age * 12);
      ctx.globalAlpha = fade * (1 - elapsed / trail) * (.5 + .5 * shimmer);
      ctx.fillRect(dx * r, dy * r + radius * gravity * (t * t + elapsed * elapsed * .3), 1.3, 1.3);
    }
    ctx.globalAlpha = fade;
    const size = Math.max(6, radius * .076) * flicker;
    ctx.drawImage(glow, x - size / 2, y - size / 2, size, size);
  }
}

function drawReflection(ctx, shell, radius, water, age) {
  ctx.fillStyle = shell.color;
  for (const { x, y, length } of shell.ripples) {
    const ripple = .5 + .5 * Math.sin(y * 350 + age * 6);
    ctx.globalAlpha = .42 * ripple * Math.max(0, 1 - age / 1.7);
    ctx.fillRect(x * radius * (.18 + y * .48), y * water, (.02 + y * length) * radius, .7 + y);
  }
}

export function playFireworks(canvas, signal) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const display = shells.map(makeShell);
  let width, height, frame;
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const scale = Math.min(window.devicePixelRatio, 2, Math.sqrt(3000000 / (width * height)));
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.scale(scale, scale);
    ctx.globalCompositeOperation = 'lighter';
  }
  resize();
  window.addEventListener('resize', resize, { signal });
  const start = performance.now();
  function draw(now) {
    ctx.clearRect(0, 0, width, height);
    for (const shell of display) {
      const age = (now - start) / 1000 - shell.time;
      if (age < -.58 || age > 2) continue;
      const landscape = width > height;
      const [x, y, size] = landscape ? shell.landscape : shell.portrait;
      const radius = size * (landscape ? Math.min(height, width * .68) : Math.min(width, height * .5));
      ctx.save();
      ctx.translate(x * width, y * height);
      if (age < 0) {
        drawLaunch(ctx, shell.glow, (.8 - y) * height, age);
      } else {
        drawBurst(ctx, shell, radius, age);
        ctx.translate(0, (.82 - y) * height);
        drawReflection(ctx, shell, radius, height * .18, age);
      }
      ctx.restore();
    }
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(frame);
    canvas.width = canvas.height = 0;
  });
}
