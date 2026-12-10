const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { headHeight, HEADER, HEAD, HEAD_MAX } = require('../src/main/layout');
const windowChrome = require('../src/main/window-chrome');
const { DROP_TYPES } = require('../src/main/drops');
// objetos criados dentro do sandbox têm outro protótipo: compara pelo conteúdo
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

// ---------- altura do cabeçalho medida pela página ----------
test('cabeçalho: sem medida usa o padrão (com a faixa); medida estranha não esconde o jogo', () => {
  assert.equal(headHeight(undefined), HEAD);
  assert.equal(headHeight(NaN), HEAD);
  assert.equal(headHeight(104.4, 900), 104, 'endereço aberto: o jogo desce');
  assert.equal(headHeight(5, 900), HEADER, 'nunca menor que o cabeçalho');
  assert.equal(headHeight(5000, 2000), HEAD_MAX, 'nunca maior que o limite');
  assert.equal(headHeight(400, 300), 150, 'no máximo metade do painel');
});

test('barra única do HUB: 40 px com os controles nativos; as outras janelas continuam com 32', () => {
  assert.equal(windowChrome('win32', windowChrome.HUB_BAR).titleBarOverlay.height, 40);
  assert.equal(windowChrome('win32').titleBarOverlay.height, 32);
});

// ---------- inventário: os números da faixa e do Painel ----------
function loadInventory() {
  const alerts = { events: new EventEmitter(), value: null, summary() { return this.value; } };
  const shiny = { events: new EventEmitter(), value: null, summary() { return this.value; } };
  const sandbox = { module: { exports: {} },
    require(name) {
      if (name === 'node:events') return require('node:events');
      if (name === './alerts') return alerts;
      if (name === './shiny') return shiny;
      if (name === './drops') return { DROP_TYPES };
      throw new Error(name);
    } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/main/inventory.js'), 'utf8'), sandbox);
  return { api: sandbox.module.exports, alerts, shiny };
}
const rules = { ultra: { on: true, min: 50 }, potes: { on: true, min: 100 }, revives: { on: false, min: 20 } };

test('inventário: sem leitura mostra —, leitura confirmada de zero mostra 0', () => {
  const { api } = loadInventory();
  const inv = api.build({ config: rules, contas: [
    { id: 1, ultra: null, potes: null, revives: null, items: {}, itemsKnown: false },
    { id: 2, ultra: 0, potes: 0, revives: 0, items: {}, itemsKnown: true, em: 123 },
  ] }, { contas: [{ id: 1, vistos: 0, capturados: 0 }, { id: 2, vistos: 3, capturados: 1 }] });
  const a = inv.get(1), b = inv.get(2);
  same([a.ultra, a.potes, a.revives, a.raros], [null, null, null, null]);
  assert(a.rarosItens.every(r => r.qtd === null));
  same([b.ultra, b.potes, b.revives, b.raros], [0, 0, 0, 0]);
  same([b.shinyVistos, b.shinyCapturados], [3, 1], 'vistos e capturados separados');
  same(b.baixo, ['ultra', 'potes'], 'abaixo do limite só nas regras ligadas');
  assert.equal(b.em, 123);
});

test('inventário: itens raros somam o estoque atual, item por item', () => {
  const { api } = loadInventory();
  const inv = api.build({ config: rules, contas: [{ id: 1, ultra: 80, potes: 150, revives: 30, itemsKnown: true,
    items: { 70000: 2, 70012: 5, 203: 99 } }] }, { contas: [] });
  const a = inv.get(1);
  assert.equal(a.raros, 7);
  assert.equal(a.rarosItens.find(r => r.id === '70000').qtd, 2);
  assert.equal(a.rarosItens.find(r => r.id === '70011').qtd, 0);
  same(a.baixo, []);
  assert.equal(a.shinyVistos, null, 'conta sem contador de shiny: —');
});

test('inventário: só avisa mudança quando um número muda (o horário da leitura não conta)', () => {
  const { api, alerts, shiny } = loadInventory();
  let changes = 0;
  api.events.on('change', () => changes++);
  alerts.value = { config: rules, contas: [{ id: 1, ultra: 10, potes: 0, revives: 0, items: {}, itemsKnown: true, em: 1 }] };
  shiny.value = { contas: [{ id: 1, vistos: 0, capturados: 0 }] };
  alerts.events.emit('change');
  assert.equal(changes, 1);
  alerts.value.contas[0].em = 2;
  alerts.events.emit('change');
  assert.equal(changes, 1, 'mesma contagem, outro horário: nada a atualizar');
  alerts.value.contas[0].ultra = 9;
  alerts.events.emit('change');
  shiny.value.contas[0].vistos = 1;
  shiny.events.emit('change');
  assert.equal(changes, 3);
});

// ---------- janela Painel: uma só ----------
function loadPainel() {
  const windows = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super(); this.options = options; this.dead = false; this.focused = 0; this.sent = []; this.loaded = null;
      this.webContents = Object.assign(new EventEmitter(), { send: (ch, msg) => this.sent.push([ch, msg]), setWindowOpenHandler() {} });
      windows.push(this);
    }
    isDestroyed() { return this.dead; }
    isMinimized() { return false; }
    restore() {} show() {}
    focus() { this.focused++; }
    loadFile(file) { this.loaded = file; }
    close() { this.dead = true; this.emit('closed'); }
  }
  const sandbox = { module: { exports: {} },
    require(name) {
      if (name === 'electron') return { BrowserWindow };
      if (name === '../window-chrome') return () => ({});
      if (name === '../context') return { ctx: { win: null }, paths: { page: n => n + '.html', icon: 'i', preload: 'p' }, BG: '#000', secured: {}, alive: w => Boolean(w) && !w.dead };
      throw new Error(name);
    } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/main/windows/painel.js'), 'utf8'), sandbox);
  return { api: sandbox.module.exports, windows };
}

test('Painel: abrir de novo traz a mesma janela para a frente', () => {
  const p = loadPainel();
  p.api.openPanel(); p.api.openPanel(); p.api.openPanel();
  assert.equal(p.windows.length, 1);
  assert.equal(p.windows[0].focused, 2);
  assert.equal(p.windows[0].loaded, 'painel.html');
  p.api.close();
  p.api.openPanel();
  assert.equal(p.windows.length, 2, 'depois de fechada, abre uma nova');
  assert.equal(p.api.owns(p.windows[0].webContents), false);
  assert.equal(p.api.owns(p.windows[1].webContents), true);
});

test('Painel: só envia estado quando algo mudou, e reenvia quando a página pede', () => {
  const p = loadPainel();
  p.api.publish({ contas: [1] });
  assert.equal(p.windows.length, 0, 'fechado: não abre nem envia');
  p.api.openPanel();
  const w = p.windows[0];
  p.api.publish({ contas: [1] }); p.api.publish({ contas: [1] });
  assert.equal(w.sent.length, 1);
  p.api.publish({ contas: [2] });
  p.api.publish({ contas: [2] }, true);
  assert.equal(w.sent.length, 3);
});
