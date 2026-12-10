// Comandos que as páginas mandam ao processo principal (via preload).
const { app, BrowserWindow, ipcMain, shell } = require('electron');
const fs = require('node:fs');
const { ctx, alive } = require('./context');
const { TYPE_KEYS, save } = require('./config');
const { layout, MAX } = require('./layout');
const accounts = require('./accounts');
const dex = require('./windows/pokedex');
const settings = require('./windows/settings');
const extWindow = require('./windows/extensions');
const waWindow = require('./windows/whatsapp');
const alertsWindow = require('./windows/alerts');
const painel = require('./windows/painel');
const extensions = require('./extensions/catalog');
const recorder = require('./recorder');
const gameupdate = require('./gameupdate');
const menus = require('./menus');
const ui = require('./main-window');

function isTrusted(event) {
  const sender = event.sender;
  if (event.senderFrame !== sender.mainFrame) return false;
  if (alive(ctx.win) && sender === ctx.win.webContents) return true;
  if (settings.owns(sender) || dex.owns(sender) || painel.owns(sender)) return true;
  return [...ctx.detached.values()].some(dw => alive(dw) && dw.webContents === sender);
}

// Recarga automática: liga/desliga na aba Geral de Configurações (salvo nas preferências).
function setAutoReload(on) {
  ctx.config.autoReload = on;
  for (const m of ctx.monitors.values()) m.setAuto(on);
  save(); ui.state(); settings.publishGeneral();
}

// Comandos da janela Configurações: cada aba fala com o seu módulo.
async function settingsCommand(cmd, value, owner) {
  if (cmd === 'ready') { settings.publishGeneral(); alertsWindow.command('ready'); waWindow.push(); return; }
  if (cmd === 'tab') { settings.remember(String(value)); return; }
  if (cmd === 'geral-auto-reload') { setAutoReload(Boolean(value)); return; }
  if (cmd === 'geral-autoupdate') { gameupdate.setEnabled(Boolean(value)); settings.publishGeneral(); return; }
  if (cmd === 'geral-record') { if (value) recorder.start(); else recorder.stop(); settings.publishGeneral(); return; }
  if (cmd === 'open-folder') {
    if (value === 'dados') shell.openPath(app.getPath('userData'));
    if (value === 'extensoes') shell.openPath(extensions.ensureExtDir());
    if (value === 'gravacoes') { fs.mkdirSync(recorder.folder(), { recursive: true }); shell.openPath(recorder.folder()); }
    return;
  }
  if (cmd.startsWith('ext-') || cmd === 'reload-all') return extWindow.extCommand(cmd, value, owner);
  if (cmd.startsWith('wa-')) return waWindow.waCommand(cmd, value, owner);
  if (cmd.startsWith('alerts-') || cmd === 'shiny-set') return alertsWindow.command(cmd, value);
  return { error: 'Comando desconhecido.' };
}

ipcMain.handle('command', async (event, cmd, value) => {
  if (!isTrusted(event)) return { error: 'Acesso negado' };
  if (typeof cmd !== 'string') return { error: 'Comando inválido' };
  try {
    if (settings.owns(event.sender)) return await settingsCommand(cmd, value, BrowserWindow.fromWebContents(event.sender));
    if (dex.owns(event.sender)) { if (cmd === 'pokedex-hide') dex.hidePokedex(); return; }
    // Janela Painel: só pede o estado e abre as regras de alerta em Configurações.
    if (painel.owns(event.sender)) {
      if (cmd === 'ready') painel.publish(ui.painelState(), true);
      if (cmd === 'settings') settings.openSettings('alertas');
      return;
    }
    if (cmd === 'ready') { ui.arrange(); return; }
    if (cmd === 'reload-all') { accounts.reloadAll(); return; }
    if (cmd === 'pokedex') { dex.togglePokedex(BrowserWindow.fromWebContents(event.sender)); return; }
    if (cmd === 'app-menu') { menus.appMenu(event.sender); return; }
    if (cmd === 'settings') { settings.openSettings(typeof value === 'string' ? value : undefined); return; }
    if (cmd === 'painel') { painel.openPanel(); return; }
    if (cmd === 'drag-start' || cmd === 'drag-end') { ctx.dragging = cmd === 'drag-start'; ui.arrange(); return; }
    if (cmd === 'count') {
      const n = Number(value);
      if (!Number.isInteger(n) || n < 1 || n > MAX) return;
      while (ctx.config.accounts.length < n) accounts.addAccount();
      while (ctx.config.accounts.length > n) accounts.removeAccount(ctx.config.accounts.at(-1).id);
      save(); ui.arrange(); return;
    }
    const id = value?.id, a = accounts.acc(id);
    if (!a) return;
    if (cmd === 'head') { ui.setHead(id, value.height); return; }
    const wc = ctx.views.get(id).webContents;
    if (cmd === 'move') {
      const list = ctx.config.accounts, from = list.indexOf(a), to = list.findIndex(b => b.id === value.to);
      if (to < 0 || from === to) return;
      [list[from], list[to]] = [list[to], list[from]];
      ui.arrange();
    }
    if (cmd === 'remove') { accounts.removeAccount(id); ui.arrange(); }
    if (cmd === 'detach') accounts.detach(id, value);
    if (cmd === 'attach' && ctx.detached.has(id)) ctx.detached.get(id).close();
    if (cmd === 'navigate') { const url = accounts.safeURL(value.url); ctx.monitors.get(id)?.manual(); accounts.navigate(id, url); }
    if (cmd === 'dismiss-alert') ctx.monitors.get(id)?.dismiss();
    if (cmd === 'tag-menu') menus.tagMenu(a, event.sender, { x: Number(value.x), y: Number(value.y) });
    if (cmd === 'forget-login') accounts.forgetLogin(a, BrowserWindow.fromWebContents(event.sender));
    if (cmd === 'rename') accounts.rename(a, value.name);
    if (cmd === 'set-type' && TYPE_KEYS.includes(value.type)) a.type = value.type;
    if (cmd === 'back' && wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack();
    if (cmd === 'reload') accounts.reloadAccount(a);
    if (cmd === 'focus') { ctx.focus = ctx.focus === id ? null : id; ui.arrange(); }
    if (cmd === 'mute') accounts.toggleMute(a);
    if (cmd === 'zoom') { a.zoom = Math.max(0.3, Math.min(1.5, Math.round((a.zoom + Number(value.delta)) * 10) / 10)); wc.setZoomFactor(a.zoom); }
    save(); ui.state();
  } catch (e) { return { error: e.message }; }
});

// (exportado assim para funcionar mesmo com módulos que se usam mutuamente)
Object.assign(module.exports, { isTrusted });
