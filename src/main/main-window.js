// Janela principal: cria a janela, posiciona os painéis das contas e envia o estado para a página.
const { app, BrowserWindow, Menu } = require('electron');
const { ctx, paths, START_URL, BG, FRAME, secured, alive } = require('./context');
const { save, loadConfig } = require('./config');
const { layout, headHeight, HEADER, MAX, DETACHED_TOP } = require('./layout');
const icon = paths.icon, preload = paths.preload;
const accounts = require('./accounts');
const dex = require('./windows/pokedex');
const settings = require('./windows/settings');
const painel = require('./windows/painel');
const inventory = require('./inventory');
const wa = require('./whatsapp');
const extensions = require('./extensions/catalog');
const health = require('./health');
const keys = require('./shortcuts');
const tray = require('./tray');
const background = require('./background');
const windowChrome = require('./window-chrome');

const OPEN_GAP = 2500;    // as contas abrem uma de cada vez, com este intervalo (abrir as 4 juntas dava pico de CPU)
const STATE_GAP = 250;    // no máximo um envio de estado às páginas a cada 250 ms

// Botões do topo (Pokédex, avisos): iguais na janela principal e nas destacadas.
// "Aberto" vale para a janela onde a telinha está agora.
function toolbar(owner) {
  return {
    online: ctx.online,
    alerts: ctx.config.accounts.filter(a => ctx.monitors.get(a.id)?.problem).length,
    loadingAny: ctx.config.accounts.some(a => a.loading),
    pokedexOpen: dex.shownIn(owner),
  };
}

// Pedidos de atualização (início/fim de carregamento, navegação, saúde das contas…) chegam em rajadas:
// eles são agrupados e saem no máximo uma vez a cada 250 ms. Na bandeja não sai nada (o arrange da volta manda).
let stateTimer = null, lastState = 0;
function state() {
  if (stateTimer) return;
  const wait = lastState + STATE_GAP - Date.now();
  if (wait <= 0) sendState();
  else stateTimer = setTimeout(sendState, wait);
}

function sendState() {
  clearTimeout(stateTimer);
  stateTimer = null;
  if (!ctx.ready || !alive(ctx.win) || tray.isHidden()) return;
  lastState = Date.now();
  const list = accounts.attached(), [width, height] = ctx.win.getContentSize();
  const rects = layout(width, height, ctx.config.mode, list.length, list.findIndex(a => a.id === ctx.focus));
  const inv = inventory.byAccount();
  painel.publish(painelState(inv));
  ctx.win.webContents.send('state', {
    extensionErrors: [...extensions.extErrors.values()],
    ...toolbar(ctx.win),
    focus: ctx.focus, active: ctx.active, total: ctx.config.accounts.length, max: MAX,
    panels: list.map((a, k) => ({ ...accounts.pub(a), rect: rects[k], inv: inv.get(a.id) || null })),
    detached: [...ctx.detached.keys()].map(id => accounts.pub(accounts.acc(id))),
  });
  for (const [id, dw] of ctx.detached) {
    if (!alive(dw)) continue;
    const [w, h] = dw.getContentSize();
    dw.webContents.send('state', { ...toolbar(dw), detachedWindow: true, focus: null, active: null,
      panels: [{ ...accounts.pub(accounts.acc(id)), inv: inv.get(id) || null, rect: { x: 0, y: DETACHED_TOP, width: w, height: Math.max(HEADER + 1, h - DETACHED_TOP) } }] });
  }
}

// Estado da janela Painel: as contas na ordem do HUB, com estado e inventário.
function painelState(inv = inventory.byAccount()) {
  return { painel: true, online: ctx.online, contas: ctx.config.accounts.map(a => {
    const p = accounts.pub(a);
    return { id: p.id, label: p.label, type: p.type, slot: p.slot, loading: Boolean(p.loading), alert: p.alert,
      detached: ctx.detached.has(a.id), inv: inv.get(a.id) || null };
  }) };
}

// A página mede o cabeçalho de cada conta (endereço aberto, faixa em duas linhas…) e avisa aqui.
function setHead(id, height) {
  const h = Number(height);
  if (!Number.isFinite(h) || ctx.heads.get(id) === Math.round(h)) return;
  ctx.heads.set(id, Math.round(h));
  arrange();
}

