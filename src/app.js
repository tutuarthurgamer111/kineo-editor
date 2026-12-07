'use strict';
/* Kineo — editor de vídeo */
/* global api: exposto pelo preload.js */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const uid = () => Math.random().toString(36).slice(2, 10);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const deep = (o) => JSON.parse(JSON.stringify(o));
const even = (n) => Math.max(2, Math.round(n / 2) * 2);
const mediaURL = (p) => 'app://local/__media__/' + encodeURIComponent(p);
// Tempo no formato HH:MM:SS (com casas decimais opcionais nos segundos)
function fmt(t, dec = 2) {
  const p = 10 ** dec;
  const u = Math.round(Math.max(0, t || 0) * p);
  const whole = Math.floor(u / p), frac = u % p;
  const hh = Math.floor(whole / 3600), mm = Math.floor((whole % 3600) / 60), ss = whole % 60;
  const two = (n) => String(n).padStart(2, '0');
  return `${two(hh)}:${two(mm)}:${two(ss)}` + (dec ? '.' + String(frac).padStart(dec, '0') : '');
}
// Aceita "1:02:03.5", "2:03", "75.5" ou "1h2m3s"
function parseTime(s) {
  s = String(s || '').trim().replace(',', '.');
  const hms = /^(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+(?:\.\d+)?)m)?\s*(?:(\d+(?:\.\d+)?)s)?$/i.exec(s);
  if (hms && /[hms]/i.test(s)) return (+(hms[1] || 0)) * 3600 + (+(hms[2] || 0)) * 60 + (+(hms[3] || 0));
  const parts = s.split(':').map(Number);
  if (!parts.length || parts.some((n) => isNaN(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}
const HEAD = 150;

function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  attrs = attrs || {};
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'value' || k === 'checked') continue;
    if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  if ('value' in attrs) e.value = attrs.value;
  if ('checked' in attrs) e.checked = !!attrs.checked;
  return e;
}

// ---------- Ícones (SVG em traço, estilo minimalista) ----------
const ICONS = {
  logo: 'M7 4v16 M18 4l-7.5 8L18 20',
  filePlus: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M12 18v-6 M9 15h6',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  save: 'M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z M17 21v-8H7v8 M7 3v5h8',
  undo: 'M9 14L4 9l5-5 M4 9h11a5 5 0 0 1 0 10h-3',
  redo: 'M15 14l5-5-5-5 M20 9H9a5 5 0 0 0 0 10h3',
  download: 'M12 3v12 M7 10l5 5 5-5 M5 21h14',
  upload: 'M12 21V9 M7 14l5-5 5 5 M5 3h14',
  film: 'M4 3h16a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M7 3v18 M17 3v18 M3 8h4 M3 16h4 M17 8h4 M17 16h4 M3 12h18',
  type: 'M4 7V5h16v2 M9 19h6 M12 5v14',
  smile: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M8 14s1.5 2 4 2 4-2 4-2 M9 9.5h.01 M15 9.5h.01',
  transition: 'M3 4h10v10H3z M11 10h10v10H11z',
  palette: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3-3.5 3H15a2 2 0 0 0-1.5 3.3c.4.5.5 1 .5 1.2 0 .8-.9 1.5-2 1.5z M7.5 11h.01 M10 7.5h.01 M14.5 7.5h.01',
  captions: 'M3 5h18v14H3z M7 15h4 M13 15h4 M7 11h3 M12 11h5',
  play: 'M7 4.5v15l12.5-7.5z',
  pause: 'M7 4h3.5v16H7z M13.5 4H17v16h-3.5z',
  skipBack: 'M18 19l-9-7 9-7z M6 5v14',
  skipFwd: 'M6 5l9 7-9 7z M18 5v14',
  chevronLeft: 'M15 18l-6-6 6-6',
  chevronRight: 'M9 18l6-6-6-6',
  scissors: 'M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M20 4L8.1 15.9 M14.5 14.5L20 20 M8.1 8.1L12 12',
  trash: 'M4 7h16 M10 11v6 M14 11v6 M6 7l1 13h10l1-13 M9 7V4h6v3',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  music: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  image: 'M4 4h16v16H4z M4 16l5-5 4 4 3-3 4 4 M15.5 8.5h.01',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  x: 'M18 6L6 18 M6 6l12 12',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
  eyeOff: 'M3 3l18 18 M10.6 10.6a2 2 0 0 0 2.8 2.8 M9.9 5.1A9.5 9.5 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-2.2 3.1 M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.6 9.6 0 0 0 5.4-1.6',
  volume: 'M11 5L6 9H3v6h3l5 4z M15.5 8.5a5 5 0 0 1 0 7 M18.5 5.5a9 9 0 0 1 0 13',
  volumeX: 'M11 5L6 9H3v6h3l5 4z M22 9l-6 6 M16 9l6 6',
  magnet: 'M6 4h4v8a2 2 0 0 0 4 0V4h4v8a6 6 0 0 1-12 0z M6 8h4 M14 8h4',
  maximize: 'M8 3H4v4 M16 3h4v4 M8 21H4v-4 M16 21h4v-4',
  camera: 'M3 8a2 2 0 0 1 2-2h2.5l1.5-2h6l1.5 2H19a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z',
  snowflake: 'M12 2v20 M4.9 4.9l14.2 14.2 M2 12h20 M4.9 19.1L19.1 4.9',
  settings: 'M4 6h10 M18 6h2 M4 12h4 M12 12h8 M4 18h12 M20 18h0 M16 4v4 M10 10v4 M18 16v4',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16v-5 M12 8h.01',
  layers: 'M12 3L2 8l10 5 10-5z M2 16l10 5 10-5 M2 12l10 5 10-5',
  sparkles: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
  diamond: 'M12 3l9 9-9 9-9-9z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
  unlink: 'M9 18V5l11-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0z M3 3l18 18',
  fileText: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z M14 3v6h6 M8 13h8 M8 17h5',
};
const FILLED = new Set(['play', 'pause', 'skipBack', 'skipFwd']);
function icon(name, size = 16) {
  const NS = 'http://www.w3.org/2000/svg';
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('width', size); s.setAttribute('height', size);
  s.setAttribute('class', 'ic');
  s.setAttribute('fill', FILLED.has(name) ? 'currentColor' : 'none');
  s.setAttribute('stroke', 'currentColor');
  s.setAttribute('stroke-width', FILLED.has(name) ? '0' : '1.8');
  s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', ICONS[name] || ICONS.info);
  s.append(p);
  return s;
}

// ======================================================================
// Projeto e histórico
// ======================================================================
const ROLE_NAMES = { effect: 'Efeitos', caption: 'Legendas', text: 'Textos', sticker: 'Figurinhas', main: 'Vídeo principal', audio: 'Áudio / Música' };
function newProject() {
  const tr = (role) => ({ id: uid(), kind: role === 'audio' ? 'audio' : 'visual', role, name: ROLE_NAMES[role], hidden: false, muted: false });
  return { version: 1, width: 1920, height: 1080, fps: 30, bg: '#000000', media: [], tracks: [tr('text'), tr('sticker'), tr('main'), tr('audio')], clips: [] };
}

let project = newProject();
let projectPath = null;
let dirty = false;
const state = { time: 0, playing: false, selected: null, pps: 80, snap: true, exporting: false };
let undoStack = [], redoStack = [];
let needsDraw = true;
const requestDraw = () => { needsDraw = true; };

function markDirty() { dirty = true; updateTitle(); }
function updateTitle() {
  const name = projectPath ? projectPath.split(/[\\/]/).pop().replace(/\.(kineo|cfproj)$/, '') : 'Projeto sem título';
  $('#project-name').textContent = name + (dirty ? ' •' : '');
}
function checkpoint() {
  undoStack.push(JSON.stringify(project));
  if (undoStack.length > 150) undoStack.shift();
  redoStack = [];
  markDirty();
}
function undo() {
  if (!undoStack.length) return toast('Nada para desfazer');
  redoStack.push(JSON.stringify(project));
  project = JSON.parse(undoStack.pop());
  afterProjectChange();
}
function redo() {
  if (!redoStack.length) return toast('Nada para refazer');
  undoStack.push(JSON.stringify(project));
  project = JSON.parse(redoStack.pop());
  afterProjectChange();
}
function afterProjectChange() {
  if (state.selected && !clipById(state.selected)) state.selected = null;
  markDirty();
  refreshAll();
}

const clipById = (id) => project.clips.find((c) => c.id === id);
const mediaById = (id) => project.media.find((m) => m.id === id);
const trackById = (id) => project.tracks.find((t) => t.id === id);
const selClip = () => (state.selected ? clipById(state.selected) : null);
const duration = () => project.clips.reduce((m, c) => Math.max(m, c.start + c.len), 0);
const frameDur = () => 1 / project.fps;
const isMediaClip = (c) => c.type === 'video' || c.type === 'audio';
const hasSound = (c) => isMediaClip(c) && !!(mediaById(c.mediaId) || {}).hasAudio;
const isVisual = (c) => c.type !== 'audio' && c.type !== 'effect';
const scaleUnit = () => Math.min(project.width, project.height) / 1080;

function makeClip(type, trackId, start, extra = {}) {
  return Object.assign({
    id: uid(), type, trackId, start, len: 3, in: 0, speed: 1, volume: 1, fadeIn: 0, fadeOut: 0,
    tf: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 }, kf: {}, ease: 'smooth',
    anim: { in: 'none', out: 'none', loop: 'none', dur: 0.5 },
  }, extra);
}

function trackFor(role) {
  let tr = project.tracks.find((t) => t.role === role);
  if (tr) return tr;
  const kind = role === 'audio' ? 'audio' : 'visual';
  tr = { id: uid(), kind, role, name: ROLE_NAMES[role] || 'Faixa', hidden: false, muted: false };
  if (role === 'caption' || role === 'effect') project.tracks.unshift(tr);
  else if (kind === 'audio') project.tracks.push(tr);
  else {
    const i = project.tracks.findIndex((t) => t.kind === 'audio');
    project.tracks.splice(i < 0 ? project.tracks.length : i, 0, tr);
  }
  return tr;
}
function isFree(trackId, start, len, ignoreId) {
  return !project.clips.some((c) => c.trackId === trackId && c.id !== ignoreId && start < c.start + c.len - 1e-6 && start + len > c.start + 1e-6);
}
// Coloca o clipe sem sobrepor outros: no principal anexa ao fim; nos demais procura/cria outra faixa.
function placeClip(c, track) {
  c.trackId = track.id;
  if (isFree(track.id, c.start, c.len, c.id)) return;
  if (track.role === 'main') {
    c.start = Math.max(0, ...project.clips.filter((o) => o.trackId === track.id && o.id !== c.id).map((o) => o.start + o.len));
    return;
  }
  const other = project.tracks.find((t) => t.kind === track.kind && t.role !== 'main' && t.role !== 'caption' && isFree(t.id, c.start, c.len, c.id));
  if (other) { c.trackId = other.id; return; }
  const n = project.tracks.filter((t) => t.kind === track.kind).length + 1;
  const nt = { id: uid(), kind: track.kind, role: 'extra', name: (track.kind === 'audio' ? 'Áudio ' : 'Faixa ') + n, hidden: false, muted: false };
  const idx = project.tracks.indexOf(track);
  project.tracks.splice(track.kind === 'audio' ? idx + 1 : idx, 0, nt);
  c.trackId = nt.id;
}

// ======================================================================
// Keyframes e animações
// ======================================================================
const EASE = {
  linear: (u) => u,
  smooth: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
  in: (u) => u * u * u,
  out: (u) => 1 - Math.pow(1 - u, 3),
};
const backOut = (u) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
const bounceOut = (x) => {
  const n1 = 7.5625, d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
};

const TPROPS = [
  { key: 'x', label: 'Posição X', step: 1, dec: 0 },
  { key: 'y', label: 'Posição Y', step: 1, dec: 0 },
  { key: 'scale', label: 'Escala', min: 0.05, max: 5, step: 0.01, dec: 2 },
  { key: 'rotation', label: 'Rotação', min: -360, max: 360, step: 1, dec: 0 },
  { key: 'opacity', label: 'Opacidade', min: 0, max: 1, step: 0.01, dec: 2 },
];
const ANIM_IN = [['none', 'Nenhuma'], ['fade', 'Aparecer (fade)'], ['zoom', 'Zoom crescente'], ['zoomout', 'Zoom vindo de perto'], ['pop', 'Pop (pular)'],
  ['bounce', 'Quicar'], ['left', 'Deslizar ←'], ['right', 'Deslizar →'], ['up', 'Deslizar ↑'], ['down', 'Deslizar ↓'], ['spin', 'Girar'], ['type', 'Máquina de escrever (texto)']];
const ANIM_OUT = [['none', 'Nenhuma'], ['fade', 'Desaparecer (fade)'], ['zoom', 'Encolher'], ['zoomout', 'Zoom para perto'], ['pop', 'Pop'],
  ['left', 'Deslizar ←'], ['right', 'Deslizar →'], ['up', 'Deslizar ↑'], ['down', 'Deslizar ↓'], ['spin', 'Girar'], ['type', 'Apagar letras (texto)']];
const ANIM_LOOP = [['none', 'Nenhuma'], ['pulse', 'Pulsar'], ['shake', 'Tremer'], ['float', 'Flutuar'], ['swing', 'Balançar'], ['spin', 'Girar sem parar'], ['zoomslow', 'Zoom lento (Ken Burns)']];
const MOTION = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };

function valueAt(c, key, tl) {
  const ks = c.kf && c.kf[key];
  if (!ks || !ks.length) return c.tf[key];
  if (tl <= ks[0].t) return ks[0].v;
  const last = ks[ks.length - 1];
  if (tl >= last.t) return last.v;
  for (let i = 0; i < ks.length - 1; i++) {
    const a = ks[i], b = ks[i + 1];
    if (tl >= a.t && tl <= b.t) {
      const u = (tl - a.t) / (b.t - a.t || 1);
      return a.v + (b.v - a.v) * (EASE[c.ease] || EASE.smooth)(u);
    }
  }
  return last.v;
}
const keyAt = (c, key, tl) => (c.kf[key] || []).find((k) => Math.abs(k.t - tl) < frameDur() / 2);
function setValue(c, key, v, tl) {
  const ks = c.kf[key];
  if (ks && ks.length) {
    const k = keyAt(c, key, tl);
    if (k) k.v = v; else { ks.push({ t: tl, v }); ks.sort((a, b) => a.t - b.t); }
  } else c.tf[key] = v;
}
function toggleKey(c, key, tl) {
  const k = keyAt(c, key, tl);
  if (k) {
    c.kf[key] = c.kf[key].filter((x) => x !== k);
    if (!c.kf[key].length) { c.tf[key] = k.v; delete c.kf[key]; }
  } else {
    const v = valueAt(c, key, tl);
    (c.kf[key] = c.kf[key] || []).push({ t: tl, v });
    c.kf[key].sort((a, b) => a.t - b.t);
  }
}
const clipTL = (c) => clamp(state.time - c.start, 0, c.len);

function animOffsets(c, tl) {
  const o = { dx: 0, dy: 0, s: 1, r: 0, a: 1, reveal: 1 };
  const W = project.width, H = project.height;
  const an = c.anim || {};
  const d = Math.max(0.05, Math.min(an.dur || 0.5, c.len / 2));
  const apply = (type, p, isIn) => {
    if (p >= 1) return;
    const e = EASE.out(p);
    const m = MOTION[type];
    if (m) { const k = (isIn ? -1 : 1) * (1 - e); o.dx += m[0] * k * W; o.dy += m[1] * k * H; return; }
    switch (type) {
      case 'fade': o.a *= p; break;
      case 'zoom': o.s *= 0.3 + 0.7 * e; o.a *= e; break;
      case 'zoomout': o.s *= 1 + (1 - e) * 1.2; o.a *= e; break;
      case 'pop': o.s *= Math.max(0, backOut(p)); break;
      case 'bounce': o.dy -= (1 - bounceOut(p)) * H * 0.6; break;
      case 'spin': o.r += (isIn ? -1 : 1) * (1 - e) * 360; o.s *= e; break;
      case 'type': o.reveal = Math.min(o.reveal, p); break;
    }
  };
  if (an.in && an.in !== 'none') apply(an.in, clamp(tl / d, 0, 1), true);
  if (an.out && an.out !== 'none') apply(an.out, clamp((c.len - tl) / d, 0, 1), false);
  const T = Math.PI * 2;
  switch (an.loop) {
    case 'pulse': o.s *= 1 + 0.07 * Math.sin(T * 1.2 * tl); break;
    case 'shake': o.dx += Math.sin(tl * 47) * 8 + Math.sin(tl * 23) * 4; o.dy += Math.cos(tl * 39) * 5; o.r += Math.sin(tl * 31) * 2; break;
    case 'float': o.dy += Math.sin(T * 0.5 * tl) * 22 * scaleUnit(); break;
    case 'swing': o.r += Math.sin(T * 0.7 * tl) * 12; break;
    case 'spin': o.r += tl * 120; break;
    case 'zoomslow': o.s *= 1 + 0.15 * (tl / Math.max(c.len, 0.1)); break;
  }
  return o;
}

function clipTransform(c, t) {
  const tl = t - c.start;
  const a = animOffsets(c, tl);
  return {
    x: valueAt(c, 'x', tl) + a.dx, y: valueAt(c, 'y', tl) + a.dy,
    scale: valueAt(c, 'scale', tl) * a.s, rot: valueAt(c, 'rotation', tl) + a.r,
    alpha: clamp(valueAt(c, 'opacity', tl) * a.a, 0, 1), reveal: a.reveal,
  };
}

// ======================================================================
// Renderização (pré-visualização e exportação usam o mesmo código)
// ======================================================================
const measureCtx = document.createElement('canvas').getContext('2d');
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const textFont = (tx) => `${tx.italic ? 'italic ' : ''}${tx.bold ? '800' : '400'} ${tx.size}px "${tx.font}", ${EMOJI_FONT}`;

function layoutText(tx) {
  const content = tx.upper ? (tx.content || '').toUpperCase() : (tx.content || '');
  measureCtx.font = textFont(tx);
  const maxW = project.width * (tx.maxW || 0.9);
  const lines = [];
  for (const para of content.split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const test = line ? line + ' ' + w : w;
      if (line && measureCtx.measureText(test).width > maxW) { lines.push(line); line = w; } else line = test;
    }
    lines.push(line);
  }
  const widths = lines.map((l) => measureCtx.measureText(l).width);
  const lineH = tx.size * 1.18;
  const pad = tx.bgOn ? tx.size * 0.35 : (tx.strokeW || 0) + 2;
  return { lines, widths, lineH, pad, w: Math.max(1, ...widths) + pad * 2, h: lines.length * lineH + pad * 2 };
}

