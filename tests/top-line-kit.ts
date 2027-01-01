// 上の 1 行（ui/info-line。v0.13.20）に出した時の字の大きさを、Phaser なしで求める道具: 組み方は本物（ui/line-runs。長い文は 2 段・それでも広ければ縮む）、字の幅だけ見積もり。置き場は一番狭い W 1280・左上の札が一番広い時。
import { CARD } from '../src/config/hud-card-config';
import { TOP_LINE } from '../src/config/hud-sea-config';
import { LINE_EVENT, TONE_PLAIN } from '../src/ui/line-level';
import { infoRuns, layoutRuns } from '../src/ui/line-runs';
import { textWidthPx } from './pt-ui-kit';

export const TOP_LINE_ROOM_PX = 1280 - TOP_LINE.right - (CARD.x + CARD.w + CARD.colW + TOP_LINE.left);
/** 出る字の px（1 段か 2 段の、広い方の段で）。16 px を下まわれば、はみ出す */
export function topLinePx(s: string): number {
  const lay = layoutRuns(infoRuns(s, TOP_LINE.px, LINE_EVENT, TONE_PLAIN), TOP_LINE_ROOM_PX, (t, px) => textWidthPx(t, px), true);
  return lay.px * Math.min(1, (TOP_LINE_ROOM_PX + 0.5) / lay.w);
}
