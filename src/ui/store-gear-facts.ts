// ストアの「艇の装備」の説明の列の「効く任務」と「積める艇」（v0.13.7）: 米の艇に乗る任務の小さい絵を並べ、効く任務だけを灯す（任務の選択画面の札と同じ絵を使い回す）。艇は印と青い板。
// 前の文「効く任務: us_01・us_02」の代わり（同じ中身＝ui/store-gains の storeWorkCells・storeFitCells が data から）。番号は任務の選択画面と同じ 1〜7。描き直すのは品を選んだ時だけ。
import type Phaser from 'phaser';
import { cardTextureKey, ensureCardTexture } from '../assets/poster-art';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { DEPTH } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { STORE_BOAT_IDS, STORE_BOAT_NAME, STORE_FITS_JA, STORE_STANDING_GUNS, STORE_WORKS_JA, storeShownBoatJa, storeStandingJa, type StoreBoatId } from '../config/store-gear-config';
import { GEAR_CAPTION as CAP, GEAR_FITS as F, GEAR_WORKS as M, STAGE_BLUE, STAGE_COL, STAGE_INFO, STAGE_M, STAGE_MS, STORE_ART_NAME, gearWorksW, type GearGeo } from '../config/store-stage-config';
import type { StoreItem } from '../core/store';
import { STORE_STAGE_EN } from '../i18n/en/store-stage';
import { isEn, pick } from '../i18n/lang';
import { captionRoom, cellCrop } from './store-gear-layout';
import { drawCheck } from './store-gear-card';
import { storeFitCells, storeWorkCells } from './store-gains';
import { storeNoteLines } from './store-info-layout';
import { StoreLabel } from './store-label';
import { titleLayout } from './title-layout';

const OFF_TEXT = '#66788a';
const OFF_LINE = 0x51606f;

export class StoreGearFacts {
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly labels: StoreLabel[] = [];
  private readonly ids: { id: string; x: number; label: StoreLabel; art: Phaser.GameObjects.Image | null; on: boolean }[] = [];
  private readonly boats: StoreLabel[] = [];
  private readonly shown: StoreLabel[] = [];
  private readonly hints: StoreLabel[] = [];
  private readonly cellW: number;
  private readonly x0: number;

  constructor(private readonly scene: Phaser.Scene, private readonly data: GameData, private readonly geo: GearGeo, private readonly width: number, item: StoreItem, private readonly hint: string) {
    const x = STAGE_INFO.x;
    const z = DEPTH.hud;
    this.g = scene.add.graphics().setDepth(z + 0.4);
    const word = (s: string, y: number): number => this.label(x, y, M.labelPx, STAGE_COL.soft, { v: 'mid' }).set(s);
    const lw = Math.max(word(pick(STORE_WORKS_JA, STORE_STAGE_EN.works), M.y + M.h / 2), word(pick(STORE_FITS_JA, STORE_STAGE_EN.fits), F.y + F.h / 2)) + M.labelGap;
    this.x0 = x + lw;
    const cells = storeWorkCells(data, item);
    this.cellW = gearWorksW(geo.colW, lw, cells.length);
    cells.forEach((c, i) => {
      const cx = this.x0 + i * (this.cellW + M.gap);
      const label = this.label(cx + 1 + M.noW / 2, M.y + 1 + M.noH / 2, M.noPx, c.works ? STAGE_COL.text : OFF_TEXT, { align: 'center', v: 'mid', bold: true, flat: true });
      label.set(String(c.no));
      this.ids.push({ id: c.id, x: cx, label, art: null, on: false });
    });
    for (const id of STORE_BOAT_IDS) {
      const t = this.label(0, F.y + F.h / 2, F.px, STAGE_COL.text, { v: 'mid' });
      t.set(STORE_BOAT_NAME[id], Infinity, 0, item.boats.includes(id) ? STAGE_COL.text : OFF_TEXT);
      this.boats.push(t);
    }
    // 図の艇の名と、立っている重い砲の一言（売っている砲と同じ絵なので）
    for (const i of [0, 1]) this.shown.push(this.label(geo.boatX + 2, CAP.y + i * CAP.lineH, CAP.px, STAGE_COL.soft));
  }