function arrange() {
  if (!alive(ctx.win)) return;
  const list = accounts.attached(), [width, height] = ctx.win.getContentSize();
  if (ctx.focus !== null && !list.some(a => a.id === ctx.focus)) ctx.focus = null;
  layout(width, height, ctx.config.mode, list.length, list.findIndex(a => a.id === ctx.focus)).forEach((rect, k) => {
    const id = list[k].id, view = ctx.views.get(id);
    // conta escondida porque outra está ampliada: economiza antes de esconder (arrastar não conta: é rápido)
    if (!rect) background.account(id, false);
    view.setVisible(Boolean(rect) && !ctx.dragging);
    if (rect) {
      const head = headHeight(ctx.heads.get(id), rect.height);
      view.setBounds({ x: rect.x + FRAME, y: rect.y + head, width: Math.max(1, rect.width - 2 * FRAME), height: Math.max(1, rect.height - head - FRAME) });
      background.account(id, true);
    }
  });
  for (const [id, dw] of ctx.detached) {
    if (!alive(dw)) continue;
    const [w, h] = dw.getContentSize();
    ctx.views.get(id).setVisible(true);
    const head = headHeight(ctx.heads.get(id), h - DETACHED_TOP);
    ctx.views.get(id).setBounds({ x: 0, y: DETACHED_TOP + head, width: w, height: Math.max(1, h - DETACHED_TOP - head) });
    background.account(id, true);
  }
  sendState();   // os painéis mudaram de lugar: a página precisa saber já
}

async function create() {
  ctx.config = loadConfig();
  ctx.config.accounts.forEach(a => { a.url = START_URL; });
  Menu.setApplicationMenu(null);
  ctx.win = new BrowserWindow({ ...windowChrome(undefined, windowChrome.HUB_BAR), width: 1480, height: 960, minWidth: 900, minHeight: 650, backgroundColor: BG, icon, title: '4Idle', webPreferences: { ...secured, preload } });
  ctx.win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  ctx.win.webContents.on('will-navigate', event => event.preventDefault());
  ctx.win.webContents.on('before-input-event', (event, input) => { if (keys.shortcut(input, null)) event.preventDefault(); });
  ctx.win.on('page-title-updated', event => event.preventDefault());
  ctx.win.on('focus', () => ctx.win.flashFrame(false));
  for (const a of ctx.config.accounts) ctx.win.contentView.addChildView(accounts.createView(a));
  ctx.win.on('resize', arrange);
  tray.install();
  // Na bandeja, as páginas economizam; ao voltar, tudo volta ao normal e a página recebe o estado atual.
  tray.setHooks({ beforeHide: background.enterTray, afterRestore: () => { background.leaveTray(); arrange(); } });
  ctx.win.on('minimize', () => tray.hide());
  ctx.win.on('session-end', () => { ctx.quitting = true; });
  // X e Alt+F4 ocultam na bandeja. O menu Sair executa a limpeza normal.
  ctx.win.on('close', event => {
    if (!ctx.quitting && tray.hide()) { event.preventDefault(); return; }
    ctx.quitting = true;
    // fechar as janelinhas antes da principal evita travar ao sair
    dex.close();
    settings.close();
    painel.close();
    wa.stop();
    try { save(); } catch {}
    for (const dw of ctx.detached.values()) if (alive(dw)) dw.close();
  });
  ctx.win.on('closed', () => {
    clearTimeout(stateTimer);
    stateTimer = null;
    for (const v of ctx.views.values()) if (!v.webContents.isDestroyed()) v.webContents.close();
    ctx.views.clear();
    app.quit();
  });
  await ctx.win.loadFile(paths.page('hub'));
  ctx.ready = true;
  // números novos de estoque ou shiny: a faixa de resumo e o Painel atualizam (no máximo 1 vez a cada 250 ms)
  inventory.events.on('change', state);
  health.watchNetwork();
  health.ensureShortcut();
  wa.autoStart();
  extensions.ensureExtDir();
  arrange();
  // Uma conta de cada vez, 2,5 s entre elas. Se a conta for removida (ou trocada) antes da vez dela, não abre.
  ctx.config.accounts.forEach((a, k) => {
    const view = ctx.views.get(a.id);
    const open = () => { if (!ctx.quitting && ctx.views.get(a.id) === view) accounts.navigate(a.id, START_URL); };
    if (k === 0) open(); else setTimeout(open, k * OPEN_GAP);
    if (a.detached) accounts.detach(a.id);
  });
  if (ctx.config.pokedex?.open) dex.showPokedex();
}

// (exportado assim para funcionar mesmo com módulos que se usam mutuamente)
Object.assign(module.exports, { state, arrange, create, painelState, setHead });
