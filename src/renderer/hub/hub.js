const detachedId = Number(new URLSearchParams(location.search).get('conta')) || null;
if (detachedId) document.body.classList.add('detached');

// Tipos (cor + emblema em pixel art) vêm de types.js.
const TYPES = QUADRA_TYPES;
const typeOf = key => TYPES[key] || TYPES.fire;
const ic = name => `<svg class="ic" aria-hidden="true"><use href="../shared/icons/sprite.svg#${name}"/></svg>`;
const emblem = type => `<span class="emblem" aria-hidden="true"><svg viewBox="0 0 10 10"><use href="../shared/icons/types.svg#t-${type}"/></svg></span>`;
// Estado de uma conta -> ícone + texto (online, carregando, sem conexão, fechada, travada).
const OFFLINE = ['offline', 'disconnected', 'login'];
function statusOf(a, online = true) {
  const kind = a.alert?.kind;
  if (online === false || OFFLINE.includes(kind)) return { key: 'offline', icon: 'wifi-off', text: a.alert?.message || 'Sem conexão' };
  if (kind === 'crash') return { key: 'closed', icon: 'status-closed', text: a.alert.message };
  if (kind) return { key: 'frozen', icon: 'status-frozen', text: a.alert.message };
  if (a.loading) return { key: 'loading', icon: 'status-loading', text: 'Carregando…' };
  return { key: 'online', icon: 'status-online', text: 'Online' };
}
const RANK = ['online', 'loading', 'frozen', 'offline', 'closed'];
function setStatus(el, st) {
  if (el.dataset.status !== st.key) { el.dataset.status = st.key; el.innerHTML = ic(st.icon); }
  el.title = st.text;
  el.setAttribute('aria-label', st.text);
}
// Luz de uma conta no topo. Quando uma conta passa a precisar de atenção, a luz pisca três vezes.
const ATTENTION = ['frozen', 'closed', 'offline'];
function setLamp(el, st, text) {
  const before = el.dataset.status;
  if (before !== st.key) {
    el.dataset.status = st.key;
    // com problema ou carregando, a luz vira o ícone do estado (o mesmo do cabeçalho da conta):
    // dá para ver qual conta é e o que está acontecendo sem depender só da cor
    const icon = st.key !== 'online';
    el.classList.toggle('icon', icon);
    el.innerHTML = icon ? ic(st.icon) : '';
    if (!ATTENTION.includes(st.key)) el.classList.remove('pisca');   // carregando ou online não pisca
    if (before && ATTENTION.includes(st.key)) { el.classList.remove('pisca'); void el.offsetWidth; el.classList.add('pisca'); }
  }
  el.title = text;
  el.setAttribute('aria-label', text);
}
const paint = (el, type) => { const t = typeOf(type); el.style.setProperty('--type', t.color); el.style.setProperty('--glyph', t.glyph); };

const container = document.querySelector('#panels');
const panels = new Map();
const controls = new WeakMap();
let dragId = null, total = 0, editing = null;

// Aviso no topo. `fromState` = aviso que depende do estado (sem internet, extensão com erro): some sozinho
// quando o problema acaba. Os outros (erro de um comando, login esquecido) ficam até o próximo aviso.
function setNotice(text, fromState = false) {
  const fb = document.querySelector('#feedback');
  fb.textContent = text; fb.title = text; fb.dataset.notice = text;
  fb.dataset.source = fromState ? 'state' : 'ui';
}

async function send(cmd, value) {
  const result = await window.quadra.command(cmd, value);
  if (result?.error) setNotice(result.error);
}

// Menu da conta (renomear, tipo, esquecer login, voltar, zoom, som, mover…), aberto junto do elemento.
function openMenu(id, el) {
  const r = el.getBoundingClientRect();
  send('tag-menu', { id, x: Math.round(r.left), y: Math.round(r.bottom) });
}

// Campo de endereço: no cabeçalho estreito ele fica escondido e abre por cima do cabeçalho.
function openUrl(id) {
  const panel = panels.get(id);
  if (!panel) return;
  const input = panel.querySelector('.url');
  if (panel.matches('.compact, .alert')) panel.classList.add('url-open');
  input.focus();
  input.select();
}

