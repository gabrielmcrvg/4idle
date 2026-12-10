// Menus nativos: o do botão de teclado e o do nome de cada conta.
const { app, BrowserWindow, Menu } = require('electron');
const { ctx } = require('./context');
const { TYPE_KEYS, TYPE_NAMES, defaultType, label, save } = require('./config');
const accounts = require('./accounts');
const settings = require('./windows/settings');
const ui = require('./main-window');
const tray = require('./tray');

// Menu do botão de teclado no topo. As opções ficam na janela Configurações; aqui só os atalhos até ela,
// a bandeja e a saída.
function appMenu(sender) {
  const owner = BrowserWindow.fromWebContents(sender) || undefined;
  const tab = name => () => settings.openSettings(name);
  Menu.buildFromTemplate([
    { label: 'Atalhos de teclado', click: tab('atalhos') },
    { label: 'Configurações…', click: () => settings.openSettings() },
    { type: 'separator' },
    { label: 'Ocultar na bandeja (continuar rodando)', enabled: tray.available(), click: tray.hide },
    { label: 'Sair do 4Idle', click: () => app.quit() },
    { type: 'separator' },
    { label: 'Sobre o 4Idle', click: tab('sobre') },
  ]).popup({ window: owner });
}

// Troca a conta de lugar com a vizinha (alternativa a arrastar, para quem usa o teclado).
function moveAccount(a, step) {
  const list = ctx.config.accounts, from = list.indexOf(a), to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return;
  [list[from], list[to]] = [list[to], list[from]];
  save(); ui.arrange();
}

// Menu da conta: aberto pelo clique direito no nome, por Enter no nome (teclado) ou pelo botão "mais ações"
// do cabeçalho estreito. `at` = posição do elemento na página, para o menu abrir junto dele.
function tagMenu(a, sender, at) {
  const owner = BrowserWindow.fromWebContents(sender);
  const ui$ = message => { if (!sender.isDestroyed()) sender.send('ui', message); };
  const wc = ctx.views.get(a.id)?.webContents;
  const live = Boolean(wc) && !wc.isDestroyed();
  const attachedList = accounts.attached(), pos = attachedList.indexOf(a), detached = ctx.detached.has(a.id);
  const zoom = delta => { a.zoom = Math.max(0.3, Math.min(1.5, Math.round((a.zoom + delta) * 10) / 10)); if (live) wc.setZoomFactor(a.zoom); save(); ui.state(); };
  const popup = { window: owner || undefined };
  if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) Object.assign(popup, { x: Math.round(at.x), y: Math.round(at.y) });
  Menu.buildFromTemplate([
    { label: 'Voltar', enabled: live && wc.navigationHistory.canGoBack(), click: () => wc.navigationHistory.goBack() },
    { label: 'Editar endereço…', click: () => ui$({ editUrl: a.id }) },
    { label: `Zoom: ${Math.round(a.zoom * 100)}%`, submenu: [
      { label: 'Aumentar zoom', enabled: a.zoom < 1.5, click: () => zoom(0.1) },
      { label: 'Diminuir zoom', enabled: a.zoom > 0.3, click: () => zoom(-0.1) },
    ] },
    { label: a.muted ? 'Ativar som' : 'Silenciar', click: () => accounts.toggleMute(a) },
    { label: 'Mover para a esquerda', enabled: !detached && pos > 0, click: () => moveAccount(a, -1) },
    { label: 'Mover para a direita', enabled: !detached && pos >= 0 && pos < attachedList.length - 1, click: () => moveAccount(a, 1) },
    { type: 'separator' },
    { label: ctx.focus === a.id ? 'Restaurar (mostrar todas as contas)' : 'Ampliar esta conta', visible: !detached,
      click: () => { ctx.focus = ctx.focus === a.id ? null : a.id; ui.arrange(); } },
    { label: 'Destacar em outra janela', visible: !detached, click: () => accounts.detach(a.id) },
    { label: 'Fechar esta conta', enabled: ctx.config.accounts.length > 1, sublabel: 'O login continua salvo', click: () => { accounts.removeAccount(a.id); ui.arrange(); } },
    { label: 'Renomear…', click: () => ui$({ rename: a.id }) },
    { label: 'Tipo', submenu: TYPE_KEYS.map(t => ({ label: TYPE_NAMES[t], type: 'radio', checked: a.type === t,
      click: () => { a.type = t; save(); ui.state(); } })) },
    { type: 'separator' },
    { label: 'Esquecer login desta conta…', click: () => accounts.forgetLogin(a, owner) },
    { type: 'separator' },
    { label: 'Restaurar nome e tipo', enabled: Boolean(a.name) || a.type !== defaultType(a.id),
      click: () => { accounts.rename(a, ''); a.type = defaultType(a.id); save(); ui.state(); } },
  ]).popup(popup);
}

// (exportado assim para funcionar mesmo com módulos que se usam mutuamente)
Object.assign(module.exports, { appMenu, tagMenu });
