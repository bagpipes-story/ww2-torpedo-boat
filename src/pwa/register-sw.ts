// Service Worker の登録（v0.5.1。PWA）。入口の boot.ts が main を読み終えてから呼ぶ（main.ts は Phaser.Game の生成のみ。CLAUDE.md §4）。
// 本番ビルドだけ（npm run dev では登録しない）。URL に ?nosw があれば、登録を外して Night Hunters のキャッシュを消すだけ（困ったとき用。docs/04 §5）。
// iOS アプリ（Capacitor）の中では登録しない（v0.12.0 S0。src/pwa/native-shell）。
import { isNativeShellProtocol } from './native-shell';
import { SW_CACHE_PREFIX } from './service-worker';

async function clearServiceWorker(): Promise<void> {
  const regs = await navigator.serviceWorker.getRegistrations();
  await Promise.all(regs.map((r) => r.unregister()));
  if (typeof caches === 'undefined') return;
  const keys = await caches.keys();
  await Promise.all(keys.filter((k) => k.startsWith(SW_CACHE_PREFIX)).map((k) => caches.delete(k)));
}

const usable = import.meta.env.PROD && 'serviceWorker' in navigator && !isNativeShellProtocol(window.location.protocol);
const nosw = new URLSearchParams(window.location.search).has('nosw');

/** main を読み終えた後（失敗でも）に 1 回呼ぶ。起動（Phaser の読み込み）を邪魔しないよう load も待つ。失敗しても遊べる（オフラインにならないだけ） */
export function registerServiceWorker(): void {
  if (!usable || nosw) return;
  const register = (): void => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
      .then((reg) => {
        // 新しいビルドの sw.js を自分で確かめに行く（ブラウザ任せだと再読込しても確認されないことがあった。iOS のホーム画面のアプリは前面に戻るだけのことが多い）。
        // ページ本体はネットワーク優先なのでオンラインなら常に最新。これはオフライン用のキャッシュを最新のビルドへ入れ替えるため
        const check = (): void => void reg.update().catch(() => undefined);
        check();
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') check();
        });
      })
      .catch(() => undefined);
  };
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

// ?nosw は main を待たない（main が読めない時に使う物なので）
if (usable && nosw) void clearServiceWorker().catch(() => undefined);