function makePanel(id) {
  const panel = document.createElement('section');
  panel.className = 'panel';
  const windowButtons = detachedId
    ? `<button class="btn tool" data-action="attach" aria-label="Voltar para a janela principal" title="Voltar para a janela principal">${ic('attach')}</button>`
    : `<button class="btn tool expand" data-action="focus" aria-label="Ampliar conta">${ic('expand')}</button>`;
  panel.innerHTML = `<div class="bar">
    <strong class="tag handle" draggable="${!detachedId}" tabindex="0" role="button" aria-haspopup="menu">
      ${detachedId ? '' : `<span class="grip">${ic('grip')}</span>`}<span class="emblem-slot"></span><span class="state" role="img"></span><span class="name"></span>
    </strong>
    <button class="btn tool back" data-action="back" title="Voltar" aria-label="Voltar">${ic('back')}</button>
    <input class="url" aria-label="Endereço da conta" placeholder="Endereço…" spellcheck="false">
    <button class="btn tool edit-url" data-action="edit-url" title="Editar o endereço da conta" aria-label="Editar o endereço da conta">${ic('globe')}</button>
    <span class="alert-pill"><span class="alert-text" role="alert"></span><span class="alert-time"></span>
      <button class="btn tool ghost" data-action="dismiss-alert" title="Dispensar aviso" aria-label="Dispensar aviso">${ic('close')}</button></span>
    <span class="zoombox"><button class="btn tool" data-action="zoom-out" title="Diminuir zoom" aria-label="Diminuir zoom">${ic('zoom-out')}</button><span class="zoom"></span><button class="btn tool" data-action="zoom-in" title="Aumentar zoom" aria-label="Aumentar zoom">${ic('zoom-in')}</button></span>
    <button class="btn tool mute" data-action="mute"></button>
    <div class="account-actions" role="group" aria-label="Ações da conta">
      <button class="btn tool reload" data-action="reload" aria-label="Recarregar conta">${ic('reload')}</button>
      ${windowButtons}
      <button class="btn tool more" data-action="more" title="Mais ações da conta" aria-label="Mais ações da conta" aria-haspopup="menu">${ic('chev')}</button>
    </div>
  </div><div class="drop">${ic('swap')}<span>Soltar aqui para trocar</span></div>`;

  panel.addEventListener('click', e => {
    const button = e.target.closest('[data-action]'), action = button?.dataset.action;
    if (!action) return;
    if (action === 'edit-url') return openUrl(id);
    if (action === 'more') return openMenu(id, button);
    send(action.startsWith('zoom-') ? 'zoom' : action, { id, delta: action === 'zoom-in' ? 0.1 : -0.1 });
  });
  const url = panel.querySelector('.url');
  url.addEventListener('keydown', e => {
    if (e.key === 'Enter') { send('navigate', { id, url: e.target.value }); if (panel.classList.contains('url-open')) url.blur(); }
    if (e.key === 'Escape' && panel.classList.contains('url-open')) panel.querySelector('.tag').focus();
  });
  url.addEventListener('blur', () => panel.classList.remove('url-open'));

  const tag = panel.querySelector('.tag');
  tag.addEventListener('contextmenu', e => { e.preventDefault(); send('tag-menu', { id }); });
  tag.addEventListener('dblclick', e => { e.preventDefault(); startRename(id); });
  // Pelo teclado: Tab chega no nome; Enter, Espaço ou a tecla de menu abrem o menu da conta; F2 renomeia.
  tag.addEventListener('keydown', e => {
    if (editing === id) return;
    if (e.key === 'F2') { e.preventDefault(); startRename(id); }
    else if (['Enter', ' ', 'ContextMenu'].includes(e.key) || (e.key === 'F10' && e.shiftKey)) { e.preventDefault(); openMenu(id, tag); }
  });

  if (!detachedId) {
    tag.addEventListener('dragstart', e => {
      if (editing === id) { e.preventDefault(); return; }
      dragId = id;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', panel.dataset.label || `Conta ${id}`);
      document.body.classList.add('dragging');
      panel.classList.add('dragged');
      send('drag-start');
    });
    tag.addEventListener('dragend', e => {
      document.body.classList.remove('dragging');
      panel.classList.remove('dragged');
      // Solto fora da janela: destaca a conta numa janela própria, onde o mouse estava.
      const { screenX: x, screenY: y } = e;
      const outside = (x || y) && (x < window.screenX || y < window.screenY ||
        x > window.screenX + window.outerWidth || y > window.screenY + window.outerHeight);
      if (e.dataTransfer.dropEffect === 'none' && outside) send('detach', { id, x, y });
      dragId = null;
      send('drag-end');
    });
    panel.addEventListener('dragover', e => {
      if (dragId === null || dragId === id) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      panel.classList.add('over');
    });
    panel.addEventListener('dragleave', e => { if (!panel.contains(e.relatedTarget)) panel.classList.remove('over'); });
    panel.addEventListener('drop', e => {
      e.preventDefault();
      panel.classList.remove('over');
      if (dragId !== null && dragId !== id) send('move', { id: dragId, to: id });
    });
  }
  controls.set(panel, Object.fromEntries(['name', 'tag', 'url', 'zoom', 'mute', 'expand', 'emblem-slot', 'state'].map(key => [key, panel.querySelector('.' + key)])));
  container.append(panel);
  return panel;
}

