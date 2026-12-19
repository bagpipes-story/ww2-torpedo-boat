// ストアの殴り込みのタブの左の列（v0.13.1 IP3-4。ユーザーの要望「軽巡、重巡、戦艦、水上機母艦にも強化要素を各２つ用意してください…殴り込みのストアのUIを凄腕のゲームクリエイターとして改修してください」・
// 「友軍艦をストアで育てていく体験」・ユーザーの決め U-A23「艦級ごと」）: 艦級のタブ 5 つ（駆逐艦・軽巡・重巡・戦艦・水上機母艦。2 行目は持っている段の数 / 段の数・まだの艦級は「未到達」）・
// 見ている艦級の下の線・見出し（艦の絵を同じ縮尺で＝改装で艦が大きくなる・艦の級の名とその艦級がいるドック／開く条件。まだの艦級は絵を暗く）・強化の 2 行（ui/store-track-row）・
// 右の列のドックのうち見ている艦級の艦がいるドックの細い印。タブを押すとその艦級の行（前に選んでいた方の行）を選び、ドックを押すとその艦の艦級を見せる。
// 選ぶのは scenes/store-scene の select のまま（品の順の選べる物 picks に、強化の行とドックの行の代わりの物 trackPick・dockPick を入れる＝select と主ボタンと 2 回押しは今のまま）。
// 静的: 物は作る時に 1 回だけ（§7）。艦級を替えるのは押した時だけ（字は違う時だけ setText・艦の絵はその艦級を初めて見る時に 1 回描く）。update は持たない・DOM は使わない。
import type Phaser from 'phaser';
import { ensureAllyTierTextures } from '../assets/ally-tier-art';
import { allyTierTextureKey, type AllyTierArtId } from '../config/ally-tier-art-config';
import { DEPTH, artImageScale } from '../config/game-config';
import type { GameData } from '../config/game-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { storeDockRect, storeGridLeft } from '../config/store-layout-config';
import {
  STORE_RAID_ACCENT, STORE_RAID_CHIP_PAD_X, STORE_RAID_CHIP_PX, STORE_RAID_CHIP_SUB_PX, STORE_RAID_HEADER_DX, STORE_RAID_HEADER_PX, STORE_RAID_HEADER_W, STORE_RAID_HEADER_Y, STORE_RAID_LINE_H, STORE_RAID_LINE_Y,
  STORE_RAID_LOCKED_ALPHA, STORE_RAID_LOCKED_JA, STORE_RAID_LOCKED_TINT, STORE_RAID_MARK_DX, STORE_RAID_MARK_DY, STORE_RAID_MARK_W, STORE_RAID_SIL_DX, STORE_RAID_SIL_PX_PER_M, storeRaidChipRect, storeRaidChipSubJa,
  storeRaidHeaderJa, storeRaidRowRect,
} from '../config/store-raid-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { raidStoreDefaultTier } from '../core/raid-upgrade-tracks';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { isEn } from '../i18n/lang';
import { MenuButton, fitTextEn } from './menu-ui';
import type { StoreEntry } from './store-entries';
import { StoreTrackRow, type StoreTrackView } from './store-track-row';

/** 品の順の選べる物（scenes/store-scene の picks） */
export interface StorePick {
  setSelected(v: boolean): void;
}

