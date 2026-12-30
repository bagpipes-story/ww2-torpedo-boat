// ページの入口（v0.13.13）: iOS のホーム画面のアプリで画面の高さが短く開いた時だけ、広がるのを待ってからゲームを読む（論理幅は起動の時に 1 回だけ決まる＝config/game-config）。
// ほかの端末・Safari・足りている時は待たずに読む。Service Worker の登録は main を読み終えて（失敗でも）から: 先に登録すると、起動と同じ時に同じファイルをもう 1 回取りに行き、最初の起動が遅くなる（v0.13.14）。
// main を読めなければ（途切れた通信・古い端末）、黒いままにせず 1 行で伝える（v0.13.20。pwa/load-failure）。
import { showLoadFailure } from './pwa/load-failure';
import { registerServiceWorker } from './pwa/register-sw';
import { settleView } from './pwa/view-height';

function failed(): void {
  showLoadFailure();
  registerServiceWorker();
}
const start = (): void => void import('./main').then(registerServiceWorker, failed);
const wait = settleView();
if (wait) void wait.then(start);
else start();
