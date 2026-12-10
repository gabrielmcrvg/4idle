// Aba "Extensões" da janela Configurações: instalar (navegador, Chrome Web Store, pasta/arquivo), listar e remover.
(() => {
const $ = s => document.querySelector(s);
const cmd = window.cfg.send;

// As listas são montadas elemento por elemento (sem HTML em texto): nome, versão, sites e erros de uma extensão
// viram só texto, e o ícone só é usado se for uma imagem PNG embutida (como o processo principal manda).
const SVG = 'http://www.w3.org/2000/svg';
function ic(name) {
  const svg = document.createElementNS(SVG, 'svg'), use = document.createElementNS(SVG, 'use');
  svg.setAttribute('class', 'ic'); svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `../shared/icons/sprite.svg#${name}`);
  svg.append(use);
  return svg;
}
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node[key] = value;
  }
  node.append(...children.filter(c => c != null && c !== false).map(c => (typeof c === 'object' ? c : String(c))));
  return node;
}
const icon = src => (typeof src === 'string' && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(src)
  ? el('img', { class: 'xicon', src, alt: '' }) : el('span', { class: 'xicon none' }, ic('puzzle')));
const sitesLine = sites => (Array.isArray(sites) && sites.length
  ? el('span', {}, ic('globe'), el('span', {}, sites.slice(0, 4).join(', ') + (sites.length > 4 ? ` +${sites.length - 4}` : ''))) : null);
const muted = text => el('div', { class: 'muted' }, text);

// ---------- aviso no rodapé ----------
function notice(text, { kind = 'ok', reload = false } = {}) {
  const el = $('#notice');
  el.hidden = false;
  el.className = `ext-notice ${kind}`;
  $('#notice-text').textContent = text;
  $('#reload-all').hidden = !reload;
}
$('#reload-all').addEventListener('click', async () => { await cmd('reload-all'); notice('Contas recarregadas. As extensões já estão ativas nas páginas.'); });

async function run(promise, busyButton) {
  busyButton?.classList.add('busy');
  if (busyButton) busyButton.disabled = true;
  try {
    const r = await promise;
    if (r?.error) notice(r.error, { kind: 'bad' });
    else if (r?.ok && r.version !== undefined) notice(`“${r.name}” ${r.version} instalada em ${r.accounts ?? 'todas as'} conta${r.accounts === 1 ? '' : 's'}. Recarregue as contas para ela aparecer nas páginas.`, { reload: true });
    else if (r?.ok) notice(`“${r.name}” removida. Recarregue as contas para ela sumir das páginas.`, { reload: true });
    if (r?.ok) { await refresh(); if (!$('[data-pane=browser]').hidden && $('#scan-list').childElementCount) scan(); }
    return r;
  } finally {
    busyButton?.classList.remove('busy');
    if (busyButton) busyButton.disabled = false;
  }
}

// ---------- abas de instalação ----------
// Clique ou setas (← →, Home, End) trocam de aba; só a aba escolhida fica na ordem do Tab.
window.cfg.tablist($('#aba-extensoes .tabs'));
$('#tab-store').addEventListener('click', () => $('#store-link').focus());

// ---------- do navegador ----------
const STATUS = { new: ['Instalar', 'new'], update: ['Atualizar', 'upd'], installed: ['Instalada', 'done'] };
async function scan() {
  const list = $('#scan-list');
  list.replaceChildren(muted('Procurando…'));
  const found = await cmd('ext-scan');
  if (!Array.isArray(found) || !found.length) {
    list.replaceChildren(muted('Nenhuma extensão encontrada no Brave, Chrome, Edge ou Vivaldi deste PC.'));
    return;
  }
  list.replaceChildren(...found.map(e => {
    const [label, cls] = STATUS[e.status] || STATUS.new, done = e.status === 'installed';
    return el('div', { class: 'xrow' }, icon(e.icon),
      el('div', { class: 'xinfo' }, el('b', {}, e.name), ' ', el('span', { class: 'ver' }, e.version),
        el('small', {}, el('span', {}, `${e.browser}, ${e.profile}`), sitesLine(e.sites))),
      el('button', { class: `btn mini ${cls}`, dataset: { key: String(e.key) }, disabled: done }, done ? ic('check') : null, el('span', {}, label)));
  }));
}
$('#scan').addEventListener('click', () => run(scan(), $('#scan')));
$('#scan-list').addEventListener('click', e => {
  const b = e.target.closest('[data-key]');
  if (b) run(cmd('ext-install-browser', { key: b.dataset.key }), b);
});

