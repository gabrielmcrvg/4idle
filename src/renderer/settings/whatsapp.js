// Aba "WhatsApp" da janela Configurações: ativar o bot, conectar, escolher o grupo e mandar teste.
(() => {
const $ = s => document.querySelector(s);
const send = window.cfg.send;
const LABEL = { off: 'Desconectado', connecting: 'Conectando…', qr: 'Esperando o QR', code: 'Esperando o código', online: 'Conectado', error: 'Erro' };
let last = null;
let testing = false;   // "Mandar teste" fica bloqueado até o envio terminar

function feedback(text, ok) {
  const f = $('#wa-msg');
  f.hidden = !text; f.textContent = text || ''; f.className = 'wa-feedback ' + (ok ? 'ok' : 'bad');
}
function error(text) { $('#wa-error').hidden = !text; $('#wa-error').textContent = text || ''; }

window.quadra.onState(s => {
  if (!s.whatsapp) return;
  last = s;
  const view = s.status === 'error' ? 'off' : s.status;
  document.querySelectorAll('[data-view]').forEach(el => { el.hidden = el.dataset.view !== view; });
  const st = $('#wa-state');
  st.className = 'wa-status ' + (s.status === 'online' ? 'online' : s.status === 'error' ? 'error' : s.status === 'off' ? '' : 'wait');
  $('#wa-state-text').textContent = LABEL[s.status] || s.status;
  if (s.qr) $('#qr').src = s.qr;
  if (s.code) $('#code').textContent = s.code;
  const phone = n => (/^\d{12,13}$/.test(n) ? `+${n.slice(0, 2)} ${n.slice(2, 4)} ${n.slice(4, -4)}-${n.slice(-4)}` : '+' + n);
  $('#me').textContent = s.me ? phone(String(s.me.number)) + (s.me.name ? ` (${s.me.name})` : '') : '—';
  error(s.error);
  $('#enabled').checked = Boolean(s.enabled);
  $('#off-note').hidden = Boolean(s.enabled);
  $('#conn-card').hidden = !s.enabled;
  $('#group-card').hidden = !s.enabled || s.status !== 'online';
  // A lista de grupos só é refeita quando muda (refazer a cada atualização fechava a lista aberta e perdia o foco).
  const sel = $('#group');
  const groups = s.groups || [];
  const key = JSON.stringify([groups.map(g => [g.id, g.name, g.size]), s.target, s.targetName]);
  if (sel.dataset.key !== key) {
    sel.dataset.key = key;
    sel.replaceChildren(new Option(groups.length ? 'Escolha um grupo…' : 'Nenhum grupo encontrado', ''),
      ...groups.map(g => new Option(`${g.name} (${g.size})`, g.id)));
    if (s.target && !groups.some(g => g.id === s.target)) sel.add(new Option(s.targetName || 'Grupo salvo', s.target));
    sel.value = s.target || '';
  }
  $('#test').disabled = testing || !s.target;
});

$('#enabled').addEventListener('change', e => { error(''); send('wa-enable', e.target.checked); });
$('#qr-btn').addEventListener('click', () => { error(''); send('wa-qr'); });
$('#code-form').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await send('wa-code', $('#phone').value);
  if (r?.error) error(r.error);
});
document.querySelectorAll('[data-cancel]').forEach(b => b.addEventListener('click', () => send('wa-cancel')));
$('#logout').addEventListener('click', () => send('wa-logout'));
$('#refresh').addEventListener('click', async () => { const r = await send('wa-groups'); feedback(r?.error || '', false); });
$('#group').addEventListener('change', e => { feedback(''); send('wa-target', e.target.value); });
$('#test').addEventListener('click', async () => {
  const b = $('#test');
  if (testing) return;
  testing = true;
  b.disabled = true; b.classList.add('busy'); feedback('Mandando…', true);
  let r;
  try { r = await send('wa-test'); } finally { testing = false; }
  b.classList.remove('busy'); b.disabled = !last?.target;
  feedback(r?.error || 'Mensagem de teste enviada. Confira no grupo.', !r?.error);
});
})();
