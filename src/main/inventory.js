// Inventário de cada conta: os mesmos números do resumo da aba Alertas (estoque, itens raros, shinies),
// num formato só, usado pela faixa de resumo do HUB e pela janela Painel.
// Não consulta o jogo: só junta o que alerts.js e shiny.js já leram. `null` = ainda não chegou a leitura.
const { EventEmitter } = require('node:events');
const alerts = require('./alerts');
const shiny = require('./shiny');
const { DROP_TYPES } = require('./drops');

const events = new EventEmitter();   // 'change' só quando algum número mudou de verdade

const count = v => (Number.isSafeInteger(v) && v >= 0 ? v : null);

// Função pura (testada): resumo dos alertas + resumo dos shinies -> Map(id da conta -> números).
function build(alertSummary, shinySummary, dropTypes = DROP_TYPES) {
  const shinies = new Map((shinySummary?.contas || []).map(c => [c.id, c]));
  const rules = alertSummary?.config || {};
  // abaixo do limite das regras de alerta (o mesmo âmbar da tabela de estoque em Alertas)
  const below = (key, n) => Boolean(rules[key]?.on) && n != null && n < Number(rules[key].min);
  return new Map((alertSummary?.contas || []).map(c => {
    const sh = shinies.get(c.id);
    const raros = dropTypes.map(t => ({ id: t.id, nome: t.name, qtd: c.itemsKnown ? count(c.items?.[t.id] ?? 0) : null }));
    const known = raros.filter(r => r.qtd != null);
    const ultra = count(c.ultra), revives = count(c.revives), potes = count(c.potes);
    return [c.id, {
      ultra, revives, potes,
      baixo: ['ultra', 'revives', 'potes'].filter(k => below(k, { ultra, revives, potes }[k])),
      shinyVistos: sh ? count(sh.vistos) : null, shinyCapturados: sh ? count(sh.capturados) : null,
      raros: c.itemsKnown && known.length === raros.length ? known.reduce((t, r) => t + r.qtd, 0) : null,
      rarosItens: raros,
      em: c.em || null,
    }];
  }));
}

function byAccount() { return build(alerts.summary(), shiny.summary()); }

// Avisa só quando algum número mudou (a mochila chega várias vezes com os mesmos valores).
let lastKey = null;
function check() {
  // o horário da leitura muda a cada mensagem do jogo: fica fora da comparação
  const key = JSON.stringify([...byAccount()].map(([id, { em, ...n }]) => [id, n]));
  if (key === lastKey) return;
  lastKey = key;
  events.emit('change');
}
alerts.events.on('change', check);
shiny.events.on('change', check);

Object.assign(module.exports, { events, build, byAccount });
