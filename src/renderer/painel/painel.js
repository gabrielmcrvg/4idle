// Janela Painel: um cartão por conta com estado, os números da faixa de resumo e os itens raros detalhados.
// Cada cartão é criado uma vez; a cada estado novo, só os números que mudaram são trocados.
(() => {
const { METRICS, ic, full, statusOf } = window.Resumo;
const TYPES = QUADRA_TYPES;
const send = (cmd, value) => window.quadra.command(cmd, value);
const grid = document.querySelector('#contas');
const cards = new Map();   // id da conta -> { card, refs }

const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

function row(icon, label, k) {
  const div = document.createElement('div'), dt = document.createElement('dt'), dd = document.createElement('dd');
  if (k) dt.dataset.k = k;
  dt.innerHTML = icon ? ic(icon) : '';
  dt.append(label);
  dd.textContent = '—';
  dd.className = 'unknown';
  div.append(dt, dd);
  return { div, dd };
}

function makeCard(c) {
  const card = document.createElement('section');
  card.className = 'pn-card';
  card.setAttribute('aria-labelledby', `pn-nome-${c.id}`);
  const head = document.createElement('div');
  head.className = 'pn-head';
  head.innerHTML = `<span class="emblem" aria-hidden="true"><svg viewBox="0 0 10 10"><use href=""/></svg></span><h2 id="pn-nome-${c.id}"></h2><span class="pn-state" role="status">${ic('status-online')}<span></span></span>`;
  const metrics = document.createElement('dl');
  metrics.className = 'pn-metrics';
  metrics.setAttribute('aria-label', 'Resumo da conta');
  const values = {};
  for (const m of METRICS) { const r = row(m.icon, m.label, m.k); r.div.title = m.hint; values[m.k] = r.dd; metrics.append(r.div); }
  const h3 = document.createElement('h3');
  h3.innerHTML = `${ic("gem")}Itens raros, um por um`;
  const items = document.createElement('dl');
  items.className = 'pn-items';
  items.setAttribute('aria-label', 'Itens raros no estoque, item por item');
  const when = document.createElement('p');
  when.className = 'pn-when';
  card.append(head, metrics, h3, items, when);
  return { card, refs: { name: head.querySelector('h2'), emblem: head.querySelector('.emblem'), use: head.querySelector('use'),
    state: head.querySelector('.pn-state'), stateText: head.querySelector('.pn-state span'), values, items, itemRows: new Map(), when } };
}

function paintNumber(dd, n, low) {
  setText(dd, full(n));
  dd.classList.toggle('unknown', n == null);
  dd.classList.toggle('low', Boolean(low));
}

function update(refs, c, online) {
  setText(refs.name, c.label);
  refs.name.title = c.label;
  const t = TYPES[c.type] || TYPES.fire;
  if (refs.emblem.dataset.type !== c.type) {
    refs.emblem.dataset.type = c.type;
    refs.emblem.style.setProperty('--type', t.color);
    refs.emblem.style.setProperty('--glyph', t.glyph);
    refs.use.setAttribute('href', `../shared/icons/types.svg#t-${c.type}`);
  }
  const st = statusOf(c, online);
  const text = st.text + (c.detached ? ' · em janela destacada' : '');
  if (refs.state.dataset.status !== st.key) { refs.state.dataset.status = st.key; refs.state.querySelector('svg').outerHTML = ic(st.icon); }
  setText(refs.stateText, text);
  refs.state.title = text;
  refs.state.closest('.pn-card').classList.toggle('alert', st.key !== 'online' && st.key !== 'loading');

  const inv = c.inv || {};
  for (const m of METRICS) paintNumber(refs.values[m.k], inv[m.k] ?? null, inv.baixo?.includes(m.k));
  for (const r of inv.rarosItens || []) {
    let dd = refs.itemRows.get(r.id);
    if (!dd) { const x = row(null, r.nome); refs.items.append(x.div); dd = x.dd; refs.itemRows.set(r.id, dd); }
    paintNumber(dd, r.qtd, false);
  }
  setText(refs.when, inv.em ? `Última leitura do estoque às ${new Date(inv.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'O estoque aparece quando o jogo mandar a mochila desta conta.');
}

window.quadra.onState(s => {
  if (!s?.painel) return;
  document.querySelector('#wait').hidden = true;
  const ids = s.contas.map(c => c.id);
  for (const [id, x] of cards) if (!ids.includes(id)) { x.card.remove(); cards.delete(id); }
  for (const c of s.contas) {
    let x = cards.get(c.id);
    if (!x) { x = makeCard(c); cards.set(c.id, x); }
    update(x.refs, c, s.online);
  }
  // mesma ordem das contas no HUB (só reordena quando muda)
  const order = ids.join();
  if (grid.dataset.order !== order) { grid.dataset.order = order; grid.replaceChildren(...ids.map(id => cards.get(id).card)); }
});

document.querySelector('#regras').addEventListener('click', () => send('settings'));
send('ready');
})();