// Clicou no jogo ou em outra janela: o endereço aberto por cima do cabeçalho fecha.
addEventListener('blur', () => { for (const p of panels.values()) p.classList.remove('url-open'); });

// ---------- Renomear direto no painel ----------
function startRename(id) {
  const panel = panels.get(id);
  if (!panel || editing !== null) return;
  editing = id;
  const tag = panel.querySelector('.tag'), name = panel.querySelector('.name');
  tag.draggable = false;
  const input = document.createElement('input');
  input.className = 'rename';
  input.maxLength = 20;
  input.value = panel.dataset.name || '';
  input.placeholder = `Conta ${id}`;
  input.setAttribute('aria-label', 'Nome da conta');
  name.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = commit => {
    if (done) return;
    done = true;
    input.replaceWith(name);
    tag.draggable = !detachedId;
    editing = null;
    if (commit) send('rename', { id, name: input.value });
  };
  input.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') finish(true);
    if (e.key === 'Escape') finish(false);
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', e => e.stopPropagation());
}
window.quadra.onUi(message => {
  if (message?.rename) startRename(message.rename);
  if (message?.editUrl) openUrl(message.editUrl);
  if (message?.notice) setNotice(message.notice);
});

// ---------- Cabeçalho ----------
document.querySelector('#reload-all').addEventListener('click', () => send('reload-all'));
document.querySelector('#pokedex').addEventListener('click', () => send('pokedex'));
document.querySelector('#help').addEventListener('click', () => send('app-menu'));
// Engrenagem: abre a janela Configurações (com extensão em erro, já na aba Extensões).
document.querySelector('#settings').addEventListener('click', e => send('settings', e.currentTarget.classList.contains('warn') ? 'extensoes' : undefined));
document.querySelector('#auto-reload').addEventListener('click', () => send('auto-reload'));
document.querySelector('#more').addEventListener('click', () => send('count', total + 1));
document.querySelector('#fewer').addEventListener('click', () => send('count', total - 1));
document.querySelector('#detached-list').addEventListener('click', e => {
  const id = Number(e.target.closest('[data-id]')?.dataset.id);
  if (id) send('attach', { id });
});

function chip(a) {
  const button = document.createElement('button');
  button.className = 'btn chip';
  button.dataset.id = a.id;
  button.title = `${a.label} está destacada. Clique para trazer de volta`;
  button.innerHTML = `${emblem(a.type)}<span></span>${ic('attach')}`;
  button.querySelector('span:not(.emblem)').textContent = a.label;
  paint(button, a.type);
  return button;
}


// ---------- Contagem regressiva da recarga ----------
const retries = new Map();   // painel -> horário da próxima tentativa
let ticker = null;
function tick() {
  const now = Date.now();
  for (const [panel, at] of retries) {
    const left = Math.max(0, Math.ceil((at - now) / 1000));
    panel.querySelector('.alert-time').textContent = left > 0 ? `em ${left}s` : 'agora';
    panel.querySelector('.alert-pill').title = `${panel.querySelector('.alert-text').textContent} — ${left > 0 ? `recarrega sozinha em ${left}s` : 'recarregando…'}`;
  }
  if (!retries.size) { clearInterval(ticker); ticker = null; }
}

