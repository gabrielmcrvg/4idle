// Resumo de cada conta: rótulos, ícones e formato dos números, iguais na faixa do HUB e na janela Painel.
// Também o estado da conta (online, carregando, sem conexão, fechada, travada), usado nas duas telas.
(() => {
  // `k` = campo vindo do processo principal (main/inventory.js). null = leitura ainda não chegou.
  const METRICS = [
    { k: 'ultra', icon: 'ball', label: 'Ultra Balls', hint: 'Ultra Balls no estoque' },
    { k: 'revives', icon: 'revive', label: 'Revives', hint: 'Revives no estoque (itens marcados como revive em Configurações → Alertas)' },
    { k: 'potes', icon: 'potion', label: 'Potes', hint: 'Potes no estoque (soma dos itens marcados como pote em Configurações → Alertas)' },
    { k: 'shinyVistos', icon: 'sparkles', label: 'Shinies vistos', hint: 'Shinies vistos desde que o 4Idle começou a contar' },
    { k: 'shinyCapturados', icon: 'shiny-caught', label: 'Shinies capturados', hint: 'Shinies capturados desde que o 4Idle começou a contar' },
    { k: 'raros', icon: 'gem', label: 'Itens raros no estoque', hint: 'Itens raros que estão na mochila agora (Boss Token, fragmentos e osso)' },
  ];
  const full = n => (n == null ? '—' : Number(n).toLocaleString('pt-BR'));
  // Compacto para caber na faixa: 1.234 · 12 mil → "12k" · 1,2 milhão → "1,2M". O número inteiro fica na dica.
  function short(n) {
    if (n == null) return '—';
    if (n < 10_000) return full(n);
    if (n < 1_000_000) return Math.floor(n / 1000) + 'k';
    return (Math.floor(n / 100_000) / 10).toLocaleString('pt-BR') + 'M';
  }
  const describe = (m, n) => `${m.label}: ${n == null ? 'ainda sem leitura' : full(n)}`;

  const OFFLINE = ['offline', 'disconnected', 'login'];
  function statusOf(a, online = true) {
    const kind = a.alert?.kind;
    if (online === false || OFFLINE.includes(kind)) return { key: 'offline', icon: 'wifi-off', text: a.alert?.message || 'Sem conexão' };
    if (kind === 'crash') return { key: 'closed', icon: 'status-closed', text: a.alert.message };
    if (kind) return { key: 'frozen', icon: 'status-frozen', text: a.alert.message };
    if (a.loading) return { key: 'loading', icon: 'status-loading', text: 'Carregando…' };
    return { key: 'online', icon: 'status-online', text: 'Online' };
  }

  const ic = name => `<svg class="ic" aria-hidden="true"><use href="../shared/icons/sprite.svg#${name}"/></svg>`;

  window.Resumo = { METRICS, full, short, describe, statusOf, ic };
})();
