// Janela "Configurações": uma janela só, com abas (Geral, Alertas, Extensões, WhatsApp, Atalhos, Avançado, Sobre).
// Aqui fica só a janela e a aba Geral/Avançado/Sobre. Os dados das abas Alertas, WhatsApp e Extensões vêm de
// windows/alerts.js, windows/whatsapp.js e windows/extensions.js, que mandam o estado por `send`.
const windowChrome = require('../window-chrome');
const { app, BrowserWindow } = require('electron');
const { ctx, paths, BG, secured, alive } = require('../context');
const recorder = require('../recorder');
const gameupdate = require('../gameupdate');

const TABS = ['geral', 'alertas', 'extensoes', 'whatsapp', 'atalhos', 'avancado', 'sobre'];
let win = null;
let lastTab = 'geral';   // ao reabrir, volta na última aba usada
const closers = [];

// Abre (ou traz para a frente) a janela, na aba pedida. Sem aba: a última usada.
function openSettings(tab) {
  const want = TABS.includes(tab) ? tab : null;
  if (want) lastTab = want;
  if (alive(win)) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    if (want) win.webContents.send('ui', { tab: want });
    return win;
  }
  win = new BrowserWindow({ ...windowChrome(), width: 940, height: 780, minWidth: 480, minHeight: 520, parent: ctx.win, backgroundColor: BG,
    icon: paths.icon, title: '4Idle • Configurações', autoHideMenuBar: true, webPreferences: { ...secured, preload: paths.preload } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('page-title-updated', event => event.preventDefault());
  win.on('closed', () => { win = null; for (const fn of closers) fn(); });
  win.loadFile(paths.page('settings'), { query: { aba: lastTab } });
  return win;
}

// A página avisa qual aba a pessoa escolheu (para reabrir nela).
function remember(tab) { if (TABS.includes(tab)) lastTab = tab; }

// Estado das abas Geral, Avançado e Sobre.
function general() {
  return { geral: true, autoReload: Boolean(ctx.config?.autoReload), autoUpdate: gameupdate.enabled(), recording: recorder.isRecording(),
    version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome };
}
const send = (channel, payload) => { if (alive(win)) win.webContents.send(channel, payload); };
const publishGeneral = () => send('state', general());

const isOpen = () => alive(win);
const owns = wc => alive(win) && wc === win.webContents;
const current = () => (alive(win) ? win : null);
function onClosed(fn) { closers.push(fn); }
function close() { if (alive(win)) win.close(); }

Object.assign(module.exports, { TABS, openSettings, remember, general, send, publishGeneral, isOpen, owns, current, onClosed, close });
