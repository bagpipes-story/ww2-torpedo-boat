// 上の 1 行（ui/info-line。v0.13.20）に出した時の字の大きさを、Phaser なしで求める道具: 長い文は 2 段に分け（ui/line-split の twoRows）、それでも広ければ縮む。置き場は一番狭い W 1280・左上の札が一番広い時。
import { CARD } from '../src/config/hud-card-config';
import { TOP_LINE } from '../src/config/hud-sea-config';
import { textEm, twoRows } from '../src/ui/line-split';
import { textWidthPx } from './pt-ui-kit';

export const TOP_LINE_ROOM_PX = 1280 - TOP_LINE.right - (CARD.x + CARD.w + CARD.colW + TOP_LINE.left);
/** 出る字の px（1 段か 2 段の、広い方の段で）。TOP_LINE.minScale（16 px）を下まわれば、はみ出す */
export function topLinePx(s: string): number {
  const rows = (textEm(s) * TOP_LINE.px * 0.84 > TOP_LINE_ROOM_PX ? twoRows(s) : s).split('\n');
  const w = Math.max(...rows.map((r) => textWidthPx(r, TOP_LINE.px)));
  return TOP_LINE.px * Math.min(1, TOP_LINE_ROOM_PX / w);
}