  /** 任務の小さい絵を頼む（任務の選択画面が描いた物があればすぐ。無ければ 1 コマに 1 枚） */
  request(queue: StoreArtQueue): void {
    const r = titleLayout(this.width, this.ids.length).cards[0]!;
    for (const c of this.ids) {
      const key = cardTextureKey(c.id, r.w);
      queue.want({ key, jobs: this.scene.textures.exists(key) ? [] : [() => void ensureCardTexture(this.scene, c.id, r.w, r.h)] }, (fresh) => {
        const q = this.scene.textures.getFrame(key);
        const at = cellCrop(q.width, q.height, this.cellW, M.h);
        c.art = this.scene.add.image(c.x + at.x, M.y + at.y, key).setOrigin(0, 0).setScale(at.k).setCrop(at.cx, at.cy, at.cw, at.ch).setDepth(DEPTH.hud + 0.3).setName(STORE_ART_NAME);
        const a = c.on ? 1 : M.offA;
        c.art.setAlpha(fresh ? 0 : a);
        if (fresh) this.scene.tweens.add({ targets: c.art, alpha: a, duration: STAGE_MS.thumbIn });
      });
    }
  }

  /** 選んだ品に替える（on は装着中＝Briefing の一言を明るく） */
  show(item: StoreItem, boat: StoreBoatId, on: boolean): void {
    const g = this.g.clear();
    storeWorkCells(this.data, item).forEach((c, i) => {
      const q = this.ids[i];
      if (!q) return;
      q.on = c.works;
      if (q.art) {
        this.scene.tweens.killTweensOf(q.art);
        q.art.setAlpha(c.works ? 1 : M.offA);
      }
      q.label.color(c.works ? STAGE_COL.text : OFF_TEXT);
      g.fillStyle(0x050b15, c.works ? 0.86 : 0.6).fillRect(q.x + 1, M.y + 1, M.noW, M.noH);
      g.lineStyle(c.works ? 2 : 1, c.works ? STAGE_BLUE : OFF_LINE, c.works ? 0.9 : 0.5).strokeRect(q.x, M.y, this.cellW, M.h);
    });
    let x = this.x0;
    storeFitCells(item).forEach((c, i) => {
      const t = this.boats[i]!;
      const w = t.width + (c.fits ? F.padOn : F.padOff);
      g.fillStyle(c.fits ? 0x143c60 : 0x080f19, c.fits ? 0.75 : 0.6).fillRect(x, F.y, w, F.h).lineStyle(1.5, c.fits ? STAGE_BLUE : OFF_LINE, c.fits ? 0.75 : 0.5).strokeRect(x, F.y, w, F.h);
      if (c.fits) drawCheck(g, x + 15, F.y + 13, 5, 2.6);
      t.move(x + (c.fits ? 28 : 10)).color(c.fits ? STAGE_COL.text : OFF_TEXT);
      x += w + F.gap;
    });
    const guns = STORE_STANDING_GUNS[boat];
    const name = STORE_BOAT_NAME[boat];
    const own = [isEn() ? STORE_STAGE_EN.shown(name) : storeShownBoatJa(name), isEn() ? STORE_STAGE_EN.standing(guns) : storeStandingJa(guns)];
    const room = this.shown.map((t, i) => captionRoom(this.geo, this.width, t.set(own[i]!)));
    storeNoteLines(this.hint, [room[0]!, room[1]!], CAP.px).forEach((s, i) => {
      const t = (this.hints[i] ??= this.label(this.width - STAGE_M, CAP.y + i * CAP.lineH, CAP.px, STAGE_COL.soft, { align: 'right' }));
      t.set(s, Infinity, 0, on ? STAGE_COL.hintOn : STAGE_COL.soft);
    });
  }

  /** 艇の下の一言（保存できなかった一言が出ている間は隠す） */
  captions(v: boolean): void {
    for (const t of [...this.shown, ...this.hints]) t.show(v);
  }

  destroy(): void {
    for (const t of this.labels) t.destroy();
    for (const c of this.ids) {
      if (c.art) this.scene.tweens.killTweensOf(c.art);
      c.art?.destroy();
    }
    this.g.destroy();
    this.labels.length = this.ids.length = this.boats.length = this.shown.length = this.hints.length = 0;
  }

  private label(x: number, y: number, px: number, color: string, o: ConstructorParameters<typeof StoreLabel>[5] = {}): StoreLabel {
    const t = new StoreLabel(this.scene, x, y, px, color, o);
    this.labels.push(t);
    return t;
  }
}
