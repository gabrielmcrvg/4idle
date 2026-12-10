// Aba "WhatsApp" da janela Configurações: conectar o número do bot (QR ou código), escolher o grupo e testar.
// Também leva os alertas ao grupo. A janela em si fica em windows/settings.js.
const { dialog } = require('electron');
const wa = require('../whatsapp');
const alerts = require('../alerts');
const commands = require('../commands');   // responde /estoque, /shinies… no grupo
const settings = require('./settings');

function push(s = wa.state()) { settings.send('state', { whatsapp: true, ...s }); }
wa.events.on('change', push);
// Cada shiny vira mensagem no grupo. Sem conexão, o aviso espera (até 20) e sai quando o WhatsApp voltar.
const pending = [];
const ready = () => { const s = wa.state(); return s.status === 'online' && Boolean(s.target); };
function flush() {
  while (ready() && pending.length) {
    const m = pending.shift();
    // atualização do jogo: com vários HUBs no mesmo bot, só um avisa cada versão
    if (m.tipo === 'atualizacao') { commands.sendOnce(m.text); continue; }
    const tag = mention(m.conta);
    wa.send(tag ? `@${tag.user} ${m.text}` : m.text, tag ? [tag.id] : []).catch(() => {});
  }
}
// Quem marcar: escolhido por conta na janela Alertas; só vale se a pessoa estiver no grupo escolhido.
function mention(conta) {
  const id = conta != null ? alerts.config().marcar?.[conta] : null;
  if (!id) return null;
  const p = wa.participants().find(x => x.id === id);
  return p ? { id: p.id, user: p.id.split('@')[0] } : null;
}
alerts.events.on('alert', ({ tipo, text, conta }) => {
  // bot desligado, ou WhatsApp nunca conectado neste HUB: só a notificação do Windows
  if (!wa.enabled() || !wa.hasSession()) return;
  pending.push({ tipo, conta, text: pending.length || !ready() ? text + ' (aviso atrasado: o WhatsApp estava desconectado)' : text });
  if (pending.length > 20) pending.shift();
  flush();
});
wa.events.on('change', () => flush());

const openWhatsApp = () => settings.openSettings('whatsapp');

async function waCommand(cmd, value, owner = settings.current()) {
  if (cmd === 'ready') return push();
  if (cmd === 'wa-enable') { wa.setEnabled(Boolean(value)); if (!value) pending.length = 0; return; }
  if (cmd === 'wa-qr') return wa.start(null);
  if (cmd === 'wa-code') {
    const digits = String(value || '').replace(/\D/g, '');
    if (digits.length < 12 || digits.length > 13) return { error: 'Digite o número do bot com DDI e DDD, ex.: 55 11 91234-5678.' };
    return wa.start(digits);
  }
  if (cmd === 'wa-cancel') return wa.stop();
  if (cmd === 'wa-groups') { try { await wa.refreshGroups(); } catch { return { error: 'Não consegui buscar os grupos.' }; } return; }
  if (cmd === 'wa-target') return wa.setTarget(String(value || ''));
  if (cmd === 'wa-test') {
    try { await wa.send('✅ Teste do 4Idle: os alertas de shiny vão chegar neste grupo.'); return { ok: true }; }
    catch (e) { return { error: e?.message || 'Não consegui mandar a mensagem.' }; }
  }
  if (cmd === 'wa-logout') {
    const { response } = await dialog.showMessageBox(owner || undefined, { type: 'warning', buttons: ['Desconectar', 'Cancelar'], defaultId: 1, cancelId: 1, noLink: true,
      title: 'Desconectar o WhatsApp', message: 'Desconectar este HUB do número do bot?',
      detail: 'Ele sai da lista de aparelhos conectados do bot e para de mandar alertas. Para voltar, é só conectar de novo.' });
    if (response !== 0) return { canceled: true };
    await wa.logout();
  }
}

Object.assign(module.exports, { openWhatsApp, waCommand, push });
