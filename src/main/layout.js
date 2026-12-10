// Cálculo das colunas das contas (puro, testado).
// TOP = barra única de título do HUB. HEADER = cabeçalho da conta com a moldura (sem a faixa de resumo).
// STRIP = faixa de resumo abaixo do cabeçalho. A altura real do cabeçalho (que cresce quando o endereço abre
// ou quando a faixa quebra em duas linhas) é medida pela página e enviada ao processo principal (ver headHeight).
const TOP = 40, GAP = 10, HEADER = 44, STRIP = 26, MAX = 4;
const DETACHED_TOP = 40;   // barra única no topo das janelas destacadas
const HEAD = HEADER + STRIP;   // cabeçalho completo antes da primeira medida da página
const HEAD_MAX = 200;

// Quantas colunas e linhas usar para `n` telas em cada modo.
function grid(n, mode) {
  if (mode === 'columns') return { cols: n, rows: 1 };
  if (mode === 'rows') return { cols: 1, rows: n };
  const cols = Math.ceil(Math.sqrt(n));
  return { cols, rows: Math.ceil(n / cols) };
}

// Retorna um retângulo por tela (ou null para telas escondidas pelo "ampliar").
// Na grade, a última linha incompleta é esticada para ocupar toda a largura.
function layout(width, height, mode, count = 4, focus = -1) {
  const n = Math.max(0, Math.min(MAX, count | 0));
  const one = focus >= 0 && focus < n;
  const { cols, rows } = one ? { cols: 1, rows: 1 } : grid(n, mode);
  return Array.from({ length: n }, (_, i) => {
    if (one && focus !== i) return null;
    const index = one ? 0 : i;
    const row = Math.floor(index / cols), col = index % cols;
    const inRow = row === rows - 1 ? n - cols * (rows - 1) : cols;
    const perRow = one ? 1 : inRow;
    const x1 = GAP + Math.floor((width - GAP) * col / perRow);
    const x2 = Math.floor((width - GAP) * (col + 1) / perRow);
    const y1 = TOP + GAP + Math.floor((height - TOP - GAP) * row / rows);
    const y2 = TOP + Math.floor((height - TOP - GAP) * (row + 1) / rows);
    return { x: x1, y: y1, width: Math.max(1, x2 - x1), height: Math.max(HEADER + 1, y2 - y1) };
  });
}

// Altura do cabeçalho de uma conta (medida pela página). Valor estranho ou ainda não medido: o padrão.
// Nunca passa da metade do painel, para o jogo continuar visível.
function headHeight(measured, panelHeight = Infinity) {
  const h = Number.isFinite(measured) ? Math.round(measured) : HEAD;
  const limit = Math.max(HEADER, Math.min(HEAD_MAX, Math.floor(panelHeight / 2)));
  return Math.max(HEADER, Math.min(limit, h));
}

module.exports = { layout, grid, headHeight, TOP, GAP, HEADER, STRIP, HEAD, HEAD_MAX, MAX, DETACHED_TOP };