// ---------- Chrome Web Store ----------
$('#store-form').addEventListener('submit', e => {
  e.preventDefault();
  const link = $('#store-link').value.trim();
  if (!link) { $('#store-link').focus(); return; }
  run(cmd('ext-install-store', { link }), e.submitter || $('#store-form button')).then(r => { if (r?.ok) $('#store-link').value = ''; });
});

// ---------- pasta ou arquivo ----------
$('#pick-folder').addEventListener('click', e => run(cmd('ext-install-folder'), e.currentTarget));
$('#pick-file').addEventListener('click', e => run(cmd('ext-install-file'), e.currentTarget));
$('#open-folder').addEventListener('click', () => cmd('ext-open-folder'));

// ---------- instaladas ----------
// Resumo no topo: quantas estão ativas e se alguma está com erro.
function status(list) {
  const el = $('#ext-status'), bad = list.filter(e => e.error).length, on = list.filter(e => e.loaded && !e.error).length;
  el.className = bad ? 'bad' : on ? 'ok' : '';
  el.querySelector('span').textContent = bad ? `${bad} com erro, ${on} ativa${on === 1 ? '' : 's'}`
    : on ? `${on} extens${on === 1 ? 'ão ativa' : 'ões ativas'} em todas as contas` : 'Nenhuma extensão ativa';
}
async function refresh() {
  const { installed = [], accounts } = await cmd('ext-list') || {};
  $('#acc-count').textContent = accounts ? `todas as ${accounts}` : 'todas as';
  const box = $('#installed');
  status(installed);
  if (!installed.length) {
    box.replaceChildren(el('div', { class: 'empty' }, ic('inbox'), el('b', {}, 'Nenhuma extensão instalada.'), el('span', {}, 'Use uma das opções abaixo para instalar.')));
    return;
  }
  box.replaceChildren(...installed.map(e => {
    const fromProject = e.source === 'projeto';
    const state = e.error
      ? [el('span', { class: 'err' }, ic('warning'), e.error)]
      : [e.loaded ? el('span', { class: 'on' }, el('i', { class: 'lamp' }), 'ativa em todas as contas') : el('span', { class: 'off' }, el('i', { class: 'lamp' }), 'não carregada'), sitesLine(e.sites)];
    return el('div', { class: `xrow big${e.error ? ' has-error' : ''}` }, icon(e.icon),
      el('div', { class: 'xinfo' }, el('b', {}, e.name), ' ', el('span', { class: 'ver' }, e.version),
        fromProject ? ' ' : null, fromProject ? el('span', { class: 'tag' }, 'pasta do projeto') : null,
        e.description ? el('p', {}, e.description) : null,
        el('small', {}, ...state)),
      el('button', { class: 'btn mini danger', dataset: { remove: String(e.folder) }, disabled: fromProject,
        title: fromProject ? 'Está na pasta extensions do projeto' : 'Remover de todas as contas' }, ic('trash'), el('span', {}, 'Remover')));
  }));
}
$('#installed').addEventListener('click', e => {
  const b = e.target.closest('[data-remove]');
  if (b && !b.disabled) run(cmd('ext-remove', { folder: b.dataset.remove }), b);
});

// Relê a lista ao abrir a aba e ao voltar para a janela (a extensão pode ter dado erro nas contas).
let visible = false;
window.cfg.onShow(name => { visible = name === 'extensoes'; if (visible) refresh(); });
addEventListener('focus', () => { if (visible) refresh(); });
})();
