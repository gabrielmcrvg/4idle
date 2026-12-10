// Janela "Configurações": navegação entre as abas e as abas Geral, Avançado e Sobre.
// As abas Alertas, Extensões e WhatsApp ficam em alerts.js, extensions.js e whatsapp.js (cada uma isolada numa função).
(() => {
  const $ = s => document.querySelector(s);
  const send = (cmd, value) => window.quadra.command(cmd, value);

  // Lista de abas acessível: clique, setas (← → ↑ ↓), Home e End trocam de aba; só a escolhida fica na ordem do Tab.
  // `onSelect(nome)` é chamado a cada troca. Usada na navegação lateral e nas abas internas (Alertas, Extensões).
  function tablist(list, onSelect) {
    const tabs = [...list.querySelectorAll('[role=tab]')];
    const select = (tab, focus = false) => {
      for (const t of tabs) {
        const on = t === tab;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const pane = document.getElementById(t.getAttribute('aria-controls'));
        if (pane) pane.hidden = !on;
      }
      if (focus) tab.focus();
      onSelect?.(tab.dataset.tab);
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab));
      tab.addEventListener('keydown', e => {
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        const next = step ? tabs[(i + step + tabs.length) % tabs.length] : e.key === 'Home' ? tabs[0] : e.key === 'End' ? tabs.at(-1) : null;
        if (next) { e.preventDefault(); select(next, true); }
      });
    });
    return { select: (name, focus) => { const t = tabs.find(x => x.dataset.tab === name); if (t) select(t, focus); }, current: () => tabs.find(t => t.classList.contains('on'))?.dataset.tab };
  }

  // ---------- navegação lateral ----------
  const nav = $('.cfg-nav'), body = $('#content');
  const subLists = new Map();   // aba -> lista de abas internas (ex.: alertas -> resumo/regras)
  const shown = new Set();      // avisa cada aba quando ela aparece (ex.: Extensões relê a lista)
  const main = tablist(nav, name => {
    body.scrollTop = 0;
    send('tab', name);
    for (const fn of shown) fn(name);
  });
  function go(name, { sub, focus = false } = {}) {
    main.select(name, focus);
    if (sub) subLists.get(name)?.select(sub);
  }

  // Em janela estreita a lista fica no alto, na horizontal; as setas continuam funcionando.
  const narrow = matchMedia('(max-width: 720px)');
  const orient = () => nav.setAttribute('aria-orientation', narrow.matches ? 'horizontal' : 'vertical');
  narrow.addEventListener('change', orient);
  orient();

  // Links internos: botões com data-go="aba" (e data-sub="parte") trocam de aba na mesma janela.
  document.addEventListener('click', e => {
    const link = e.target.closest('[data-go]');
    if (link) { e.preventDefault(); go(link.dataset.go, { sub: link.dataset.sub, focus: true }); }
  });

  // ---------- Geral, Avançado e Sobre ----------
  window.quadra.onState(s => {
    if (!s.geral) return;
    $('#g-auto-reload').checked = s.autoReload;
    $('#g-autoupdate').checked = s.autoUpdate;
    $('#a-record').checked = s.recording;
    $('#s-version').textContent = s.version;
    $('#s-engine').textContent = `Electron ${s.electron} • Chromium ${s.chrome}`;
  });
  $('#g-auto-reload').addEventListener('change', e => send('geral-auto-reload', e.target.checked));
  $('#g-autoupdate').addEventListener('change', e => send('geral-autoupdate', e.target.checked));
  $('#a-record').addEventListener('change', e => send('geral-record', e.target.checked));
  $('#g-reload-all').addEventListener('click', () => send('reload-all'));
  document.querySelectorAll('[data-folder]').forEach(b => b.addEventListener('click', () => send('open-folder', b.dataset.folder)));

  // Pedido de outra parte do app (engrenagem, menu, link) para abrir uma aba.
  window.quadra.onUi(m => { if (m?.tab) go(m.tab, { sub: m.sub }); });

  // Usado pelas outras abas.
  window.cfg = { send, tablist, go, onShow: fn => shown.add(fn), addSub: (name, list) => subLists.set(name, list) };

  // Primeira aba: a pedida na abertura (?aba=…), senão Geral. Escolhida depois que as outras abas se registram.
  const asked = new URLSearchParams(location.search).get('aba');
  const first = nav.querySelector(`[data-tab="${CSS.escape(asked || '')}"]`) ? asked : 'geral';
  addEventListener('DOMContentLoaded', () => { go(first); send('ready'); });
})();
