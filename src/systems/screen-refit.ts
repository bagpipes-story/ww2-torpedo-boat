// 画面の形の見直し（v0.13.20 IP1・IP2。ホーム画面のアプリだけ）: 論理の幅と左右のはみ出しは起動の時に 1 回だけ決まる（config/game-config）。iOS は起動の瞬間に正しくない寸法を返すことがあり、
// その時は四方に黒い枠の残る形のまま遊ぶことになった（ユーザーの画面写し 2026-12-31・2027-01-01「出たり出なかったりしますね」）。
// 任務の選択画面にいて指が触れていない間だけ 0.4 秒ごとに見る（戦闘の途中では測らない・読み直さない）:
// ① 余白だけが後から替わったら枠を置き直す ② 画面が短いままなら viewport-fit を入れ直す ③ 落ち着いた横持ち（同じ値が 3 回続いた時）を覚えて次の起動から使い、今の形が外れていれば読み直す。
// IP1 は一度「外れていない」と見たら見張りを終えていた＝その時の値が縦の余白のままだと、後から正しい値が来ても直らなかった。IP2 は選択画面にいる間ずっと見る。
// 読み直しは同じ形へは 1 回だけ（sessionStorage の印）。読み直した後は覚えた寸法の形で始まる＝繰り返さない。
import { GAME_HEIGHT, GAME_WIDTH, GAME_WIDTH_MAX, GAME_WIDTH_MIN, GAME_WIDTH_STEP, BLEED_X } from '../config/game-config';
import { measureLandscape, refitScreen, saveLandscape } from '../config/screen-fit';
import { bleedFor, landscapeOfMemo, logicalWidthFor, shapeMisfits, type LandMemo } from '../core/screen';
import { isApp, shortView, toggleViewportFit } from '../pwa/view-height';

const POLL_MS = 400;
const SAME_TIMES = 3;
/** 短いままの画面へ viewport-fit を入れ直す間（見る回数）と、起動ごとの回数 */
const NUDGE_EVERY = 6;
const NUDGE_MAX = 4;
const DONE_KEY = 'night-hunters.refit';

const same = (a: LandMemo | null, b: LandMemo | null): boolean => a !== null && b !== null && a.left === b.left && a.top === b.top && a.long === b.long && a.short === b.short;

/** 見張りを始める。idle は「任務の選択画面にいて、指が触れていない」・reload は読み直し */
export function watchScreenShape(idle: () => boolean, reload: () => void): void {
  if (!isApp()) return;
  let last: LandMemo | null = null;
  let times = 0;
  let shortTimes = 0;
  let nudges = 0;
  window.setInterval(() => {
    if (!idle()) {
      last = null;
      times = 0;
      return;
    }
    refitScreen();
    shortTimes = shortView() > 0 ? shortTimes + 1 : 0;
    if (shortTimes >= NUDGE_EVERY && nudges < NUDGE_MAX) {
      shortTimes = 0;
      nudges++;
      toggleViewportFit();
    }
    const m = measureLandscape();
    times = same(m, last) ? times + 1 : 0;
    last = m;
    if (m === null || times !== SAME_TIMES - 1) return;
    saveLandscape(m);
    const s = landscapeOfMemo(m);
    const w = logicalWidthFor(s.width, s.height, GAME_HEIGHT, GAME_WIDTH_MIN, GAME_WIDTH_MAX, GAME_WIDTH_STEP);
    const bleed = bleedFor(s.full, s.height, w, GAME_HEIGHT);
    if (!shapeMisfits(m, GAME_WIDTH, GAME_HEIGHT, BLEED_X, { w, bleed })) return;
    try {
      const mark = `${w}:${bleed}`;
      if (window.sessionStorage.getItem(DONE_KEY) === mark) return;
      window.sessionStorage.setItem(DONE_KEY, mark);
    } catch {
      return; // 印を残せない端末では読み直さない（繰り返しになる）
    }
    reload();
  }, POLL_MS);
}
