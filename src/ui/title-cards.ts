// Title の任務の札（v0.13.3）: 下に年代順の 1 段。札ごとに一枚絵の小さい絵・番号・題（1〜2 行）・達成の印。選んでいない札は少し暗く、まだの一番早い任務に「次」。
// 絵は作る時には描かず、step で 1 コマに 1 枚ずつ（画面が開く瞬間に止まらない。2 回目からは残った絵を使う）。押すと選び、選んでいる札をもう一度押すと出撃準備へ。
import type Phaser from 'phaser';
import { addTrophyImage } from '../assets/trophy-art';
import { cardTextureKey, ensureCardTexture } from '../assets/poster-art';
import { DEPTH } from '../config/game-config';
import {
  TITLE_ART_NAME, TITLE_CARD_DIM_A, TITLE_CARD_MARK_PX, TITLE_CARD_NO_PX, TITLE_CARD_PAD_X, TITLE_CARD_PAD_Y, TITLE_CARD_TITLE_PX, TITLE_MIN_PX, TITLE_NEXT_JA, TITLE_SKIN_CARD,
} from '../config/title-layout-config';
import { HOME_COLOR_TEXT, hudTextStyle } from '../config/ui-config';
import type { MenuEntry } from '../core/briefing';
import { pick } from '../i18n/lang';
import { EN_TITLE } from '../i18n/en/title';
import { titleMark } from './achieved-texts';
import { MenuButton } from './menu-ui';
import { titleCardLines, type TitleRect } from './title-layout';

interface Card {
  id: string;
  r: TitleRect;
  art: Phaser.GameObjects.Image | null;
  dim: Phaser.GameObjects.Rectangle;
}

export interface TitleCardMarks {
  mask: (id: string) => number;
  hardVariant: (id: string) => boolean;
  /** 「次」を付ける札（無ければ -1） */
  next: number;
}

export class TitleCards {
  readonly buttons: MenuButton[] = [];
  private readonly cards: Card[] = [];
  private todo = 0;

  constructor(private readonly scene: Phaser.Scene, entries: readonly MenuEntry[], rects: readonly TitleRect[], marks: TitleCardMarks, onTap: (i: number) => void) {
    const z = DEPTH.hud;
    entries.forEach((e, i) => {
      const r = rects[i]!;
      scene.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, 0x0a1420, 0.9).setDepth(z - 5);
      const dim = scene.add.rectangle(r.x + r.w / 2, r.y + r.h / 2, r.w, r.h, 0x03070e, 1).setDepth(z - 3).setAlpha(TITLE_CARD_DIM_A);
      const lines = titleCardLines(e.title, TITLE_CARD_TITLE_PX, r.w - 2 * TITLE_CARD_PAD_X);
      const b = new MenuButton(
        scene,
        { ...r, title: lines.join('\n'), titlePx: TITLE_CARD_TITLE_PX, sub: String(i + 1), subPx: TITLE_CARD_NO_PX, align: 'card', skin: TITLE_SKIN_CARD, padX: TITLE_CARD_PAD_X, padY: TITLE_CARD_PAD_Y, fitPx: TITLE_MIN_PX },
        () => onTap(i),
      );
      b.setEnabled(e.playable);
      this.buttons.push(b);
      this.cards.push({ id: e.id, r, art: null, dim });
      this.addMark(r, titleMark(marks.mask(e.id), marks.hardVariant(e.id)), i === marks.next);
      if (scene.textures.exists(cardTextureKey(e.id, r.w))) this.addArt(i);
    });
  }

  select(i: number): void {
    this.cards.forEach((c, k) => {
      c.dim.setVisible(k !== i);
      this.buttons[k]!.setSelected(k === i);
    });
  }

  /** 1 コマに 1 枚だけ小さい絵を描く（みな描けたら何もしない） */
  step(): void {
    while (this.todo < this.cards.length && this.cards[this.todo]!.art) this.todo++;
    if (this.todo < this.cards.length) this.addArt(this.todo);
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    this.buttons.length = 0;
    this.cards.length = 0;
  }

  private addArt(i: number): void {
    const c = this.cards[i]!;
    const key = ensureCardTexture(this.scene, c.id, c.r.w, c.r.h);
    c.art = this.scene.add.image(c.r.x, c.r.y, key).setName(TITLE_ART_NAME).setOrigin(0, 0).setDisplaySize(c.r.w, c.r.h).setDepth(DEPTH.hud - 4);
  }

  private addMark(r: TitleRect, m: { text: string; trophy: boolean }, next: boolean): void {
    const z = DEPTH.hud + 1;
    const right = r.x + r.w - TITLE_CARD_PAD_X;
    const y = r.y + TITLE_CARD_PAD_Y;
    if (m.text !== '') {
      const t = this.scene.add.text(right, y, '✓', { ...hudTextStyle(TITLE_CARD_MARK_PX, HOME_COLOR_TEXT), fontStyle: 'bold' }).setOrigin(1, 0).setDepth(z);
      if (m.trophy) addTrophyImage(this.scene, right - t.width - 4 - TITLE_CARD_MARK_PX, y, TITLE_CARD_MARK_PX, z);
    } else if (next) {
      const t = this.scene.add.text(right - 6, y + 1, pick(TITLE_NEXT_JA, EN_TITLE.next), { ...hudTextStyle(TITLE_MIN_PX, '#1b1206'), fontStyle: 'bold' }).setOrigin(1, 0).setDepth(z + 1);
      this.scene.add.rectangle(right - 6 - t.width / 2, y + 1 + t.height / 2, t.width + 12, t.height + 2, TITLE_SKIN_CARD.selStroke, 1).setDepth(z);
    }
  }
}

