# <img src="assets/icon.png" width="40" height="40" alt=""> 4Idle

Acompanhe até quatro contas do **PokeIdle** lado a lado, com logins separados, alertas e recarga automática.

## Baixar e instalar

Windows 10 ou 11 (64 bits). **[Ver a versão mais recente](https://github.com/gabrielmcrvg/4idle/releases/latest)**.

1. Baixe o instalador da versão 1.3.1:
   - **[4Idle-Setup-1.3.1.exe](https://github.com/gabrielmcrvg/4idle/releases/download/v1.3.1/4Idle-Setup-1.3.1.exe)** — inclui atalhos na área de trabalho e no Menu Iniciar.
2. Abra o arquivo. Na primeira vez o Windows pode mostrar **“O Windows protegeu o computador”**, porque o app não
   tem assinatura digital paga. Clique em **Mais informações → Executar assim mesmo**.

**Atualizando do CorollaHUB?** O 4Idle reutiliza o perfil existente em `%APPDATA%\Quadra` para manter seus logins e configurações.

## Recursos

- **Até 4 contas** lado a lado, em colunas — arraste para trocar de lugar ou destacar numa janela própria.
- **Logins separados e salvos**, com opção de esquecer o login de uma conta só.
- **Avisos e recarga automática** quando uma conta trava, não carrega ou perde a conexão com o jogo.
- **Extensões** do Chrome em todas as contas (do navegador do PC, da Chrome Web Store ou de arquivo).
- **Pokédex** com filtro por até 2 tipos, regiões, tipo único, formas e lendários.
- **Resumo por conta** (Ultra Balls, revives, potes, shinies e itens raros) abaixo de cada conta e na janela **Painel**.
- **Configurações** numa janela só (engrenagem no topo): alertas, extensões, WhatsApp, atalhos e mais.

Detalhes e atalhos: **[docs/GUIA.md](docs/GUIA.md)**.

## Desenvolvimento

```bash
npm install
npm start        # abre o app pelo código-fonte
npm test         # testes
npm run dist     # gera os .exe em dist/ (no Windows)
```

No Windows também dá para dar dois cliques em `scripts/iniciar.cmd`.
Para ver como o código está organizado, leia **[docs/ARQUITETURA.md](docs/ARQUITETURA.md)**.

```
src/main/       processo principal (janelas, contas, extensões, atalhos)
src/preload/    ponte segura entre as páginas e o processo principal
src/renderer/   páginas: hub (janela principal), pokedex, settings (Configurações)
src/shared/     código usado pelos dois lados (tipos)
assets/         ícones do app
test/           testes (node --test)
tools/          geradores de dados (Pokédex, emblemas)
scripts/        iniciador para rodar pelo código-fonte
docs/           guia de uso e arquitetura
```

## Publicar uma versão

1. Atualize a versão: `npm version 1.0.1 --no-git-tag-version` (ou edite o `package.json`).
2. Faça o commit e crie a tag: `git tag v1.0.1 && git push && git push origin v1.0.1`.
3. O GitHub Actions (`.github/workflows/release.yml`) roda os testes, gera os dois `.exe` e cria a Release.

## Créditos

- Dados e imagens da Pokédex: [PokéAPI](https://pokeapi.co/).
- Pokémon e PokeIdle pertencem aos seus donos; este é um projeto de fã, sem vínculo com eles.
- Extensões de terceiros não acompanham o app — cada pessoa instala as suas.