function contentSize(c, src) {
  const W = project.width, H = project.height;
  if (c.type === 'text') { const L = layoutText(c.text); return { w: L.w, h: L.h, L }; }
  if (c.type === 'sticker') return { w: 260, h: 260 };
  const m = mediaById(c.mediaId);
  let sw = m && m.width, sh = m && m.height;
  if ((!sw || !sh) && src) { sw = src.videoWidth || src.naturalWidth; sh = src.videoHeight || src.naturalHeight; }
  if (!sw || !sh) { sw = W; sh = H; }
  const k = Math.min(W / sw, H / sh);
  return { w: sw * k, h: sh * k };
}

function drawText(ctx, tx, L, reveal, prog) {
  const k = Math.hypot(ctx.getTransform().a, ctx.getTransform().b);
  const paint = (s, x, y, color) => {
    ctx.save();
    if (tx.shadow === 'soft') { ctx.shadowColor = 'rgba(0,0,0,.65)'; ctx.shadowBlur = tx.size * 0.2 * k; ctx.shadowOffsetY = tx.size * 0.06 * k; }
    if (tx.shadow === 'glow') { ctx.shadowColor = tx.glow || color; ctx.shadowBlur = tx.size * 0.5 * k; }
    if (tx.strokeW > 0) {
      ctx.strokeStyle = tx.stroke; ctx.lineWidth = tx.strokeW * 2; ctx.strokeText(s, x, y);
      if (tx.shadow !== 'glow') ctx.shadowColor = 'transparent';
    }
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
    if (tx.shadow === 'glow') ctx.fillText(s, x, y);
    ctx.restore();
  };
  if (tx.bgOn) {
    ctx.save();
    ctx.globalAlpha *= tx.bgAlpha ?? 0.6;
    ctx.fillStyle = tx.bg;
    ctx.beginPath(); ctx.roundRect(-L.w / 2, -L.h / 2, L.w, L.h, tx.size * 0.28); ctx.fill();
    ctx.restore();
  }
  ctx.font = textFont(tx);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  // Karaokê: destaca a palavra que está sendo falada (tempo proporcional ao tamanho das palavras)
  if (tx.karaoke && prog != null && reveal >= 1) {
    const words = [];
    L.lines.forEach((line) => line.split(' ').forEach((w) => words.push(w)));
    const total = words.reduce((s, w) => s + w.length + 1, 0);
    const pos = prog * total;
    let acc = 0, active = -1;
    words.forEach((w, i) => { if (pos >= acc) active = i; acc += w.length + 1; });
    let wi = 0;
    L.lines.forEach((line, i) => {
      const y = -L.h / 2 + L.pad + L.lineH * (i + 0.5);
      let x = -L.widths[i] / 2;
      const parts = line.split(' ');
      parts.forEach((w, j) => {
        const ww = ctx.measureText(j < parts.length - 1 ? w + ' ' : w).width;
        if (wi === active) {
          ctx.save();
          const wcx = x + ctx.measureText(w).width / 2;
          ctx.translate(wcx, y); ctx.scale(1.08, 1.08); ctx.translate(-wcx, -y);
          paint(w, x, y, tx.hl || '#ffe21f');
          ctx.restore();
        } else paint(w, x, y, tx.color);
        x += ww; wi++;
      });
    });
    return;
  }
  const total = L.lines.reduce((s, l) => s + l.length, 0);
  let budget = reveal >= 1 ? Infinity : Math.floor(total * reveal);
  L.lines.forEach((line, i) => {
    let s = line;
    if (budget !== Infinity) { s = line.slice(0, Math.max(0, budget)); budget -= line.length; }
    if (!s) return;
    paint(s, -L.widths[i] / 2, -L.h / 2 + L.pad + L.lineH * (i + 0.5), tx.color);
  });
}

// ---------- Cor e efeitos por clipe ----------
const LOOK_DEFAULT = { brightness: 100, contrast: 100, saturate: 100, hue: 0, sepia: 0, grayscale: 0, blur: 0, vignette: 0, radius: 0 };
const LOOKS = [
  ['none', 'Original', {}],
  ['vivid', 'Vívido', { contrast: 112, saturate: 145 }],
  ['warm', 'Quente', { sepia: 28, saturate: 130, brightness: 103 }],
  ['sunset', 'Pôr do sol', { sepia: 35, saturate: 160, hue: -12, contrast: 105 }],
  ['vintage', 'Vintage', { sepia: 45, contrast: 90, brightness: 106, saturate: 80, vignette: 45 }],
  ['faded', 'Desbotado', { contrast: 82, saturate: 70, brightness: 110 }],
  ['drama', 'Drama', { contrast: 140, saturate: 80, brightness: 94, vignette: 55 }],
  ['bw', 'Preto e branco', { grayscale: 100, contrast: 110 }],
  ['noir', 'Noir', { grayscale: 100, contrast: 155, brightness: 92, vignette: 60 }],
  ['sepia', 'Sépia', { sepia: 90, contrast: 105 }],
  ['neon', 'Neon', { saturate: 210, contrast: 120, hue: 15 }],
  ['dream', 'Sonho', { brightness: 110, saturate: 120, contrast: 90, blur: 1 }],
  ['cold', 'Gelado', { hue: 190, saturate: 35, brightness: 104, contrast: 105 }],
];
function applyLook(c, id) {
  const p = LOOKS.find((l) => l[0] === id);
  const keep = c.look && c.look.radius;
  c.look = p && id !== 'none' ? { ...LOOK_DEFAULT, ...p[2], preset: id } : null;
  if (keep) (c.look = c.look || { ...LOOK_DEFAULT }).radius = keep;
}
function lookFilter(look, k) {
  if (!look) return '';
  const L = { ...LOOK_DEFAULT, ...look };
  const f = [];
  if (L.brightness !== 100) f.push(`brightness(${L.brightness}%)`);
  if (L.contrast !== 100) f.push(`contrast(${L.contrast}%)`);
  if (L.saturate !== 100) f.push(`saturate(${L.saturate}%)`);
  if (L.hue) f.push(`hue-rotate(${L.hue}deg)`);
  if (L.sepia) f.push(`sepia(${L.sepia}%)`);
  if (L.grayscale) f.push(`grayscale(${L.grayscale}%)`);
  if (L.blur > 0) f.push(`blur(${(L.blur * k).toFixed(1)}px)`);
  return f.join(' ');
}

// ---------- Transições ----------
// Uma transição fica guardada no clipe de DEPOIS (c.trans) e acontece no corte entre
// ele e o clipe anterior encostado na mesma faixa, metade antes e metade depois do corte.
const TRANSITIONS = [
  ['fade', 'Dissolver'], ['black', 'Escurecer'], ['white', 'Flash branco'], ['blur', 'Desfoque'],
  ['slideleft', 'Empurrar ←'], ['slideright', 'Empurrar →'], ['slideup', 'Empurrar ↑'], ['slidedown', 'Empurrar ↓'],
  ['wipeleft', 'Cortina ←'], ['wiperight', 'Cortina →'], ['circle', 'Círculo'], ['zoom', 'Zoom'],
  ['spin', 'Girar'], ['glitch', 'Glitch'],
];
const TRANS_NAME = Object.fromEntries(TRANSITIONS);
function prevAdjacent(c, list) {
  const lim = frameDur() * 1.5;
  return (list || project.clips).find((o) => o !== c && o.trackId === c.trackId && o.type !== 'audio' && o.type !== 'effect' && c.type !== 'effect' && Math.abs(o.start + o.len - c.start) < lim) || null;
}
const hasTrans = (c) => !!(c.trans && c.trans.type && c.trans.type !== 'none');
const transDur = (a, b) => Math.max(frameDur() * 2, Math.min(b.trans.dur || 0.6, a.len, b.len));

// Para cada clipe: quanto ele precisa ser mostrado antes/depois do próprio trecho por causa das transições.
function transitionMap() {
  const map = new Map();
  for (const tr of project.tracks) {
    if (tr.kind !== 'visual') continue;
    const list = project.clips.filter((c) => c.trackId === tr.id);
    for (const b of list) {
      if (!hasTrans(b)) continue;
      const a = prevAdjacent(b, list);
      if (!a) continue;
      const d = transDur(a, b);
      const mix = b.trans.audio !== false;
      const eb = map.get(b.id) || map.set(b.id, { pre: 0, post: 0, mixPre: false, mixPost: false }).get(b.id);
      const ea = map.get(a.id) || map.set(a.id, { pre: 0, post: 0, mixPre: false, mixPost: false }).get(a.id);
      eb.pre = d / 2; eb.mixPre = mix;
      ea.post = d / 2; ea.mixPost = mix;
    }
  }
  return map;
}

// Trecho de áudio de um clipe, estendido nas transições para fazer crossfade do som.
function audioSpan(c, tmap) {
  const m = mediaById(c.mediaId);
  const ext = (c.type === 'video' && tmap.get(c.id)) || {};
  const extPre = ext.mixPre ? ext.pre : 0, extPost = ext.mixPost ? ext.post : 0;
  const pre = Math.max(0, Math.min(extPre, c.in / c.speed));
  const post = Math.max(0, Math.min(extPost, ((m ? m.duration : 0) - (c.in + c.len * c.speed)) / c.speed));
  return {
    start: c.start - pre, in: c.in - pre * c.speed, len: c.len + pre + post,
    fadeIn: extPre ? Math.max(c.fadeIn, pre + extPre) : c.fadeIn,
    fadeOut: extPost ? Math.max(c.fadeOut, post + extPost) : c.fadeOut,
  };
}
function spanGain(sp, tl) {
  let g = 1;
  if (sp.fadeIn > 0) g = Math.min(g, tl / sp.fadeIn);
  if (sp.fadeOut > 0) g = Math.min(g, (sp.len - tl) / sp.fadeOut);
  return clamp(g, 0, 1);
}

function transFx(type, p) {
  const W = project.width, H = project.height;
  const e = EASE.smooth(clamp(p, 0, 1));
  switch (type) {
    case 'fade': return { a: {}, b: { alpha: e } };
    case 'black': case 'white': {
      const color = type === 'black' ? '#000' : '#fff';
      return e < 0.5 ? { a: {}, b: null, overlay: { color, alpha: e * 2 } } : { a: null, b: {}, overlay: { color, alpha: (1 - e) * 2 } };
    }
    case 'blur': return { a: { blur: e * 30 }, b: { blur: (1 - e) * 30, alpha: e } };
    case 'slideleft': return { a: { dx: -e * W }, b: { dx: (1 - e) * W } };
    case 'slideright': return { a: { dx: e * W }, b: { dx: -(1 - e) * W } };
    case 'slideup': return { a: { dy: -e * H }, b: { dy: (1 - e) * H } };
    case 'slidedown': return { a: { dy: e * H }, b: { dy: -(1 - e) * H } };
    case 'wiperight': return { a: {}, b: { clip: (c) => c.rect(0, 0, e * W, H) } };
    case 'wipeleft': return { a: {}, b: { clip: (c) => c.rect(W * (1 - e), 0, W * e, H) } };
    case 'circle': return { a: {}, b: { clip: (c) => c.arc(W / 2, H / 2, Math.max(0.1, (e * Math.hypot(W, H)) / 2), 0, Math.PI * 2) } };
    case 'zoom': return { order: 'ba', b: { scale: 0.85 + 0.15 * e }, a: { scale: 1 + 0.7 * e, alpha: 1 - e } };
    case 'spin': return { order: 'ba', b: {}, a: { rot: e * 360, scale: Math.max(0.001, 1 - e) } };
    case 'glitch': {
      const j = Math.sin(p * 90) * (1 - Math.abs(p * 2 - 1)) * W * 0.04;
      return p < 0.5 ? { a: { dx: j, alpha: 1 }, b: { dx: -j, alpha: e * 0.6 } } : { a: { dx: j, alpha: (1 - e) * 0.6 }, b: { dx: -j }, order: 'ba' };
    }
  }
  return { a: {}, b: { alpha: e } };
}

// Lista do que desenhar no instante t (de baixo para cima): { c, fx } ou { overlay }.
function renderItems(t) {
  const out = [];
  const tracks = project.tracks.filter((tr) => tr.kind === 'visual' && !tr.hidden).reverse();
  for (const tr of tracks) {
    const list = project.clips.filter((c) => c.trackId === tr.id).sort((a, b) => a.start - b.start);
    const skip = new Set();
    const extra = [];
    for (const b of list) {
      if (!hasTrans(b)) continue;
      const a = prevAdjacent(b, list);
      if (!a) continue;
      const d = transDur(a, b);
      const w0 = b.start - d / 2;
      if (t < w0 || t >= w0 + d) continue;
      skip.add(a.id); skip.add(b.id);
      const fx = transFx(b.trans.type, (t - w0) / d);
      const A = fx.a ? { c: a, fx: fx.a } : null, B = fx.b ? { c: b, fx: fx.b } : null;
      (fx.order === 'ba' ? [B, A] : [A, B]).forEach((x) => x && extra.push(x));
      if (fx.overlay) extra.push({ overlay: fx.overlay });
    }
    for (const c of list) if (!skip.has(c.id) && t >= c.start && t < c.start + c.len) out.push({ c, fx: null });
    out.push(...extra);
  }
  return out;
}
const visualClipsAt = (t) => renderItems(t).filter((i) => i.c && !i.fx && i.c.type !== 'effect' && i.c.start <= t && t < i.c.start + i.c.len).map((i) => i.c);

let renderK = 1;
function drawClip(ctx, c, t, getSource, fx) {
  const T = clipTransform(c, clamp(t, c.start, c.start + c.len - 1e-4));
  fx = fx || {};
  const alpha = T.alpha * (fx.alpha ?? 1);
  if (alpha <= 0.001 || T.scale <= 0.0001) return;
  const src = c.type === 'video' || c.type === 'image' ? getSource(c, t) : null;
  if ((c.type === 'video' || c.type === 'image') && !src) return;
  const S = contentSize(c, src);
  const W = project.width, H = project.height;
  ctx.save();
  if (fx.clip) { ctx.beginPath(); fx.clip(ctx); ctx.clip(); }
  const filt = [lookFilter(c.look, renderK), fx.blur > 0.3 ? `blur(${(fx.blur * renderK).toFixed(1)}px)` : ''].filter(Boolean).join(' ');
  if (filt) ctx.filter = filt;
  if (c.blend && c.blend !== 'source-over') ctx.globalCompositeOperation = c.blend;
  ctx.globalAlpha = alpha;
  if (fx.scale || fx.rot) {
    ctx.translate(W / 2, H / 2);
    ctx.rotate(((fx.rot || 0) * Math.PI) / 180);
    ctx.scale(fx.scale || 1, fx.scale || 1);
    ctx.translate(-W / 2, -H / 2);
  }
  ctx.translate(W / 2 + T.x + (fx.dx || 0), H / 2 + T.y + (fx.dy || 0));
  ctx.rotate((T.rot * Math.PI) / 180);
  ctx.scale(T.scale * (c.flipH ? -1 : 1), T.scale * (c.flipV ? -1 : 1));
  const look = c.look ? { ...LOOK_DEFAULT, ...c.look } : null;
  if (look && look.radius > 0 && (c.type === 'video' || c.type === 'image')) {
    ctx.beginPath(); ctx.roundRect(-S.w / 2, -S.h / 2, S.w, S.h, (Math.min(S.w, S.h) / 2) * (look.radius / 50)); ctx.clip();
  }
  if (c.type === 'text') drawText(ctx, c.text, S.L, T.reveal, clamp((t - c.start) / c.len, 0, 1));
  else if (c.type === 'sticker') {
    ctx.font = `210px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(c.emoji, 0, 12);
  } else ctx.drawImage(src, -S.w / 2, -S.h / 2, S.w, S.h);
  if (look && look.vignette > 0 && (c.type === 'video' || c.type === 'image')) {
    ctx.filter = 'none';
    const r = Math.hypot(S.w, S.h) / 2;
    const g = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${(look.vignette / 100) * 0.9})`);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = g; ctx.fillRect(-S.w / 2, -S.h / 2, S.w, S.h);
  }
  ctx.restore();
}

function renderFrame(ctx, t, getSource, k = 1) {
  renderK = k;
  ctx.setTransform(k, 0, 0, k, 0, 0);
  ctx.globalAlpha = 1;
  ctx.filter = 'none';
  ctx.fillStyle = project.bg;
  ctx.fillRect(0, 0, project.width, project.height);
  for (const it of renderItems(t)) {
    if (it.overlay) {
      ctx.save(); ctx.globalAlpha = clamp(it.overlay.alpha, 0, 1); ctx.fillStyle = it.overlay.color;
      ctx.fillRect(0, 0, project.width, project.height); ctx.restore();
    } else if (it.c.type === 'effect') FX.run(ctx, it.c, t, project.width, project.height);
    else drawClip(ctx, it.c, t, getSource, it.fx);
  }
}

// ======================================================================
// Mídia da pré-visualização (elementos <video>/<audio>)
// ======================================================================
const els = new Map();
const imgCache = new Map();
function elFor(c) {
  const m = mediaById(c.mediaId);
  let e = els.get(c.id);
  if (e && e._path === m.path && e._kind === c.type) return e;
  if (e) dropEl(c.id);
  e = document.createElement(c.type === 'audio' ? 'audio' : 'video');
  e.preload = 'auto'; e.playsInline = true; e._path = m.path; e._kind = c.type;
  e.src = mediaURL(m.path);
  e.addEventListener('seeked', requestDraw);
  e.addEventListener('loadeddata', requestDraw);
  $('#media-pool').append(e);
  els.set(c.id, e);
  return e;
}
function dropEl(id) {
  const e = els.get(id);
  if (!e) return;
  e.pause(); e.removeAttribute('src'); e.load(); e.remove();
  els.delete(id);
}
function imageFor(m) {
  let i = imgCache.get(m.path);
  if (!i) { i = new Image(); i.onload = requestDraw; i.src = mediaURL(m.path); imgCache.set(m.path, i); }
  return i;
}
function previewSource(c) {
  const m = mediaById(c.mediaId);
  if (!m || m.missing) return null;
  if (c.type === 'image') { const i = imageFor(m); return i.complete && i.naturalWidth ? i : null; }
  const e = els.get(c.id);
  return e && (e.readyState >= 2 || (e.seeking && e.videoWidth > 0)) ? e : null;
}
function fadeGain(c, tl) {
  let g = 1;
  if (c.fadeIn > 0) g = Math.min(g, tl / c.fadeIn);
  if (c.fadeOut > 0) g = Math.min(g, (c.len - tl) / c.fadeOut);
  return clamp(g, 0, 1);
}
function syncMedia() {
  const t = state.time;
  for (const id of [...els.keys()]) if (!clipById(id) || !isMediaClip(clipById(id))) dropEl(id);
  const tmap = transitionMap();
  for (const c of project.clips) {
    if (!isMediaClip(c)) continue;
    const m = mediaById(c.mediaId);
    if (!m || m.missing) continue;
    const tr = trackById(c.trackId);
    const ext = (c.type === 'video' && tmap.get(c.id)) || { pre: 0, post: 0 };
    const active = t >= c.start - ext.pre && t < c.start + c.len + ext.post && !state.exporting;
    if (!active) {
      const e = els.get(c.id);
      if (e && !e.paused) e.pause();
      const s0 = c.start - ext.pre;
      if (!state.exporting && t > s0 - 3 && t < s0) {
        const p = elFor(c);
        const want = Math.max(0, c.in - ext.pre * c.speed);
        if (Math.abs(p.currentTime - want) > 0.05) p.currentTime = want;
      }
      continue;
    }
    const e = elFor(c);
    const tl = t - c.start;
    const raw = c.in + tl * c.speed;
    const desired = clamp(raw, 0, Math.max(0, m.duration - 0.03));
    const frozen = raw !== desired; // transição pedindo imagem além do arquivo: congela o quadro
    const sp = audioSpan(c, tmap);
    const audible = t >= sp.start && t < sp.start + sp.len;
    e.muted = tr.muted || !m.hasAudio || !audible || frozen;
    e.volume = clamp(c.volume * spanGain(sp, t - sp.start), 0, 1);
    if (Math.abs(e.playbackRate - c.speed) > 1e-3) e.playbackRate = clamp(c.speed, 0.0625, 16);
    if (frozen) {
      if (!e.paused) e.pause();
      if (Math.abs(e.currentTime - desired) > 0.05) e.currentTime = desired;
    } else if (state.playing) {
      if (e.paused) { e.currentTime = desired; e.play().catch(() => {}); }
      else if (Math.abs(e.currentTime - desired) > 0.3) e.currentTime = desired;
    } else {
      if (!e.paused) e.pause();
      if (Math.abs(e.currentTime - desired) > frameDur() / 2) e.currentTime = desired;
    }
  }
}