function showAlert(panel, alert) {
  const text = panel.querySelector('.alert-text'), time = panel.querySelector('.alert-time');
  const had = panel.classList.contains('alert');
  panel.classList.toggle('alert', Boolean(alert));
  if (!alert) { text.textContent = ''; retries.delete(panel); return; }
  if (!had) { panel.classList.remove('flash'); void panel.offsetWidth; panel.classList.add('flash'); }
  if (text.textContent !== alert.message) text.textContent = alert.message;
  if (alert.retryAt) {
    retries.set(panel, alert.retryAt);
    if (!ticker) ticker = setInterval(tick, 1000);
    tick();
  } else {
    retries.delete(panel);
    time.textContent = alert.kind === 'offline' ? 'aguardando' : alert.paused ? 'pausada' : '';
    panel.querySelector('.alert-pill').title = alert.message + (alert.kind === 'offline' ? ' — recarrega quando a internet voltar'
      : alert.paused ? ' — a recarga automática parou depois de várias tentativas; use Recarregar'
      : alert.kind === 'login' ? ' — entre na conta de novo' : !alert.auto ? ' — recarga automática desligada' : '');
  }
}

// Botões e indicadores do topo: iguais na janela principal e na barra compacta das destacadas.
function toolbar(state) {
  for (const [sel, on, title] of [['#pokedex', state.pokedexOpen, state.pokedexOpen ? 'Fechar a Pokédex (Ctrl+P)' : 'Abrir a Pokédex (Ctrl+P)']]) {
    const b = document.querySelector(sel);
    b.classList.toggle('active', Boolean(on));
    b.setAttribute('aria-pressed', Boolean(on));
    b.title = title;
  }
  const auto = document.querySelector('#auto-reload');
  auto.classList.toggle('active', Boolean(state.autoReload));
  auto.setAttribute('aria-pressed', Boolean(state.autoReload));
  const loading = state.loadingAny ?? state.panels.some(a => a.loading);
  const error = state.alerts > 0 || state.online === false;
  document.body.classList.toggle('is-loading', loading);
  document.body.classList.toggle('is-error', error);
  document.body.classList.toggle('is-ok', !loading && !error);
  // Ícone ao lado dos LEDs: o pior estado entre as contas desta janela.
  const worst = state.panels.map(a => statusOf(a, state.online)).reduce((w, st) => RANK.indexOf(st.key) > RANK.indexOf(w.key) ? st : w,
    state.online === false ? statusOf({}, false) : { key: 'online', icon: 'status-online', text: 'Online' });
  const all = { online: 'Todas as contas online', loading: 'Carregando…', offline: 'Sem conexão', closed: 'Conta fechada', frozen: 'Conta travada' };
  const box = document.querySelector('#led-state');
  const summary = state.detachedWindow || state.panels.length === 1 ? worst.text : worst.key === 'online' ? all.online : `${all[worst.key]} — ${worst.text}`;
  box.dataset.status = worst.key;
  box.setAttribute('aria-label', summary);
  document.querySelector('#leds').title = summary;
  // Uma luz por conta, com a conta e o estado na dica; ao lado, o resumo em texto.
  const list = state.panels.length ? state.panels : [{ id: 0, label: '' }];
  if (box.dataset.ids !== list.map(a => a.id).join()) {
    box.dataset.ids = list.map(a => a.id).join();
    box.replaceChildren(...list.map(() => Object.assign(document.createElement('span'), { className: 'lamp' })));
    box.querySelectorAll('.lamp').forEach(el => el.setAttribute('role', 'img'));
  }
  const states = list.map(a => a.label ? statusOf(a, state.online) : worst);
  list.forEach((a, i) => setLamp(box.children[i], states[i], a.label ? `${a.label}: ${states[i].text}` : states[i].text));
  const online = states.filter(st => st.key === 'online').length;
  document.querySelector('#led-text').textContent = list.length > 1 && worst.key !== 'offline'
    ? (online === list.length ? `${online} contas online` : `${online} de ${list.length} online`)
    : worst.text;
}

