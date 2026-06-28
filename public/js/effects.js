/* effects.js — delight layer: confetti, ambient neural background, sound. */
window.Effects = (function () {
  // ---------- ambient background network ----------
  function bgNet() {
    const cv = document.getElementById('bg-net');
    if (!cv) return;
    const ctx = cv.getContext('2d');
    let W, H, nodes;
    function resize() {
      W = cv.width = window.innerWidth * devicePixelRatio;
      H = cv.height = window.innerHeight * devicePixelRatio;
      const count = Math.min(70, Math.floor((window.innerWidth * window.innerHeight) / 22000));
      nodes = Array.from({ length: count }, () => ({
        x: Math.random() * W, y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.18 * devicePixelRatio,
        vy: (Math.random() - 0.5) * 0.18 * devicePixelRatio,
        r: (Math.random() * 1.6 + 0.6) * devicePixelRatio,
      }));
    }
    resize();
    window.addEventListener('resize', resize);
    const MAX = 150 * devicePixelRatio;
    function frame() {
      ctx.clearRect(0, 0, W, H);
      for (const n of nodes) {
        n.x += n.vx; n.y += n.vy;
        if (n.x < 0 || n.x > W) n.vx *= -1;
        if (n.y < 0 || n.y > H) n.vy *= -1;
      }
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          const a = nodes[i], b = nodes[j];
          const dx = a.x - b.x, dy = a.y - b.y;
          const d = Math.hypot(dx, dy);
          if (d < MAX) {
            const o = (1 - d / MAX) * 0.22;
            ctx.strokeStyle = `rgba(255,255,255,${o})`;
            ctx.lineWidth = devicePixelRatio * 0.6;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
      for (const n of nodes) {
        ctx.fillStyle = 'rgba(255,255,255,.45)';
        ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 7); ctx.fill();
      }
      requestAnimationFrame(frame);
    }
    frame();
  }

  // ---------- confetti ----------
  function confetti(power) {
    const cv = document.getElementById('confetti');
    if (!cv) return;
    cv.classList.add('on');
    const ctx = cv.getContext('2d');
    const W = cv.width = window.innerWidth, H = cv.height = window.innerHeight;
    const colors = ['#3fb950', '#1f6feb', '#4493f8', '#d29922', '#f0f6fc', '#238636'];
    const N = power || 140;
    const parts = Array.from({ length: N }, () => ({
      x: W / 2 + (Math.random() - 0.5) * 120, y: H / 2 - 40,
      vx: (Math.random() - 0.5) * 16, vy: Math.random() * -16 - 4,
      g: 0.32 + Math.random() * 0.18, s: Math.random() * 8 + 4,
      c: colors[(Math.random() * colors.length) | 0], rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.4, life: 1, shape: Math.random() < 0.5,
    }));
    let t = 0;
    function frame() {
      ctx.clearRect(0, 0, W, H);
      t++;
      let alive = 0;
      for (const p of parts) {
        p.vy += p.g; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.rot += p.vr;
        if (t > 40) p.life -= 0.015;
        if (p.life > 0 && p.y < H + 40) {
          alive++;
          ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
          ctx.fillStyle = p.c;
          if (p.shape) ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6);
          else { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 7); ctx.fill(); }
          ctx.restore();
        }
      }
      if (alive > 0) requestAnimationFrame(frame);
      else cv.classList.remove('on');
    }
    frame();
  }

  // ---------- sound (subtle, WebAudio) ----------
  let actx = null, muted = false;
  function ensure() { if (!actx) { try { actx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {} } return actx; }
  function tone(freq, dur, type, vol, when) {
    const a = ensure(); if (!a || muted) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    const t0 = a.currentTime + (when || 0);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(vol || 0.06, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.15));
    o.connect(g); g.connect(a.destination); o.start(t0); o.stop(t0 + (dur || 0.15) + 0.02);
  }
  const sound = {
    correct() { tone(660, 0.12, 'sine', 0.05); tone(880, 0.16, 'sine', 0.05, 0.08); tone(1320, 0.2, 'sine', 0.035, 0.16); },
    wrong() { tone(200, 0.18, 'sawtooth', 0.04); tone(150, 0.22, 'sawtooth', 0.03, 0.06); },
    pop() { tone(520, 0.07, 'triangle', 0.04); },
    tick() { tone(420, 0.04, 'square', 0.02); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.3, 'sine', 0.05, i * 0.11)); },
    // a bright little "treasure unlocked" arpeggio — distinct from a plain correct chime
    unlock() { [659, 988, 1319].forEach((f, i) => tone(f, 0.18, 'sine', 0.045, i * 0.07)); tone(1760, 0.14, 'sine', 0.03, 0.21); },
    mute(v) { muted = v; },
  };

  return { bgNet, confetti, sound };
})();