// ======================================================================
// Pré-visualização
// ======================================================================
const preview = $('#preview');
const pctx = preview.getContext('2d');
let previewScale = 1;
function layoutPreview() {
  const wrap = $('#preview-wrap');
  const aw = wrap.clientWidth - 28, ah = wrap.clientHeight - 28;
  const r = project.width / project.height;
  let w = aw, hh = aw / r;
  if (hh > ah) { hh = ah; w = ah * r; }
  w = Math.max(50, w); hh = Math.max(50, hh);
  preview.style.width = w + 'px'; preview.style.height = hh + 'px';
  const dpr = window.devicePixelRatio || 1;
  preview.width = Math.round(w * dpr); preview.height = Math.round(hh * dpr);
  previewScale = preview.width / project.width;
  $('#res-label').textContent = `${project.width}×${project.height} · ${project.fps} fps`;
  requestDraw();
}
new ResizeObserver(layoutPreview).observe($('#preview-wrap'));

function selectionGeom(c) {
  if (!c || !isVisual(c)) return null;
  const t = state.time;
  if (t < c.start || t >= c.start + c.len) return null;
  const T = clipTransform(c, t);
  const S = contentSize(c, c.type === 'video' || c.type === 'image' ? previewSource(c) : null);
  return { T, S, cx: project.width / 2 + T.x, cy: project.height / 2 + T.y };
}
function geomPoint(g, lx, ly) {
  const a = (g.T.rot * Math.PI) / 180, s = g.T.scale;
  return { x: g.cx + (lx * Math.cos(a) - ly * Math.sin(a)) * s, y: g.cy + (lx * Math.sin(a) + ly * Math.cos(a)) * s };
}
function toLocal(g, px, py) {
  const a = (-g.T.rot * Math.PI) / 180, dx = px - g.cx, dy = py - g.cy;
  return { x: (dx * Math.cos(a) - dy * Math.sin(a)) / g.T.scale, y: (dx * Math.sin(a) + dy * Math.cos(a)) / g.T.scale };
}
function drawPreview() {
  renderFrame(pctx, state.time, previewSource, previewScale);
  const g = selectionGeom(selClip());
  if (!g) return;
  const k = previewScale;
  pctx.save();
  pctx.setTransform(k, 0, 0, k, 0, 0);
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => geomPoint(g, (sx * g.S.w) / 2, (sy * g.S.h) / 2));
  pctx.lineWidth = 1.5 / k;
  pctx.strokeStyle = Prefs.cssVar('--accent') || '#ff6a3d';
  pctx.setLineDash([6 / k, 4 / k]);
  pctx.beginPath(); corners.forEach((p, i) => (i ? pctx.lineTo(p.x, p.y) : pctx.moveTo(p.x, p.y))); pctx.closePath(); pctx.stroke();
  pctx.setLineDash([]);
  pctx.fillStyle = '#fff';
  for (const p of corners) { pctx.fillRect(p.x - 5 / k, p.y - 5 / k, 10 / k, 10 / k); pctx.strokeRect(p.x - 5 / k, p.y - 5 / k, 10 / k, 10 / k); }
  const top = geomPoint(g, 0, -g.S.h / 2), rh = rotHandle(g);
  pctx.beginPath(); pctx.moveTo(top.x, top.y); pctx.lineTo(rh.x, rh.y); pctx.stroke();
  pctx.beginPath(); pctx.arc(rh.x, rh.y, 7 / k, 0, Math.PI * 2); pctx.fill(); pctx.stroke();
  pctx.restore();
}
function rotHandle(g) {
  const off = 36 / previewScale / g.T.scale;
  return geomPoint(g, 0, -g.S.h / 2 - off);
}

let pdrag = null;
function canvasPoint(e) {
  const r = preview.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * project.width, y: ((e.clientY - r.top) / r.height) * project.height };
}
preview.addEventListener('pointerdown', (e) => {
  const p = canvasPoint(e);
  const hitR = 12 / previewScale;
  const c0 = selClip();
  const g0 = selectionGeom(c0);
  let mode = null, target = null;
  if (g0) {
    const rh = rotHandle(g0);
    if (Math.hypot(p.x - rh.x, p.y - rh.y) < hitR) { mode = 'rotate'; target = c0; }
    else {
      const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => geomPoint(g0, (sx * g0.S.w) / 2, (sy * g0.S.h) / 2));
      if (corners.some((q) => Math.hypot(p.x - q.x, p.y - q.y) < hitR)) { mode = 'scale'; target = c0; }
    }
  }
  if (!mode) {
    const list = visualClipsAt(state.time).reverse();
    for (const c of list) {
      const g = selectionGeom(c);
      const l = toLocal(g, p.x, p.y);
      if (Math.abs(l.x) <= g.S.w / 2 && Math.abs(l.y) <= g.S.h / 2) { target = c; mode = 'move'; break; }
    }
  }
  if (!target) { select(null); return; }
  if (target.id !== state.selected) select(target.id);
  const tl = clipTL(target);
  const g = selectionGeom(target);
  pdrag = {
    mode, c: target, p0: p, tl, moved: false,
    x: valueAt(target, 'x', tl), y: valueAt(target, 'y', tl), scale: valueAt(target, 'scale', tl), rot: valueAt(target, 'rotation', tl),
    d0: Math.hypot(p.x - g.cx, p.y - g.cy), a0: Math.atan2(p.y - g.cy, p.x - g.cx), cx: g.cx, cy: g.cy,
  };
  preview.setPointerCapture(e.pointerId);
});
preview.addEventListener('pointermove', (e) => {
  if (!pdrag) {
    const g = selectionGeom(selClip());
    preview.style.cursor = 'default';
    if (g) {
      const p = canvasPoint(e), l = toLocal(g, p.x, p.y);
      if (Math.abs(l.x) <= g.S.w / 2 && Math.abs(l.y) <= g.S.h / 2) preview.style.cursor = 'move';
    }
    return;
  }
  const p = canvasPoint(e);
  if (!pdrag.moved) { checkpoint(); pdrag.moved = true; }
  const c = pdrag.c;
  if (pdrag.mode === 'move') {
    let nx = pdrag.x + p.x - pdrag.p0.x, ny = pdrag.y + p.y - pdrag.p0.y;
    const snap = 14 / previewScale;
    if (Math.abs(nx) < snap) nx = 0;
    if (Math.abs(ny) < snap) ny = 0;
    setValue(c, 'x', Math.round(nx), pdrag.tl); setValue(c, 'y', Math.round(ny), pdrag.tl);
  } else if (pdrag.mode === 'scale') {
    const d = Math.hypot(p.x - pdrag.cx, p.y - pdrag.cy);
    setValue(c, 'scale', clamp(+(pdrag.scale * (d / Math.max(1, pdrag.d0))).toFixed(3), 0.02, 20), pdrag.tl);
  } else if (pdrag.mode === 'rotate') {
    let r = pdrag.rot + ((Math.atan2(p.y - pdrag.cy, p.x - pdrag.cx) - pdrag.a0) * 180) / Math.PI;
    if (e.shiftKey) r = Math.round(r / 15) * 15;
    setValue(c, 'rotation', Math.round(r), pdrag.tl);
  }
  refreshInspectorValues(true);
  requestDraw();
});
preview.addEventListener('pointerup', () => {
  if (pdrag && pdrag.moved) renderTimeline();
  pdrag = null;
});
preview.addEventListener('wheel', (e) => {
  const c = selClip();
  if (!selectionGeom(c)) return;
  e.preventDefault();
  checkpoint();
  const tl = clipTL(c);
  setValue(c, 'scale', clamp(+(valueAt(c, 'scale', tl) * (e.deltaY < 0 ? 1.05 : 1 / 1.05)).toFixed(3), 0.02, 20), tl);
  refreshInspectorValues(true);
  requestDraw();
}, { passive: false });

// ======================================================================
// Loop principal
// ======================================================================
let lastTs = performance.now();
let lastInspectorTime = -1;
function tick(ts) {
  requestAnimationFrame(tick);
  try { frame(ts); } catch (e) { console.error(e); }
}
function frame(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  if (state.playing) {
    state.time += dt;
    const d = duration();
    if (state.time >= d) { state.time = d; pause(); }
    needsDraw = true;
  }
  if (!state.exporting) {
    syncMedia();
    if (needsDraw) { needsDraw = false; drawPreview(); }
    updatePlayhead();
    if (state.time !== lastInspectorTime) { lastInspectorTime = state.time; refreshInspectorValues(); }
  }
}

function play() {
  if (state.exporting) return;
  if (state.time >= duration() - 0.01) state.time = 0;
  state.playing = true;
  $('#play-btn').replaceChildren(icon('pause', 16));
}
function pause() {
  state.playing = false;
  $('#play-btn').replaceChildren(icon('play', 16));
  for (const e of els.values()) e.pause();
  requestDraw();
}
function seek(t) {
  state.time = clamp(t, 0, Math.max(duration(), 0));
  requestDraw();
}

// ======================================================================
// Linha do tempo
// ======================================================================
const tlScroll = $('#tl-scroll');
const tlRows = $('#tl-rows');
const CLIP_ICON = { video: 'film', audio: 'music', image: 'image', text: 'type', sticker: 'smile', effect: 'sparkles' };

function clipLabel(c) {
  if (c.type === 'text') return (c.text.content || '').replace(/\n/g, ' ');
  if (c.type === 'sticker') return c.emoji + ' Figurinha';
  if (c.type === 'effect') return (FX.BY_ID[c.effect.type] || { name: 'Efeito' }).name;
  const m = mediaById(c.mediaId);
  return m ? m.name : '?';
}

function clipEl(c) {
  const pps = state.pps;
  const el = h('div', { class: `clip ${c.type}${c.caption ? ' caption' : ''}${c.id === state.selected ? ' selected' : ''}`, 'data-id': c.id });
  el.style.left = c.start * pps + 'px';
  el.style.width = Math.max(3, c.len * pps) + 'px';
  const m = c.mediaId && mediaById(c.mediaId);
  if (m && (c.type === 'video' || c.type === 'image') && m.thumb) el.style.backgroundImage = `url("${mediaURL(m.thumb)}")`;
  if (m && m.wave && hasSound(c)) {
    const w = h('div', { class: 'wave' });
    w.style.backgroundImage = `url("${mediaURL(m.wave)}")`;
    w.style.backgroundSize = `${(m.duration / c.speed) * pps}px 100%`;
    w.style.backgroundPosition = `${(-c.in / c.speed) * pps}px 0`;
    if (c.volume === 0) w.style.opacity = '0.15';
    el.append(w);
  }
  if (c.fadeIn > 0) el.append(h('div', { class: 'fade in', style: `width:${c.fadeIn * pps}px` }));
  if (c.fadeOut > 0) el.append(h('div', { class: 'fade out', style: `width:${c.fadeOut * pps}px` }));
  el.append(h('div', { class: 'label' }, icon(c.caption ? 'captions' : CLIP_ICON[c.type], 12), h('span', {}, clipLabel(c))));
  if (isMediaClip(c) && c.speed !== 1) el.append(h('div', { class: 'speed' }, c.speed + 'x'));
  const times = new Set();
  for (const ks of Object.values(c.kf || {})) for (const k of ks) times.add(k.t.toFixed(3));
  for (const t of times) el.append(h('div', { class: 'kf', style: `left:${(+t) * pps}px` }));
  el.append(h('div', { class: 'h h-l' }), h('div', { class: 'h h-r' }));
  return el;
}

function renderTimeline() {
  const total = Math.max(duration() + 30, 60);
  $('#tl-content').style.width = HEAD + total * state.pps + 'px';
  tlRows.innerHTML = '';
  for (const tr of project.tracks) {
    const name = h('span', { class: 'name', title: 'Clique duas vezes para renomear' }, tr.name);
    name.addEventListener('dblclick', () => {
      name.contentEditable = 'true'; name.focus();
      document.getSelection().selectAllChildren(name);
    });
    const finish = () => {
      if (name.contentEditable !== 'true') return;
      name.contentEditable = 'false';
      const v = name.textContent.trim();
      if (v && v !== tr.name) { checkpoint(); tr.name = v; }
      name.textContent = tr.name;
    };
    name.addEventListener('blur', finish);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); name.blur(); } e.stopPropagation(); });
    const head = h('div', { class: 'track-head' }, name,
      tr.kind === 'visual' ? h('button', { class: tr.hidden ? 'off' : '', title: tr.hidden ? 'Mostrar faixa' : 'Ocultar faixa', onclick: () => { checkpoint(); tr.hidden = !tr.hidden; renderTimeline(); requestDraw(); } }, icon(tr.hidden ? 'eyeOff' : 'eye', 14)) : null,
      h('button', { class: tr.muted ? 'off' : '', title: tr.muted ? 'Ativar som' : 'Silenciar faixa', onclick: () => { checkpoint(); tr.muted = !tr.muted; renderTimeline(); } }, icon(tr.muted ? 'volumeX' : 'volume', 14)),
      h('button', { title: 'Excluir faixa', onclick: () => deleteTrack(tr) }, icon('x', 14)));
    const lane = h('div', { class: 'lane', 'data-track': tr.id });
    const list = project.clips.filter((c) => c.trackId === tr.id).sort((a, b) => a.start - b.start);
    list.forEach((c) => lane.append(clipEl(c)));
    if (tr.kind === 'visual') {
      for (const b of list) {
        const a = prevAdjacent(b, list);
        if (!a) continue;
        const on = hasTrans(b);
        const x = b.start * state.pps;
        if (on) {
          const w = transDur(a, b) * state.pps;
          lane.append(h('div', { class: 'trans-zone', style: `left:${x - w / 2}px;width:${w}px` }));
        }
        lane.append(h('div', {
          class: 'trans-btn' + (on ? ' on' : '') + (state.selTrans === b.id ? ' selected' : ''), 'data-trans': b.id, style: `left:${x}px`,
          title: on ? `Transição: ${TRANS_NAME[b.trans.type]} (${transDur(a, b).toFixed(2)} s) — clique para editar` : 'Adicionar transição neste corte',
        }, on ? '⇄' : '+'));
      }
    }
    tlRows.append(h('div', { class: `track ${tr.kind}` }, head, lane));
  }
  drawRuler();
  updatePlayhead(true);
}

async function deleteTrack(tr) {
  const n = project.clips.filter((c) => c.trackId === tr.id).length;
  if (n) {
    const r = await askChoice('Excluir faixa', `A faixa “${tr.name}” tem ${n} clipe(s). Excluir a faixa e os clipes?`, [['cancel', 'Cancelar'], ['ok', 'Excluir', true]]);
    if (r !== 'ok') return;
  }
  checkpoint();
  project.clips = project.clips.filter((c) => c.trackId !== tr.id);
  project.tracks = project.tracks.filter((t) => t !== tr);
  afterProjectChange();
}

function drawRuler() {
  const cv = $('#ruler-canvas');
  const dpr = window.devicePixelRatio || 1;
  const w = Math.max(10, tlScroll.clientWidth - HEAD);
  cv.style.width = w + 'px'; cv.style.position = 'sticky'; cv.style.left = HEAD + 'px';
  cv.width = w * dpr; cv.height = 26 * dpr;
  const ctx = cv.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = Prefs.cssVar('--panel'); ctx.fillRect(0, 0, w, 26);
  const pps = state.pps, off = tlScroll.scrollLeft;
  const steps = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
  const step = steps.find((s) => s * pps >= 70) || 600;
  const minor = step / 5;
  ctx.strokeStyle = Prefs.cssVar('--line2'); ctx.fillStyle = Prefs.cssVar('--faint'); ctx.font = '10px Consolas'; ctx.textBaseline = 'top';
  const t0 = Math.floor(off / pps / minor) * minor, t1 = (off + w) / pps;
  ctx.beginPath();
  for (let i = 0, t = t0; t <= t1; i++, t = t0 + i * minor) {
    const x = Math.round(t * pps - off) + 0.5;
    const major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
    ctx.moveTo(x, major ? 12 : 19); ctx.lineTo(x, 26);
    if (major) {
      const s = fmt(t, step < 1 ? 1 : 0);
      ctx.fillText(s, x + 3, 2);
    }
  }
  ctx.stroke();
  const px = state.time * pps - off;
  ctx.fillStyle = Prefs.cssVar('--accent');
  ctx.beginPath(); ctx.moveTo(px - 6, 12); ctx.lineTo(px + 6, 12); ctx.lineTo(px + 6, 19); ctx.lineTo(px, 26); ctx.lineTo(px - 6, 19); ctx.closePath(); ctx.fill();
}

