const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');

// Carrega whatsapp.js com uma sessão salva falsa e uma conexão falsa (nada sai para a internet).
function load(whatsapp = {}) {
  const ctx = { config: { whatsapp } };
  const removed = [], loaded = [];
  let saves = 0, connections = 0;
  const sockets = [];
  const fakeFs = { existsSync: () => true, rmSync: p => removed.push(p) };
  const sandbox = { module: { exports: {} }, setTimeout, clearTimeout, Promise,
    require(name) {
      loaded.push(name);
      if (name === 'node:fs') return fakeFs;
      if (name === 'node:path') return path;
      if (name === 'node:events') return { EventEmitter };
      if (name === 'electron') return { app: { getPath: () => 'dados' } };
      if (name === './context') return { ctx };
      if (name === './config') return { save() { saves++; } };
      throw new Error('não deveria carregar ' + name);
    },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../src/main/whatsapp.js'), 'utf8'), sandbox);
  const wa = sandbox.module.exports;
  wa.setFactory(async () => {
    connections++;
    const s = { ev: new EventEmitter(), ended: false, end() { s.ended = true; } };
    sockets.push(s);
    return s;
  });
  return { wa, ctx, removed, loaded, sockets, saves: () => saves, connections: () => connections };
}
const tick = () => new Promise(r => setImmediate(r));

test('bot desligado por padrão: ao abrir não conecta nem carrega a biblioteca do QR', async () => {
  const t = load();
  t.wa.autoStart();
  await tick();
  assert.equal(t.connections(), 0);
  assert.equal(t.wa.state().enabled, false);
  assert.equal(t.wa.state().hasSession, true, 'a sessão salva continua lá');
  assert.ok(!t.loaded.includes('qrcode') && !t.loaded.includes('baileys'));
});

test('com o bot desligado, pedir para conectar não conecta e explica o motivo', async () => {
  const t = load();
  await t.wa.start(null);
  assert.equal(t.connections(), 0);
  assert.equal(t.wa.state().status, 'off');
  assert.match(t.wa.state().error, /desligado/);
});

test('ligar reconecta com a sessão salva; desligar para sem apagar a sessão', async () => {
  const t = load();
  t.wa.setEnabled(true);
  await tick();
  assert.equal(t.ctx.config.whatsapp.botAtivo, true);
  assert.equal(t.saves(), 1);
  assert.equal(t.connections(), 1, 'volta sem escanear de novo');
  assert.equal(t.wa.state().status, 'connecting');
  t.wa.setEnabled(false);
  assert.equal(t.sockets[0].ended, true);
  assert.equal(t.wa.state().status, 'off');
  assert.deepEqual(t.removed, [], 'a pasta whatsapp-sessao não é apagada');
  assert.equal(t.ctx.config.whatsapp.botAtivo, false);
});

test('quem já tinha ligado o bot continua com ele ligado', async () => {
  const t = load({ botAtivo: true });
  t.wa.autoStart();
  await tick();
  assert.equal(t.connections(), 1);
});
