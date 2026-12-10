// Controles nativos do Windows sobre a barra desenhada pelo aplicativo.
// Fora do Windows, mantém a moldura padrão do sistema.
// `height`: altura da barra (o HUB e as contas destacadas usam uma barra única de 40 px).
function windowChrome(platform = process.platform, height = 32) {
  return platform === 'win32' ? {
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#1D2622', symbolColor: '#B9C9C1', height },
  } : {};
}
windowChrome.HUB_BAR = 40;
module.exports = windowChrome;