let lastPlayheadX = -1;
function updatePlayhead(force) {
  const x = HEAD + state.time * state.pps;
  if (x === lastPlayheadX && !force) return;
  lastPlayheadX = x;
  $('#playhead').style.left = x + 'px';
  if (!$('#timecode input')) $('#timecode').innerHTML = `<b>${fmt(state.time)}</b> / ${fmt(duration())}`;
  if (state.playing) {
    const view = tlScroll.scrollLeft, w = tlScroll.clientWidth;
    if (x > view + w - 40) tlScroll.scrollLeft = x - HEAD - 40;
  }
  drawRuler();
}
tlScroll.addEventListener('scroll', drawRuler);
new ResizeObserver(drawRuler).observe(tlScroll);

function timeFromLane(e, lane) { return (e.clientX - lane.getBoundingClientRect().left) / state.pps; }

let tdrag = null;
function snapPoints(ignoreId) {
  const pts = [0, state.time];
  for (const c of project.clips) if (c.id !== ignoreId) pts.push(c.start, c.start + c.len);
  return pts;
}
function snapValue(v, pts) {
  if (!state.snap) return { v, hit: null };
  const thr = 8 / state.pps;
  let best = null;
  for (const p of pts) if (Math.abs(v - p) < thr && (best === null || Math.abs(v - p) < Math.abs(v - best))) best = p;
  return best === null ? { v, hit: null } : { v: best, hit: best };
}
function showSnap(t) {
  let l = $('.snapline');
  if (t === null || t === undefined) { if (l) l.remove(); return; }
  if (!l) { l = h('div', { class: 'snapline' }); $('#tl-content').append(l); }
  l.style.left = HEAD + t * state.pps + 'px';
}

tlRows.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.track-head')) return;
  const lane = e.target.closest('.lane');
  if (!lane) return;
  const tb = e.target.closest('.trans-btn');
  if (tb) {
    const b = clipById(tb.dataset.trans);
    if (b && !hasTrans(b)) { checkpoint(); b.trans = { type: lastTransType, dur: 0.6 }; }
    selectTrans(b.id);
    if (b) seek(b.start - transDur(prevAdjacent(b), b) / 2 - 0.3);
    e.preventDefault();
    return;
  }
  const ce = e.target.closest('.clip');
  if (ce) {
    const c = clipById(ce.dataset.id);
    select(c.id);
    const mode = e.target.classList.contains('h-l') ? 'trim-l' : e.target.classList.contains('h-r') ? 'trim-r' : 'move';
    tdrag = { mode, id: c.id, x0: e.clientX, orig: deep(c), moved: false, pts: snapPoints(c.id) };
  } else {
    select(null);
    seek(timeFromLane(e, lane));
    tdrag = { mode: 'scrub', lane };
  }
  e.preventDefault();
});
$('#ruler-canvas').addEventListener('pointerdown', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  seek((e.clientX - r.left + tlScroll.scrollLeft) / state.pps);
  tdrag = { mode: 'scrub-ruler', r };
  e.preventDefault();
});
window.addEventListener('pointermove', (e) => {
  if (!tdrag) return;
  if (tdrag.mode === 'scrub') { seek(timeFromLane(e, tdrag.lane)); return; }
  if (tdrag.mode === 'scrub-ruler') { seek((e.clientX - tdrag.r.left + tlScroll.scrollLeft) / state.pps); return; }
  const c = clipById(tdrag.id);
  if (!c) return;
  const dt = (e.clientX - tdrag.x0) / state.pps;
  if (!tdrag.moved) { if (Math.abs(e.clientX - tdrag.x0) < 3) return; checkpoint(); tdrag.moved = true; }
  const o = tdrag.orig;
  const m = c.mediaId && mediaById(c.mediaId);
  const minLen = frameDur() * 2;
  let hit = null;
  if (tdrag.mode === 'move') {
    let s = Math.max(0, o.start + dt);
    const a = snapValue(s, tdrag.pts), b = snapValue(s + o.len, tdrag.pts);
    if (a.hit !== null) { s = a.v; hit = a.hit; } else if (b.hit !== null) { s = b.v - o.len; hit = b.hit; }
    c.start = Math.max(0, s);
    const under = document.elementFromPoint(e.clientX, e.clientY);
    const lane = under && under.closest('.lane');
    if (lane) {
      const tr = trackById(lane.dataset.track);
      if (tr && (tr.kind === 'audio') === (c.type === 'audio')) c.trackId = tr.id;
    }
  } else if (tdrag.mode === 'trim-l') {
    let d = dt;
    const sn = snapValue(o.start + d, tdrag.pts);
    if (sn.hit !== null) { d = sn.v - o.start; hit = sn.hit; }
    let lo = -o.start;
    if (isMediaClip(c)) lo = Math.max(lo, -o.in / o.speed);
    d = clamp(d, lo, o.len - minLen);
    c.start = o.start + d; c.len = o.len - d;
    if (isMediaClip(c)) c.in = o.in + d * o.speed;
    for (const [k, ks] of Object.entries(o.kf || {})) c.kf[k] = ks.map((x) => ({ t: x.t - d, v: x.v }));
  } else if (tdrag.mode === 'trim-r') {
    let nl = o.len + dt;
    const sn = snapValue(o.start + nl, tdrag.pts);
    if (sn.hit !== null) { nl = sn.v - o.start; hit = sn.hit; }
    let hi = Infinity;
    if (isMediaClip(c) && m) hi = (m.duration - o.in) / o.speed;
    c.len = clamp(nl, minLen, hi);
  }
  showSnap(hit);
  if (!tdrag.raf) tdrag.raf = requestAnimationFrame(() => { if (tdrag) tdrag.raf = 0; renderTimeline(); requestDraw(); });
});
window.addEventListener('pointerup', () => {
  if (!tdrag) return;
  const moved = tdrag.moved;
  tdrag = null;
  showSnap(null);
  if (moved) { renderTimeline(); renderInspector(); requestDraw(); }
});

// arrastar mídia da biblioteca / arquivos do sistema para a linha do tempo
tlRows.addEventListener('dragover', (e) => {
  const lane = e.target.closest('.lane');
  if (!lane) return;
  e.preventDefault();
  $$('.lane.drop').forEach((l) => l.classList.remove('drop'));
  lane.classList.add('drop');
});
tlRows.addEventListener('dragleave', (e) => { const l = e.target.closest('.lane'); if (l) l.classList.remove('drop'); });
tlRows.addEventListener('drop', async (e) => {
  const lane = e.target.closest('.lane');
  $$('.lane.drop').forEach((l) => l.classList.remove('drop'));
  if (!lane) return;
  e.preventDefault(); e.stopPropagation();
  const start = Math.max(0, timeFromLane(e, lane));
  const id = e.dataTransfer.getData('application/x-media');
  if (id) { const m = mediaById(id); if (m) addMediaToTimeline(m, { start, trackId: lane.dataset.track }); return; }
  const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
  const added = await importPaths(paths);
  let s = start;
  for (const m of added) { const c = addMediaToTimeline(m, { start: s, trackId: lane.dataset.track }); if (c) s = c.start + c.len; }
});

// zoom
function setZoom(pps, anchorClientX) {
  const old = state.pps;
  pps = clamp(pps, 5, 600);
  const r = tlScroll.getBoundingClientRect();
  const ax = anchorClientX === undefined ? HEAD + state.time * old - tlScroll.scrollLeft : anchorClientX - r.left;
  const tAnchor = (ax - HEAD + tlScroll.scrollLeft) / old;
  state.pps = pps;
  $('#zoom').value = Math.round(pps);
  renderTimeline();
  tlScroll.scrollLeft = Math.max(0, tAnchor * pps - (ax - HEAD));
  drawRuler();
}
function zoomToFit() {
  const d = Math.max(duration(), 5);
  setZoom((tlScroll.clientWidth - HEAD - 40) / d);
  tlScroll.scrollLeft = 0;
}
$('#zoom').addEventListener('input', (e) => setZoom(+e.target.value));
tlScroll.addEventListener('wheel', (e) => {
  if (e.ctrlKey) { e.preventDefault(); setZoom(state.pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX); }
  else if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.target.closest('.lane, #tl-ruler')) {
    e.preventDefault(); tlScroll.scrollLeft += e.deltaY;
  }
}, { passive: false });

// redimensionar a área da linha do tempo
(() => {
  const area = $('#timeline-area');
  const grip = h('div', { style: 'position:absolute;top:-4px;left:0;right:0;height:8px;cursor:ns-resize;z-index:30' });
  area.append(grip);
  let y0 = null, h0 = 0;
  grip.addEventListener('pointerdown', (e) => { y0 = e.clientY; h0 = area.offsetHeight; grip.setPointerCapture(e.pointerId); });
  grip.addEventListener('pointermove', (e) => {
    if (y0 === null) return;
    const v = clamp(h0 - (e.clientY - y0), 160, window.innerHeight - 380);
    document.documentElement.style.setProperty('--tl-h', v + 'px');
  });
  grip.addEventListener('pointerup', () => { y0 = null; });
})();

