// 殴り込みの全体方針の札（v0.13.11。編成の画面と、v0.13.12 から一時停止の画面が同じ物を使う）: 攻め方の小さい図（assets/raid-menu-art）と方針の名。選んだ札は琥珀。
// 自動の札だけ 2 行目に「今夜: 〜」（編成の画面）か今効いている方針（一時停止の画面）。物は 1 回だけ作り、替わった時だけ見た目を替える（§7）。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { doctrinePieces, doctrineRef } from '../assets/raid-menu-art';
import { PATH_ART_K } from '../assets/store-path-paint';
import { DEPTH } from '../config/game-config';
import { RAID_MENU_DOCTRINE as C, RAID_MENU_SKIN_GLASS, RAID_MENU_SKIN_PICK, type RaidMenuRect } from '../config/raid-menu-config';
import { STAGE_COL } from '../config/store-stage-config';
import { RAID_DOCTRINE_AUTO } from '../core/raid-data';
import { pick } from '../i18n/lang';
import { RAID_DOCTRINE_EN } from '../i18n/en/raid';
import { MenuButton } from './menu-ui';
import { RAID_DOCTRINE_JA } from './raid-lines';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';

export class RaidDoctrineCards {
  /** 並びは ids と同じ（道具が押す） */
  readonly buttons: MenuButton[] = [];
  private readonly names: StoreLabel[] = [];
  private readonly glyphs: StorePic[] = [];
  private sub: StoreLabel | null = null;
  private readonly rects: readonly RaidMenuRect[];

  /** ids は方針の番号（core/raid-data の RAID_DOCTRINE_*。data の enabled だけ） */
  constructor(scene: Phaser.Scene, art: StoreArtQueue, private readonly ids: readonly number[], rect: (i: number) => RaidMenuRect, onPick: (d: number) => void) {
    art.want(doctrinePieces(scene), () => undefined);
    const names = pick(RAID_DOCTRINE_JA, RAID_DOCTRINE_EN);
    this.rects = ids.map((_, i) => rect(i));
    ids.forEach((d, i) => {
      const r = this.rects[i]!;
      this.buttons.push(new MenuButton(scene, { ...r, title: '', titlePx: C.px, align: 'center', bare: true, skin: RAID_MENU_SKIN_GLASS, name: `doctrine-${d}` }, () => onPick(d)));
      this.glyphs.push(new StorePic(scene, art, r.x + C.glyphX + C.glyphW / 2, r.y + r.h / 2, DEPTH.hud + 0.5).set(doctrineRef(d), (img) => void img.setScale(1 / PATH_ART_K)));
      const x = r.x + C.glyphX + C.glyphW + 3;
      const auto = d === RAID_DOCTRINE_AUTO;
      const name = new StoreLabel(scene, x, r.y + (auto ? 25 : r.h / 2), C.px, STAGE_COL.text, { bold: true, v: 'mid' });
      name.set(names[d] ?? '', r.x + r.w - x - 7, C.minK);
      this.names.push(name);
      if (auto) this.sub = new StoreLabel(scene, x, r.y + 51, C.subPx, STAGE_COL.soft, { v: 'mid' });
    });
  }

  /** 選んだ方針（番号）と、自動の札の 2 行目 */
  set(d: number, autoSub: string): void {
    this.ids.forEach((id, i) => {
      const on = id === d;
      this.buttons[i]!.setSkin(on ? RAID_MENU_SKIN_PICK : RAID_MENU_SKIN_GLASS);
      this.buttons[i]!.setSelected(on);
      this.names[i]!.color(on ? STAGE_COL.points : STAGE_COL.text);
      this.glyphs[i]!.alpha(on ? 1 : 0.78);
    });
    const i = this.ids.indexOf(RAID_DOCTRINE_AUTO);
    if (i < 0) return;
    const r = this.rects[i]!;
    this.sub?.set(autoSub, r.w - C.glyphX - C.glyphW - 10, 0.8, d === RAID_DOCTRINE_AUTO ? STAGE_COL.amber : STAGE_COL.soft);
  }

  destroy(): void {
    for (const b of this.buttons) b.destroy();
    for (const t of this.names) t.destroy();
    for (const g of this.glyphs) g.destroy();
    this.sub?.destroy();
    this.buttons.length = this.names.length = this.glyphs.length = 0;
  }
}