window.quadra.onState(state => {
  toolbar(state);
  if (!state.detachedWindow) {
    total = state.total;
    document.querySelector('#total').textContent = state.total;
    document.querySelector('#fewer').disabled = state.total <= 1;
    document.querySelector('#more').disabled = state.total >= state.max;
    const list = document.querySelector('#detached-list');
    const key = state.detached.map(a => `${a.id}:${a.label}:${a.type}`).join();
    if (list.dataset.key !== key) { list.dataset.key = key; list.replaceChildren(...state.detached.map(chip)); }
    const feedback = document.querySelector('#feedback'), bad = state.extensionErrors || [];
    const notice = state.online === false ? 'Sem internet — as contas recarregam quando a conexão voltar'
      : bad.length ? `Extensão com erro — ${bad[0]}` : '';
    if (notice && feedback.dataset.notice !== notice) setNotice(notice, true);
    // o problema acabou (internet voltou, extensão corrigida): o aviso antigo some
    else if (!notice && feedback.dataset.source === 'state') setNotice('', true);
    feedback.classList.toggle('bad', state.online === false || bad.length > 0);
    // cada estado também no seu indicador (o texto do topo some em janelas estreitas):
    // sem internet já aparece nas luzes; extensão com erro aparece na engrenagem (que abre na aba Extensões)
    const gear = document.querySelector('#settings');
    gear.classList.toggle('warn', bad.length > 0);
    gear.title = bad.length ? `Extensão com erro: ${bad.join(' · ')} — clique para ver em Configurações › Extensões` : 'Configurações: geral, alertas, extensões, WhatsApp, atalhos';
    gear.setAttribute('aria-label', bad.length ? 'Configurações — uma extensão está com erro' : 'Configurações');
  } else {
    document.title = `4Idle • ${state.panels[0]?.label ?? ''}`;
  }

  const ids = new Set(state.panels.map(a => a.id));
  for (const [id, panel] of panels) if (!ids.has(id)) { retries.delete(panel); panel.remove(); panels.delete(id); }
  for (const a of state.panels) {
    const panel = panels.get(a.id) || panels.set(a.id, makePanel(a.id)).get(a.id);
    const refs = controls.get(panel);
    const rect = a.rect;
    panel.hidden = !rect;
    if (!rect) continue;
    const bounds = [rect.x, rect.y, rect.width, rect.height].join(':');
    if (panel.dataset.bounds !== bounds) {
      Object.assign(panel.style, { left: rect.x + 'px', top: rect.y + 'px', width: rect.width + 'px', height: rect.height + 'px' });
      panel.dataset.bounds = bounds;
    }
    panel.classList.toggle('compact', rect.width < 460);
    panel.classList.toggle('tiny', rect.width < 300);
    panel.classList.toggle('active', state.active === a.id && state.panels.length > 1);
    panel.classList.toggle('loading', a.loading);
    panel.classList.toggle('error', Boolean(a.alert));
    setStatus(refs.state, statusOf(a, state.online));

    // nome e tipo
    if (panel.dataset.type !== a.type) {
      panel.dataset.type = a.type;
      paint(panel, a.type);
      refs['emblem-slot'].innerHTML = emblem(a.type);
    }
    panel.dataset.name = a.name || '';
    panel.dataset.label = a.label;
    const name = refs.name;
    if (name.textContent !== a.label) name.textContent = a.label;
    const tagTitle = `${a.label} • ${typeOf(a.type).name}\nDuplo clique ou F2: renomear • Clique direito ou Enter: menu da conta` + (detachedId ? '' : '\nArraste para trocar de lugar, ou para fora da janela para destacar');
    refs.tag.title = tagTitle;
    refs.tag.setAttribute('aria-label', a.label + ' — ' + refs.state.getAttribute('aria-label'));

    const input = refs.url;
    if (document.activeElement !== input && input.value !== a.url) input.value = a.url;
    const zoom = Math.round(a.zoom * 100) + '%';
    if (refs.zoom.textContent !== zoom) refs.zoom.textContent = zoom;
    const mute = refs.mute;
    if (mute.dataset.muted !== String(a.muted)) { mute.dataset.muted = a.muted; mute.innerHTML = ic(a.muted ? 'muted' : 'sound'); }
    mute.setAttribute('aria-label', a.muted ? 'Ativar som da conta' : 'Silenciar conta');
    mute.title = `${a.muted ? 'Ativar' : 'Silenciar'} áudio (Ctrl+M na conta ativa)`;
    const expand = refs.expand;
    if (expand) {
      const focused = state.focus === a.id;
      if (expand.dataset.on !== String(focused)) { expand.dataset.on = focused; expand.innerHTML = ic(focused ? 'restore' : 'expand'); expand.classList.toggle('active', focused); }
      expand.setAttribute('aria-label', focused ? 'Restaurar conta' : 'Ampliar conta');
      expand.title = `${focused ? 'Restaurar' : 'Ampliar'} (Ctrl+${a.slot})`;
    }
    panel.querySelector('.account-actions .reload').title = a.loading ? 'Carregando…' : 'Recarregar (F5)';
    showAlert(panel, a.alert);
  }
});
send('ready');
