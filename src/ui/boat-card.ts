// 左上の艇の札（v0.13.20）: 1 枚のガラスの板に、一時停止の画面と同じ升（小さい題・太い数・細い帯）を 2 段。上の段＝見つかっているか・どれだけ速いか（ui/boat-card-hero）、下の段＝残り（時計・HP・燃料。ui/boat-card-tiles）、
// 右の列＝その任務の相手（沈める艦影・護衛 n/N・機関の熱・揚陸。ui/boat-card-side。ある任務だけ札が右へ広がる）。史実・カスタムは札の下の縁の小さい札。
// 静かな時は沈めておき（数の濃さ 0.8）、変わった物だけ 2.5 秒明るい。値は core/hud-view から（任務は ui/hud-view-mission・殴り込みは ui/hud-view-raid）。字はみな 1 枚の絵の中＝Phaser の Text を使わない。§7: 毎フレームは四角を積むだけ・確保しない。
import { CARD, CARD_BADGE, HERO, TILE } from '../config/hud-card-config';
import { cardKey } from '../assets/hud-glyphs';
import type { HudFrame } from '../assets/hud-atlas-build';
import { INK_AMBER, INK_BLUE, INK_WHITE } from '../config/hud-ink-config';
import { LAND_NONE, TALLY_NONE, type HudView } from '../core/hud-view';
import type { HudDrawable } from '../systems/hud-layer';
import type { HudPen } from '../systems/hud-pen';
import { CardHero } from './boat-card-hero';
import { CardSide } from './boat-card-side';
import { CardTiles } from './boat-card-tiles';

/** 札の下の縁の小さい札: なし・史実・カスタム・史実とカスタム */
export const CARD_BADGE_NONE = 0;
export const CARD_BADGE_HIST = 1;
export const CARD_BADGE_CUSTOM = 2;
export const CARD_BADGE_BOTH = 3;

export class BoatCard implements HudDrawable {
  private readonly plate: HudFrame;
  private readonly solid: HudFrame;
  private readonly badges: readonly HudFrame[];
  private readonly hero: CardHero;
  private readonly tiles: CardTiles;
  private readonly side: CardSide;
  t = 0;
  badge = CARD_BADGE_NONE;

  constructor(pen: HudPen, private readonly v: HudView) {
    this.plate = pen.frameOf('plate');
    this.solid = pen.frameOf('solid');
    this.badges = [pen.frameOf(cardKey('hist')), pen.frameOf(cardKey('custom')), pen.frameOf(cardKey('histCustom'))];
    this.hero = new CardHero(pen, v);
    this.tiles = new CardTiles(pen, v);
    this.side = new CardSide(pen, v);
  }

  /** 右の列がある */
  private get wide(): boolean {
    const { v } = this;
    return v.tally !== TALLY_NONE || !Number.isNaN(v.heat01) || v.land !== LAND_NONE;
  }
  /** 札の右端・下端（［任務］の行・端の印・板が避ける。小さい札があれば下端はその下） */
  get right(): number {
    return CARD.x + CARD.w + (this.wide ? CARD.colW : 0);
  }
  get bottom(): number {
    return CARD.y + CARD.h + (this.badge === CARD_BADGE_NONE ? 0 : CARD_BADGE.h);
  }

  tick(dtS: number): void {
    this.hero.tick(dtS);
    this.tiles.tick(dtS);
    this.side.tick(dtS);
  }

  draw(p: HudPen): void {
    const { t } = this;
    const w = this.right - CARD.x;
    if (this.badge !== CARD_BADGE_NONE) this.tab(p);
    p.plate(this.plate, CARD.x, CARD.y, w, CARD.h, INK_WHITE, 0.92);
    // 升の境（細い線）
    p.bar(CARD.x + 10, CARD.rowB, CARD.w - 20, 1, 0x5d7f9e, 0.34);
    p.bar(HERO.split, CARD.y + 12, 1, CARD.rowB - CARD.y - 22, 0x5d7f9e, 0.34);
    for (let i = 1; i < 3; i++) p.bar(TILE.x[i]! - 12, CARD.rowB + 9, 1, 48, 0x5d7f9e, 0.34);
    if (this.wide) p.bar(CARD.x + CARD.w, CARD.y + 12, 1, CARD.h - 24, 0x5d7f9e, 0.34);
    this.hero.draw(p, t, this.solid);
    this.tiles.draw(p, t);
    if (this.wide) this.side.draw(p, t);
  }

  /** 史実・カスタム: 札の下の縁から下がる小さい札（史実は黄・カスタムは青＝前と同じ色） */
  private tab(p: HudPen): void {
    const f = this.badges[this.badge - 1]!;
    const x = CARD_BADGE.x - 8;
    const y = CARD.y + CARD.h;
    const w = f.w + 8;
    p.bar(x, y, w, CARD_BADGE.h, 0x08121f, 0.8);
    p.bar(x, y, 1, CARD_BADGE.h, 0x5d7f9e, 0.6);
    p.bar(x + w - 1, y, 1, CARD_BADGE.h, 0x5d7f9e, 0.6);
    p.bar(x, y + CARD_BADGE.h - 1, w, 1, 0x5d7f9e, 0.6);
    p.img(f, CARD_BADGE.x - 4 + f.w / 2, y + CARD_BADGE.h / 2 - 0.5, this.badge === CARD_BADGE_CUSTOM ? INK_BLUE : INK_AMBER, 0.85);
  }
}
