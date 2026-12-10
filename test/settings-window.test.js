const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
// objetos criados dentro do sandbox têm outro protótipo: compara pelo conteúdo
const same = (a, b, msg) => assert.equal(JSON.stringify(a), JSON.stringify(b), msg);

// Carrega windows/settings.js com uma BrowserWindow falsa (nada abre de verdade).
function setup() {
  const windows = [];
  class BrowserWindow extends EventEmitter {
    constructor(options) {
      super(); this.options = options; this.dead = false; this.focused = 0; this.loaded = null; this.sent = [];
      this.webContents = Object.assign(new EventEmitter(), { send: (channel, msg) => this.sent.push([channel, msg]), setWindowOpenHandler() {} });
      windows.push(this);
    }
    isDestroyed() { return this.dead; }
    isMinimized() { return false; }
    restore() {}
    show() {}
    focus() { this.focused++; }
    loadFile(file, opts) { this.loaded = { file, query: opts?.query }; }
    close() { this.dead = true; this.emit('closed'); }
  }
  let recording = false, autoUpdate = true;
  const ctx = { config: { autoReload: true }, win: null };
  const sandbox = { module: { exports: {} }, process: { versions: { electron: '43', chrome: '150' } },
    require(name) {
      if (name === 'electron') return { BrowserWindow, app: { getVersion: () => '1.2.1' } };
      if (name === '../window-chrome') return () => ({});
      if (name === '../context') return { ctx, paths: { page: n => n + '.html', icon: 'i', preload: 'p' }, BG: '#000', secured: {}, alive: w => Boolean(w) && !w.dead };
      if (name === '../recorder') return { isRecording: () => recording };
      if (name === '../gameupdate') return { enabled: () => autoUpdate };
      throw new Error(name);
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/main/windows/settings.js'), 'utf8'), sandbox);
  return { api: sandbox.module.exports, windows, ctx };
}

test('a engrenagem abre uma janela só; abrir de novo traz a mesma janela para a frente', () => {
  const s = setup();
  s.api.openSettings(); s.api.openSettings(); s.api.openSettings();
  assert.equal(s.windows.length, 1);
  assert.equal(s.windows[0].focused, 2);
  same(s.windows[0].loaded, { file: 'settings.html', query: { aba: 'geral' } });
});

test('links abrem a aba pedida: na abertura pelo endereço, com a janela aberta por mensagem', () => {
  const s = setup();
  s.api.openSettings('whatsapp');
  assert.equal(s.windows[0].loaded.query.aba, 'whatsapp');
  s.api.openSettings('extensoes');
  assert.equal(s.windows.length, 1);
  same(s.windows[0].sent.at(-1), ['ui', { tab: 'extensoes' }]);
  s.api.openSettings('nao-existe');
  same(s.windows[0].sent.at(-1), ['ui', { tab: 'extensoes' }], 'aba desconhecida não é repassada');
});

test('fechar e reabrir: volta na última aba e avisa os módulos das abas', () => {
  const s = setup(); let closed = 0;
  s.api.onClosed(() => closed++);
  s.api.openSettings('alertas');
  s.api.remember('atalhos');
  s.api.close();
  assert.equal(closed, 1);
  assert.equal(s.api.isOpen(), false);
  s.api.openSettings();
  assert.equal(s.windows.length, 2);
  assert.equal(s.windows[1].loaded.query.aba, 'atalhos');
  assert.equal(s.api.owns(s.windows[1].webContents), true);
  assert.equal(s.api.owns(s.windows[0].webContents), false, 'a janela fechada não é mais confiável');
});

test('estado da aba Geral reflete as preferências atuais', () => {
  const s = setup();
  s.api.openSettings();
  s.ctx.config.autoReload = false;
  s.api.publishGeneral();
  const [channel, msg] = s.windows[0].sent.at(-1);
  assert.equal(channel, 'state');
  assert.equal(msg.geral, true);
  assert.equal(msg.autoReload, false);
  assert.equal(msg.autoUpdate, true);
  assert.equal(msg.version, '1.2.1');
});

test('preferências antigas em Grade ou Linhas abrem em Colunas', () => {
  for (const mode of ['grid', 'rows', 'columns', undefined]) {
    const saved = JSON.stringify({ mode, accounts: [{ id: 1 }] });
    const sandbox = { module: { exports: {} },
      require(name) {
        if (name === 'node:path') return path;
        if (name === 'node:fs') return { readFileSync: () => saved, writeFileSync() {} };
        if (name === 'electron') return { app: { getPath: () => 'dados' } };
        if (name === './context') return require('../src/main/context');
        if (name === './layout') return require('../src/main/layout');
        if (name === '../shared/types') return require('../src/shared/types');
        throw new Error(name);
      },
    };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/main/config.js'), 'utf8'), sandbox);
    assert.equal(sandbox.module.exports.loadConfig().mode, 'columns', `modo salvo: ${mode}`);
  }
});
