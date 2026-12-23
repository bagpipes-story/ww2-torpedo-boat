// Title の任務の中身（v0.13.3。左の列）: 「任務 3 / 7 ・ 雷撃 ・ 日付」・任務名・場所・達成の条件（難易度で替わる）・達成の印か金の杯。替えた時は右から短く滑り込む。
import type Phaser from 'phaser';
import { addTrophyImage } from '../assets/trophy-art';
import { DEPTH } from '../config/game-config';
import {
  TITLE_ACCENT_TEXT, TITLE_COND_LABEL_JA, TITLE_HINT_BOTTOM, TITLE_HINT_W, TITLE_INFO_COND_AIR, TITLE_INFO_COND_LABEL_PX, TITLE_INFO_COND_LABEL_Y, TITLE_INFO_COND_PX, TITLE_INFO_COND_Y, TITLE_INFO_MARK_PX, TITLE_INFO_MARK_Y, TITLE_INFO_META_PX, TITLE_INFO_META_Y, TITLE_INFO_PLACE_PX, TITLE_INFO_PLACE_Y,
  TITLE_INFO_TITLE_PX, TITLE_INFO_TITLE_Y, TITLE_INFO_TROPHY_PX, TITLE_INFO_W, TITLE_INFO_X, titleMetaJa,
} from '../config/title-layout-config';
import { TITLE_HINT_PX } from '../config/title-hint-config';
import { TROPHY_TEXT_COLOR, briefTrophyJa } from '../config/trophy-config';
import { HOME_COLOR_TEXT, HUD_COLOR, HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import type { MenuEntry } from '../core/briefing';
import { isEn, pick } from '../i18n/lang';
import { BRIEF_TROPHY_EN } from '../i18n/en/briefing';
import { EN_TITLE } from '../i18n/en/title';
import type { TitleMark } from './achieved-texts';
import { menuWrapStyle } from './menu-ui';
import { titleHintLines } from './title-layout';

const SLIDE_PX = 18;
const SLIDE_MS = 240;

export interface TitleInfoView {
  entry: MenuEntry;
  no: number;
  total: number;
  cond: string;
  mark: TitleMark;
  hardVariant: boolean;
}

export class TitleInfo {
  private readonly meta: Phaser.GameObjects.Text;
  private readonly title: Phaser.GameObjects.Text;
  private readonly place: Phaser.GameObjects.Text;
  private readonly cond: Phaser.GameObjects.Text;
  private readonly condLabel: Phaser.GameObjects.Text;
  private readonly mark: Phaser.GameObjects.Text;
  private readonly cup: Phaser.GameObjects.Image;
  private readonly slides: Phaser.GameObjects.Text[];

  constructor(private readonly scene: Phaser.Scene, hint: string) {
    const x = TITLE_INFO_X;
    const add = (y: number, style: Phaser.Types.GameObjects.Text.TextStyle): Phaser.GameObjects.Text => scene.add.text(x, y, '', style).setDepth(DEPTH.hud).setShadow(0, 2, 'rgba(0,0,0,0.85)', 5);
    this.meta = add(TITLE_INFO_META_Y, hudTextStyle(TITLE_INFO_META_PX, TITLE_ACCENT_TEXT));
    this.title = add(TITLE_INFO_TITLE_Y, { ...hudTextStyle(TITLE_INFO_TITLE_PX, '#ffffff'), fontStyle: 'bold' });
    this.place = add(TITLE_INFO_PLACE_Y, hudTextStyle(TITLE_INFO_PLACE_PX, HUD_COLOR));
    this.cond = add(TITLE_INFO_COND_Y, menuWrapStyle(TITLE_INFO_COND_PX, HUD_COLOR_STRONG, TITLE_INFO_W));
    this.mark = add(TITLE_INFO_MARK_Y, hudTextStyle(TITLE_INFO_MARK_PX, HOME_COLOR_TEXT));
    this.cup = addTrophyImage(scene, x, TITLE_INFO_MARK_Y - 3, TITLE_INFO_TROPHY_PX, DEPTH.hud).setVisible(false);
    this.slides = [this.meta, this.title, this.place, this.cond, this.mark];
    this.condLabel = add(TITLE_INFO_COND_LABEL_Y, hudTextStyle(TITLE_INFO_COND_LABEL_PX, TITLE_ACCENT_TEXT)).setText(pick(TITLE_COND_LABEL_JA, EN_TITLE.condLabel));
    scene.add.text(x, TITLE_HINT_BOTTOM, titleHintLines(hint, TITLE_HINT_PX, TITLE_HINT_W).join('\n'), hudTextStyle(TITLE_HINT_PX, HUD_COLOR)).setOrigin(0, 1).setDepth(DEPTH.hud).setAlpha(0.85).setShadow(0, 2, 'rgba(0,0,0,0.85)', 4);
  }

  /** 選んだ任務の文に替える。dir は滑り込む向き（1 = 右から・-1 = 左から・0 = 動かさない） */
  show(v: TitleInfoView, dir: number): void {
    const e = v.entry;
    this.meta.setText(isEn() ? EN_TITLE.meta(v.no, v.total, e.type, e.date) : titleMetaJa(v.no, v.total, e.type, e.date));
    this.title.setText(e.title).setScale(1);
    if (this.title.width > TITLE_INFO_W) this.title.setScale(TITLE_INFO_W / this.title.width);
    this.place.setText(e.playable ? e.place : e.status);
    this.setCond(v.cond);
    const cup = v.mark.trophy;
    this.cup.setVisible(cup);
    this.mark.setText(cup ? (isEn() ? (v.hardVariant ? BRIEF_TROPHY_EN.hard : BRIEF_TROPHY_EN.plain) : briefTrophyJa(v.hardVariant)) : v.mark.text).setColor(cup ? TROPHY_TEXT_COLOR : HOME_COLOR_TEXT);
    const markX = TITLE_INFO_X + (cup ? TITLE_INFO_TROPHY_PX + 8 : 0);
    this.scene.tweens.killTweensOf(this.slides);
    for (const t of this.slides) {
      const x = t === this.mark ? markX : TITLE_INFO_X;
      t.setPosition(x, t.y).setAlpha(1);
      if (dir !== 0) this.scene.tweens.add({ targets: t, x: { from: x + dir * SLIDE_PX, to: x }, alpha: { from: 0, to: 1 }, duration: SLIDE_MS, ease: 'Cubic.easeOut' });
    }
  }

  /** 達成の条件（難易度を替えた時も） */
  setCond(cond: string): void {
    this.cond.setText(cond);
    const air = this.cond.height > 2.5 * TITLE_INFO_COND_PX * 1.2 ? 0 : TITLE_INFO_COND_AIR;
    this.condLabel.setY(TITLE_INFO_COND_LABEL_Y + air);
    this.cond.setY(TITLE_INFO_COND_Y + air);
  }
}
