'use strict';
/*
 * Kineo — efeitos sonoros sintetizados na hora (sem arquivos de áudio de terceiros,
 * então não há problema de direitos autorais). Cada som vira um WAV no cache do app.
 */
const SFX = (() => {
  const SR = 44100;
  // ruído determinístico (mesmo som sempre)
  function noiseBuffer(ac, dur, seed = 1) {
    const b = ac.createBuffer(1, Math.ceil(SR * dur), SR);
    const d = b.getChannelData(0);
    let x = seed * 9301 + 49297;
    for (let i = 0; i < d.length; i++) { x = (x * 9301 + 49297) % 233280; d[i] = (x / 233280) * 2 - 1; }
    return b;
  }
  function noise(ac, dur, seed) { const s = ac.createBufferSource(); s.buffer = noiseBuffer(ac, dur, seed); return s; }
  function env(ac, g, pts) { g.gain.setValueAtTime(pts[0][1], 0); for (const [t, v] of pts.slice(1)) g.gain.exponentialRampToValueAtTime(Math.max(v, 0.0001), t); }
  function osc(ac, type, f0, f1, t1) {
    const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, 0);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t1); return o;
  }
  const out = (ac, node, gain = 1) => { const g = ac.createGain(); g.gain.value = gain; node.connect(g); g.connect(ac.destination); return g; };

  const LIST = [
    { id: 'boom', name: 'Explosão', dur: 2.4, make(ac) {
      const n = noise(ac, 2.4, 3), lp = ac.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, 0); lp.frequency.exponentialRampToValueAtTime(90, 1.8);
      const g = ac.createGain(); env(ac, g, [[0, 0.001], [0.008, 1], [2.3, 0.001]]);
      n.connect(lp); lp.connect(g); out(ac, g, 0.6); n.start(0);
      const s = osc(ac, 'sine', 120, 38, 0.5), g2 = ac.createGain(); env(ac, g2, [[0, 0.001], [0.01, 1], [0.9, 0.001]]);
      s.connect(g2); out(ac, g2, 0.6); s.start(0); s.stop(1);
    } },
    { id: 'whoosh', name: 'Whoosh', dur: 0.9, make(ac) {
      const n = noise(ac, 0.9, 5), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2;
      bp.frequency.setValueAtTime(300, 0); bp.frequency.exponentialRampToValueAtTime(2800, 0.45); bp.frequency.exponentialRampToValueAtTime(400, 0.9);
      const g = ac.createGain(); env(ac, g, [[0, 0.001], [0.42, 1], [0.88, 0.001]]);
      n.connect(bp); bp.connect(g); out(ac, g, 1.2); n.start(0);
    } },
    { id: 'swoosh', name: 'Swoosh rápido', dur: 0.4, make(ac) {
      const n = noise(ac, 0.4, 6), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 2;
      bp.frequency.setValueAtTime(4000, 0); bp.frequency.exponentialRampToValueAtTime(600, 0.35);
      const g = ac.createGain(); env(ac, g, [[0, 0.001], [0.06, 1], [0.38, 0.001]]);
      n.connect(bp); bp.connect(g); out(ac, g, 1.2); n.start(0);
    } },
    { id: 'pop', name: 'Pop', dur: 0.25, make(ac) {
      const s = osc(ac, 'sine', 900, 160, 0.08), g = ac.createGain(); env(ac, g, [[0, 0.001], [0.004, 1], [0.2, 0.001]]);
      s.connect(g); out(ac, g, 0.8); s.start(0); s.stop(0.25);
    } },
    { id: 'ding', name: 'Ding', dur: 1.8, make(ac) {
      for (const [f, v] of [[1320, 0.6], [2640, 0.25], [3960, 0.1]]) {
        const s = osc(ac, 'sine', f), g = ac.createGain(); env(ac, g, [[0, 0.001], [0.005, v], [1.7, 0.001]]);
        s.connect(g); out(ac, g); s.start(0); s.stop(1.8);
      }
    } },
    { id: 'click', name: 'Clique', dur: 0.08, make(ac) {
      const n = noise(ac, 0.08, 7), hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000;
      const g = ac.createGain(); env(ac, g, [[0, 1], [0.03, 0.001]]);
      n.connect(hp); hp.connect(g); out(ac, g, 0.8); n.start(0);
    } },
    { id: 'coin', name: 'Moeda', dur: 0.6, make(ac) {
      const s = ac.createOscillator(); s.type = 'square'; s.frequency.setValueAtTime(988, 0); s.frequency.setValueAtTime(1319, 0.08);
      const g = ac.createGain(); env(ac, g, [[0, 0.3], [0.08, 0.3], [0.58, 0.001]]);
      s.connect(g); out(ac, g, 0.5); s.start(0); s.stop(0.6);
    } },
    { id: 'kick', name: 'Batida', dur: 0.5, make(ac) {
      const s = osc(ac, 'sine', 160, 42, 0.25), g = ac.createGain(); env(ac, g, [[0, 0.001], [0.004, 1], [0.45, 0.001]]);
      s.connect(g); out(ac, g, 1); s.start(0); s.stop(0.5);
    } },
    { id: 'clap', name: 'Palma', dur: 0.4, make(ac) {
      const n = noise(ac, 0.4, 8), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 0.8;
      const g = ac.createGain(); g.gain.setValueAtTime(0, 0);
      for (const t of [0, 0.012, 0.024]) { g.gain.setValueAtTime(1, t); g.gain.exponentialRampToValueAtTime(0.1, t + 0.01); }
      g.gain.setValueAtTime(0.9, 0.034); g.gain.exponentialRampToValueAtTime(0.001, 0.38);
      n.connect(bp); bp.connect(g); out(ac, g, 1.2); n.start(0);
    } },
    { id: 'riser', name: 'Subida (riser)', dur: 2.2, make(ac) {
      const n = noise(ac, 2.2, 9), bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 3;
      bp.frequency.setValueAtTime(200, 0); bp.frequency.exponentialRampToValueAtTime(5000, 2.1);
      const g = ac.createGain(); env(ac, g, [[0, 0.01], [2.05, 1], [2.2, 0.001]]);
      n.connect(bp); bp.connect(g); out(ac, g, 1.2); n.start(0);
      const s = osc(ac, 'sawtooth', 110, 880, 2.1), g2 = ac.createGain(); env(ac, g2, [[0, 0.001], [2.05, 0.15], [2.2, 0.001]]);
      s.connect(g2); out(ac, g2); s.start(0); s.stop(2.2);
    } },
    { id: 'glitch', name: 'Glitch', dur: 0.6, make(ac) {
      const s = ac.createOscillator(); s.type = 'square';
      let x = 17;
      for (let t = 0; t < 0.6; t += 0.03) { x = (x * 9301 + 49297) % 233280; s.frequency.setValueAtTime(80 + (x / 233280) * 1800, t); }
      const g = ac.createGain(); g.gain.value = 0.25;
      s.connect(g); out(ac, g); s.start(0); s.stop(0.6);
    } },
    { id: 'laser', name: 'Laser', dur: 0.35, make(ac) {
      const s = osc(ac, 'square', 2200, 180, 0.3), g = ac.createGain(); env(ac, g, [[0, 0.3], [0.33, 0.001]]);
      s.connect(g); out(ac, g, 0.6); s.start(0); s.stop(0.35);
    } },
    { id: 'beep', name: 'Bipe (censura)', dur: 1, make(ac) {
      const s = osc(ac, 'sine', 1000), g = ac.createGain(); g.gain.value = 0.5;
      s.connect(g); out(ac, g); s.start(0); s.stop(1);
    } },
    { id: 'error', name: 'Erro', dur: 0.7, make(ac) {
      const s = osc(ac, 'sawtooth', 120), g = ac.createGain();
      g.gain.setValueAtTime(0.3, 0); g.gain.setValueAtTime(0, 0.25); g.gain.setValueAtTime(0.3, 0.33); g.gain.setValueAtTime(0, 0.65);
      s.connect(g); out(ac, g, 0.6); s.start(0); s.stop(0.7);
    } },
    { id: 'notify', name: 'Notificação', dur: 0.8, make(ac) {
      for (const [f, t0] of [[880, 0], [1175, 0.12]]) {
        const s = osc(ac, 'sine', f), g = ac.createGain(); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(0.5, t0);
        g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.6);
        s.connect(g); out(ac, g); s.start(0); s.stop(0.8);
      }
    } },
  ];
  const BY_ID = Object.fromEntries(LIST.map((s) => [s.id, s]));

  async function render(id) {
    const s = BY_ID[id];
    const ac = new OfflineAudioContext(2, Math.ceil(SR * s.dur), SR);
    s.make(ac);
    return ac.startRendering();
  }
  function toWav(buf) {
    const ch = buf.numberOfChannels, len = buf.length, bytes = 44 + len * ch * 2;
    const dv = new DataView(new ArrayBuffer(bytes));
    const w = (o, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(o + i, str.charCodeAt(i)); };
    w(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); w(8, 'WAVE'); w(12, 'fmt ');
    dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true); dv.setUint32(24, SR, true);
    dv.setUint32(28, SR * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, len * ch * 2, true);
    const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
    let o = 44;
    for (let i = 0; i < len; i++) for (let c = 0; c < ch; c++) { const v = Math.max(-1, Math.min(1, data[c][i])); dv.setInt16(o, v * 0x7fff, true); o += 2; }
    return new Uint8Array(dv.buffer);
  }
  let player = null;
  async function preview(id) {
    const buf = await render(id);
    player = player || new AudioContext();
    const src = player.createBufferSource(); src.buffer = buf; src.connect(player.destination); src.start();
  }
  return { LIST, BY_ID, render, toWav, preview };
})();
