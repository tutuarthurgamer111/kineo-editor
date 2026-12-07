'use strict';
/*
 * Kineo — efeitos de vídeo (explosão, confete, glitch, tremor...).
 * Tudo é determinístico: o desenho depende só do tempo e de uma semente do clipe,
 * então a prévia e a exportação saem idênticas, quadro a quadro.
 *
 * Cada efeito é { id, name, cat, len, pos?, color?, sfx?, run(ctx, o) }.
 * `o` traz: W, H (tamanho do projeto), tl (tempo dentro do clipe), len, I (intensidade 0..1),
 * seed, x, y, scale (posição/tamanho, quando o efeito usa), color.
 * O ctx já vem com a transformação do projeto (coordenadas W×H).
 */
const FX = (() => {
  const TAU = Math.PI * 2;
  const rnd = (seed, i) => { const x = Math.sin(seed * 12.9898 + i * 78.233) * 43758.5453; return x - Math.floor(x); };
  const easeOut = (u) => 1 - Math.pow(1 - u, 3);
  const c01 = (v) => Math.max(0, Math.min(1, v));
  const seedOf = (id) => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 99991; return h + 1; };

  // ---------- telas auxiliares para efeitos que mexem no quadro inteiro ----------
  const tmp = [document.createElement('canvas'), document.createElement('canvas'), document.createElement('canvas')];
  function sized(w, h) { for (const c of tmp) if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } }
  // Copia o que já foi desenhado e entrega para `fn` redesenhar em pixels do dispositivo
  function frameOp(ctx, fn) {
    const cv = ctx.canvas, w = cv.width, h = cv.height;
    sized(w, h);
    const s = tmp[0].getContext('2d');
    s.setTransform(1, 0, 0, 1, 0, 0); s.globalCompositeOperation = 'source-over'; s.filter = 'none'; s.globalAlpha = 1;
    s.clearRect(0, 0, w, h); s.drawImage(cv, 0, 0);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'none';
    fn(ctx, tmp[0], w, h);
    ctx.restore();
  }
  function tint(dst, src, w, h, color) {
    const c = dst.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
    c.drawImage(src, 0, 0); c.globalCompositeOperation = 'multiply'; c.fillStyle = color; c.fillRect(0, 0, w, h);
    c.globalCompositeOperation = 'source-over';
  }
  // Aberração cromática: canal vermelho para um lado, ciano para o outro
  function rgbSplit(ctx, src, w, h, dx, dy = 0) {
    tint(tmp[1], src, w, h, '#ff0000');
    tint(tmp[2], src, w, h, '#00ffff');
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, w, h);
    ctx.drawImage(tmp[1], -dx, -dy);
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(tmp[2], dx, dy);
    ctx.globalCompositeOperation = 'source-over';
  }
  function shakeFrame(ctx, amp, seed, fi) {
    frameOp(ctx, (c, src, w, h) => {
      const a = amp * Math.min(w, h);
      const dx = (rnd(seed, fi) - 0.5) * 2 * a, dy = (rnd(seed, fi + 999) - 0.5) * 2 * a;
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.drawImage(src, -a + dx, -a + dy, w + 2 * a, h + 2 * a);
    });
  }
  function zoomFrame(ctx, z, rot = 0) {
    frameOp(ctx, (c, src, w, h) => {
      c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
      c.translate(w / 2, h / 2); c.rotate(rot); c.scale(z, z); c.translate(-w / 2, -h / 2);
      c.drawImage(src, 0, 0);
    });
  }
  function star(ctx, x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU, rr = i % 2 ? r * 0.22 : r;
      ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function heart(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.3);
    ctx.bezierCurveTo(x, y, x - s * 0.5, y, x - s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x - s * 0.5, y + s * 0.6, x, y + s * 0.8, x, y + s);
    ctx.bezierCurveTo(x, y + s * 0.8, x + s * 0.5, y + s * 0.6, x + s * 0.5, y + s * 0.3);
    ctx.bezierCurveTo(x + s * 0.5, y, x, y, x, y + s * 0.3);
    ctx.closePath();
  }
  const PALETTE = ['#ff5a5f', '#ffb400', '#00c2a8', '#3d7bff', '#b45cff', '#ff7ac6', '#ffe14d', '#5ce1e6'];
  const fi30 = (tl) => Math.floor(tl * 30);

  // ======================================================================
  const LIST = [
    // ---------------------------------------------------------- Impacto
    { id: 'explosion', name: 'Explosão', cat: 'Impacto', len: 1.8, pos: true, sfx: 'boom', run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      if (tl < 0.6) shakeFrame(ctx, 0.025 * I * (1 - tl / 0.6), seed, fi30(tl));
      const cx = W / 2 + o.x, cy = H / 2 + o.y, s = Math.min(W, H) * 0.45 * o.scale;
      // fumaça
      for (let i = 0; i < 18; i++) {
        const life = c01((tl - 0.12) / 2.0);
        if (tl < 0.12 || life >= 1) continue;
        const a = rnd(seed, i) * TAU, d = s * (0.25 + 0.6 * rnd(seed, i + 50));
        const r = s * (0.18 + 0.32 * rnd(seed, i + 90)) * (0.6 + life * 1.3);
        const px = cx + Math.cos(a) * d * easeOut(life), py = cy + Math.sin(a) * d * easeOut(life) * 0.7 - s * 0.5 * life;
        ctx.fillStyle = `rgba(45,40,38,${0.45 * (1 - life) * (0.4 + 0.6 * I)})`;
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // bola de fogo
      if (tl < 1.4) {
        const grow = easeOut(c01(tl / 0.22)), fade = 1 - c01((tl - 0.2) / 1.1), r = s * (0.3 + 0.6 * grow);
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(255,255,225,${fade})`);
        g.addColorStop(0.25, `rgba(255,214,90,${0.95 * fade})`);
        g.addColorStop(0.55, `rgba(255,110,25,${0.8 * fade})`);
        g.addColorStop(1, 'rgba(140,25,0,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
      }
      // faíscas e destroços
      const N = Math.round(60 + 90 * I);
      for (let i = 0; i < N; i++) {
        const life = 0.5 + 1.1 * rnd(seed, i + 200), u = tl / life;
        if (u >= 1) continue;
        const a = rnd(seed, i) * TAU, v = s * (0.9 + 2.4 * rnd(seed, i + 300));
        const d = v * (1 - Math.exp(-2.6 * tl));
        const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d + 0.7 * s * tl * tl;
        const sz = s * 0.028 * (1 - u) * (0.5 + rnd(seed, i + 400));
        ctx.fillStyle = `hsla(${18 + 40 * rnd(seed, i + 500)},100%,${55 + 35 * (1 - u)}%,${1 - u})`;
        ctx.beginPath(); ctx.arc(px, py, Math.max(0.6, sz), 0, TAU); ctx.fill();
      }
      ctx.restore();
      // onda de choque
      const sw = c01(tl / 0.7);
      if (sw < 1) {
        ctx.strokeStyle = `rgba(255,236,200,${(1 - sw) * 0.75})`;
        ctx.lineWidth = s * 0.06 * (1 - sw) + 1;
        ctx.beginPath(); ctx.arc(cx, cy, s * 1.7 * easeOut(sw), 0, TAU); ctx.stroke();
      }
      if (tl < 0.16) { ctx.fillStyle = `rgba(255,248,225,${(1 - tl / 0.16) * 0.85 * I})`; ctx.fillRect(0, 0, W, H); }
    } },
    { id: 'fireworks', name: 'Fogos', cat: 'Impacto', len: 3, sfx: 'pop', run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const s = Math.min(W, H);
      const bursts = Math.max(2, Math.round(o.len / 0.55));
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let b = 0; b < bursts; b++) {
        const t0 = b * 0.55 + rnd(seed, b) * 0.2, u = tl - t0;
        if (u < 0 || u > 1.8) continue;
        const cx = W * (0.15 + 0.7 * rnd(seed, b + 10)), cy = H * (0.15 + 0.45 * rnd(seed, b + 20));
        const hue = Math.floor(rnd(seed, b + 30) * 360), n = Math.round(36 + 40 * I), v = s * (0.22 + 0.15 * rnd(seed, b + 40));
        const fade = 1 - u / 1.8;
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + rnd(seed, b * 100 + i) * 0.2, vv = v * (0.7 + 0.3 * rnd(seed, b * 200 + i));
          const pos = (uu) => [cx + Math.cos(a) * vv * (1 - Math.exp(-2.4 * uu)), cy + Math.sin(a) * vv * (1 - Math.exp(-2.4 * uu)) + 0.12 * s * uu * uu];
          const [x1, y1] = pos(u), [x0, y0] = pos(Math.max(0, u - 0.08));
          ctx.strokeStyle = `hsla(${hue + rnd(seed, i) * 40},100%,65%,${fade})`;
          ctx.lineWidth = s * 0.006 * (0.5 + fade);
          ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
        }
        if (u < 0.1) { ctx.fillStyle = `hsla(${hue},100%,85%,${1 - u / 0.1})`; ctx.beginPath(); ctx.arc(cx, cy, s * 0.04, 0, TAU); ctx.fill(); }
      }
      ctx.restore();
    } },
    { id: 'flash', name: 'Flash', cat: 'Impacto', len: 0.6, sfx: 'whoosh', color: '#ffffff', run(ctx, o) {
      ctx.fillStyle = o.color || '#fff'; ctx.globalAlpha = Math.exp(-6 * o.tl) * (0.5 + 0.5 * o.I);
      ctx.fillRect(0, 0, o.W, o.H); ctx.globalAlpha = 1;
    } },
    { id: 'strobe', name: 'Estroboscópio', cat: 'Impacto', len: 1.5, color: '#ffffff', run(ctx, o) {
      if (Math.floor(o.tl * 12) % 2) return;
      ctx.fillStyle = o.color || '#fff'; ctx.globalAlpha = 0.35 + 0.55 * o.I; ctx.fillRect(0, 0, o.W, o.H); ctx.globalAlpha = 1;
    } },
    { id: 'shake', name: 'Tremor', cat: 'Impacto', len: 1, run(ctx, o) { shakeFrame(ctx, 0.03 * o.I, o.seed, fi30(o.tl)); } },
    { id: 'punch', name: 'Batida (zoom)', cat: 'Impacto', len: 2, sfx: 'kick', run(ctx, o) {
      const beat = 0.5, u = o.tl % beat;
      zoomFrame(ctx, 1 + 0.22 * o.I * Math.exp(-9 * u));
    } },
    { id: 'glitch', name: 'Glitch', cat: 'Impacto', len: 1.2, sfx: 'glitch', run(ctx, o) {
      const { seed, I } = o, step = Math.floor(o.tl * 14);
      const on = rnd(seed, step) > 0.35;
      frameOp(ctx, (c, src, w, h) => {
        const d = (on ? 0.012 + 0.02 * rnd(seed, step + 7) : 0.004) * w * I;
        rgbSplit(c, src, w, h, d);
        if (!on) return;
        const t = tmp[1].getContext('2d');
        t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, w, h); t.drawImage(c.canvas, 0, 0);
        const n = 4 + Math.round(8 * I);
        for (let i = 0; i < n; i++) {
          const y = rnd(seed, step * 50 + i) * h, hh = (0.01 + 0.07 * rnd(seed, step * 60 + i)) * h;
          const dx = (rnd(seed, step * 70 + i) - 0.5) * w * 0.15 * I;
          c.drawImage(tmp[1], 0, y, w, hh, dx, y, w, hh);
        }
      });
    } },
    // ---------------------------------------------------------- Partículas
    { id: 'confetti', name: 'Confete', cat: 'Partículas', len: 3, sfx: 'pop', run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(60 + 140 * I), sz = Math.min(W, H) * 0.016;
      for (let i = 0; i < n; i++) {
        const v = H * (0.25 + 0.35 * rnd(seed, i + 1)), y = -H * 0.05 - rnd(seed, i + 2) * H * 0.9 + v * tl;
        if (y > H + sz * 2 || y < -sz * 2) continue;
        const ph = rnd(seed, i + 3) * TAU;
        const x = rnd(seed, i) * W + Math.sin(tl * (1.5 + 2 * rnd(seed, i + 4)) + ph) * W * 0.03;
        const r = tl * (2 + 6 * rnd(seed, i + 5)) + ph;
        ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.scale(1, Math.cos(r * 1.7));
        ctx.fillStyle = o.color || PALETTE[i % PALETTE.length];
        ctx.fillRect(-sz / 2, -sz / 4, sz, sz / 2);
        ctx.restore();
      }
    } },
    { id: 'sparkles', name: 'Brilhos', cat: 'Partículas', len: 3, sfx: 'ding', color: '#fff3c4', run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(20 + 50 * I), base = Math.min(W, H) * 0.03;
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < n; i++) {
        const tw = Math.pow(Math.max(0, Math.sin(tl * (2 + 4 * rnd(seed, i + 1)) + rnd(seed, i + 2) * TAU)), 3);
        if (tw < 0.02) continue;
        const x = rnd(seed, i + 3) * W, y = rnd(seed, i + 4) * H, r = base * (0.4 + rnd(seed, i + 5)) * (0.5 + 0.5 * tw);
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6);
        g.addColorStop(0, `rgba(255,255,255,${0.6 * tw})`); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.6, 0, TAU); ctx.fill();
        ctx.fillStyle = o.color || '#fff3c4'; ctx.globalAlpha = tw; star(ctx, x, y, r); ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.restore();
    } },
    { id: 'hearts', name: 'Corações', cat: 'Partículas', len: 3, color: '#ff4f81', run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(10 + 26 * I), base = Math.min(W, H) * 0.05;
      for (let i = 0; i < n; i++) {
        const v = H * (0.18 + 0.2 * rnd(seed, i + 1)), span = H * 1.3;
        const y = H * 1.1 - ((tl * v + rnd(seed, i + 2) * span) % span);
        const x = rnd(seed, i) * W + Math.sin(tl * 2 + i) * W * 0.02, s = base * (0.6 + 0.8 * rnd(seed, i + 3));
        ctx.globalAlpha = Math.min(1, Math.max(0, y / (H * 0.4)));
        ctx.fillStyle = o.color || '#ff4f81';
        heart(ctx, x, y, s); ctx.fill();
      }
      ctx.globalAlpha = 1;
    } },
    { id: 'snow', name: 'Neve', cat: 'Partículas', len: 4, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(60 + 200 * I);
      ctx.fillStyle = 'rgba(255,255,255,.88)';
      for (let i = 0; i < n; i++) {
        const v = H * (0.06 + 0.12 * rnd(seed, i + 1)), r = Math.min(W, H) * (0.002 + 0.006 * rnd(seed, i + 2));
        const y = ((rnd(seed, i + 3) * (H + 40) + tl * v) % (H + 40)) - 20;
        const x = rnd(seed, i) * W + Math.sin(tl * (0.8 + rnd(seed, i + 4)) + i) * W * 0.015;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      }
    } },
    { id: 'rain', name: 'Chuva', cat: 'Partículas', len: 4, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(80 + 260 * I), L = H * 0.05;
      ctx.strokeStyle = 'rgba(190,205,255,.5)'; ctx.lineWidth = Math.max(1, Math.min(W, H) * 0.002);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const v = H * (1.2 + 0.8 * rnd(seed, i + 1));
        const y = ((rnd(seed, i + 2) * H * 1.2 + tl * v) % (H * 1.2)) - L, x = rnd(seed, i) * W * 1.1 - W * 0.05;
        ctx.moveTo(x, y); ctx.lineTo(x - L * 0.2, y + L);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(20,30,60,.12)'; ctx.fillRect(0, 0, W, H);
    } },
    { id: 'bubbles', name: 'Bolhas', cat: 'Partículas', len: 4, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const n = Math.round(12 + 30 * I);
      for (let i = 0; i < n; i++) {
        const r = Math.min(W, H) * (0.015 + 0.04 * rnd(seed, i + 1)), v = H * (0.1 + 0.15 * rnd(seed, i + 2));
        const y = H + r - ((tl * v + rnd(seed, i + 3) * H * 1.2) % (H * 1.2 + r * 2));
        const x = rnd(seed, i) * W + Math.sin(tl * 1.5 + i) * r;
        ctx.strokeStyle = 'rgba(220,240,255,.7)'; ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.fillStyle = 'rgba(200,230,255,.12)';
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.beginPath(); ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.18, 0, TAU); ctx.fill();
      }
    } },
    // ---------------------------------------------------------- Câmera
    { id: 'zoomslow', name: 'Zoom lento', cat: 'Câmera', len: 4, run(ctx, o) { zoomFrame(ctx, 1 + 0.25 * o.I * (o.tl / o.len)); } },
    { id: 'spin', name: 'Giro', cat: 'Câmera', len: 1, sfx: 'whoosh', run(ctx, o) {
      const u = c01(o.tl / o.len), e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      zoomFrame(ctx, 1 + 0.4 * o.I * Math.sin(u * Math.PI), e * TAU);
    } },
    { id: 'blurin', name: 'Desfoque de entrada', cat: 'Câmera', len: 1.2, run(ctx, o) {
      const b = 30 * o.I * (1 - easeOut(c01(o.tl / o.len)));
      if (b < 0.3) return;
      frameOp(ctx, (c, src, w, h) => { c.filter = `blur(${b * (w / o.W)}px)`; c.drawImage(src, 0, 0); });
    } },
    { id: 'split4', name: 'Tela dividida', cat: 'Câmera', len: 3, run(ctx, o) {
      frameOp(ctx, (c, src, w, h) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
        const g = Math.max(1, Math.round(w * 0.004 * o.I));
        for (let i = 0; i < 4; i++) c.drawImage(src, (i % 2) * w / 2 + g, Math.floor(i / 2) * h / 2 + g, w / 2 - 2 * g, h / 2 - 2 * g);
      });
    } },
    { id: 'mirror', name: 'Espelho', cat: 'Câmera', len: 3, run(ctx, o) {
      frameOp(ctx, (c, src, w, h) => {
        c.drawImage(src, 0, 0, w / 2, h, 0, 0, w / 2, h);
        c.translate(w, 0); c.scale(-1, 1);
        c.drawImage(src, 0, 0, w / 2, h, 0, 0, w / 2, h);
      });
    } },
    { id: 'tvoff', name: 'Desligar TV', cat: 'Câmera', len: 0.8, run(ctx, o) {
      const u = c01(o.tl / o.len);
      frameOp(ctx, (c, src, w, h) => {
        c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
        const sy = u < 0.6 ? 1 - easeOut(u / 0.6) * 0.995 : 0.005;
        const sx = u < 0.6 ? 1 : 1 - easeOut((u - 0.6) / 0.4);
        if (sx <= 0.002) return;
        c.translate(w / 2, h / 2); c.scale(sx, sy); c.filter = `brightness(${1 + 2 * u})`;
        c.drawImage(src, -w / 2, -h / 2);
      });
    } },
    { id: 'cinema', name: 'Barras de cinema', cat: 'Câmera', len: 4, run(ctx, o) {
      const k = easeOut(c01(o.tl / 0.6)) * (1 - easeOut(c01((o.tl - (o.len - 0.6)) / 0.6)));
      const bh = o.H * 0.12 * (0.5 + 0.5 * o.I) * k;
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, o.W, bh); ctx.fillRect(0, o.H - bh, o.W, bh);
    } },
    // ---------------------------------------------------------- Estilo
    { id: 'vhs', name: 'VHS', cat: 'Estilo', len: 4, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      frameOp(ctx, (c, src, w, h) => {
        rgbSplit(c, src, w, h, w * 0.004 * (0.5 + I));
        c.fillStyle = 'rgba(0,0,0,.16)';
        const step = Math.max(2, Math.round(h / 270));
        for (let y = 0; y < h; y += step * 2) c.fillRect(0, y, w, step);
        const by = ((tl * 0.25 + rnd(seed, 1)) % 1) * h, bh = h * 0.04;
        const t = tmp[1].getContext('2d');
        t.setTransform(1, 0, 0, 1, 0, 0); t.clearRect(0, 0, w, h); t.drawImage(c.canvas, 0, 0);
        c.drawImage(tmp[1], 0, by, w, bh, w * 0.01 * I, by, w, bh);
        c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(0, by, w, bh);
      });
      const fs = H * 0.045;
      ctx.font = `bold ${fs}px Consolas, monospace`; ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 4;
      if (Math.floor(tl * 2) % 2 === 0) ctx.fillText('PLAY ▶', W * 0.05, H * 0.06);
      const sec = Math.floor(tl), mm = String(Math.floor(sec / 60)).padStart(2, '0'), ss = String(sec % 60).padStart(2, '0');
      ctx.fillText(`SP  0:${mm}:${ss}`, W * 0.05, H * 0.88);
      ctx.shadowBlur = 0;
    } },
    { id: 'grain', name: 'Granulado', cat: 'Estilo', len: 4, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const f = Math.floor(tl * 24), n = Math.round(800 + 2600 * I), d = Math.max(1, Math.min(W, H) / 540);
      for (let i = 0; i < n; i++) {
        ctx.fillStyle = i % 2 ? 'rgba(255,255,255,.14)' : 'rgba(0,0,0,.18)';
        ctx.fillRect(rnd(seed + f, i) * W, rnd(seed + f, i + 9999) * H, d, d);
      }
    } },
    { id: 'lightleak', name: 'Luz vazada', cat: 'Estilo', len: 4, run(ctx, o) {
      const { W, H, tl, I } = o;
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      const blobs = [['255,120,40', 0.3, 0.6], ['255,60,120', 0.5, 0.4], ['255,210,90', 0.7, 0.8]];
      blobs.forEach(([rgb, fx, fy], i) => {
        const x = W * (fx + 0.35 * Math.sin(tl * 0.5 + i * 2)), y = H * (fy + 0.3 * Math.cos(tl * 0.4 + i));
        const r = Math.max(W, H) * (0.45 + 0.1 * Math.sin(tl + i));
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, `rgba(${rgb},${0.55 * I})`); g.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      });
      ctx.restore();
    } },
    { id: 'rgb', name: 'Aberração RGB', cat: 'Estilo', len: 3, run(ctx, o) {
      frameOp(ctx, (c, src, w, h) => rgbSplit(c, src, w, h, w * 0.008 * o.I * (1 + 0.3 * Math.sin(o.tl * 6))));
    } },
    { id: 'invert', name: 'Inverter cores', cat: 'Estilo', len: 1, run(ctx, o) {
      frameOp(ctx, (c, src) => { c.filter = 'invert(1)'; c.drawImage(src, 0, 0); });
    } },
    { id: 'speedlines', name: 'Linhas de velocidade', cat: 'Estilo', len: 2, pos: true, run(ctx, o) {
      const { W, H, tl, I, seed } = o;
      const cx = W / 2 + o.x, cy = H / 2 + o.y, f = Math.floor(tl * 12), R = Math.hypot(W, H);
      const n = Math.round(40 + 60 * I);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < n; i++) {
        const a = rnd(seed + f, i) * TAU, r0 = Math.min(W, H) * (0.3 + 0.25 * rnd(seed + f, i + 500)) * o.scale, wd = 0.004 + 0.01 * rnd(seed + f, i + 900);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
        ctx.lineTo(cx + Math.cos(a - wd) * R, cy + Math.sin(a - wd) * R);
        ctx.lineTo(cx + Math.cos(a + wd) * R, cy + Math.sin(a + wd) * R);
        ctx.closePath(); ctx.fill();
      }
    } },
    { id: 'countdown', name: 'Contagem regressiva', cat: 'Estilo', len: 3, pos: true, sfx: 'beep', run(ctx, o) {
      const { W, H, tl } = o;
      const n = Math.max(1, Math.ceil(o.len - tl)), u = tl % 1;
      const cx = W / 2 + o.x, cy = H / 2 + o.y, s = Math.min(W, H) * 0.32 * o.scale * (1 + 0.35 * Math.exp(-8 * u));
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = s * 0.05;
      ctx.beginPath(); ctx.arc(cx, cy, s * 0.95, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - u)); ctx.stroke();
      ctx.font = `800 ${s}px "Segoe UI", sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = o.color || '#fff'; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = s * 0.1;
      ctx.globalAlpha = 1 - Math.max(0, u - 0.8) / 0.2;
      ctx.fillText(String(n), cx, cy + s * 0.04);
      ctx.restore();
    } },
  ];
  const BY_ID = Object.fromEntries(LIST.map((e) => [e.id, e]));

  // Desenha o efeito de um clipe no instante t
  function run(ctx, clip, t, W, H) {
    const e = BY_ID[clip.effect && clip.effect.type];
    if (!e) return;
    const tl = Math.max(0, t - clip.start);
    const p = clip.effect;
    ctx.save();
    e.run(ctx, {
      W, H, tl, len: clip.len, I: (p.intensity ?? 70) / 100, seed: seedOf(clip.id),
      x: clip.tf ? clip.tf.x : 0, y: clip.tf ? clip.tf.y : 0, scale: clip.tf ? clip.tf.scale : 1, color: p.color || e.color || null,
    });
    ctx.restore();
  }

  // Miniatura animada para o painel de efeitos
  function tile(id, w = 92, h = 52) {
    const cv = document.createElement('canvas');
    cv.width = w * 2; cv.height = h * 2;
    cv.style.width = w + 'px'; cv.style.height = h + 'px';
    const ctx = cv.getContext('2d');
    const W = 320, H = 180;
    const fake = { id: 'tile-' + id, start: 0, len: BY_ID[id].len, effect: { type: id, intensity: 80 }, tf: { x: 0, y: 0, scale: 1 } };
    const draw = (t) => {
      ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
      const g = ctx.createLinearGradient(0, 0, W, H);
      g.addColorStop(0, '#2b3a67'); g.addColorStop(0.55, '#7c4a8a'); g.addColorStop(1, '#e0835a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = 'rgba(255,255,255,.18)';
      ctx.beginPath(); ctx.arc(W * 0.3, H * 0.62, 34, 0, TAU); ctx.fill();
      ctx.fillRect(W * 0.55, H * 0.35, 90, 70);
      run(ctx, fake, t, W, H);
    };
    draw(Math.min(fake.len * 0.35, 0.5));
    let raf = 0, t0 = 0;
    cv.addEventListener('mouseenter', () => {
      t0 = performance.now();
      const loop = (now) => { draw(((now - t0) / 1000) % (fake.len + 0.3)); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    });
    cv.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); draw(Math.min(fake.len * 0.35, 0.5)); });
    return cv;
  }

  return { LIST, BY_ID, run, tile };
})();
