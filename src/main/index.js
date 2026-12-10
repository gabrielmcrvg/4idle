// Ponto de entrada do 4Idle (processo principal do Electron).
const path = require('node:path');
const { app, dialog } = require('electron');
const { ctx, APP_ID } = require('./context');

// O nome público mudou; preferências e sessões continuam no perfil usado pelas versões antigas.
const dataPath = process.env.QUADRA_DATA ? path.resolve(process.env.QUADRA_DATA) : path.join(app.getPath('appData'), 'Quadra');
app.setPath('userData', dataPath);
app.setPath('sessionData', dataPath);
app.setName('4Idle');
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Evita o aviso do Firewall do Windows: desliga recursos do Chromium que abrem portas
// locais (busca de Chromecast/DIAL e o anúncio mDNS do WebRTC). Também silencia os logs.
// IntensiveWakeUpThrottling: na bandeja as contas economizam (ver background.js), mas sem este recurso o Chromium,
// depois de 5 min escondido, só acordaria os timers da página 1 vez por minuto, o que poderia derrubar o jogo.
app.commandLine.appendSwitch('disable-features', 'MediaRouter,DialMediaRouteProvider,GlobalMediaControlsCastStartStop,WebRtcHideLocalIpsWithMdns,IntensiveWakeUpThrottling');
// Cache em disco de cada conta limitado a 100 MB (o Chromium apaga os arquivos mais antigos). Cookies e login
// ficam em outra parte da sessão e não são afetados.
app.commandLine.appendSwitch('disk-cache-size', String(100 * 1024 * 1024));
if (!process.env.ELECTRON_ENABLE_LOGGING) app.commandLine.appendSwitch('log-level', '3');
// Sem o mDNS, o WebRTC poderia mostrar IPs locais aos sites; esta política impede isso.
app.on('web-contents-created', (_e, wc) => wc.setWebRTCIPHandlingPolicy('default_public_interface_only'));

const mainWindow = require('./main-window');
const tray = require('./tray');
// Sair precisa permitir que o close da janela encerre contas e o WhatsApp.
app.on('before-quit', () => { ctx.quitting = true; });
app.on('will-quit', tray.dispose);
require('./ipc');   // registra os comandos vindos das páginas

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => tray.restore());
  app.whenReady().then(mainWindow.create).catch(e => { dialog.showErrorBox('4Idle', e.message); app.quit(); });
  app.on('window-all-closed', () => app.quit());
}
