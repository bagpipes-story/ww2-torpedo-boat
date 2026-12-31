// 画面の形の見直し（v0.13.20 IP1。ホーム画面のアプリだけ）: 論理の幅と左右のはみ出しは起動の時に 1 回だけ決まる（config/game-config）。iOS は起動の瞬間に正しくない寸法を返すことがあり、
// その時は四方に黒い枠の残る形のまま遊ぶことになった（ユーザーの画面写し 2026-12-31）。落ち着いた横持ち（同じ値が 3 回続いた時）を覚えて次の起動から使い、今の形が外れていれば、
// 任務の選択画面にいて指が触れていない時に 1 回だけ読み直す（戦闘の途中では読み直さない・同じ起動の中で 2 回はしない＝sessionStorage の印）。
import { GAME_HEIGHT, GAME_WIDTH, GAME_WIDTH_MAX, GAME_WIDTH_MIN, GAME_WIDTH_STEP, BLEED_X } from '../config/game-config';
import { measureLandscape, saveLandscape } from '../config/screen-fit';
import { bleedFor, landscapeOfMemo, logicalWidthFor, shapeMisfits, type LandMemo } from '../core/screen';

const POLL_MS = 400;
const SAME_TIMES = 3;
const DONE_KEY = 'night-hunters.refit';

const same = (a: LandMemo | null, b: LandMemo | null): boolean => a !== null && b !== null && a.left === b.left && a.top === b.top && a.long === b.long && a.short === b.short;

/** 見張りを始める。idle は「任務の選択画面にいて、指が触れていない」・reload は読み直し */
export function watchScreenShape(idle: () => boolean, reload: () => void): void {
  let last: LandMemo | null = null;
  let times = 0;
  const id = window.setInterval(() => {
    if (times >= SAME_TIMES && !idle()) return; // 外れていると分かった後は、選択画面へ戻るまで測らない
    const m = measureLandscape();
    times = same(m, last) ? times + 1 : 0;
    last = m;
    if (m === null || times < SAME_TIMES - 1) return;
    if (times === SAME_TIMES - 1) saveLandscape(m);
    const s = landscapeOfMemo(m);
    const w = logicalWidthFor(s.width, s.height, GAME_HEIGHT, GAME_WIDTH_MIN, GAME_WIDTH_MAX, GAME_WIDTH_STEP);
    if (!shapeMisfits(m, GAME_WIDTH, GAME_HEIGHT, BLEED_X, { w, bleed: bleedFor(s.full, s.height, w, GAME_HEIGHT) })) {
      window.clearInterval(id);
      return;
    }
    if (!idle()) return;
    window.clearInterval(id);
    try {
      if (window.sessionStorage.getItem(DONE_KEY) !== null) return;
      window.sessionStorage.setItem(DONE_KEY, '1');
    } catch {
      return; // 印を残せない端末では読み直さない（繰り返しになる）
    }
    reload();
  }, POLL_MS);
}
