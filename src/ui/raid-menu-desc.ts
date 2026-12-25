// 殴り込みの編成の画面の下の真ん中＝選んだ全体方針の説明（v0.13.11）: 琥珀の見出しと、所に入る一番大きい字の本文。自動は長いので 3 行まで。替えた時だけ書く（§7）。
import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game-config';
import { RAID_MENU_DESC as T, RAID_MENU_DOCTRINE_LABEL_JA, raidMenuDescRect } from '../config/raid-menu-config';
import { STAGE_COL } from '../config/store-stage-config';
import { pick } from '../i18n/lang';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { wrapPara } from './store-info-layout';
import { StoreLabel } from './store-label';

/** 説明の字の大きさと行（入る一番大きい段。どの段でも入らなければ一番小さい段） */
export function raidDescFit(text: string, w: number, h: number): { px: number; lines: string[] } {
  for (const px of T.px) {
    const lines = wrapPara(text, px, w);
    if (T.headH + lines.length * px * T.lhK <= h) return { px, lines };
  }
  const px = T.px[T.px.length - 1]!;
  return { px, lines: wrapPara(text, px, w) };
}

export class RaidMenuDesc {
  private readonly head: StoreLabel;
  private readonly bodies: Map<number, StoreLabel> = new Map();
  private readonly r: ReturnType<typeof raidMenuDescRect>;

  constructor(private readonly scene: Phaser.Scene, gear: boolean) {
    this.r = raidMenuDescRect(GAME_WIDTH, gear);
    this.head = new StoreLabel(scene, this.r.x, this.r.y, T.headPx, STAGE_COL.amber);
    this.head.set(pick(RAID_MENU_DOCTRINE_LABEL_JA, RAID_MENU_EN.doctrineLabel), this.r.w);
  }
  set(text: string): void {
    const { px, lines } = raidDescFit(text, this.r.w, this.r.h);
    for (const [k, t] of this.bodies) if (k !== px) t.show(false);
    let t = this.bodies.get(px);
    if (!t) {
      t = new StoreLabel(this.scene, this.r.x, this.r.y + T.headH, px, STAGE_COL.body, { lineH: px * T.lhK });
      this.bodies.set(px, t);
    }
    t.show(true).set(lines.join('\n'));
  }
  destroy(): void {
    this.head.destroy();
    for (const t of this.bodies.values()) t.destroy();
    this.bodies.clear();
  }
}