// ======================================================================
// Operações de edição
// ======================================================================
let lastTransType = 'fade';
function selectTrans(id) {
  state.selTrans = id;
  state.selected = null;
  renderTimeline();
  renderInspector();
  requestDraw();
}
// Aplica uma transição: no corte selecionado, no início do clipe selecionado, ou em todos os cortes da faixa principal
function applyTransition(type, all) {
  lastTransType = type;
  let targets = [];
  if (all) {
    const tr = trackFor('main');
    const list = project.clips.filter((c) => c.trackId === tr.id);
    targets = list.filter((b) => prevAdjacent(b, list));
    if (!targets.length) return toast('A faixa principal não tem cortes entre clipes encostados');
  } else {
    let b = state.selTrans && clipById(state.selTrans);
    if (!b) {
      const c = selClip();
      if (c && prevAdjacent(c)) b = c;
      else if (c) { const n = project.clips.find((o) => prevAdjacent(o) === c); if (n) b = n; }
    }
    if (!b) return toast('Clique no “+” entre dois clipes na linha do tempo (ou selecione um clipe encostado em outro)');
    targets = [b];
  }
  checkpoint();
  for (const b of targets) b.trans = { type, dur: (b.trans && b.trans.dur) || 0.6 };
  if (!all) selectTrans(targets[0].id); else { renderTimeline(); renderInspector(); }
  const b = targets[0];
  seek(Math.max(0, b.start - transDur(prevAdjacent(b), b) / 2 - 0.3));
  play();
  toast(all ? `“${TRANS_NAME[type]}” aplicada em ${targets.length} corte(s)` : `Transição “${TRANS_NAME[type]}” aplicada`);
}
function transTile(type, w = 124, hh = 70) {
  const cv = h('canvas', { width: w * 2, height: hh * 2, style: `width:${w}px;height:${hh}px;border-radius:6px` });
  const ctx = cv.getContext('2d');
  const W = project.width, H = project.height;
  const draw = (p) => {
    const k = Math.max((w * 2) / W, (hh * 2) / H);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.setTransform(k, 0, 0, k, (w * 2 - W * k) / 2, (hh * 2 - H * k) / 2);
    const fx = transFx(type, p);
    const paint = (which, f) => {
      if (!f) return;
      ctx.save();
      if (f.clip) { ctx.beginPath(); f.clip(ctx); ctx.clip(); }
      if (f.blur > 0.3) ctx.filter = `blur(${f.blur * k * 2}px)`;
      ctx.globalAlpha = f.alpha ?? 1;
      ctx.translate(W / 2, H / 2); ctx.rotate(((f.rot || 0) * Math.PI) / 180); ctx.scale(f.scale || 1, f.scale || 1); ctx.translate(-W / 2, -H / 2);
      ctx.translate(f.dx || 0, f.dy || 0);
      const g = ctx.createLinearGradient(0, 0, W, H);
      if (which === 'a') { g.addColorStop(0, '#3d5afe'); g.addColorStop(1, '#00bcd4'); } else { g.addColorStop(0, '#ff6b3d'); g.addColorStop(1, '#ffb23d'); }
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = `bold ${H * 0.45}px Segoe UI`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(which === 'a' ? 'A' : 'B', W / 2, H / 2);
      ctx.restore();
    };
    for (const x of fx.order === 'ba' ? ['b', 'a'] : ['a', 'b']) paint(x, fx[x]);
    if (fx.overlay) { ctx.globalAlpha = clamp(fx.overlay.alpha, 0, 1); ctx.fillStyle = fx.overlay.color; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
  };
  draw(0.5);
  let raf = 0, t0 = 0;
  cv.addEventListener('mouseenter', () => {
    t0 = performance.now();
    const loop = (now) => { const p = (((now - t0) / 1200) % 1.4) / 1.2; draw(Math.min(1, p)); raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
  });
  cv.addEventListener('mouseleave', () => { cancelAnimationFrame(raf); draw(0.5); });
  return cv;
}
function buildTransitionPanel() {
  const grid = $('#trans-grid');
  grid.innerHTML = '';
  for (const [type, name] of TRANSITIONS) {
    grid.append(h('div', { class: 'trans-item', title: name, onclick: () => applyTransition(type, false) }, transTile(type), h('span', {}, name)));
  }
}

function select(id) {
  if (state.selTrans && id !== undefined) { state.selTrans = null; $$('.trans-btn.selected').forEach((e) => e.classList.remove('selected')); if (state.selected === id) renderInspector(); }
  if (state.selected === id) return;
  state.selected = id;
  $$('.clip.selected').forEach((e) => e.classList.remove('selected'));
  if (id) { const e = $(`.clip[data-id="${id}"]`); if (e) e.classList.add('selected'); }
  renderInspector();
  if ($('#panel-filters').classList.contains('active')) Prefs.apply();
window.addEventListener('kineo-theme', () => { drawRuler(); requestDraw(); });
buildFilterPanel();
buildEffectsPanel();
buildSoundsPanel();
  requestDraw();
}

function splitClip(c, t) {
  if (t <= c.start + frameDur() || t >= c.start + c.len - frameDur()) return null;
  const at = t - c.start;
  const b = deep(c);
  b.id = uid();
  b.start = t; b.len = c.len - at;
  if (isMediaClip(c)) b.in = c.in + at * c.speed;
  for (const key of Object.keys(c.kf || {})) {
    const v = valueAt(c, key, at);
    const ks = c.kf[key];
    c.kf[key] = ks.filter((k) => k.t < at - 1e-6).concat([{ t: at, v }]);
    b.kf[key] = [{ t: 0, v }].concat(ks.filter((k) => k.t > at + 1e-6).map((k) => ({ t: k.t - at, v: k.v })));
  }
  c.len = at;
  c.anim = { ...c.anim, out: 'none' }; b.anim = { ...b.anim, in: 'none' };
  b.trans = null;
  c.fadeOut = 0; b.fadeIn = 0;
  project.clips.push(b);
  return b;
}
function splitAtPlayhead() {
  const t = state.time;
  const sc = selClip();
  let targets = sc && t > sc.start && t < sc.start + sc.len ? [sc] : project.clips.filter((c) => t > c.start && t < c.start + c.len);
  if (!targets.length) return toast('Posicione o cursor sobre um clipe para dividir');
  checkpoint();
  let last = null;
  for (const c of targets) last = splitClip(c, t) || last;
  renderTimeline();
  if (last && sc) select(last.id);
}
function deleteSelected(ripple) {
  const c = selClip();
  if (!c) return toast('Selecione um clipe');
  checkpoint();
  project.clips = project.clips.filter((x) => x !== c);
  if (ripple) for (const o of project.clips) if (o.trackId === c.trackId && o.start >= c.start) o.start -= c.len;
  state.selected = null;
  refreshAll();
}
function duplicateSelected() {
  const c = selClip();
  if (!c) return toast('Selecione um clipe');
  checkpoint();
  const d = deep(c);
  d.id = uid();
  d.start = c.start + c.len;
  placeClip(d, trackById(c.trackId));
  project.clips.push(d);
  renderTimeline();
  select(d.id);
}
function detachAudio() {
  const c = selClip();
  if (!c || c.type !== 'video' || !hasSound(c)) return toast('Selecione um clipe de vídeo com som');
  if (c.volume === 0) return toast('O áudio deste clipe já foi separado');
  checkpoint();
  const a = deep(c);
  a.id = uid(); a.type = 'audio'; a.kf = {}; a.anim = { in: 'none', out: 'none', loop: 'none', dur: 0.5 };
  placeClip(a, trackFor('audio'));
  if (!isFree(a.trackId, a.start, a.len, a.id) || a.start !== c.start) {
    a.start = c.start;
    const nt = { id: uid(), kind: 'audio', role: 'extra', name: 'Áudio ' + (project.tracks.filter((t) => t.kind === 'audio').length + 1), hidden: false, muted: false };
    project.tracks.push(nt);
    a.trackId = nt.id;
  }
  project.clips.push(a);
  c.volume = 0;
  renderTimeline();
  select(a.id);
  toast('Áudio separado numa faixa própria');
}

function maybeMatchAspect(m) {
  if (project.clips.some((c) => isVisual(c)) || !(m.type === 'video' || m.type === 'image') || !m.width || !m.height) return;
  const k = 1920 / Math.max(m.width, m.height);
  const W = even(m.width * k), H = even(m.height * k);
  if (W === project.width && H === project.height) return;
  project.width = W; project.height = H;
  layoutPreview();
  toast(`Formato do projeto ajustado ao vídeo: ${W}×${H}`);
}

function addMediaToTimeline(m, opts = {}) {
  if (m.missing) { toast('Arquivo não encontrado: ' + m.name); return null; }
  const wasEmpty = !project.clips.length;
  checkpoint();
  const isAudio = m.type === 'audio';
  let tr = opts.trackId && trackById(opts.trackId);
  if (!tr || (tr.kind === 'audio') !== isAudio) tr = trackFor(isAudio ? 'audio' : opts.asSticker ? 'sticker' : 'main');
  if (tr.role === 'main' || isAudio || m.type === 'video') maybeMatchAspect(m);
  const c = makeClip(m.type, tr.id, opts.start ?? state.time, { mediaId: m.id });
  c.len = m.type === 'image' ? 5 : Math.max(frameDur(), m.duration || 5);
  if (m.type === 'image' && (opts.asSticker || tr.role === 'sticker')) { c.tf.scale = 0.4; c.anim.in = 'pop'; }
  if (opts.start === undefined || !opts.trackId) placeClip(c, tr); else c.trackId = tr.id;
  project.clips.push(c);
  renderTimeline();
  select(c.id);
  if (wasEmpty) zoomToFit();
  return c;
}

const TEXT_DEFAULT = { content: 'Seu texto aqui', font: 'Segoe UI', size: 90, color: '#ffffff', stroke: '#000000', strokeW: 0, bgOn: false, bg: '#000000', bgAlpha: 0.6, bold: true, italic: false, shadow: 'soft', upper: false, maxW: 0.9 };
function addText(preset) {
  checkpoint();
  const u = scaleUnit();
  const text = { ...TEXT_DEFAULT, ...preset.text };
  text.size = Math.round(text.size * u);
  text.strokeW = Math.round((text.strokeW || 0) * u);
  const c = makeClip('text', trackFor('text').id, state.time, { text, len: 3 });
  if (preset.anim) c.anim = { ...c.anim, ...preset.anim };
  placeClip(c, trackFor('text'));
  project.clips.push(c);
  renderTimeline();
  select(c.id);
  setTimeout(() => { const ta = $('#inspector textarea'); if (ta) { ta.focus(); ta.select(); } }, 30);
}
function addSticker(emoji) {
  checkpoint();
  const c = makeClip('sticker', trackFor('sticker').id, state.time, { emoji, len: 3 });
  c.tf.scale = +(0.9 * scaleUnit()).toFixed(2);
  c.anim.in = 'pop';
  placeClip(c, trackFor('sticker'));
  project.clips.push(c);
  renderTimeline();
  select(c.id);
}

function changeSpeed(c, s) {
  s = clamp(+s || 1, 0.1, 10);
  const srcLen = c.len * c.speed;
  const m = mediaById(c.mediaId);
  const ratio = c.speed / s;
  c.speed = s;
  c.len = Math.min(srcLen, m ? m.duration - c.in : srcLen) / s;
  for (const ks of Object.values(c.kf)) for (const k of ks) k.t *= ratio;
  c.fadeIn = Math.min(c.fadeIn, c.len / 2); c.fadeOut = Math.min(c.fadeOut, c.len / 2);
}

// ======================================================================
// Inspetor (painel direito)
// ======================================================================
let inspectorProps = [];
let editing = false;
const collapsed = new Set(JSON.parse(localStorage.getItem('kineo-collapsed') || '["Atalhos"]'));
function beginEdit() { if (!editing) { checkpoint(); editing = true; } }
function endEdit(rerender) { editing = false; renderTimeline(); if (rerender) renderInspector(); requestDraw(); }

function numInput(value, { min, max, step = 1, onInput, onChange, width }) {
  return h('input', { type: 'number', value, min, max, step, style: width ? `width:${width}px` : '',
    oninput: (e) => { const v = parseFloat(e.target.value); if (!isNaN(v)) { beginEdit(); onInput(v); requestDraw(); } },
    onchange: () => { endEdit(); onChange && onChange(); }, onkeydown: (e) => e.stopPropagation() });
}
function selectEl(options, value, onchange) {
  return h('select', { value, onchange: (e) => onchange(e.target.value) }, options.map(([v, l]) => h('option', { value: v }, l)));
}
function sliderRow(label, value, { min, max, step, dec = 2, onInput, suffix }) {
  const num = h('input', { type: 'number', value: (+value).toFixed(dec), min, max, step });
  const rng = h('input', { type: 'range', value, min, max, step });
  rng.oninput = () => { beginEdit(); num.value = (+rng.value).toFixed(dec); onInput(+rng.value); requestDraw(); };
  rng.onchange = () => endEdit();
  num.oninput = () => { const v = parseFloat(num.value); if (!isNaN(v)) { beginEdit(); rng.value = v; onInput(v); requestDraw(); } };
  num.onchange = () => endEdit();
  num.onkeydown = (e) => e.stopPropagation();
  return h('div', { class: 'prop nokf' }, h('label', {}, label), rng, num, suffix ? h('span', { class: 'suffix' }, suffix) : null);
}
const row = (label, ...kids) => h('div', { class: 'row' }, h('label', {}, label), ...kids);
const colorInput = (value, set) => h('input', { type: 'color', value,
  oninput: (e) => { beginEdit(); set(e.target.value); requestDraw(); }, onchange: () => endEdit() });
function iconBtn(name, title, onclick, cls = '') {
  return h('button', { class: 'icon ' + cls, title, onclick }, icon(name));
}
function toggleBtn(label, on, onclick, title) {
  return h('button', { class: 'tg' + (on ? ' on' : ''), title: title || '', onclick }, label);
}
function section(title, ...kids) {
  const d = h('details', { class: 'sec', open: !collapsed.has(title) }, h('summary', {}, title), h('div', { class: 'sec-body' }, ...kids));
  d.addEventListener('toggle', () => {
    if (d.open) collapsed.delete(title); else collapsed.add(title);
    localStorage.setItem('kineo-collapsed', JSON.stringify([...collapsed]));
  });
  return d;
}

function propRow(c, p) {
  const W = project.width, H = project.height;
  const min = p.min ?? (p.key === 'x' ? -W : -H), max = p.max ?? (p.key === 'x' ? W : H);
  const rng = h('input', { type: 'range', min, max, step: p.step });
  const num = h('input', { type: 'number', min, max, step: p.step });
  const kfBtn = h('button', { class: 'kf-btn', title: 'Adicionar/remover keyframe neste ponto' }, icon('diamond', 13));
  const prev = h('button', { title: 'Keyframe anterior' }, icon('chevronLeft', 12));
  const next = h('button', { title: 'Próximo keyframe' }, icon('chevronRight', 12));
  const set = (v) => { beginEdit(); setValue(c, p.key, v, clipTL(c)); requestDraw(); };
  rng.oninput = () => { num.value = (+rng.value).toFixed(p.dec); set(+rng.value); updateKfBtn(); };
  rng.onchange = () => endEdit();
  num.oninput = () => { const v = parseFloat(num.value); if (!isNaN(v)) { rng.value = v; set(v); updateKfBtn(); } };
  num.onchange = () => endEdit();
  num.onkeydown = (e) => e.stopPropagation();
  kfBtn.onclick = () => { checkpoint(); toggleKey(c, p.key, clipTL(c)); renderTimeline(); refreshInspectorValues(true); requestDraw(); };
  const jump = (dir) => {
    const ks = c.kf[p.key] || [];
    const tl = clipTL(c);
    const k = dir < 0 ? [...ks].reverse().find((k) => k.t < tl - 1e-4) : ks.find((k) => k.t > tl + 1e-4);
    if (k) seek(c.start + k.t);
  };
  prev.onclick = () => jump(-1); next.onclick = () => jump(1);
  const updateKfBtn = () => {
    const tl = clipTL(c);
    const has = !!(c.kf[p.key] && c.kf[p.key].length);
    kfBtn.className = 'kf-btn' + (keyAt(c, p.key, tl) ? ' on' : has ? ' has' : '');
  };
  const item = { c, rng, num, update: () => { const v = valueAt(c, p.key, clipTL(c)); rng.value = v; num.value = (+v).toFixed(p.dec); updateKfBtn(); } };
  inspectorProps.push(item);
  item.update();
  return h('div', { class: 'prop' }, h('label', {}, p.label), rng, num, kfBtn, h('div', { class: 'kf-nav' }, prev, next));
}
function refreshInspectorValues(force) {
  const a = document.activeElement;
  for (const it of inspectorProps) {
    if (!force && (a === it.rng || a === it.num)) continue;
    if (!clipById(it.c.id)) continue;
    it.update();
  }
}

const FONTS = ['Segoe UI', 'Arial', 'Arial Black', 'Impact', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Georgia', 'Times New Roman', 'Courier New', 'Comic Sans MS', 'Segoe Print', 'Segoe Script', 'Bahnschrift', 'Consolas', 'Candara', 'Gabriola'];
const BLENDS = [['source-over', 'Normal'], ['multiply', 'Multiplicar'], ['screen', 'Tela'], ['overlay', 'Sobrepor'], ['soft-light', 'Luz suave'],
  ['lighten', 'Clarear'], ['darken', 'Escurecer'], ['difference', 'Diferença'], ['color-dodge', 'Subexpor cor']];

function timeInput(value, onSet) {
  const inp = h('input', { type: 'text', class: 'mono', value: fmt(value), style: 'width:112px',
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); if (e.key === 'Escape') { inp.value = fmt(value); inp.blur(); } },
    onchange: () => {
      const v = parseTime(inp.value);
      if (v === null || v < 0) { inp.value = fmt(value); return toast('Tempo inválido. Use HH:MM:SS'); }
      checkpoint(); onSet(v); renderTimeline(); renderInspector(); requestDraw();
    } });
  return inp;
}

function renderInspector() {
  const box = $('#inspector');
  box.innerHTML = '';
  inspectorProps = [];
  const c = selClip();
  if (!c && state.selTrans && clipById(state.selTrans)) return renderTransInspector(box, clipById(state.selTrans));
  if (!c) return renderProjectSettings(box);
  const typeName = { video: 'Vídeo', audio: 'Áudio', image: 'Imagem', text: c.caption ? 'Legenda' : 'Texto', sticker: 'Figurinha', effect: 'Efeito' }[c.type];
  box.append(h('div', { class: 'insp-head' },
    h('div', { class: 'insp-title' }, h('span', { class: 'chip t-' + (c.caption ? 'caption' : c.type) }, typeName), h('span', { class: 'name', title: clipLabel(c) }, clipLabel(c))),
    h('div', { class: 'insp-actions' },
      iconBtn('scissors', 'Dividir no cursor (S)', splitAtPlayhead),
      iconBtn('copy', 'Duplicar (Ctrl+D)', duplicateSelected),
      c.type === 'video' ? iconBtn('snowflake', 'Congelar quadro (F)', freezeFrame) : null,
      iconBtn('trash', 'Excluir (Delete)', () => deleteSelected(false)))));

  // ---- Tempo
  box.append(section('Tempo',
    row('Início', timeInput(c.start, (v) => { c.start = v; }), iconBtn('chevronRight', 'Ir para o início do clipe', () => seek(c.start))),
    row('Fim', h('span', { class: 'mono' }, fmt(c.start + c.len)), iconBtn('chevronRight', 'Ir para o fim do clipe', () => seek(c.start + c.len - frameDur()))),
    row('Duração', isMediaClip(c) ? h('span', { class: 'mono' }, fmt(c.len)) : timeInput(c.len, (v) => { c.len = Math.max(0.1, v); })),
    isMediaClip(c) ? row('Original', h('span', { class: 'mono muted' }, `${fmt(c.in)} → ${fmt(c.in + c.len * c.speed)}`)) : null));

  // ---- Transição de entrada
  if (isVisual(c) && prevAdjacent(c)) {
    box.append(section('Transição de entrada',
      row('Tipo', selectEl([['none', 'Nenhuma'], ...TRANSITIONS], hasTrans(c) ? c.trans.type : 'none', (v) => {
        checkpoint(); c.trans = v === 'none' ? null : { ...(c.trans || {}), type: v, dur: (c.trans && c.trans.dur) || 0.6 }; if (v !== 'none') lastTransType = v;
        renderTimeline(); renderInspector(); requestDraw();
      })),
      hasTrans(c) ? sliderRow('Duração', c.trans.dur || 0.6, { min: 0.1, max: 3, step: 0.05, dec: 2, suffix: 's', onInput: (v) => { c.trans.dur = v; } }) : null));
  }

  if (c.type === 'effect') renderEffectInspector(box, c);

  // ---- Texto
  if (c.type === 'text') {
    const tx = c.text;
    const upd = (fn) => { checkpoint(); fn(); requestDraw(); renderTimeline(); renderInspector(); };
    const ta = h('textarea', { rows: 3, oninput: (e) => { beginEdit(); tx.content = e.target.value; requestDraw(); }, onchange: () => endEdit(), onkeydown: (e) => e.stopPropagation() });
    ta.value = tx.content;
    box.append(section('Texto', ta,
      row('Fonte', selectEl(FONTS.map((f) => [f, f]), tx.font, (v) => upd(() => { tx.font = v; }))),
      sliderRow('Tamanho', tx.size, { min: 8, max: 600, step: 1, dec: 0, onInput: (v) => { tx.size = v; } }),
      row('Estilo',
        toggleBtn(h('b', {}, 'N'), tx.bold, () => upd(() => { tx.bold = !tx.bold; }), 'Negrito'),
        toggleBtn(h('i', {}, 'I'), tx.italic, () => upd(() => { tx.italic = !tx.italic; }), 'Itálico'),
        toggleBtn('AA', tx.upper, () => upd(() => { tx.upper = !tx.upper; }), 'Maiúsculas'),
        colorInput(tx.color, (v) => { tx.color = v; })),
      row('Contorno', colorInput(tx.stroke, (v) => { tx.stroke = v; }), numInput(tx.strokeW, { min: 0, max: 60, width: 64, onInput: (v) => { tx.strokeW = v; } })),
      row('Fundo', h('input', { type: 'checkbox', checked: tx.bgOn, onchange: (e) => upd(() => { tx.bgOn = e.target.checked; }) }),
        colorInput(tx.bg, (v) => { tx.bg = v; }),
        numInput(Math.round((tx.bgAlpha ?? 0.6) * 100), { min: 0, max: 100, width: 64, onInput: (v) => { tx.bgAlpha = clamp(v / 100, 0, 1); } }), h('span', { class: 'suffix' }, '%')),
      row('Sombra', selectEl([['none', 'Nenhuma'], ['soft', 'Suave'], ['glow', 'Brilho neon']], tx.shadow, (v) => upd(() => { tx.shadow = v; }))),
      sliderRow('Largura máx.', Math.round((tx.maxW || 0.9) * 100), { min: 10, max: 100, step: 1, dec: 0, suffix: '%', onInput: (v) => { tx.maxW = v / 100; } }),
      row('Karaokê', h('input', { type: 'checkbox', checked: !!tx.karaoke, title: 'Destaca a palavra que está sendo falada', onchange: (e) => upd(() => { tx.karaoke = e.target.checked; tx.hl = tx.hl || '#ffe21f'; }) }),
        tx.karaoke ? colorInput(tx.hl || '#ffe21f', (v) => { tx.hl = v; }) : h('span', { class: 'muted small' }, 'destaca a palavra falada')),
      c.caption ? h('button', { class: 'wide', onclick: () => {
        checkpoint();
        for (const o of project.clips) if (o.caption && o !== c) { o.text = { ...deep(tx), content: o.text.content }; o.tf = deep(c.tf); o.anim = deep(c.anim); o.look = deep(c.look || null); }
        requestDraw(); renderTimeline(); toast('Estilo aplicado a todas as legendas');
      } }, 'Aplicar estilo a todas as legendas') : null));
  }

  // ---- Velocidade
  if (isMediaClip(c)) {
    const sp = h('div', { class: 'seg' });
    for (const s of [0.25, 0.5, 1, 1.5, 2, 3, 4]) {
      sp.append(h('button', { class: Math.abs(c.speed - s) < 1e-6 ? 'on' : '', onclick: () => { checkpoint(); changeSpeed(c, s); renderTimeline(); renderInspector(); requestDraw(); } }, s + '×'));
    }
    box.append(section('Velocidade', sp,
      row('Personalizada', numInput(c.speed, { min: 0.1, max: 10, step: 0.05, width: 80, onInput: (v) => changeSpeed(c, v), onChange: () => renderInspector() }), h('span', { class: 'suffix' }, '×'))));
  }

  // ---- Som
  if (hasSound(c)) {
    box.append(section('Som',
      sliderRow('Volume', Math.round(c.volume * 100), { min: 0, max: 200, step: 1, dec: 0, suffix: '%', onInput: (v) => { c.volume = v / 100; } }),
      sliderRow('Fade entrada', c.fadeIn, { min: 0, max: Math.min(5, c.len / 2), step: 0.1, dec: 1, suffix: 's', onInput: (v) => { c.fadeIn = v; } }),
      sliderRow('Fade saída', c.fadeOut, { min: 0, max: Math.min(5, c.len / 2), step: 0.1, dec: 1, suffix: 's', onInput: (v) => { c.fadeOut = v; } }),
      c.volume > 1 ? h('div', { class: 'muted small' }, 'Acima de 100% vale na exportação; a prévia toca no máximo 100%.') : null,
      c.type === 'video' ? h('button', { class: 'wide', onclick: detachAudio }, 'Separar áudio do vídeo') : null));
  }

  if (isVisual(c)) {
    // ---- Transformar
    box.append(section('Transformar e keyframes',
      ...TPROPS.map((p) => propRow(c, p)),
      row('Suavização', selectEl([['smooth', 'Suave'], ['linear', 'Linear'], ['in', 'Acelerando'], ['out', 'Desacelerando']], c.ease, (v) => { checkpoint(); c.ease = v; requestDraw(); })),
      row('Espelhar',
        toggleBtn('Horizontal', c.flipH, () => { checkpoint(); c.flipH = !c.flipH; requestDraw(); renderInspector(); }),
        toggleBtn('Vertical', c.flipV, () => { checkpoint(); c.flipV = !c.flipV; requestDraw(); renderInspector(); })),
      h('div', { class: 'btn-row' },
        h('button', { onclick: () => {
          checkpoint(); const tl = clipTL(c);
          for (const p of TPROPS) if (!keyAt(c, p.key, tl)) toggleKey(c, p.key, tl);
          renderTimeline(); refreshInspectorValues(true);
        } }, 'Keyframe em tudo'),
        h('button', { onclick: () => {
          checkpoint(); const tl = clipTL(c);
          for (const p of TPROPS) { if (c.kf[p.key]) { c.tf[p.key] = valueAt(c, p.key, tl); delete c.kf[p.key]; } }
          renderTimeline(); refreshInspectorValues(true); requestDraw();
        } }, 'Limpar keyframes'),
        h('button', { onclick: () => { checkpoint(); c.tf = { x: 0, y: 0, scale: c.type === 'sticker' ? 0.9 * scaleUnit() : 1, rotation: 0, opacity: 1 }; c.kf = {}; c.flipH = c.flipV = false; renderTimeline(); renderInspector(); requestDraw(); } }, 'Resetar'))));

    // ---- Cor e efeitos
    const lk = () => (c.look = c.look || {});
    const lookSlider = (label, key, min, max, suffix) => sliderRow(label, (c.look && c.look[key]) ?? LOOK_DEFAULT[key], { min, max, step: 1, dec: 0, suffix, onInput: (v) => { lk()[key] = v; } });
    box.append(section('Cor e efeitos',
      row('Filtro', selectEl(LOOKS.map(([id, name]) => [id, name]), (c.look && c.look.preset) || 'none', (v) => { checkpoint(); applyLook(c, v); requestDraw(); renderInspector(); })),
      lookSlider('Brilho', 'brightness', 0, 200, '%'),
      lookSlider('Contraste', 'contrast', 0, 200, '%'),
      lookSlider('Saturação', 'saturate', 0, 300, '%'),
      lookSlider('Matiz', 'hue', -180, 180, '°'),
      lookSlider('Sépia', 'sepia', 0, 100, '%'),
      lookSlider('Preto e branco', 'grayscale', 0, 100, '%'),
      lookSlider('Desfoque', 'blur', 0, 40, 'px'),
      lookSlider('Vinheta', 'vignette', 0, 100, '%'),
      (c.type === 'video' || c.type === 'image') ? lookSlider('Cantos', 'radius', 0, 50, '%') : null,
      row('Mistura', selectEl(BLENDS, c.blend || 'source-over', (v) => { checkpoint(); c.blend = v; requestDraw(); })),
      h('div', { class: 'btn-row' },
        h('button', { onclick: () => { checkpoint(); c.look = null; c.blend = 'source-over'; requestDraw(); renderInspector(); } }, 'Limpar'),
        h('button', { onclick: () => {
          checkpoint();
          for (const o of project.clips) if (o !== c && (o.type === 'video' || o.type === 'image') && (c.type === 'video' || c.type === 'image')) o.look = deep(c.look || null);
          requestDraw(); toast('Cor aplicada a todos os vídeos e imagens');
        } }, 'Aplicar a todos os vídeos'))));

    // ---- Animações
    const an = c.anim;
    const setAnim = (k, v) => { checkpoint(); an[k] = v; requestDraw(); };
    box.append(section('Animações',
      row('Entrada', selectEl(ANIM_IN, an.in, (v) => setAnim('in', v))),
      row('Saída', selectEl(ANIM_OUT, an.out, (v) => setAnim('out', v))),
      row('Contínua', selectEl(ANIM_LOOP, an.loop, (v) => setAnim('loop', v))),
      sliderRow('Duração', an.dur, { min: 0.1, max: 3, step: 0.05, dec: 2, suffix: 's', onInput: (v) => { an.dur = v; } }),
      h('button', { class: 'wide', onclick: () => { pause(); seek(c.start); play(); } }, 'Ver animação')));
  }
}

function renderTransInspector(box, b) {
  const a = prevAdjacent(b);
  if (!a) { state.selTrans = null; return renderProjectSettings(box); }
  box.append(h('div', { class: 'insp-head' },
    h('div', { class: 'insp-title' }, h('span', { class: 'chip t-trans' }, 'Transição'), h('span', { class: 'name mono' }, fmt(b.start))),
    h('div', { class: 'insp-actions' }, iconBtn('play', 'Ver transição', () => { seek(Math.max(0, b.start - transDur(a, b) / 2 - 0.5)); play(); }))));
  box.append(h('div', { class: 'muted small', style: 'margin:0 0 10px' }, `${clipLabel(a).slice(0, 26)}  →  ${clipLabel(b).slice(0, 26)}`));
  const grid = h('div', { class: 'trans-grid small' });
  for (const [type, name] of [['none', 'Nenhuma'], ...TRANSITIONS]) {
    const on = (hasTrans(b) ? b.trans.type : 'none') === type;
    grid.append(h('div', { class: 'trans-item' + (on ? ' active' : ''), title: name, onclick: () => {
      checkpoint();
      b.trans = type === 'none' ? null : { ...(b.trans || {}), type, dur: (b.trans && b.trans.dur) || 0.6 };
      if (type !== 'none') { lastTransType = type; seek(Math.max(0, b.start - transDur(a, b) / 2 - 0.3)); play(); }
      renderTimeline(); renderInspector(); requestDraw();
    } }, type === 'none' ? h('div', { class: 'none-tile' }, '∅') : transTile(type, 70, 40), h('span', {}, name)));
  }
  box.append(grid);
  if (hasTrans(b)) {
    box.append(section('Ajustes',
      sliderRow('Duração', b.trans.dur || 0.6, { min: 0.1, max: 3, step: 0.05, dec: 2, suffix: 's', onInput: (v) => { b.trans.dur = v; } }),
      row('Misturar áudio', h('input', { type: 'checkbox', checked: b.trans.audio !== false, onchange: (e) => { checkpoint(); b.trans.audio = e.target.checked; } }),
        h('span', { class: 'muted small' }, 'crossfade do som no corte')),
      h('div', { class: 'muted small' }, `Duração efetiva: ${transDur(a, b).toFixed(2)} s`),
      h('button', { class: 'wide', onclick: () => applyTransition(b.trans.type, true) }, 'Aplicar em todos os cortes')));
  }
}

const RES_PRESETS = [
  ['1920x1080', '16:9 · Full HD 1920×1080'], ['1280x720', '16:9 · HD 1280×720'], ['2560x1440', '16:9 · 2K 2560×1440'], ['3840x2160', '16:9 · 4K 3840×2160'],
  ['1080x1920', '9:16 · Reels/TikTok/Shorts 1080×1920'], ['720x1280', '9:16 · 720×1280'], ['2160x3840', '9:16 · 4K 2160×3840'],
  ['1080x1080', '1:1 · Quadrado 1080×1080'], ['1080x1350', '4:5 · Feed 1080×1350'], ['1440x1080', '4:3 · 1440×1080'], ['2560x1080', '21:9 · Cinema 2560×1080'],
];
function setResolution(w, hh, rescale) {
  w = even(clamp(Math.round(w) || 0, 16, 8192)); hh = even(clamp(Math.round(hh) || 0, 16, 8192));
  if (w === project.width && hh === project.height) return;
  checkpoint();
  if (rescale) {
    const fx = w / project.width, fy = hh / project.height, fs = Math.min(w, hh) / Math.min(project.width, project.height);
    for (const c of project.clips) {
      c.tf.x *= fx; c.tf.y *= fy;
      for (const k of c.kf.x || []) k.v *= fx;
      for (const k of c.kf.y || []) k.v *= fy;
      if (c.type === 'sticker') { c.tf.scale *= fs; for (const k of c.kf.scale || []) k.v *= fs; }
      if (c.type === 'text') { c.text.size = Math.max(4, Math.round(c.text.size * fs)); c.text.strokeW = Math.round((c.text.strokeW || 0) * fs); }
    }
  }
  project.width = w; project.height = hh;
  layoutPreview(); renderInspector(); requestDraw();
  toast(`Resolução do projeto: ${w}×${hh}`);
}

function renderProjectSettings(box) {
  box.append(h('div', { class: 'insp-head' }, h('div', { class: 'insp-title' }, h('span', { class: 'chip' }, 'Projeto'), h('span', { class: 'name' }, `${project.width}×${project.height} · ${project.fps} fps`))));
  const cur = `${project.width}x${project.height}`;
  const opts = [...RES_PRESETS];
  if (!opts.some(([v]) => v === cur)) opts.unshift([cur, `Personalizada · ${project.width}×${project.height}`]);
  const rescale = h('input', { type: 'checkbox', checked: true });
  const wIn = h('input', { type: 'number', value: project.width, min: 16, max: 8192, step: 2, style: 'width:76px', onkeydown: (e) => e.stopPropagation() });
  const hIn = h('input', { type: 'number', value: project.height, min: 16, max: 8192, step: 2, style: 'width:76px', onkeydown: (e) => e.stopPropagation() });
  const lock = h('input', { type: 'checkbox', title: 'Manter proporção' });
  const ratio = project.width / project.height;
  wIn.oninput = () => { if (lock.checked) hIn.value = even(+wIn.value / ratio); };
  hIn.oninput = () => { if (lock.checked) wIn.value = even(+hIn.value * ratio); };
  box.append(section('Formato e resolução',
    row('Predefinição', selectEl(opts, cur, (v) => { const [w, hh] = v.split('x').map(Number); setResolution(w, hh, rescale.checked); })),
    row('Tamanho', wIn, h('span', { class: 'muted' }, '×'), hIn, h('button', { onclick: () => setResolution(+wIn.value, +hIn.value, rescale.checked) }, 'Aplicar')),
    row('', h('label', { class: 'check' }, lock, 'Manter proporção')),
    row('', h('label', { class: 'check' }, rescale, 'Ajustar textos e posições')),
    row('Quadros/s', selectEl([['24', '24'], ['25', '25'], ['30', '30'], ['50', '50'], ['60', '60']].map(([v, l]) => [v, l + ' fps']), String(project.fps), (v) => {
      checkpoint(); project.fps = +v; layoutPreview(); renderInspector();
    })),
    row('Fundo', colorInput(project.bg, (v) => { project.bg = v; })),
    row('Duração', h('span', { class: 'mono' }, fmt(duration())))));
  const keys = [['Espaço', 'Reproduzir / pausar'], ['S', 'Dividir no cursor'], ['F', 'Congelar quadro'], ['Delete', 'Excluir clipe'], ['Shift+Delete', 'Excluir e fechar espaço'],
    ['Ctrl+D', 'Duplicar'], ['Ctrl+Z / Ctrl+Y', 'Desfazer / refazer'], ['← / →', 'Quadro anterior / próximo'], ['Shift+← / →', '1 segundo'],
    ['K', 'Keyframe em tudo'], ['Ctrl+roda', 'Zoom na linha do tempo'], ['Roda na prévia', 'Escala do item'], ['Ctrl+S', 'Salvar'], ['Ctrl+Shift+S', 'Salvar como'], ['Ctrl+E', 'Exportar'], ['Ctrl+I', 'Importar mídia']];
  box.append(section('Atalhos', h('div', { class: 'keys' }, keys.flatMap(([k, d]) => [h('kbd', {}, k), h('span', {}, d)]))));
  box.append(h('div', { class: 'muted small', style: 'margin-top:12px' }, 'Selecione um clipe para editar velocidade, som, keyframes, cor e animações.'));
}
// ======================================================================
// Biblioteca de mídia
// ======================================================================
async function importPaths(paths) {
  const added = [];
  for (const p of paths) {
    const existing = project.media.find((m) => m.path === p);
    if (existing) { added.push(existing); continue; }
    toast('Importando ' + p.split(/[\\/]/).pop() + '…', 60000);
    try {
      const info = await api.probe(p);
      if (info.type === 'unknown') { toast('Formato não suportado: ' + info.name); continue; }
      const m = { id: uid(), ...info };
      project.media.push(m);
      added.push(m);
    } catch (e) { toast('Erro ao importar: ' + e.message); }
  }
  if (added.length) { toast(`${added.length} arquivo(s) pronto(s)`); markDirty(); }
  renderMedia();
  return added;
}
function renderMedia() {
  const list = $('#media-list');
  list.innerHTML = '';
  if (!project.media.length) {
    list.append(h('div', { class: 'empty', style: 'grid-column:1/-1;cursor:pointer', onclick: () => ACTIONS.import() }, icon('upload', 26), h('div', {}, 'Arraste vídeos, áudios ou imagens para cá')));
    return;
  }
  for (const m of project.media) {
    const thumb = h('div', { class: 'thumb' + (m.type === 'audio' ? ' audio' : '') });
    if (m.type === 'audio') { if (m.wave) thumb.style.backgroundImage = `url("${mediaURL(m.wave)}")`; else thumb.append(icon('music', 22)); }
    else if (m.thumb) thumb.style.backgroundImage = `url("${mediaURL(m.thumb)}")`;
    else thumb.append(icon('film', 22));
    const item = h('div', { class: 'media-item' + (m.missing ? ' missing' : ''), draggable: 'true', title: m.path },
      thumb,
      h('div', { class: 'meta' }, icon(m.type === 'audio' ? 'music' : m.type === 'image' ? 'image' : 'film', 11), h('span', {}, m.name)),
      m.type !== 'image' ? h('div', { class: 'dur' }, fmt(m.duration, 0)) : null,
      h('button', { class: 'add', title: 'Adicionar à linha do tempo', onclick: (e) => { e.stopPropagation(); addMediaToTimeline(m); } }, icon('plus', 13)),
      h('button', { class: 'rm', title: 'Remover do projeto', onclick: (e) => { e.stopPropagation(); removeMedia(m); } }, icon('x', 12)));
    item.addEventListener('dblclick', () => addMediaToTimeline(m));
    item.addEventListener('dragstart', (e) => { e.dataTransfer.setData('application/x-media', m.id); e.dataTransfer.effectAllowed = 'copy'; });
    list.append(item);
  }
}
async function removeMedia(m) {
  const n = project.clips.filter((c) => c.mediaId === m.id).length;
  if (n) {
    const r = await askChoice('Remover mídia', `“${m.name}” está em ${n} clipe(s). Remover também os clipes?`, [['cancel', 'Cancelar'], ['ok', 'Remover', true]]);
    if (r !== 'ok') return;
  }
  checkpoint();
  project.clips = project.clips.filter((c) => c.mediaId !== m.id);
  project.media = project.media.filter((x) => x !== m);
  afterProjectChange();
}

// Arquivos arrastados do Windows para a janela
document.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); document.body.classList.add('dragging-files'); } });
document.addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('dragging-files'); });
document.addEventListener('drop', async (e) => {
  document.body.classList.remove('dragging-files');
  if (!e.dataTransfer.files.length) return;
  e.preventDefault();
  const paths = [...e.dataTransfer.files].map((f) => api.pathForFile(f)).filter(Boolean);
  const added = await importPaths(paths);
  if (added.length && !project.clips.length) for (const m of added) addMediaToTimeline(m);
});

