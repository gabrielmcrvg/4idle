// Economia nas páginas que ninguém está vendo: HUB escondido na bandeja, ou conta escondida porque outra
// está ampliada. Nesses casos o Chromium para de desenhar quadros e espaça os timers da página (no mínimo
// 1 vez por segundo). O socket do jogo continua aberto e os alertas são lidos pelo processo principal,
// então nada disso para. Quando a página aparece de novo, volta ao normal.
//
// A ordem importa: a economia precisa ser ligada ANTES de esconder (senão o Chromium não percebe que a
// página sumiu) e desligada DEPOIS de mostrar.
const { BrowserWindow } = require('electron');
const { ctx } = require('./context');

const saving = new WeakMap();   // webContents -> economia ligada?
let inTray = false;

function set(wc, on) {
  if (!wc || wc.isDestroyed() || (saving.get(wc) ?? false) === on) return;
  saving.set(wc, on);
  try { wc.setBackgroundThrottling(on); } catch {}
}

// Conta presa na janela principal: `shown` = aparece na tela agora.
const account = (id, shown) => set(ctx.views.get(id)?.webContents, inTray || !shown);

// Antes de esconder tudo na bandeja: as contas e as páginas das janelas (HUB, destacadas, Alertas…).
function enterTray() {
  inTray = true;
  for (const v of ctx.views.values()) set(v.webContents, true);
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) set(w.webContents, true);
}

// Depois de mostrar as janelas: as páginas das janelas voltam ao normal; as contas, quem decide é o arrange().
function leaveTray() {
  inTray = false;
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) set(w.webContents, false);
  for (const id of ctx.detached.keys()) set(ctx.views.get(id)?.webContents, false);
}

module.exports = { account, enterTray, leaveTray, inTray: () => inTray };