export class StoreRaidPanel {
  /** 艦級のタブ（RAID_TIER_IDS の順）と強化の 2 行（ヘッドレスの道具が raid.chips.N・raid.rows.N.btn を押す） */
  readonly chips: MenuButton[] = [];
  readonly rows: StoreTrackRow[] = [];
  private readonly line: Phaser.GameObjects.Rectangle;
  private readonly sil: Phaser.GameObjects.Image;
  private readonly header: Phaser.GameObjects.Text;
  private readonly marks: Phaser.GameObjects.Rectangle[] = [];
  /** 艦級 k の行 s の札の番号（無ければ −1） */
  private readonly at: number[][];
  /** 札の番号ごとの行の中身（trackPick が入れる） */
  private readonly views: (StoreTrackView | undefined)[] = [];
  /** 艦級ごと: タブの x・見出しの字・届いたか・絵を描く時の段の並び（1 つ） */
  private readonly chipX: number[] = [];
  private readonly headers: string[] = [];
  private readonly opens: boolean[] = [];
  private readonly one: AllyTierArtId[][] = [];
  /** ドックごとの今の艦級（印を出すドック） */
  private readonly dockShip: (AllyTierArtId | null)[] = [];
  private readonly defaultTier: number;
  private readonly spriteScale: number;
  private shown = -1;
  private sel = -1;
  private lastSlot: 0 | 1 = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly data: GameData,
    width: number,
    private readonly entries: readonly StoreEntry[],
    private readonly onPick: (i: number) => void,
  ) {
    this.spriteScale = data.hitRateModel.world.sprite_scale;
    this.at = RAID_TIER_IDS.map(() => [-1, -1]);
    entries.forEach((e, i) => {
      if (e.track) this.at[RAID_TIER_IDS.indexOf(e.track.tier)]![e.track.slot] = i;
      if (e.dock > 0) this.dockShip[e.dock - 1] = e.ship;
    });
    const docks = entries.filter((e) => e.dock > 0);
    this.defaultTier = RAID_TIER_IDS.indexOf(raidStoreDefaultTier(docks));
    RAID_TIER_IDS.forEach((t, k) => {
      let level = 0;
      let levels = 0;
      let open = false;
      let where: readonly number[] = [];
      for (const i of this.at[k]!) {
        const tr = i >= 0 ? entries[i]!.track : null;
        if (!tr) continue;
        level += tr.level;
        levels += tr.levels;
        open = tr.open;
        where = tr.docks;
      }
      const r = storeRaidChipRect(k, width);
      const title = isEn() ? STORE_RAID_EN.cls[t] : DOCK_CLASS_JA[t];
      const sub = isEn() ? (open ? STORE_RAID_EN.chipSub(level, levels) : STORE_RAID_EN.locked) : open ? storeRaidChipSubJa(level, levels) : t === 'dd' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;
      const spec = { ...r, title, titlePx: STORE_RAID_CHIP_PX, sub, subPx: STORE_RAID_CHIP_SUB_PX, align: 'center' as const, padX: STORE_RAID_CHIP_PAD_X, name: `class-${t}` };
      this.chips.push(new MenuButton(scene, spec, () => this.pickTier(k)));
      this.chipX.push(r.x);
      this.headers.push(isEn() ? STORE_RAID_EN.header(t, open, where) : storeRaidHeaderJa(t, open, where));
      this.opens.push(open);
      this.one.push([t]);
    });
    const d = DEPTH.hud + 1;
    this.line = scene.add.rectangle(this.chipX[this.defaultTier]!, STORE_RAID_LINE_Y, storeRaidChipRect(0, width).w, STORE_RAID_LINE_H, STORE_RAID_ACCENT, 1).setOrigin(0, 0).setDepth(d);
    const left = storeGridLeft(width);
    const key0 = this.ensureArt(this.defaultTier);
    this.sil = scene.add.image(left + STORE_RAID_SIL_DX, STORE_RAID_HEADER_Y, key0).setAngle(-90).setDepth(d);
    this.header = scene.add.text(left + STORE_RAID_HEADER_DX, STORE_RAID_HEADER_Y, '', hudTextStyle(STORE_RAID_HEADER_PX, HUD_COLOR_STRONG)).setOrigin(0, 0.5).setDepth(d);
    this.header.setName('raid-class-header');
    for (let s = 0; s < 2; s++) this.rows.push(new StoreTrackRow(scene, storeRaidRowRect(s, width), s, () => this.pickRow(s)));
    for (let k = 0; k < docks.length; k++) {
      const r = storeDockRect(k, width);
      this.marks.push(scene.add.rectangle(r.x + STORE_RAID_MARK_DX, r.y + STORE_RAID_MARK_DY, STORE_RAID_MARK_W, r.h - 2 * STORE_RAID_MARK_DY, STORE_RAID_ACCENT, 1).setOrigin(0, 0).setDepth(d).setVisible(false));
    }
  }

  /** 強化の行の札 i の選べる物（行の中身を覚え、選ぶとその艦級を見せて行を選ぶ） */
  trackPick(i: number, e: StoreEntry, state: string, stateColor: string): StorePick {
    const tr = e.track!;
    this.views[i] = { name: e.nameJa, delta: e.subJa, state, stateColor, level: tr.level, levels: tr.levels, open: tr.open };
    return { setSelected: (v: boolean) => this.selectTrack(i, v) };
  }

  /** ドックの行の選べる物（選ぶとその艦の艦級を見せる。配備していないドックは駆逐艦） */
  dockPick(row: StorePick, e: StoreEntry): StorePick {
    const k = RAID_TIER_IDS.indexOf(e.ship ?? 'dd');
    return {
      setSelected: (v: boolean) => {
        this.ensureView();
        row.setSelected(v);
        if (v) this.show(k);
      },
    };
  }

  destroy(): void {
    for (const c of this.chips) c.destroy();
    for (const r of this.rows) r.destroy();
    for (const m of this.marks) m.destroy();
    this.line.destroy();
    this.sil.destroy();
    this.header.destroy();
    this.chips.length = 0;
    this.rows.length = 0;
    this.marks.length = 0;
  }

  /** 札 i の行を選ぶ・外す（scene の select が品の順に全部へ呼ぶ） */
  private selectTrack(i: number, v: boolean): void {
    this.ensureView();
    const tr = this.entries[i]!.track!;
    if (v) {
      this.sel = i;
      this.lastSlot = tr.slot;
      this.show(RAID_TIER_IDS.indexOf(tr.tier));
      this.rows[tr.slot]!.setSelected(true);
      this.rows[1 - tr.slot]!.setSelected(false);
    } else if (this.sel === i) {
      this.sel = -1;
      this.rows[tr.slot]!.setSelected(false);
    }
  }

  /** 艦級のタブ: その艦級の行（前に選んでいた方）を選ぶ */
  private pickTier(k: number): void {
    const i = this.at[k]![this.lastSlot]! >= 0 ? this.at[k]![this.lastSlot]! : this.at[k]![0]!;
    if (i >= 0) this.onPick(i);
    else this.show(k);
  }

  private pickRow(s: number): void {
    const i = this.shown >= 0 ? this.at[this.shown]![s]! : -1;
    if (i >= 0) this.onPick(i);
  }

  /** 初めて選ぶ時に初めの艦級（配備したドックの一番上の艦級）を見せる */
  private ensureView(): void {
    if (this.shown < 0) this.show(this.defaultTier);
  }

  /** 艦級 k の絵の鍵（初めて見る時に 1 回描く） */
  private ensureArt(k: number): string {
    const key = allyTierTextureKey(RAID_TIER_IDS[k]!);
    if (!this.scene.textures.exists(key)) ensureAllyTierTextures(this.scene, this.data, this.one[k]!);
    return key;
  }

  /** 艦級 k を見せる（替わった時だけ）: 下の線・見出し・艦の絵・2 行・ドックの印 */
  private show(k: number): void {
    if (k === this.shown) return;
    this.shown = k;
    this.line.setX(this.chipX[k]!);
    const h = this.headers[k]!;
    if (this.header.text !== h) {
      this.header.setText(h);
      fitTextEn(this.header, STORE_RAID_HEADER_W);
    }
    const key = this.ensureArt(k);
    this.sil.setTexture(key).setScale((artImageScale(key) * STORE_RAID_SIL_PX_PER_M) / this.spriteScale);
    if (this.opens[k]) this.sil.clearTint().setAlpha(1);
    else this.sil.setTint(STORE_RAID_LOCKED_TINT).setAlpha(STORE_RAID_LOCKED_ALPHA);
    for (let s = 0; s < this.rows.length; s++) {
      const i = this.at[k]![s]!;
      const v = i >= 0 ? this.views[i] : undefined;
      if (v) this.rows[s]!.set(v);
      this.rows[s]!.setSelected(i >= 0 && i === this.sel);
    }
    const t = RAID_TIER_IDS[k]!;
    for (let j = 0; j < this.marks.length; j++) this.marks[j]!.setVisible(this.dockShip[j] === t);
  }
}
