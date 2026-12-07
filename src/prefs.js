'use strict';
/* Kineo — preferências de aparência (tema, cor de destaque, tamanho da interface). */
const Prefs = (() => {
  const THEMES = [
    { id: 'dark', name: 'Grafite', sw: ['#0d0e10', '#141518', '#24272d', '#e9eaec'] },
    { id: 'light', name: 'Claro', sw: ['#eef0f3', '#ffffff', '#dfe2e7', '#16181d'] },
    { id: 'midnight', name: 'Meia-noite', sw: ['#0a0f1f', '#10172d', '#1f2944', '#e6eaf5'] },
    { id: 'oled', name: 'Preto (OLED)', sw: ['#000000', '#000000', '#1c1c1c', '#f2f2f2'] },
    { id: 'mocha', name: 'Café', sw: ['#15110e', '#1c1713', '#2e2620', '#efe6dc'] },
    { id: 'forest', name: 'Floresta', sw: ['#0b120f', '#111a16', '#1e2b25', '#e3efe8'] },
  ];
  const ACCENTS = [
    ['#ff6a3d', 'Laranja'], ['#3d8bff', 'Azul'], ['#8b5cf6', 'Roxo'], ['#10b981', 'Verde'],
    ['#ec4899', 'Rosa'], ['#f5b400', 'Amarelo'], ['#06b6d4', 'Ciano'], ['#ef4444', 'Vermelho'],
  ];
  const SCALES = [[0.9, 'Compacta'], [1, 'Normal'], [1.1, 'Grande'], [1.25, 'Maior']];
  const KEY = 'kineo-prefs';
  let p = load();
  function load() {
    try { return { theme: 'dark', accent: '#ff6a3d', scale: 1, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; }
    catch { return { theme: 'dark', accent: '#ff6a3d', scale: 1 }; }
  }
  function luminance(hex) {
    const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  }
  function apply() {
    const root = document.documentElement;
    root.dataset.theme = p.theme;
    root.style.setProperty('--accent', p.accent);
    root.style.setProperty('--accent-soft', p.accent + '26');
    root.style.setProperty('--on-accent', luminance(p.accent) > 0.32 ? '#170a05' : '#ffffff');
    if (window.api && api.setZoom) api.setZoom(p.scale);
    window.dispatchEvent(new Event('kineo-theme'));
  }
  function set(k, v) { p[k] = v; localStorage.setItem(KEY, JSON.stringify(p)); apply(); }
  const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  // Cartões de tema (usados nas preferências e na tela de boas-vindas)
  function themeCards(onPick) {
    const wrap = h('div', { class: 'theme-grid' });
    const render = () => {
      wrap.innerHTML = '';
      for (const t of THEMES) {
        const [bg, panel, line, text] = t.sw;
        wrap.append(h('button', { class: 'theme-card' + (p.theme === t.id ? ' on' : ''), title: t.name, onclick: () => { set('theme', t.id); render(); onPick && onPick(); } },
          h('div', { class: 'theme-mini', style: `background:${bg};border-color:${line}` },
            h('div', { style: `background:${panel};border-right:1px solid ${line}` }),
            h('div', { class: 'tm-body' },
              h('div', { style: `background:${text};opacity:.85;width:60%` }),
              h('div', { style: `background:${text};opacity:.35;width:85%` }),
              h('div', { style: `background:${p.accent};width:40%` }))),
          h('span', {}, t.name)));
      }
    };
    render();
    return wrap;
  }
  function accentSwatches(onPick) {
    const wrap = h('div', { class: 'accent-row' });
    const render = () => {
      wrap.innerHTML = '';
      for (const [c, name] of ACCENTS) {
        wrap.append(h('button', { class: 'swatch' + (p.accent === c ? ' on' : ''), title: name, style: `background:${c}`, onclick: () => { set('accent', c); render(); onPick && onPick(); } }));
      }
      const custom = h('input', { type: 'color', value: p.accent, title: 'Outra cor', oninput: (e) => { set('accent', e.target.value); onPick && onPick(); } });
      wrap.append(custom);
    };
    render();
    return wrap;
  }

  function show() {
    showModal((box) => {
      let themes, accents;
      const refresh = () => { themes.replaceWith(themes = themeCards(refresh)); };
      themes = themeCards(refresh);
      accents = accentSwatches(() => { themes.replaceWith(themes = themeCards(refresh)); });
      const seg = h('div', { class: 'seg' });
      for (const [v, label] of SCALES) {
        seg.append(h('button', { class: p.scale === v ? 'on' : '', onclick: (e) => { set('scale', v); [...seg.children].forEach((b) => b.classList.toggle('on', b === e.currentTarget)); } }, label));
      }
      box.classList.add('wide');
      box.append(
        h('h2', {}, 'Aparência'),
        h('div', { class: 'pref-label' }, 'Tema'), themes,
        h('div', { class: 'pref-label' }, 'Cor de destaque'), accents,
        h('div', { class: 'pref-label' }, 'Tamanho da interface'), seg,
        h('div', { class: 'actions' },
          h('button', { onclick: () => { closeModal(); Tour.start(); } }, icon('play', 12), 'Ver o tutorial'),
          h('div', { class: 'spacer' }),
          h('button', { class: 'primary', onclick: closeModal }, 'Pronto')));
    });
  }
  return { apply, set, get: () => p, show, themeCards, accentSwatches, cssVar };
})();
