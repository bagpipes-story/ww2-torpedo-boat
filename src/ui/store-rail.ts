// ストアの「艇の装備」の種類の帯（v0.13.7）: 5 つの硝子のボタン（印・名・持っている数／全部・今交換できる物がある印の琥珀の点）。押すとその種類の品へ飛ぶ＝絞り込みではない（札はいつも全部並ぶ）。
// 今の種類は琥珀の下線と暖かい地（枠は付けない＝琥珀の太い枠は主ボタンが働く札だけ）。物は作る時に 1 回・替えるのは選んだ時だけ。
import type Phaser from 'phaser';
import { storeGlyphKey, STORE_GLYPH_UNITS } from '../assets/store-gear-misc';
import { DEPTH } from '../config/game-config';
import { STORE_CATS, STORE_CAT_JA, type StoreCat } from '../config/store-gear-config';
import { GEAR_RAIL as R, STAGE_AMBER, STAGE_COL, STAGE_GOLD, gearRailInner, gearRailRect } from '../config/store-stage-config';
import { TITLE_SKIN_GLASS, type TitleSkin } from '../config/title-layout-config';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { isEn } from '../i18n/lang';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';

export interface RailCount {
  readonly owned: number;
  readonly total: number;
  /** 今の点で交換できる物がある */
  readonly hot: boolean;
}

const SKIN: TitleSkin = { ...TITLE_SKIN_GLASS, fillA: 0.72 };
const GLYPH_COLOR = 0xa9c6e2;
const NOW_TEXT = '#fff3dc';
const goldText = `#${STAGE_GOLD.toString(16)}`;

export class StoreRail {
  readonly buttons: MenuButton[] = [];
  private readonly labels: StoreLabel[] = [];
  private readonly glyphs: Phaser.GameObjects.Image[] = [];
  private readonly dots: Phaser.GameObjects.Arc[] = [];
  private readonly mark: Phaser.GameObjects.Graphics;
  private readonly names: StoreLabel[] = [];

  constructor(scene: Phaser.Scene, private readonly width: number, counts: Readonly<Record<StoreCat, RailCount>>, onTap: (cat: StoreCat) => void) {
    const z = DEPTH.hud;
    STORE_CATS.forEach((cat, i) => {
      const r = gearRailRect(i, width, STORE_CATS.length);
      const n = gearRailInner(r.w);
      const c = counts[cat];
      this.buttons.push(new MenuButton(scene, { ...r, title: '', titlePx: R.labelPx, align: 'center', skin: SKIN, bare: true, name: `rail-${cat}` }, () => onTap(cat)));
      this.glyphs.push(scene.add.image(r.x + n.icon, r.y + r.h / 2, storeGlyphKey(cat)).setDisplaySize(STORE_GLYPH_UNITS * n.k, STORE_GLYPH_UNITS * n.k).setTint(GLYPH_COLOR).setDepth(z + 0.5));
      const name = new StoreLabel(scene, r.x + n.text, R.labelY, R.labelPx, STAGE_COL.text, { v: 'mid' });
      name.set(isEn() ? STORE_STAGE_EN.cat[cat] : STORE_CAT_JA[cat], r.w - n.text - 8);
      this.names.push(name);
      const count = new StoreLabel(scene, r.x + n.text, R.countY, R.countPx, c.total > 0 && c.owned === c.total ? goldText : STAGE_COL.soft, { v: 'mid' });
      count.set(`${c.owned}/${c.total}`);
      this.labels.push(name, count);
      if (c.hot) this.dots.push(scene.add.circle(r.x + r.w - R.dotDx, R.countY, R.dotR, STAGE_AMBER, 1).setDepth(z + 0.5));
    });
    const r = gearRailRect(0, width, STORE_CATS.length);
    this.mark = scene.add.graphics().setDepth(z + 0.2).setVisible(false);
    this.mark.fillGradientStyle(STAGE_AMBER, STAGE_AMBER, STAGE_AMBER, STAGE_AMBER, 0.04, 0.04, 0.26, 0.26).fillRect(1, 1, r.w - 2, r.h - 2);
    this.mark.fillStyle(STAGE_AMBER, 1).fillRect(0, r.h - R.under, r.w, R.under);
  }

  /** 今の種類（選んだ品の種類） */
  show(cat: StoreCat): void {
    const at = STORE_CATS.indexOf(cat);
    const r = gearRailRect(at, this.width, STORE_CATS.length);
    this.mark.setPosition(r.x, r.y).setVisible(true);
    this.names.forEach((t, i) => t.color(i === at ? NOW_TEXT : STAGE_COL.text));
    this.glyphs.forEach((g, i) => g.setTint(i === at ? STAGE_AMBER : GLYPH_COLOR));
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    for (const t of this.labels) t.destroy();
    for (const o of [...this.glyphs, ...this.dots, this.mark]) o.destroy();
    this.buttons.length = this.labels.length = this.glyphs.length = this.dots.length = this.names.length = 0;
  }
}
