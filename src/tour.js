'use strict';
/* Kineo — boas-vindas e tutorial guiado (só aparece na primeira vez; pode ser revisto nas preferências). */
const Tour = (() => {
  const DONE = 'kineo-tour-done';
  const tab = (id) => () => { const b = document.querySelector(`.tab[data-tab="${id}"]`); if (b) b.click(); };
  const STEPS = [
    { el: ['#rail'], title: 'Suas ferramentas', text: 'Aqui ficam todas as ferramentas: mídia, texto, figurinhas, efeitos, sons, transições, filtros e legendas.', side: 'right', before: tab('media') },
    { el: ['#left'], title: 'Importe seus arquivos', text: 'Arraste vídeos, músicas e imagens para cá (ou clique no +). Clique duas vezes num item para colocá-lo na linha do tempo.', side: 'right' },
    { el: ['#preview-wrap'], title: 'Prévia', text: 'Clique num item para selecioná-lo. Arraste para mover, puxe os cantos para redimensionar e a bolinha de cima para girar. A rodinha do mouse muda o tamanho.', side: 'bottom' },
    { el: ['#transport'], title: 'Reprodução', text: 'Espaço toca e pausa. Clique no tempo para digitar um ponto exato (HH:MM:SS). A câmera salva o quadro atual como imagem.', side: 'top' },
    { el: ['#timeline-area'], title: 'Linha do tempo', text: 'Arraste os clipes, puxe as bordas para cortar e aperte S para dividir no cursor. O + que aparece entre dois clipes adiciona uma transição.', side: 'top' },
    { el: ['#right'], title: 'Ajustes', text: 'Velocidade, volume, keyframes (◆), cor, filtros e animações do item selecionado. Sem nada selecionado, aqui ficam o formato e a resolução do projeto.', side: 'left' },
    { el: ['.tab[data-tab="effects"]', '#left'], title: 'Efeitos', text: 'Explosão, fogos, confete, glitch, tremor, VHS, contagem regressiva e muito mais. Passe o mouse para ver e clique para adicionar.', side: 'right', before: tab('effects') },
    { el: ['.tab[data-tab="sounds"]', '#left'], title: 'Efeitos sonoros', text: 'Explosão, whoosh, pop, ding, bipe de censura… Clique no ▶ para ouvir e no + para adicionar.', side: 'right', before: tab('sounds') },
    { el: ['.tab[data-tab="captions"]', '#left'], title: 'Legendas automáticas', text: 'A IA escuta a fala e cria as legendas sozinha — tudo no seu PC. Tem até modo karaokê.', side: 'right', before: tab('captions') },
    { el: ['[data-act="export"]'], title: 'Exportar', text: 'Salve em MP4, WebM, GIF, MP3 e outros, em qualquer resolução: do 360p ao 4K, vertical ou quadrado.', side: 'bottom' },
    { el: ['[data-act="prefs"]'], title: 'Deixe com a sua cara', text: 'Troque o tema e a cor de destaque aqui. Dá para rever este tutorial quando quiser pelo mesmo botão.', side: 'bottom', after: tab('media') },
  ];
  let i = 0, root = null, hole = null, card = null, mask = null;

  function rectOf(sels) {
    const rs = sels.map((s) => document.querySelector(s)).filter(Boolean).map((e) => e.getBoundingClientRect());
    if (!rs.length) return null;
    const l = Math.min(...rs.map((r) => r.left)), t = Math.min(...rs.map((r) => r.top));
    const r = Math.max(...rs.map((r) => r.right)), b = Math.max(...rs.map((r) => r.bottom));
    return { left: l, top: t, right: r, bottom: b, width: r - l, height: b - t };
  }
  function place() {
    const s = STEPS[i];
    const r = rectOf(s.el);
    if (!r) return next();
    const pad = 6, vw = innerWidth, vh = innerHeight;
    Object.assign(hole.style, { left: r.left - pad + 'px', top: r.top - pad + 'px', width: r.width + pad * 2 + 'px', height: r.height + pad * 2 + 'px' });
    // máscara escura com um "buraco" arredondado sobre a área destacada
    const x0 = r.left - pad, y0 = r.top - pad, x1 = r.right + pad, y1 = r.bottom + pad, rr = 10;
    mask.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
    mask.firstChild.setAttribute('d', `M0 0H${vw}V${vh}H0Z M${x0 + rr} ${y0}H${x1 - rr}Q${x1} ${y0} ${x1} ${y0 + rr}V${y1 - rr}Q${x1} ${y1} ${x1 - rr} ${y1}H${x0 + rr}Q${x0} ${y1} ${x0} ${y1 - rr}V${y0 + rr}Q${x0} ${y0} ${x0 + rr} ${y0}Z`);
    const cw = card.offsetWidth, ch = card.offsetHeight, gap = 18;
    let x, y;
    if (s.side === 'right') { x = r.right + gap; y = r.top + 20; }
    else if (s.side === 'left') { x = r.left - cw - gap; y = r.top + 20; }
    else if (s.side === 'top') { x = r.left + r.width / 2 - cw / 2; y = r.top - ch - gap; }
    else { x = r.left + r.width / 2 - cw / 2; y = r.bottom + gap; }
    if (x + cw > vw - 12) x = vw - cw - 12;
    if (y + ch > vh - 12) y = vh - ch - 12;
    card.style.left = Math.max(12, x) + 'px';
    card.style.top = Math.max(12, y) + 'px';
  }
  function show() {
    const s = STEPS[i];
    if (s.before) s.before();
    card.innerHTML = '';
    card.append(
      h('div', { class: 'tour-step' }, `${i + 1} de ${STEPS.length}`),
      h('h3', {}, s.title),
      h('p', {}, s.text),
      h('div', { class: 'tour-dots' }, STEPS.map((_, k) => h('span', { class: k === i ? 'on' : '' }))),
      h('div', { class: 'tour-actions' },
        h('button', { class: 'ghost', onclick: () => end() }, 'Pular'),
        h('div', { class: 'spacer' }),
        i > 0 ? h('button', { onclick: () => go(i - 1) }, 'Voltar') : null,
        h('button', { class: 'primary', onclick: next }, i === STEPS.length - 1 ? 'Começar a editar' : 'Próximo')));
    requestAnimationFrame(place);
  }
  function go(k) { const s = STEPS[i]; if (s.after && k > i) s.after(); i = k; show(); }
  function next() { if (i >= STEPS.length - 1) return end(); go(i + 1); }
  function onKey(e) {
    if (!root) return;
    e.stopPropagation(); e.preventDefault();
    if (e.key === 'Escape') end();
    else if (e.key === 'ArrowRight' || e.key === 'Enter') next();
    else if (e.key === 'ArrowLeft' && i > 0) go(i - 1);
  }
  function start() {
    if (root) return;
    i = 0;
    root = h('div', { id: 'tour' });
    hole = h('div', { class: 'tour-hole' });
    card = h('div', { class: 'tour-card' });
    const NS = 'http://www.w3.org/2000/svg';
    mask = document.createElementNS(NS, 'svg'); mask.setAttribute('class', 'tour-mask');
    const path = document.createElementNS(NS, 'path'); path.setAttribute('fill-rule', 'evenodd'); mask.append(path);
    root.append(mask, hole, card);
    document.body.append(root);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('resize', place);
    show();
  }
  function end() {
    const s = STEPS[i];
    if (s && s.after) s.after(); else tab('media')();
    localStorage.setItem(DONE, '1');
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', place);
    if (root) root.remove();
    root = null;
  }

  // Tela de boas-vindas da primeira execução: escolhe o tema e decide se quer o tutorial
  function welcome() {
    if (localStorage.getItem(DONE)) return;
    showModal((box) => {
      box.classList.add('wide', 'welcome');
      box.append(
        h('div', { class: 'welcome-head' }, h('span', { class: 'logo big' }, icon('logo', 26)),
          h('div', {}, h('h2', {}, 'Bem-vindo ao Kineo'), h('div', { class: 'muted' }, 'Editor de vídeo livre e gratuito. Vamos deixar tudo do seu jeito.'))),
        h('div', { class: 'pref-label' }, 'Escolha um tema'), Prefs.themeCards(),
        h('div', { class: 'pref-label' }, 'Cor de destaque'), Prefs.accentSwatches(),
        h('p', { class: 'muted small', style: 'margin-top:16px' }, 'Quer um tour rápido (1 minuto) mostrando onde fica cada coisa? Você pode rever depois em Aparência.'),
        h('div', { class: 'actions' },
          h('button', { class: 'ghost', onclick: () => { localStorage.setItem(DONE, '1'); closeModal(); } }, 'Agora não'),
          h('button', { class: 'primary', onclick: () => { closeModal(); start(); } }, icon('play', 12), 'Fazer o tour')));
    });
  }
  return { start, welcome, end };
})();