// ======================================================================
// Textos e figurinhas
// ======================================================================
const TEXT_PRESETS = [
  { name: 'Texto simples', text: { content: 'Texto simples', font: 'Segoe UI', size: 90, shadow: 'soft' } },
  { name: 'Título', text: { content: 'TÍTULO', font: 'Impact', size: 160, strokeW: 8, stroke: '#000000', shadow: 'soft' }, anim: { in: 'pop', out: 'fade' } },
  { name: 'Contorno amarelo', text: { content: 'Uau!', font: 'Arial Black', size: 120, color: '#ffe21f', strokeW: 9, stroke: '#000000', shadow: 'none' }, anim: { in: 'zoomout', loop: 'pulse' } },
  { name: 'Com fundo', text: { content: 'Com fundo', font: 'Segoe UI', size: 80, bgOn: true, bg: '#000000', bgAlpha: 0.7, shadow: 'none' }, anim: { in: 'up' } },
  { name: 'Neon', text: { content: 'Neon', font: 'Segoe Script', size: 120, color: '#ff5ce1', glow: '#ff2fd0', shadow: 'glow', bold: true }, anim: { in: 'fade', loop: 'pulse' } },
  { name: 'Máquina de escrever', text: { content: 'Era uma vez...', font: 'Courier New', size: 84, shadow: 'soft' }, anim: { in: 'type', dur: 1.5 } },
  { name: 'Destaque', text: { content: 'DESTAQUE', font: 'Bahnschrift', size: 100, color: '#111111', bgOn: true, bg: '#ffe21f', bgAlpha: 1, shadow: 'none' }, anim: { in: 'left', out: 'right' } },
  { name: 'Elegante', text: { content: 'Elegante', font: 'Georgia', size: 110, italic: true, bold: false, shadow: 'soft' }, anim: { in: 'fade', out: 'fade', dur: 0.8 } },
];
function presetTile(tx, label, w = 130, hh = 62) {
  const cv = h('canvas', { width: w * 2, height: hh * 2, style: `width:${w}px;height:${hh}px` });
  const ctx = cv.getContext('2d');
  const t = { ...TEXT_DEFAULT, ...tx, content: label || tx.content };
  const L = layoutText(t);
  const k = Math.min((w * 2 * 0.85) / L.w, (hh * 2 * 0.8) / L.h);
  ctx.translate(w, hh); ctx.scale(k, k);
  drawText(ctx, t, L, 1);
  return cv;
}
function buildTextPanel() {
  const grid = $('#text-presets');
  for (const p of TEXT_PRESETS) grid.append(h('div', { class: 'preset', title: p.name, onclick: () => addText(p) }, presetTile({ ...p.text, size: 100 })));
}
const STICKERS = {
  'Reações': '😀😂🤣😍🥰😎🤩🥳😮😱🤯😡😭🥺😴🤔🙄😏🤫🤡',
  'Gestos': '👍👎👏🙌🙏💪✌️🤞👌🤙👋☝️👇👉🫶',
  'Símbolos': '❤️🔥⭐✨💯💥💫⚡🎉🎊🏆✅❌⚠️❓❗💡💰📌🔔🎯',
  'Objetos': '🎬📸🎵🎤🎧📱💻🎮⏰🎁🍕🍔☕🍿🚀🌈☀️🌙⚽🏀',
  'Setas': '⬆️⬇️⬅️➡️↗️↘️↙️↖️🔄🔝🆕🆗🆒🆓',
};
function buildStickerPanel() {
  const grid = $('#sticker-grid');
  for (const [cat, str] of Object.entries(STICKERS)) {
    grid.append(h('h4', {}, cat));
    for (const em of [...new Intl.Segmenter().segment(str)].map((s) => s.segment)) {
      grid.append(h('div', { class: 'sticker', title: 'Adicionar figurinha', onclick: () => addSticker(em) }, em));
    }
  }
}

