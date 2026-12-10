# Arquitetura

O 4Idle é um app [Electron](https://www.electronjs.org/) organizado no padrão de três camadas:
**processo principal** (Node.js, controla janelas e sessões), **preload** (a ponte segura) e **páginas**
(HTML/CSS/JS sem acesso ao Node).

```
src/
├── main/                      Processo principal
│   ├── index.js               Entrada: flags do Chromium, instância única, inicialização
│   ├── context.js             Estado compartilhado (ctx), constantes e caminhos
│   ├── config.js              preferences.json: carregar e salvar
│   ├── main-window.js         Janela principal: cria, posiciona os painéis, envia o estado
│   ├── accounts.js            Contas: sessão e página de cada uma, destacar, renomear, esquecer login
│   ├── layout.js              Cálculo das colunas (puro, testado; o app usa só colunas)
│   ├── monitor.js             Saúde de uma conta: quedas, travamentos, recarga (puro, testado)
│   ├── recorder.js            Grava as mensagens que o jogo recebe (opcional, para os alertas)
│   ├── whatsapp.js            Bot de alertas: conexão (Baileys), grupo escolhido, fila de envio
│   ├── alerts.js              Central de alertas: onde avisar, estoque (Ultra Ball, potes, revives), pokémon com nota alta
│   ├── commands.js            Comandos no grupo (/estoque, /shinies…)
│   ├── shiny.js               Detecta shiny visto/capturado/fugiu nas mensagens do jogo; contadores
│   ├── gameupdate.js          Versão nova do jogo (/saude) → recarrega as contas sozinho
│   ├── health.js              Liga o monitor às contas: avisos, notificações, internet
│   ├── shortcuts.js           Atalhos de teclado
│   ├── menus.js               Menus nativos (menu "mais" do topo e nome da conta)
│   ├── inventory.js           Números de cada conta (estoque, shinies, itens raros) para a faixa e o Painel
│   ├── ipc.js                 Comandos vindos das páginas (com verificação de remetente)
│   ├── windows/
│   │   ├── pokedex.js         Telinha da Pokédex
│   │   ├── painel.js          Janela "Painel" (inventário das contas; uma só)
│   │   ├── settings.js        Janela "Configurações" (uma só, com abas) + abas Geral, Avançado e Sobre
│   │   ├── extensions.js      Aba Extensões (instalar, remover, erros)
│   │   ├── whatsapp.js        Aba WhatsApp (ativar, conectar, grupo) e envio dos alertas ao grupo
│   │   └── alerts.js          Aba Alertas (resumo, histórico e regras)
│   └── extensions/
│       ├── catalog.js         Extensões instaladas e carregamento em cada conta
│       └── files.js           Manifesto, .crx/.zip e busca nos navegadores do PC
├── preload/preload.js         Expõe só window.quadra.command / onState / onUi
├── renderer/                  Páginas (uma pasta por janela)
│   ├── shared/theme.css       Tema: cores, botões, indicadores, emblemas
│   ├── shared/resumo.js       Rótulos, ícones e formato dos números do resumo (faixa do HUB e Painel)
│   ├── shared/icons/          Ícones de linha: sprite.svg (gerado do icons.json), types.svg (emblemas), extra.svg (engrenagem)
│   ├── hub/                   Janela principal
│   ├── painel/                Painel (inventário das contas)
│   ├── pokedex/               Pokédex (data.js = dados gerados do PokéAPI)
│   └── settings/              Configurações: navegação + um script e um estilo por aba (alerts, extensions, whatsapp)
└── shared/types.js            Os 18 tipos (usado pelo main e pelas páginas)
```

## Como as partes conversam

- As páginas chamam `window.quadra.command(nome, valor)`; o `ipc.js` confere se quem mandou é uma janela do
  próprio app antes de executar.
- O processo principal manda o estado para a página com `state` (painéis, contas, avisos, botões ativos).
- Os módulos do `main` se usam mutuamente; por isso cada um exporta com `Object.assign(module.exports, …)`
  e o estado compartilhado fica em `ctx` (`context.js`), em vez de variáveis globais.

## Contas e sessões

Cada conta é uma `WebContentsView` com a sessão `persist:quadra-account-N`: cookies, armazenamento e extensões
ficam separados por conta. O jogo roda com `sandbox`, `contextIsolation` e sem acesso ao Node; permissões do
navegador (câmera, notificações etc.) são negadas.

## Testes

`npm test` roda os testes de `test/` (layout e monitor de saúde) com o executor nativo do Node.

## Ferramentas

- `src/renderer/shared/icons/` — ícones de interface. Use `<svg class="ic"><use href="../shared/icons/sprite.svg#nome"/></svg>`.
  Para criar ou mudar um ícone, edite `icons.json` e rode `build.py` da skill generate-icons (veja o README da pasta); abra `catalog.html` para revisar.
- `tools/build-pokedex-data.py` — gera `src/renderer/pokedex/data.js` a partir dos CSVs do PokéAPI.
- `tools/build-type-emblems.py` — gera os emblemas de tipo em pixel art (SVG).
- `scripts/iniciar.cmd` — roda pelo código-fonte no Windows (instala o Electron na primeira vez).
