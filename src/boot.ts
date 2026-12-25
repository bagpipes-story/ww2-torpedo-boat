// ページの入口（v0.13.13）: iOS のホーム画面のアプリで画面の高さが短く開いた時だけ、広がるのを待ってからゲームを読む（論理幅は起動の時に 1 回だけ決まる＝config/game-config）。
// ほかの端末・Safari・足りている時は待たずに読む。
import { settleView } from './pwa/view-height';

const start = (): void => void import('./main');
const wait = settleView();
if (wait) void wait.then(start);
else start();
