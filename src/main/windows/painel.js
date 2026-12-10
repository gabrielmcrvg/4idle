// Janela "Painel": inventário de cada conta (os mesmos números da faixa de resumo do HUB, com os itens raros
// detalhados). Uma janela só: abrir de novo traz a mesma para a frente. Só lê o que o app já recebeu do jogo;
// as regras de alerta e as notificações continuam em Configurações → Alertas.
const windowChrome = require('../window-chrome');
const { BrowserWindow } = require('electron');
const { ctx, paths, BG, secured, alive } = require('../context');

let win = null, lastKey = null;

function openPanel() {
  if (alive(win)) {
    if (win.isMinimized()) win.restore();
    win.show();
    win.focus();
    return win;
  }
  win = new BrowserWindow({ ...windowChrome(), width: 1040, height: 600, minWidth: 420, minHeight: 360, parent: ctx.win || undefined,
    backgroundColor: BG, icon: paths.icon, title: '4Idle • Painel', autoHideMenuBar: true,
    webPreferences: { ...secured, preload: paths.preload } });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', event => event.preventDefault());
  win.on('page-title-updated', event => event.preventDefault());
  win.on('closed', () => { win = null; lastKey = null; });
  win.loadFile(paths.page('painel'));
  return win;
}

// `snapshot` = { contas: [...] } montado por main-window.js. Só envia se algo mudou (ou se a página pediu).
function publish(snapshot, force = false) {
  if (!alive(win)) return;
  const key = JSON.stringify(snapshot);
  if (!force && key === lastKey) return;
  lastKey = key;
  win.webContents.send('state', snapshot);
}

const isOpen = () => alive(win);
const owns = wc => alive(win) && wc === win.webContents;
function close() { if (alive(win)) win.close(); }

Object.assign(module.exports, { openPanel, publish, isOpen, owns, close });
