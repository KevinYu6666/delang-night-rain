(() => {
  const canvas = document.getElementById('rain');
  const ctx = canvas.getContext('2d');
  const density = { drizzle: 5700, rain: 3200, dust: 40000, water: 66000 };
  let kind = 'none', width = 0, height = 0, particles = [], frame = 0, last = 0, elapsed = 0;

  function fit() {
    if (!ctx || document.hidden || kind === 'none') return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    for (const p of particles) {
      p.x *= w / width;
      p.y *= h / height;
    }
    width = w;
    height = h;
    const area = width * height;
    // Limit transparent compositing work on high-density phones and 4K monitors.
    const scale = Math.min(devicePixelRatio || 1, 1.6, Math.sqrt(1800000 / area));
    if (canvas.width !== Math.round(width * scale)) canvas.width = Math.round(width * scale);
    if (canvas.height !== Math.round(height * scale)) canvas.height = Math.round(height * scale);
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const count = Math.min(550, Math.ceil(area / density[kind]));
    // Keep particle positions stable as the mobile browser toolbar slides.
    particles = Array.from({length: count}, (_, i) => particles[i] || ({
      x: Math.random() * width, y: Math.random() * height,
      z: Math.random() ** 2, phase: Math.random() * Math.PI * 2
    }));
  }

  function showers(dt) {
    const heavy = kind === 'rain';
    const wind = 0.13 + 0.04 * Math.sin(elapsed * 0.52);
    ctx.strokeStyle = '#cbe7f1';
    for (const p of particles) {
      const speed = (265 + p.z * 410) * (heavy ? 1.23 : 1);
      const angle = wind + 0.028 * Math.sin(p.phase);
      const length = speed * (heavy ? 0.041 : 0.031);
      p.y += speed * dt;
      p.x -= angle * speed * dt;
      if (p.y > height + length) {
        p.y -= height + length;
        p.x = Math.random() * width;
      }
      if (p.x < -length) p.x += width + length;
      ctx.globalAlpha = (0.08 + p.z * 0.13) * (0.8 + 0.2 * Math.sin(p.phase + p.y * 0.015));
      ctx.lineWidth = 0.52 + p.z * 0.48;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + angle * length, p.y - length);
      ctx.stroke();
    }
  }

  function motes(dt) {
    const water = kind === 'water';
    ctx.fillStyle = '#ffe8aa';
    ctx.strokeStyle = '#d1ecff';
    for (const p of particles) {
      const phase = elapsed * (0.55 + p.z) + p.phase;
      p.y -= dt * (water ? 21 + 37 * p.z : 3 + 5 * Math.cos(phase));
      p.x += dt * (5 * Math.sin(phase) + (water ? 0 : 2));
      if (p.y < -4) {
        p.y = height + 4;
        p.x = Math.random() * width;
      }
      if (p.x > width + 4) p.x = -4;
      if (p.x < -4) p.x = width + 4;
      ctx.globalAlpha = (0.1 + 0.15 * p.z) * (0.6 + 0.4 * Math.sin(phase));
      ctx.beginPath();
      if (water) {
        ctx.lineWidth = 0.8;
        ctx.arc(p.x, p.y, 0.8 + p.z * 2, phase, phase + 4.8);
        ctx.stroke();
      } else {
        ctx.arc(p.x, p.y, 0.55 + p.z * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function paint(now) {
    frame = requestAnimationFrame(paint);
    if (now - last < 32 || !width || !height) return;
    const dt = Math.min((now - last) / 1000, 0.06);
    last = now;
    elapsed += dt;
    ctx.clearRect(0, 0, width, height);
    if (kind === 'rain' || kind === 'drizzle') showers(dt);
    else motes(dt);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (ctx && !document.hidden && kind !== 'none') {
      fit();
      last = 0;
      frame = requestAnimationFrame(paint);
    }
  }

  window.setWeather = (next, enabled = true) => {
    const active = enabled && Object.prototype.hasOwnProperty.call(density, next) ? next : 'none';
    if (active === kind) return;
    kind = active;
    particles = [];
    if (kind === 'none' && ctx) ctx.clearRect(0, 0, width, height);
    sync();
  };
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('resize', fit);
})();