// ======================================================================
// Legendas automáticas
// ======================================================================
const CAPTION_STYLES = [
  { id: 'classic', name: 'Clássico', text: { font: 'Arial Black', size: 66, color: '#ffffff', stroke: '#000000', strokeW: 7, shadow: 'soft' } },
  { id: 'box', name: 'Caixa', text: { font: 'Segoe UI', size: 60, color: '#ffffff', bgOn: true, bg: '#000000', bgAlpha: 0.72, shadow: 'none' } },
  { id: 'yellow', name: 'Amarelo', text: { font: 'Impact', size: 78, color: '#ffe21f', stroke: '#000000', strokeW: 7, bold: false, shadow: 'soft', upper: true } },
  { id: 'neon', name: 'Neon', text: { font: 'Segoe UI', size: 64, color: '#7df9ff', glow: '#00d5ff', shadow: 'glow' } },
  { id: 'karaoke', name: 'Karaokê', text: { font: 'Arial Black', size: 70, color: '#ffffff', stroke: '#000000', strokeW: 8, shadow: 'soft', upper: true, karaoke: true, hl: '#3dff8b' } },
  { id: 'pop', name: 'Pop', text: { font: 'Bahnschrift', size: 70, color: '#ffffff', stroke: '#7b2cff', strokeW: 8, shadow: 'soft', upper: true }, anim: { in: 'pop', dur: 0.2 } },
  { id: 'clean', name: 'Discreto', text: { font: 'Segoe UI', size: 52, color: '#ffffff', bold: false, shadow: 'soft' } },
];
let capStyle = CAPTION_STYLES[0];
function buildCaptionPanel() {
  const grid = $('#cap-styles');
  for (const s of CAPTION_STYLES) {
    const el = h('div', { class: 'preset' + (s === capStyle ? ' active' : ''), title: s.name, onclick: () => {
      capStyle = s; $$('#cap-styles .preset').forEach((x) => x.classList.remove('active')); el.classList.add('active');
    } }, presetTile({ ...s.text, size: 100 }, s.name, 120, 44));
    grid.append(el);
  }
  $('#cap-words').oninput = (e) => { $('#cap-words-val').textContent = e.target.value; };
  $('#cap-go').onclick = generateCaptions;
  $('#cap-clear').onclick = () => {
    if (!project.clips.some((c) => c.caption)) return toast('Não há legendas automáticas');
    checkpoint(); project.clips = project.clips.filter((c) => !c.caption); afterProjectChange(); toast('Legendas removidas');
  };
  $('#cap-srt').onclick = exportSRT;
  api.onCaptionProgress((m) => {
    if (m.stage === 'download') setCapStatus(`Baixando modelo de IA (só na primeira vez)… ${m.pct}%`, m.pct);
    else if (m.stage === 'transcribe') setCapStatus(capStatusPrefix + 'Ouvindo e transcrevendo a fala…', null);
  });
}
// Exporta as legendas (e textos marcados como legenda) em .srt para YouTube etc.
async function exportSRT() {
  const caps = project.clips.filter((c) => c.caption).sort((a, b) => a.start - b.start);
  if (!caps.length) return toast('Gere as legendas automáticas primeiro');
  const ts = (t) => fmt(t, 3).replace('.', ',');
  const srt = caps.map((c, i) => `${i + 1}\n${ts(c.start)} --> ${ts(c.start + c.len)}\n${c.text.content}\n`).join('\n');
  const base = projectPath ? projectPath.split(/[\\/]/).pop().replace(/\.(kineo|cfproj)$/, '') : 'legendas';
  const p = await api.saveDialog({ title: 'Salvar legendas', defaultName: base + '.srt', filters: [{ name: 'Legendas SRT', extensions: ['srt'] }] });
  if (!p) return;
  await api.writeFile(p, srt);
  toast(`${caps.length} legendas salvas em .srt`);
}
let capStatusPrefix = '';
let capTimer = null;
function setCapStatus(msg, pct) {
  const st = $('#cap-status');
  st.classList.remove('hidden');
  $('.msg', st).textContent = msg;
  const bar = $('.bar > div', st);
  clearInterval(capTimer);
  if (pct === null) {
    let v = 5;
    capTimer = setInterval(() => { v = v + (95 - v) * 0.02; bar.style.width = v + '%'; }, 300);
  } else bar.style.width = pct + '%';
}
const JUNK = /(amara\.org|legendas pela comunidade|obrigado por assistir|subtitles by|^\s*[\[(].*[\])]\s*$|^[\s.…,!?-]*$)/i;
function chunkSegment(seg, maxWords) {
  const words = seg.text.split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const n = Math.ceil(words.length / maxWords);
  const per = Math.ceil(words.length / n);
  const groups = [];
  for (let i = 0; i < words.length; i += per) groups.push(words.slice(i, i + per).join(' '));
  const chars = groups.reduce((s, g) => s + g.length, 0);
  const dur = seg.end - seg.start;
  let t = seg.start;
  return groups.map((g) => { const d = (dur * g.length) / chars; const r = { text: g, start: t, end: t + d }; t += d; return r; });
}
async function generateCaptions() {
  if (state.exporting) return;
  let clips;
  if ($('#cap-source').value === 'selected') {
    const c = selClip();
    if (!c || !hasSound(c)) return toast('Selecione na linha do tempo um clipe de vídeo/áudio com som');
    clips = [c];
  } else {
    clips = project.clips.filter((c) => hasSound(c) && c.volume > 0 && !trackById(c.trackId).muted);
    if (!clips.length) clips = project.clips.filter(hasSound);
  }
  if (!clips.length) return toast('Nenhum clipe com áudio na linha do tempo');
  const btn = $('#cap-go');
  btn.disabled = true;
  pause();
  const model = $('#cap-model').value, language = $('#cap-lang').value, maxWords = +$('#cap-words').value;
  const results = [];
  try {
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i];
      const m = mediaById(c.mediaId);
      capStatusPrefix = clips.length > 1 ? `Clipe ${i + 1}/${clips.length}: ` : '';
      setCapStatus(capStatusPrefix + 'Preparando áudio…', null);
      const segs = await api.transcribe({ file: m.path, start: c.in, end: c.in + c.len * c.speed, model, language });
      const srcLen = c.len * c.speed;
      for (const s of segs) {
        if (!s.text || JUNK.test(s.text)) continue;
        const seg = { text: s.text, start: s.start ?? 0, end: s.end ?? srcLen };
        if (seg.end <= seg.start) seg.end = Math.min(srcLen, seg.start + 2);
        for (const ch of chunkSegment(seg, maxWords)) {
          const a = c.start + ch.start / c.speed, b = Math.min(c.start + c.len, c.start + ch.end / c.speed);
          if (b - a > 0.05) results.push({ text: ch.text, start: a, end: b });
        }
      }
    }
    checkpoint();
    if ($('#cap-replace').checked) project.clips = project.clips.filter((c) => !c.caption);
    const tr = trackFor('caption');
    const u = scaleUnit();
    const pos = $('#cap-pos').value;
    const y = pos === 'bottom' ? project.height * 0.32 : pos === 'top' ? -project.height * 0.32 : 0;
    results.sort((a, b) => a.start - b.start);
    for (let i = 0; i < results.length; i++) {
      const r = results[i];
      const next = results[i + 1];
      const end = next ? Math.min(r.end, next.start) : r.end;
      if (end - r.start < 0.05) continue;
      const text = { ...TEXT_DEFAULT, ...capStyle.text, content: r.text, maxW: 0.82 };
      if ($('#cap-karaoke').checked) { text.karaoke = true; text.hl = text.hl || '#ffe21f'; }
      text.size = Math.round(text.size * u); text.strokeW = Math.round((text.strokeW || 0) * u);
      const c = makeClip('text', tr.id, r.start, { len: end - r.start, text, caption: true });
      c.tf.y = Math.round(y);
      if (capStyle.anim) c.anim = { ...c.anim, ...capStyle.anim };
      project.clips.push(c);
    }
    refreshAll();
    clearInterval(capTimer);
    $('.bar > div', $('#cap-status')).style.width = '100%';
    $('#cap-status .msg').textContent = results.length ? `✔ ${results.length} legendas criadas. Clique numa para editar o texto ou o estilo.` : 'Nenhuma fala foi detectada.';
  } catch (e) {
    clearInterval(capTimer);
    $('#cap-status .msg').textContent = 'Erro: ' + String(e.message || e).replace(/^Error invoking remote method 'transcribe': /, '').slice(0, 300);
  } finally {
    btn.disabled = false;
  }
}

// ======================================================================
// Exportação
// ======================================================================
let exportCancel = false;
const EXPORT_FORMATS = [
  ['mp4', 'MP4 · H.264 (funciona em tudo)', 'mp4', 'Vídeo MP4'],
  ['hevc', 'MP4 · H.265 (arquivo menor)', 'mp4', 'Vídeo MP4'],
  ['webm', 'WebM · VP9 (web)', 'webm', 'Vídeo WebM'],
  ['prores', 'MOV · ProRes (edição profissional)', 'mov', 'Vídeo MOV'],
  ['gif', 'GIF animado', 'gif', 'GIF'],
  ['mp3', 'Só áudio · MP3', 'mp3', 'Áudio MP3'],
  ['wav', 'Só áudio · WAV', 'wav', 'Áudio WAV'],
];
async function exportVideo() {
  if (state.exporting) return;
  if (!project.clips.length) return toast('A linha do tempo está vazia');
  pause();
  const W = project.width, H = project.height;
  const short = Math.min(W, H);
  const opts = [['1', `Original · ${W}×${H}`]];
  for (const p of [2160, 1440, 1080, 720, 480, 360]) {
    if (Math.abs(p - short) < 2) continue;
    opts.push([String(p / short), `${p}p · ${even((W * p) / short)}×${even((H * p) / short)}`]);
  }
  opts.push(['custom', 'Personalizada…']);
  const choice = await new Promise((resolve) => {
    showModal((box) => {
      const fmtSel = selectEl(EXPORT_FORMATS.map(([v, l]) => [v, l]), 'mp4', () => update());
      const res = selectEl(opts, '1', () => update());
      const cw = h('input', { type: 'number', value: W, min: 16, max: 8192, step: 2, style: 'width:80px' });
      const ch = h('input', { type: 'number', value: H, min: 16, max: 8192, step: 2, style: 'width:80px' });
      const customRow = h('div', { class: 'row hidden' }, h('label', {}, 'Tamanho'), cw, h('span', { class: 'muted' }, '×'), ch);
      const fps = selectEl([['15', '15 fps'], ['24', '24 fps'], ['25', '25 fps'], ['30', '30 fps'], ['50', '50 fps'], ['60', '60 fps']], String(project.fps), () => {});
      const q = selectEl([['leve', 'Arquivo leve'], ['normal', 'Normal (recomendado)'], ['alta', 'Alta qualidade']], 'normal', () => {});
      const videoRows = h('div', {}, h('div', { class: 'row' }, h('label', {}, 'Resolução'), res), customRow, h('div', { class: 'row' }, h('label', {}, 'Quadros/s'), fps));
      const note = h('div', { class: 'muted small', style: 'margin-top:8px' });
      const update = () => {
        const audioOnly = ['mp3', 'wav'].includes(fmtSel.value);
        videoRows.classList.toggle('hidden', audioOnly);
        customRow.classList.toggle('hidden', res.value !== 'custom');
        note.textContent = `Duração: ${fmt(duration())}` + (res.value === 'custom' ? ' · se a proporção for diferente, o vídeo ganha tarjas pretas' : '') +
          (fmtSel.value === 'gif' ? ' · GIF sai sem som, a no máximo 15 fps' : '');
      };
      for (const i of [cw, ch]) i.addEventListener('keydown', (e) => e.stopPropagation());
      box.append(h('h2', {}, 'Exportar'),
        h('div', { class: 'row' }, h('label', {}, 'Formato'), fmtSel), videoRows,
        h('div', { class: 'row' }, h('label', {}, 'Qualidade'), q), note,
        h('div', { class: 'actions' },
          h('button', { onclick: () => { closeModal(); resolve(null); } }, 'Cancelar'),
          h('button', { class: 'primary', onclick: () => {
            let k, outW, outH;
            if (res.value === 'custom') {
              outW = even(clamp(+cw.value || W, 16, 8192)); outH = even(clamp(+ch.value || H, 16, 8192));
              k = Math.min(outW / W, outH / H);
            } else { k = +res.value; outW = even(W * k); outH = even(H * k); }
            closeModal();
            resolve({ k, outW, outH, fps: +fps.value, quality: q.value, format: fmtSel.value });
          } }, 'Escolher onde salvar…')));
      update();
    });
  });
  if (!choice) return;
  const F = EXPORT_FORMATS.find((f) => f[0] === choice.format);
  const base = projectPath ? projectPath.split(/[\\/]/).pop().replace(/\.(kineo|cfproj)$/, '') : 'meu-video';
  const outPath = await api.saveDialog({ title: 'Salvar como', defaultName: `${base}.${F[2]}`, filters: [{ name: F[3], extensions: [F[2]] }] });
  if (!outPath) return;
  await runExport({ ...choice, outPath });
}

function exportDone(outPath) {
  showModal((box) => box.append(h('h2', {}, 'Pronto!'), h('div', { class: 'muted', style: 'word-break:break-all' }, outPath),
    h('div', { class: 'actions' }, h('button', { onclick: closeModal }, 'Fechar'),
      h('button', { class: 'primary', onclick: () => { api.showInFolder(outPath); closeModal(); } }, 'Abrir pasta'))));
}

async function runExport({ k, fps, quality, outPath, format = 'mp4', outW, outH }) {
  const audioOnly = format === 'mp3' || format === 'wav';
  if (format === 'gif') fps = Math.min(fps, 15);
  state.exporting = true;
  exportCancel = false;
  for (const e of els.values()) e.pause();
  const W = project.width, H = project.height;
  const dur = duration();
  const N = Math.max(1, Math.round(dur * fps));
  let bar, msg;
  showModal((box) => {
    bar = h('div'); msg = h('div', { class: 'muted' }, 'Preparando…');
    box.append(h('h2', {}, 'Exportando…'), h('div', { class: 'bar', style: 'height:10px' }, bar), msg,
      h('div', { class: 'actions' }, h('button', { onclick: () => { exportCancel = true; msg.textContent = 'Cancelando…'; } }, 'Cancelar')));
  });
  const dirs = [];
  let started = false;
  const tStart = performance.now();
  try {
    // 1) imagens
    for (const c of project.clips) if (c.type === 'image') { const m = mediaById(c.mediaId); if (m && !m.missing) { const i = imageFor(m); await i.decode().catch(() => {}); } }
    // 2) quadros dos vídeos (decodificados pelo FFmpeg na taxa exata da exportação)
    const visibleTracks = new Set(project.tracks.filter((t) => t.kind === 'visual' && !t.hidden).map((t) => t.id));
    const vclips = audioOnly ? [] : project.clips.filter((c) => c.type === 'video' && visibleTracks.has(c.trackId) && !(mediaById(c.mediaId) || {}).missing);
    const frames = new Map();
    const tmap = transitionMap();
    for (let i = 0; i < vclips.length; i++) {
      if (exportCancel) throw new Error('cancel');
      const c = vclips[i];
      const m = mediaById(c.mediaId);
      msg.textContent = `Preparando vídeos (${i + 1}/${vclips.length})…`;
      bar.style.width = (i / vclips.length) * 15 + '%';
      let maxS = c.tf.scale;
      for (const kk of c.kf.scale || []) maxS = Math.max(maxS, kk.v);
      if (['zoomout', 'pop'].includes(c.anim.in) || ['zoomout', 'pop'].includes(c.anim.out) || c.anim.loop === 'zoomslow') maxS *= 1.3;
      const f = clamp(maxS, 0.25, 2) * k;
      const ext = tmap.get(c.id) || { pre: 0, post: 0 };
      const s0 = Math.max(0, c.in - ext.pre * c.speed);
      const pre = (c.in - s0) / c.speed;
      const r = await api.extractFrames({ file: m.path, start: s0, len: c.len + pre + ext.post, speed: c.speed, fps, maxW: even(W * f), maxH: even(H * f) });
      r.t0 = c.start - pre;
      dirs.push(r.dir);
      frames.set(c.id, r);
    }
    // 3) áudio + início do FFmpeg
    const audio = project.clips.filter((c) => hasSound(c) && c.volume > 0 && !trackById(c.trackId).muted && !mediaById(c.mediaId).missing)
      .map((c) => ({ path: mediaById(c.mediaId).path, speed: c.speed, volume: c.volume, ...audioSpan(c, tmap) }));
    // 4) renderiza quadro a quadro (pixels brutos vão direto para o FFmpeg)
    const canvas = document.createElement('canvas');
    canvas.width = even(W * k); canvas.height = even(H * k);
    const rk = canvas.width / W;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    await api.exportStart({ outPath, fps, format, width: even(outW || canvas.width), height: even(outH || canvas.height), inW: canvas.width, inH: canvas.height, duration: dur, audio, quality });
    started = true;
    if (audioOnly) {
      msg.textContent = 'Mixando o áudio…';
      bar.style.width = '60%';
      const res = await api.exportFinish(false);
      started = false;
      if (!res.ok) throw new Error(res.error || 'Falha no FFmpeg');
      return exportDone(outPath);
    }
    const cur = new Map();
    const getSource = (c) => {
      if (c.type === 'image') { const m = mediaById(c.mediaId); return m && !m.missing ? imageFor(m) : null; }
      return cur.get(c.id) || null;
    };
    const t0 = performance.now();
    const stats = { prep: t0 - tStart, load: 0, draw: 0, jpeg: 0, ipc: 0 };
    window.__exportStats = stats;
    let tm = 0;
    let pendingWrite = null;
    const lap = (k) => { const n = performance.now(); stats[k] += n - tm; tm = n; };
    for (let f = 0; f < N; f++) {
      if (exportCancel) throw new Error('cancel');
      const t = f / fps;
      tm = performance.now();
      for (const it of renderItems(t)) {
        const c = it.c;
        const fr = c && c.type === 'video' && frames.get(c.id);
        if (!fr || !fr.count) continue;
        const idx = clamp(Math.floor((t - fr.t0) * fps + 1e-6), 0, fr.count - 1);
        const prev = cur.get(c.id);
        if (prev && prev._idx === idx) continue;
        const img = new Image();
        img.src = mediaURL(`${fr.dir}\\f${String(idx + 1).padStart(6, '0')}.jpg`);
        await img.decode().catch(() => {});
        img._idx = idx;
        cur.set(c.id, img);
      }
      lap('load');
      renderFrame(ctx, t, getSource, rk);
      lap('draw');
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const bytes = new Uint8Array(px.buffer, px.byteOffset, px.byteLength);
      lap('jpeg');
      if (pendingWrite) await pendingWrite;
      pendingWrite = api.exportFrame(bytes);
      lap('ipc');
      if (f % 5 === 0) {
        const el = (performance.now() - t0) / 1000;
        const eta = (el / (f + 1)) * (N - f - 1);
        bar.style.width = 15 + ((f + 1) / N) * 85 + '%';
        msg.textContent = `Quadro ${f + 1} de ${N} · faltam ~${Math.ceil(eta)} s`;
      }
    }
    if (pendingWrite) await pendingWrite;
    msg.textContent = 'Finalizando o arquivo…';
    const res = await api.exportFinish(false);
    started = false;
    if (!res.ok) throw new Error(res.error || 'Falha no FFmpeg');
    exportDone(outPath);
  } catch (e) {
    if (started) await api.exportFinish(true);
    if (String(e.message) === 'cancel') { closeModal(); toast('Exportação cancelada'); }
    else showModal((box) => box.append(h('h2', {}, 'Erro na exportação'), h('div', { class: 'err' }, String(e.message || e)),
      h('div', { class: 'actions' }, h('button', { onclick: closeModal }, 'Fechar'))));
  } finally {
    for (const d of dirs) api.removeDir(d);
    state.exporting = false;
    requestDraw();
  }
}

// ======================================================================
// Projeto: novo / abrir / salvar
// ======================================================================
async function saveProject(saveAs) {
  let p = projectPath;
  if (!p || saveAs) {
    p = await api.saveDialog({ title: 'Salvar projeto', defaultName: 'meu-projeto.kineo', filters: [{ name: 'Projeto Kineo', extensions: ['kineo'] }] });
    if (!p) return false;
  }
  const data = deep(project);
  for (const m of data.media) delete m.missing;
  await api.writeFile(p, JSON.stringify(data, null, 1));
  projectPath = p;
  dirty = false;
  api.autosaveClear();
  updateTitle();
  toast('Projeto salvo');
  return true;
}
async function confirmDiscard() {
  if (!dirty) return true;
  const r = await askChoice('Alterações não salvas', 'Deseja salvar as alterações do projeto atual?', [['cancel', 'Cancelar'], ['discard', 'Não salvar'], ['save', 'Salvar', true]]);
  if (r === 'save') return saveProject();
  if (r === 'discard') api.autosaveClear();
  return r === 'discard';
}
async function loadProjectData(data, path) {
  pause();
  for (const id of [...els.keys()]) dropEl(id);
  project = Object.assign(newProject(), data);
  for (const m of project.media) m.missing = !(await api.fileExists(m.path));
  projectPath = path; dirty = false; undoStack = []; redoStack = [];
  state.selected = null; state.time = 0;
  updateTitle(); layoutPreview(); refreshAll(); zoomToFit();
  const miss = project.media.filter((m) => m.missing).length;
  if (miss) toast(`${miss} arquivo(s) de mídia não foram encontrados`);
}
async function openProject() {
  if (!(await confirmDiscard())) return;
  const r = await api.openProjectDialog();
  if (!r) return;
  try { await loadProjectData(JSON.parse(r.data), r.path); } catch (e) { toast('Projeto inválido: ' + e.message); }
}
async function newProj() {
  if (!(await confirmDiscard())) return;
  pause();
  for (const id of [...els.keys()]) dropEl(id);
  project = newProject(); projectPath = null; dirty = false; undoStack = []; redoStack = [];
  state.selected = null; state.time = 0;
  updateTitle(); layoutPreview(); refreshAll();
}
api.onRequestClose(async () => { if (state.exporting) { exportCancel = true; } if (await confirmDiscard()) api.confirmClose(); });

