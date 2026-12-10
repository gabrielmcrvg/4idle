// Aba "Alertas" da janela Configurações: o que avisar e onde, estoque de cada conta, contadores de shiny e
// últimos alertas. A janela em si fica em windows/settings.js.
const alerts = require('../alerts');
const shiny = require('../shiny');
const wa = require('../whatsapp');
const settings = require('./settings');

let pending = null, lastState = null;

function state() {
  const w = wa.state();
  return { alertas: true, ...alerts.summary(), shiny: shiny.summary(),
    whatsapp: { status: w.status, grupo: w.targetName || '', conectado: w.status === 'online' && Boolean(w.target), participantes: wa.participants() } };
}
// Agrupa rajadas das quatro contas. Apenas a interface espera até 150 ms;
// a detecção e o envio dos alertas continuam imediatos.
function publish(force = false) {
  if (pending !== null) { clearTimeout(pending); pending = null; }
  if (!settings.isOpen()) return;
  const snapshot = state(), key = JSON.stringify(snapshot);
  if (!force && key === lastState) return;
  settings.send('state', snapshot);
  lastState = key;
}
function push() {
  if (!settings.isOpen() || pending !== null) return;
  pending = setTimeout(() => { pending = null; publish(); }, 150);
}
alerts.events.on('change', push);
shiny.events.on('change', push);
wa.events.on('change', push);
// Janela fechada: nada pendente; ao reabrir, a página recebe o estado inteiro de novo.
settings.onClosed(() => {
  if (pending !== null) clearTimeout(pending);
  pending = null; lastState = null;
});

const openAlerts = () => settings.openSettings('alertas');

function command(cmd, value) {
  if (cmd === 'ready') return publish(true);
  if (cmd === 'alerts-set') { alerts.setConfig(value || {}); return; }
  if (cmd === 'shiny-set') { shiny.setCounts(Number(value?.id), value || {}); return; }
}

Object.assign(module.exports, { openAlerts, command, publish });
