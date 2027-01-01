// iOS のホーム画面のアプリで、開いた画面が縦の上の帯の分（59 px ほど）だけ短くなる不具合の手当て（v0.13.13。実機の画面写し 2026-12-25 の下の黒い帯）。
// 短い間はその帯に何も描けない（ゲームの枠を大きくしても切れる）ので、iOS に広げさせる: ① ページの根を 100vh に（index.html の html.ios-app）② まだ短ければ viewport-fit を 1 回だけ
// contain → cover に入れ直す。縦の起動では ① が効いた報告がある。横の起動では確かめた報告が無い＝効かなければ今までの大きさのまま（枠は innerHeight から決める＝切れない）。
// Safari・ほかの端末・iOS アプリ（Capacitor）では何もしない（isApp の時だけ）。起動の後も短いままなら、選択画面の見張り（systems/screen-refit）が何度か入れ直す（v0.13.20 IP2）。
import { shortViewPx } from '../core/screen';

const POLL_MS = 50;
/** 待つ上限と、viewport-fit を入れ直す時刻・回転の後に見直す時刻（ms） */
const WAIT_MAX_MS = 1600;
const TOGGLE_AT_MS = 900;
const AFTER_TURN_MS = 1200;

/** iOS のホーム画面のアプリか。standalone は iOS だけの印・display-mode は iOS が standalone を返さない時の控え（v0.13.20 IP2） */
export function isApp(): boolean {
  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === undefined) return false;
  return nav.standalone || window.matchMedia('(display-mode: standalone)').matches;
}

/** 画面が短く開いている分（CSS px。足りていれば 0） */
export const shortView = (): number => shortViewPx(window.innerWidth, window.innerHeight, window.screen.width, window.screen.height);

/** viewport-fit を contain にして 2 枚の絵の後に元へ戻す（iOS が画面の大きさを測り直す） */
export function toggleViewportFit(): void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta || !meta.content.includes('viewport-fit=cover')) return;
  const cover = meta.content;
  meta.content = cover.replace('viewport-fit=cover', 'viewport-fit=contain');
  requestAnimationFrame(() => requestAnimationFrame(() => {
    meta.content = cover;
  }));
}

/** ホーム画面のアプリなら手当てを始める。短く開いていれば、広がるか上限の秒で終わる約束を返す（待つことが無ければ null） */
export function settleView(): Promise<void> | null {
  if (!isApp()) return null;
  document.documentElement.classList.add('ios-app');
  window.addEventListener('orientationchange', () => window.setTimeout(() => {
    if (shortView() > 0) toggleViewportFit();
  }, AFTER_TURN_MS));
  if (shortView() === 0) return null;
  return new Promise((done) => {
    let ms = 0;
    let toggled = false;
    const id = window.setInterval(() => {
      ms += POLL_MS;
      if (!toggled && ms >= TOGGLE_AT_MS && shortView() > 0) {
        toggled = true;
        toggleViewportFit();
      }
      if (shortView() > 0 && ms < WAIT_MAX_MS) return;
      window.clearInterval(id);
      done();
    }, POLL_MS);
  });
}