// ======================================================================
// UI geral
// ======================================================================
let toastTimer = null;
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.add('hidden'), ms);
}
function showModal(build) {
  const m = $('#modal'), box = $('.modal-box', m);
  box.innerHTML = '';
  build(box);
  m.classList.remove('hidden');
}
function closeModal() { $('#modal').classList.add('hidden'); }
function askChoice(title, text, buttons) {
  return new Promise((resolve) => {
    showModal((box) => box.append(h('h2', {}, title), h('div', {}, text),
      h('div', { class: 'actions' }, buttons.map(([v, l, primary]) => h('button', { class: primary ? 'primary' : '', onclick: () => { closeModal(); resolve(v); } }, l)))));
  });
}
function refreshAll() { renderMedia(); renderTimeline(); renderInspector(); layoutPreview(); requestDraw(); }

const ACTIONS = {
  new: newProj, open: openProject, save: () => saveProject(), undo, redo, export: exportVideo,
  import: async () => { const p = await api.openMedia(); if (p.length) { const added = await importPaths(p); if (added.length && !project.clips.length) for (const m of added) addMediaToTimeline(m); } },
  'import-sticker': async () => {
    const p = await api.openMedia(); if (!p.length) return;
    const added = await importPaths(p);
    for (const m of added) if (m.type === 'image') addMediaToTimeline(m, { asSticker: true });
  },
  play: () => (state.playing ? pause() : play()),
  start: () => seek(0), end: () => seek(duration()),
  'prev-frame': () => { pause(); seek(state.time - frameDur()); },
  'next-frame': () => { pause(); seek(state.time + frameDur()); },
  split: splitAtPlayhead, delete: () => deleteSelected(false), duplicate: duplicateSelected, 'detach-audio': detachAudio,
  'add-visual-track': () => { checkpoint(); project.tracks.unshift({ id: uid(), kind: 'visual', role: 'extra', name: 'Faixa ' + (project.tracks.filter((t) => t.kind === 'visual').length + 1), hidden: false, muted: false }); renderTimeline(); },
  'add-audio-track': () => { checkpoint(); project.tracks.push({ id: uid(), kind: 'audio', role: 'extra', name: 'Áudio ' + (project.tracks.filter((t) => t.kind === 'audio').length + 1), hidden: false, muted: false }); renderTimeline(); },
  'zoom-fit': zoomToFit,
  'zoom-in': () => setZoom(state.pps * 1.3),
  'zoom-out': () => setZoom(state.pps / 1.3),
  snap: () => { state.snap = !state.snap; $('[data-act=snap]').classList.toggle('on', state.snap); toast(state.snap ? 'Ímã ligado' : 'Ímã desligado'); },
  settings: () => { state.selTrans = null; select(null); renderInspector(); $('#right').scrollTop = 0; },
  about: showAbout,
  prefs: () => Prefs.show(),
  snapshot: saveSnapshot,
  freeze: freezeFrame,
};
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (b && ACTIONS[b.dataset.act]) { ACTIONS[b.dataset.act](); b.blur(); }
});
$$('.tab').forEach((t) => t.addEventListener('click', () => {
  $$('.tab').forEach((x) => x.classList.toggle('active', x === t));
  $$('.panel').forEach((p) => p.classList.toggle('active', p.id === 'panel-' + t.dataset.tab));
  if (t.dataset.tab === 'filters') Prefs.apply();
window.addEventListener('kineo-theme', () => { drawRuler(); requestDraw(); });
buildFilterPanel();
buildEffectsPanel();
buildSoundsPanel();
}));

document.addEventListener('keydown', (e) => {
  const tag = (e.target.tagName || '').toLowerCase();
  if (['input', 'textarea', 'select'].includes(tag) || e.target.isContentEditable) {
    if (e.key === 'Escape') e.target.blur();
    if (!(tag === 'input' && ['range', 'checkbox', 'color'].includes(e.target.type))) return;
  }
  if (!$('#modal').classList.contains('hidden')) return;
  const ctrl = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  if (ctrl && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
  else if (ctrl && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
  else if (ctrl && k === 's') { e.preventDefault(); saveProject(e.shiftKey); }
  else if (ctrl && k === 'o') { e.preventDefault(); openProject(); }
  else if (ctrl && k === 'n') { e.preventDefault(); newProj(); }
  else if (ctrl && k === 'e') { e.preventDefault(); exportVideo(); }
  else if (ctrl && k === 'd') { e.preventDefault(); duplicateSelected(); }
  else if (ctrl && k === 'i') { e.preventDefault(); ACTIONS.import(); }
  else if (ctrl) return;
  else if (e.key === ' ') { e.preventDefault(); ACTIONS.play(); }
  else if (k === 's') splitAtPlayhead();
  else if (k === 'f') freezeFrame();
  else if (k === 'k') { const c = selClip(); if (c && isVisual(c)) { checkpoint(); const tl = clipTL(c); for (const p of TPROPS) if (!keyAt(c, p.key, tl)) toggleKey(c, p.key, tl); renderTimeline(); refreshInspectorValues(true); toast('Keyframe adicionado'); } }
  else if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected(e.shiftKey);
  else if (e.key === 'ArrowLeft') { e.preventDefault(); pause(); seek(state.time - (e.shiftKey ? 1 : frameDur())); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); pause(); seek(state.time + (e.shiftKey ? 1 : frameDur())); }
  else if (e.key === 'Home') seek(0);
  else if (e.key === 'End') seek(duration());
  else if (e.key === 'Escape') select(null);
  else if (e.key === '+' || e.key === '=') setZoom(state.pps * 1.25);
  else if (e.key === '-') setZoom(state.pps / 1.25);
});

// ======================================================================
// Funções extras: congelar quadro, salvar quadro, filtros, sobre, salvamento automático
// ======================================================================
const APP_VERSION = '1.2.0';
const REPO_URL = 'https://github.com/tutuarthurgamer111/kineo-editor';

// Congela o quadro atual do vídeo selecionado por 2 s (empurra o resto da faixa para a frente)
async function freezeFrame() {
  const t = state.time;
  let c = selClip();
  if (!c || c.type !== 'video' || t < c.start || t >= c.start + c.len) c = visualClipsAt(t).reverse().find((x) => x.type === 'video');
  if (!c) return toast('Posicione o cursor sobre um clipe de vídeo');
  const e = els.get(c.id);
  if (!e || e.readyState < 2) return toast('Aguarde o vídeo carregar e tente de novo');
  const cv = document.createElement('canvas');
  cv.width = e.videoWidth; cv.height = e.videoHeight;
  cv.getContext('2d').drawImage(e, 0, 0);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const file = await api.saveCachePng(new Uint8Array(await blob.arrayBuffer()));
  const info = await api.probe(file);
  const m = { id: uid(), ...info, name: 'Quadro congelado ' + fmt(t, 0) + '.png', freeze: true };
  checkpoint();
  project.media.push(m);
  const D = 2;
  const at = Math.abs(t - c.start) < frameDur() ? c.start : t;
  if (at > c.start) splitClip(c, at);
  for (const o of project.clips) if (o.trackId === c.trackId && o.start >= at - 1e-6) o.start += D;
  const f = makeClip('image', c.trackId, at, { mediaId: m.id, len: D });
  f.tf = deep(c.tf); f.look = deep(c.look || null); f.flipH = c.flipH; f.flipV = c.flipV;
  project.clips.push(f);
  renderMedia(); renderTimeline(); select(f.id);
  toast('Quadro congelado por 2 s (ajuste a duração arrastando a borda)');
}

// Salva o quadro atual da prévia como PNG, na resolução do projeto
async function saveSnapshot() {
  const cv = document.createElement('canvas');
  cv.width = project.width; cv.height = project.height;
  renderFrame(cv.getContext('2d'), state.time, previewSource, 1);
  const blob = await new Promise((r) => cv.toBlob(r, 'image/png'));
  const p = await api.saveDialog({ title: 'Salvar quadro', defaultName: `quadro-${fmt(state.time, 0).replace(/:/g, '-')}.png`, filters: [{ name: 'Imagem PNG', extensions: ['png'] }] });
  if (!p) return;
  await api.writeBinary(p, new Uint8Array(await blob.arrayBuffer()));
  toast('Quadro salvo');
}

// Painel de filtros: miniaturas com o visual de cada filtro
function buildFilterPanel() {
  const grid = $('#filter-grid');
  grid.innerHTML = '';
  const sample = project.media.find((m) => m.thumb && m.type !== 'audio');
  for (const [id, name, vals] of LOOKS) {
    const look = { ...LOOK_DEFAULT, ...vals };
    const tile = h('div', { class: 'filter-tile' });
    if (sample) tile.style.backgroundImage = `url("${mediaURL(sample.thumb)}")`;
    tile.style.filter = lookFilter(look, 0.3) || 'none';
    if (look.vignette) tile.style.boxShadow = `inset 0 0 22px rgba(0,0,0,${look.vignette / 110})`;
    const c = selClip();
    const active = c && ((c.look && c.look.preset) || 'none') === id;
    grid.append(h('div', { class: 'filter-item' + (active ? ' active' : ''), title: name, onclick: () => {
      const sc = selClip();
      if (!sc || !isVisual(sc)) return toast('Selecione um clipe de vídeo ou imagem na linha do tempo');
      checkpoint(); applyLook(sc, id); requestDraw(); renderInspector(); Prefs.apply();
window.addEventListener('kineo-theme', () => { drawRuler(); requestDraw(); });
buildFilterPanel();
buildEffectsPanel();
buildSoundsPanel();
    } }, tile, h('span', {}, name)));
  }
}

function showAbout() {
  showModal((box) => box.append(
    h('div', { class: 'about-head' }, h('span', { class: 'logo big' }, icon('logo', 24)), h('div', {}, h('h2', {}, 'Kineo'), h('div', { class: 'muted' }, 'Versão ' + APP_VERSION))),
    h('p', {}, 'Editor de vídeo livre, gratuito e de código aberto. Tudo roda no seu computador — inclusive as legendas automáticas.'),
    h('p', { class: 'muted small' }, 'Licença MIT. Feito com Electron, FFmpeg e Whisper (via transformers.js). O FFmpeg incluído é distribuído sob a licença GPL.'),
    h('div', { class: 'actions' },
      h('button', { onclick: () => api.openExternal(REPO_URL) }, 'Código-fonte'),
      h('button', { onclick: () => { closeModal(); Tour.start(); } }, 'Ver tutorial'),
      h('button', { class: 'primary', onclick: closeModal }, 'Fechar'))));
}

// ---------- Efeitos (estilo CapCut) ----------
function buildEffectsPanel() {
  const box = $('#effects-list');
  box.innerHTML = '';
  const cats = [...new Set(FX.LIST.map((e) => e.cat))];
  for (const cat of cats) {
    box.append(h('h4', { class: 'cat' }, cat));
    const grid = h('div', { class: 'fx-grid' });
    for (const e of FX.LIST.filter((x) => x.cat === cat)) {
      grid.append(h('div', { class: 'fx-item', title: `Adicionar “${e.name}” no cursor`, onclick: () => addEffect(e.id) }, FX.tile(e.id), h('span', {}, e.name)));
    }
    box.append(grid);
  }
}
function addEffect(id, withSound = $('#fx-sound').checked) {
  const e = FX.BY_ID[id];
  checkpoint();
  const tr = trackFor('effect');
  const c = makeClip('effect', tr.id, state.time, { len: e.len, effect: { type: id, intensity: 75, color: null } });
  placeClip(c, tr);
  project.clips.push(c);
  renderTimeline();
  select(c.id);
  if (withSound && e.sfx) addSfx(e.sfx, c.start, true);
  pause(); seek(c.start); play();
}
function renderEffectInspector(box, c) {
  const e = FX.BY_ID[c.effect.type] || FX.LIST[0];
  const p = c.effect;
  const opts = [];
  for (const cat of [...new Set(FX.LIST.map((x) => x.cat))]) for (const x of FX.LIST.filter((y) => y.cat === cat)) opts.push([x.id, `${cat} · ${x.name}`]);
  box.append(section('Efeito',
    row('Tipo', selectEl(opts, p.type, (v) => { checkpoint(); p.type = v; renderTimeline(); renderInspector(); requestDraw(); })),
    sliderRow('Intensidade', p.intensity ?? 75, { min: 0, max: 100, step: 1, dec: 0, suffix: '%', onInput: (v) => { p.intensity = v; } }),
    (e.color || ['confetti', 'countdown'].includes(e.id))
      ? row('Cor', colorInput(p.color || e.color || '#ffffff', (v) => { p.color = v; }), p.color ? h('button', { onclick: () => { checkpoint(); p.color = null; renderInspector(); requestDraw(); } }, 'Padrão') : null)
      : null,
    e.pos ? sliderRow('Posição X', c.tf.x, { min: -project.width / 2, max: project.width / 2, step: 1, dec: 0, onInput: (v) => { c.tf.x = v; } }) : null,
    e.pos ? sliderRow('Posição Y', c.tf.y, { min: -project.height / 2, max: project.height / 2, step: 1, dec: 0, onInput: (v) => { c.tf.y = v; } }) : null,
    e.pos ? sliderRow('Tamanho', c.tf.scale, { min: 0.1, max: 3, step: 0.05, dec: 2, onInput: (v) => { c.tf.scale = v; } }) : null,
    h('div', { class: 'btn-row' },
      h('button', { onclick: () => { pause(); seek(c.start); play(); } }, icon('play', 12), 'Ver efeito'),
      e.sfx ? h('button', { onclick: () => addSfx(e.sfx, c.start) }, icon('volume', 13), 'Adicionar o som') : null),
    h('div', { class: 'muted small', style: 'margin-top:8px' }, 'O efeito vale para tudo que está nas faixas abaixo dele. Arraste as bordas na linha do tempo para mudar a duração.')));
}

// ---------- Efeitos sonoros ----------
function buildSoundsPanel() {
  const list = $('#sfx-list');
  list.innerHTML = '';
  for (const s of SFX.LIST) {
    list.append(h('div', { class: 'sfx-item' },
      h('button', { class: 'icon', title: 'Ouvir', onclick: () => SFX.preview(s.id) }, icon('play', 12)),
      h('span', { class: 'sfx-name' }, s.name),
      h('span', { class: 'mono muted' }, s.dur.toFixed(1) + 's'),
      h('button', { class: 'icon', title: 'Adicionar no cursor', onclick: () => addSfx(s.id) }, icon('plus', 14))));
  }
}
async function addSfx(id, at = state.time, quiet = false) {
  const s = SFX.BY_ID[id];
  const buf = await SFX.render(id);
  const file = await api.saveCacheFile(`sfx-${id}.wav`, SFX.toWav(buf));
  const [m] = await importPaths([file]);
  if (!m) return;
  m.name = s.name + ' (som)';
  renderMedia();
  const keepSel = state.selected;
  addMediaToTimeline(m, { start: at });
  if (quiet && keepSel) select(keepSel);
  toast(`Som “${s.name}” adicionado`);
}

// Salvamento automático a cada 30 s (recupera o trabalho se o app fechar de repente)
setInterval(() => {
  if (!dirty || state.exporting || !project.clips.length) return;
  api.autosaveWrite(JSON.stringify({ path: projectPath, project }));
}, 30000);
async function checkAutosave() {
  const a = await api.autosaveRead();
  if (!a) return;
  let data;
  try { data = JSON.parse(a.data); } catch { return api.autosaveClear(); }
  const when = new Date(a.time).toLocaleString('pt-BR');
  const r = await askChoice('Recuperar projeto?', `Há um projeto que não foi salvo (de ${when}). Quer recuperá-lo?`, [['no', 'Descartar'], ['yes', 'Recuperar', true]]);
  if (r === 'yes') { await loadProjectData(data.project, data.path); dirty = true; updateTitle(); }
  else api.autosaveClear();
}

// ======================================================================
// Início
// ======================================================================
for (const el of $$('[data-i]')) el.replaceWith(icon(el.dataset.i, +el.dataset.s || 16));
Prefs.apply();
window.addEventListener('kineo-theme', () => { drawRuler(); requestDraw(); });
buildFilterPanel();
buildEffectsPanel();
buildSoundsPanel();
buildTextPanel();
buildStickerPanel();
buildTransitionPanel();
$('#trans-all').onclick = () => applyTransition(lastTransType, true);
$('#trans-clear').onclick = () => {
  if (!project.clips.some(hasTrans)) return toast('Não há transições');
  checkpoint(); for (const c of project.clips) c.trans = null; state.selTrans = null; refreshAll(); toast('Transições removidas');
};
// clicar no tempo permite digitar para onde ir (HH:MM:SS)
$('#timecode').addEventListener('click', () => {
  const tc = $('#timecode');
  if (tc.querySelector('input')) return;
  pause();
  const inp = h('input', { type: 'text', value: fmt(state.time) });
  let finished = false;
  const done = (ok) => {
    if (finished) return;
    finished = true;
    if (ok) { const v = parseTime(inp.value); if (v === null) toast('Tempo inválido. Use HH:MM:SS'); else seek(v); }
    inp.remove(); updatePlayhead(true);
  };
  inp.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); if (e.key === 'Escape') done(false); });
  inp.addEventListener('blur', () => { if (inp.isConnected) done(true); });
  tc.innerHTML = ''; tc.append(inp, ` / ${fmt(duration())}`);
  inp.focus(); inp.select();
});
buildCaptionPanel();
updateTitle();
refreshAll();
requestAnimationFrame(tick);
checkAutosave().then(() => { if ($('#modal').classList.contains('hidden')) Tour.welcome(); });
window.__editor = { get project() { return project; }, state, importPaths, addMediaToTimeline, runExport, splitAtPlayhead, select, seek, play, pause, addText, addSticker, generateCaptions, TEXT_PRESETS, applyTransition, selectTrans };
