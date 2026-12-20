// ストアの殴り込みのタブの左の列（v0.13.1 IP3-4。ユーザーの要望「軽巡、重巡、戦艦、水上機母艦にも強化要素を各２つ用意してください…殴り込みのストアのUIを凄腕のゲームクリエイターとして改修してください」・
// 「友軍艦をストアで育てていく体験」・ユーザーの決め U-A23「艦級ごと」）: 艦級のタブ 5 つ（駆逐艦・軽巡・重巡・戦艦・水上機母艦。2 行目は持っている段の数 / 段の数・まだの艦級は「未到達」）・
// 見出し（艦の級の名とその艦級がいるドック／開く条件）・強化の 2 行（ui/store-track-row）。タブを押すとその艦級の行（前に選んでいた方の行）を選び、ドックを押すとその艦の艦級を見せる。
// 選ぶのは scenes/store-scene の select のまま（品の順の選べる物 picks に、強化の行とドックの行の代わりの物 trackPick・dockPick を入れる＝select と主ボタンと 2 回押しは今のまま）。
// v0.13.1 IP3-4b（ストアの磨き）: 見ている艦級のタブを青く塗って頁の枠へつなぐ（見出しの艦の絵はやめた）・交換できる強化のある艦級のタブに点・行かドックを選んでいる間は見ている艦級の艦が
// いないドックを薄く（照らし）・選んだドックに次の改装の影・1 回目の押しで次の段の印と影が点滅し財布の下に交換の後の点・交換の後の 1 回だけ 行の光と段の印の跳ね・その艦級のドックの光・
// 配備と改装の艦の入渠と伸び・財布の下の「−N 点」（scene が registry に置いた値段を作る時に読んで消す）。
// v0.13.1 IP4-1（ユーザーの要望「購入済みの艦種を選んだ場合はその艦種にチェンジできるように」）: 選んだドックが持っている艦級のタブは替える先を scene へ渡す（onSwitch・今の艦は null）。
// ドックの絵と照らしは出撃する艦（fit）。替えた後は registry に前の艦の級の字（その長さから縮む・伸びる・「−N 点」なし）。
// IP4-1b（見直し）: 今の艦のタブは替える先の取り消しの時だけ替える側・ほかは前と同じく行を選ぶ。下げていたドックの改装は出ていた艦の長さから伸びる（registry の {値段, 艦の級}）。
// 静的: 物は作る時に 1 回だけ（§7）。艦級を替えるのは押した時だけ（字は違う時だけ setText）。tween は押した時と交換の後に 1 つずつ。update は持たない・DOM は使わない。
import type Phaser from 'phaser';
import { DEPTH } from '../config/game-config';
import { getEnemyRecord, type GameData } from '../config/game-data';
import { raidTierRecordId } from '../config/raid-class-upgrades';
import { getRaidRules } from '../config/raid-data';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { storeGridLeft, storeWalletAnchor } from '../config/store-layout-config';
import {
  STORE_RAID_ACCENT, STORE_RAID_CHIP_FILL_ALPHA, STORE_RAID_CHIP_PAD_X, STORE_RAID_CHIP_PX, STORE_RAID_CHIP_SUB_PX, STORE_RAID_DOT_EDGE, STORE_RAID_DOT_STROKE, STORE_RAID_FLASH_ALPHA, STORE_RAID_FLASH_MS, STORE_RAID_FOCUS_TEXT, STORE_RAID_FX_KEY,
  STORE_RAID_HEADER_DX, STORE_RAID_HEADER_PX, STORE_RAID_HEADER_W, STORE_RAID_HEADER_Y, STORE_RAID_LOCKED_JA, STORE_RAID_PAGE_ALPHA, STORE_RAID_PAGE_STROKE, STORE_RAID_SPENT_DY, STORE_RAID_SPENT_MS, STORE_RAID_SPENT_PX,
  STORE_RAID_SPENT_RISE, storeRaidAfterJa, storeRaidChipRect, storeRaidChipSubJa, storeRaidDotRect, storeRaidHeaderJa, storeRaidPageRect, storeRaidRowRect, storeRaidSpentJa, storeRaidSquadRect,
} from '../config/store-raid-config';
import { HUD_COLOR_STRONG, hudTextStyle } from '../config/ui-config';
import { RAID_TIER_IDS, type RaidTierId } from '../core/raid-refit';
import { raidStoreDefaultTier } from '../core/raid-upgrade-tracks';
import type { StoreState } from '../core/store';
import { STORE_RAID_EN } from '../i18n/en/store-raid';
import { isEn } from '../i18n/lang';
import { MenuButton, fitTextEn } from './menu-ui';
import { DOCK_FOCUS_DIM, DOCK_FOCUS_NONE, DOCK_FOCUS_ON, type StoreDockRow } from './store-dock';
import { storeEntryBuyable, storeRaidFxRead, type StoreEntry } from './store-entries';
import { formatPoints } from './store-texts';
import { storeRaidChipSummary } from './store-track-entries';
import { StoreTrackRow, type StoreTrackView } from './store-track-row';

/** 品の順の選べる物（scenes/store-scene の picks） */
export interface StorePick {
  setSelected(v: boolean): void;
}

/** 改装の前の段（交換の後に前の段の長さから伸びる。駆逐艦は配備＝水路から入る） */
const PREV_TIER: Readonly<Record<RaidTierId, RaidTierId | null>> = { dd: null, cl: 'dd', ca: 'cl', bb: 'ca', av: 'ca' };

export class StoreRaidPanel {
  /** 艦級のタブ（RAID_TIER_IDS の順）と強化の 2 行（ヘッドレスの道具が raid.chips.N・raid.rows.N.btn を押す） */
  readonly chips: MenuButton[] = [];
  readonly rows: StoreTrackRow[] = [];
  private readonly objs: Phaser.GameObjects.GameObject[] = [];
  private readonly fill: Phaser.GameObjects.Rectangle;
  private readonly header: Phaser.GameObjects.Text;
  /** 財布の下の一言（交換の後の「−N 点」と 1 回目の押しの「→ N 点」） */
  private readonly note: Phaser.GameObjects.Text;
  private noteTween: Phaser.Tweens.Tween | null = null;
  /** 今の一言が 1 回目の押しの「→ N 点」か（取り消しで隠すのはこれだけ＝交換の後の「−N 点」は昇って消えるまで出す） */
  private noteAfter = false;
  private readonly noteY: number;
  /** 艦級 k の行 s の札の番号（無ければ −1） */
  private readonly at: number[][];
  /** 札の番号ごとの行の中身（trackPick が入れる） */
  private readonly views: (StoreTrackView | undefined)[] = [];
  /** 艦級ごと: タブの x・見出しの字 */
  private readonly chipX: number[] = [];
  private readonly headers: string[] = [];
  /** ドックの行（番号 − 1）と出撃する艦の級（IP4-1 の fit） */
  private readonly docks: StoreDockRow[] = [];
  private readonly dockShip: (RaidTierId | null)[] = [];
  private readonly defaultTier: number;
  private shown = -1;
  private sel = -1;
  /** 選んでいるドックの番号（0 は無し） */
  private selDock = 0;
  private lastSlot: 0 | 1 = 0;
  /** 交換の後に見せる札の番号（作る時に registry から。無ければ −1）と引いた点 */
  private fxI = -1;
  private fxPrice = 0;
  /** IP4-1: 替えた後の前の艦の級と、替える先（選んだドックが持っている艦級のタブを押した。無ければ null） */
  private fxFrom: RaidTierId | null = null;
  private swap: RaidTierId | null = null;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly data: GameData,
    width: number,
    private readonly entries: readonly StoreEntry[],
    private readonly state: StoreState,
    selected: number,
    private readonly onPick: (i: number) => void,
    private readonly onSwitch: (t: RaidTierId | null) => void = () => undefined,
  ) {
    this.at = RAID_TIER_IDS.map(() => [-1, -1]);
    entries.forEach((e, i) => {
      if (e.track) this.at[RAID_TIER_IDS.indexOf(e.track.tier)]![e.track.slot] = i;
      if (e.dock > 0) this.dockShip[e.dock - 1] = e.fit;
    });
    const sums = storeRaidChipSummary(entries, (e) => storeEntryBuyable(state, e));
    this.defaultTier = RAID_TIER_IDS.indexOf(raidStoreDefaultTier(entries.filter((e) => e.dock > 0)));
    const d = DEPTH.hud + 1;
    const page = storeRaidPageRect(width);
    this.objs.push(scene.add.rectangle(page.x, page.y, page.w, page.h).setOrigin(0, 0).setStrokeStyle(STORE_RAID_PAGE_STROKE, STORE_RAID_ACCENT, STORE_RAID_PAGE_ALPHA).setDepth(DEPTH.hud));
    RAID_TIER_IDS.forEach((t, k) => {
      const { level, levels, open, buy, where } = sums[k]!;
      const r = storeRaidChipRect(k, width);
      const title = isEn() ? STORE_RAID_EN.cls[t] : DOCK_CLASS_JA[t];
      const sub = isEn() ? (open ? STORE_RAID_EN.chipSub(level, levels) : STORE_RAID_EN.locked) : open ? storeRaidChipSubJa(level, levels) : t === 'dd' ? DOCK_EMPTY_JA : STORE_RAID_LOCKED_JA;
      const spec = { ...r, title, titlePx: STORE_RAID_CHIP_PX, sub, subPx: STORE_RAID_CHIP_SUB_PX, align: 'center' as const, padX: STORE_RAID_CHIP_PAD_X, name: `class-${t}` };
      this.chips.push(new MenuButton(scene, spec, () => this.pickTier(k)));
      this.chipX.push(r.x);
      this.headers.push(isEn() ? STORE_RAID_EN.header(t, open, where) : storeRaidHeaderJa(t, open, where));
      // 交換できる強化のある艦級（今の点で・前の段の後で・届いた艦級）の点
      const dot = storeRaidDotRect(k, width);
      if (buy) this.objs.push(scene.add.circle(dot.x + dot.w / 2, dot.y + dot.h / 2, dot.w / 2, STORE_RAID_ACCENT, 1).setStrokeStyle(STORE_RAID_DOT_STROKE, STORE_RAID_DOT_EDGE, 1).setDepth(d).setName(`class-dot-${t}`));
    });
    const c0 = storeRaidChipRect(this.defaultTier, width);
    this.fill = scene.add.rectangle(c0.x, c0.y, c0.w, c0.h, STORE_RAID_ACCENT, STORE_RAID_CHIP_FILL_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud);
    this.header = scene.add.text(storeGridLeft(width) + STORE_RAID_HEADER_DX, STORE_RAID_HEADER_Y, '', hudTextStyle(STORE_RAID_HEADER_PX, HUD_COLOR_STRONG)).setOrigin(0, 0.5).setDepth(d);
    this.header.setName('raid-class-header');
    for (let s = 0; s < 2; s++) this.rows.push(new StoreTrackRow(scene, storeRaidRowRect(s, width), s, () => this.pickRow(s)));
    const wa = storeWalletAnchor(width);
    this.noteY = wa.y + STORE_RAID_SPENT_DY;
    this.note = scene.add.text(wa.x, this.noteY, '', hudTextStyle(STORE_RAID_SPENT_PX, STORE_RAID_FOCUS_TEXT)).setOrigin(1, 0.5).setDepth(d).setVisible(false);
    // 交換の後（scene が registry に置いた値段。IP4-1: 艦を替えた後は前の艦の級の字）: 作り直しの後も同じ札を選ぶ＝selected がいま交換した品
    const fx = storeRaidFxRead(scene.registry.get(STORE_RAID_FX_KEY)); // IP4-1b: ドックの交換は出ていた艦の級も（ui/store-entries の storeRaidFxValue）
    if (fx !== null) {
      scene.registry.remove(STORE_RAID_FX_KEY);
      this.fxI = selected;
      this.fxPrice = fx.price;
      this.fxFrom = fx.from;
      if (!entries[selected]?.track && !(entries[selected]?.dock ?? 0)) this.celebrate(selected, width); // 隊の札（scene の物）は今
    }
  }

  /** 強化の行の札 i の選べる物（行の中身を覚え、選ぶとその艦級を見せて行を選ぶ） */
  trackPick(i: number, e: StoreEntry, state: string, stateColor: string): StorePick {
    const tr = e.track!;
    this.views[i] = { name: e.nameJa, delta: e.subJa, state, stateColor, level: tr.level, levels: tr.levels, open: tr.open };
    return { setSelected: (v: boolean) => this.selectTrack(i, v) };
  }

  /** ドックの行の選べる物（選ぶとその艦の艦級を見せ、次の改装の影を出す。配備していないドックは駆逐艦） */
  dockPick(row: StoreDockRow, e: StoreEntry): StorePick {
    const k = RAID_TIER_IDS.indexOf(e.fit ?? 'dd');
    const n = e.dock;
    const i = this.entries.indexOf(e);
    this.docks[n - 1] = row;
    return {
      setSelected: (v: boolean) => {
        this.ensureView();
        this.swap = null;
        row.setSelected(v);
        row.setGhost(v);
        if (v) this.show(k);
        this.selDock = v ? n : this.selDock === n ? 0 : this.selDock;
        this.applyFocus();
        if (v && i === this.fxI) this.celebrate(i, 0);
      },
    };
  }

  /** 1 回目の押し（price ≥ 0）と取り消し（−1）: 選んだ行の次の段の印・選んだドックの影を点滅させ、財布の下に交換の後の点。k＝1 は重巡のドックの水上機母艦＝影（戦艦）は隠す */
  preview(price: number, k: 0 | 1): void {
    const on = price >= 0;
    // IP3-4c: 取り消しは 2 行とも戻す（選びが同じ艦級のもう一方の行・隊の札・ドックへ移った後は sel が前の行を指さない）
    const slot = on && this.sel >= 0 ? this.entries[this.sel]!.track!.slot : -1;
    for (let s = 0; s < this.rows.length; s++) this.rows[s]!.preview(s === slot);
    const dock = this.selDock > 0 ? this.docks[this.selDock - 1] : undefined;
    dock?.setGhost(this.swap === null && !(on && k === 1), on); // IP4-1: 替える先を選んでいる間は影を隠したまま
    if (!on && !this.noteAfter) return;
    this.stopNote();
    if (!on) return;
    const rest = this.state.points - price;
    this.noteAfter = true;
    this.note.setText(isEn() ? STORE_RAID_EN.after(rest, formatPoints(rest)) : storeRaidAfterJa(formatPoints(rest))).setVisible(true);
  }

  destroy(): void {
    this.stopNote();
    for (const c of this.chips) c.destroy();
    for (const r of this.rows) r.destroy();
    for (const o of this.objs) o.destroy();
    this.fill.destroy();
    this.header.destroy();
    this.note.destroy();
    this.chips.length = 0;
    this.rows.length = 0;
    this.objs.length = 0;
    this.docks.length = 0;
  }

  /** 札 i の行を選ぶ・外す（scene の select が品の順に全部へ呼ぶ） */
  private selectTrack(i: number, v: boolean): void {
    this.ensureView();
    const tr = this.entries[i]!.track!;
    this.swap = null;
    if (v) {
      this.sel = i;
      this.lastSlot = tr.slot;
      this.show(RAID_TIER_IDS.indexOf(tr.tier));
      this.rows[tr.slot]!.setSelected(true);
      this.rows[1 - tr.slot]!.setSelected(false);
      if (i === this.fxI) this.celebrate(i, 0);
    } else if (this.sel === i) {
      this.sel = -1;
      this.rows[tr.slot]!.setSelected(false);
    }
    this.applyFocus();
  }

  /** 艦級のタブ: その艦級の行（前の方）を選ぶ。IP4-1: 選んだドックが持っている艦級ならドックを選んだまま見せ、替える先（今の艦は null＝取り消し）を渡す（影は隠す） */
  private pickTier(k: number): void {
    const t = RAID_TIER_IDS[k]!;
    const e = this.selDock > 0 ? this.entries.find((x) => x.dock === this.selDock) : undefined;
    if (e?.fits.includes(t) && (t !== e.fit || this.swap !== null)) { // IP4-1b: 今の艦のタブは替える先の取り消しだけ・ほかは今までどおり行を選ぶ
      this.swap = t === e.fit ? null : t;
      this.show(k);
      this.applyFocus();
      this.docks[this.selDock - 1]?.setGhost(this.swap === null);
      this.onSwitch(this.swap);
      return;
    }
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

  /**
   * 照らし: 行かドックを選んでいて、見ている艦級の艦がドックにいる時だけ、いないドックを薄く・いるドックの級を青く。
   * IP3-4c: 選んでいるドックは薄くしない（未配備のドックを選ぶと駆逐艦を見せる＝ほかのドックに駆逐艦がいると、選んだ自分が薄くなっていた）
   */
  private applyFocus(): void {
    const t = this.shown >= 0 ? RAID_TIER_IDS[this.shown]! : null;
    const any = (this.sel >= 0 || this.selDock > 0) && this.dockShip.includes(t);
    for (let j = 0; j < this.docks.length; j++) {
      this.docks[j]?.setFocus(!any ? DOCK_FOCUS_NONE : this.dockShip[j] === t ? DOCK_FOCUS_ON : j === this.selDock - 1 ? DOCK_FOCUS_NONE : DOCK_FOCUS_DIM);
    }
  }

  /** 艦級 k を見せる（替わった時だけ）: タブの塗り・見出し・2 行 */
  private show(k: number): void {
    if (k === this.shown) return;
    this.shown = k;
    this.fill.setX(this.chipX[k]!);
    const h = this.headers[k]!;
    if (this.header.text !== h) {
      this.header.setText(h);
      fitTextEn(this.header, STORE_RAID_HEADER_W);
    }
    for (let s = 0; s < this.rows.length; s++) {
      const i = this.at[k]![s]!;
      const v = i >= 0 ? this.views[i] : undefined;
      if (v) this.rows[s]!.set(v);
      this.rows[s]!.setSelected(i >= 0 && i === this.sel);
    }
  }

  /**
   * 交換の後に 1 回（札 i）: 隊の札は光・強化の行は光と段の印の跳ねとその艦級のドックの光・ドックは入渠か伸び。財布の下に「−N 点」。
   * IP3-4c: 隊の札の光は隊の札だけ（未配備のドック＝配備の後なら艦がいるはず＝で光らせない）
   */
  private celebrate(i: number, width: number): void {
    this.fxI = -1;
    const e = this.entries[i]!;
    if (e.track) {
      this.rows[e.track.slot]!.celebrate();
      for (let j = 0; j < this.docks.length; j++) if (this.dockShip[j] === e.track.tier) this.docks[j]?.shine();
    } else if (e.dock > 0) {
      const prev = this.fxFrom ?? (e.ship === null ? undefined : PREV_TIER[e.ship]); // IP4-1: 替えた後・IP4-1b: 下げていたドックの改装も 出ていた艦の長さから
      if (prev !== undefined) this.docks[e.dock - 1]?.arrive(prev === null ? null : getEnemyRecord(this.data, raidTierRecordId(getRaidRules(this.data), prev)).length_m);
      if (this.fxPrice === 0) return; // 替えた＝無料＝「−N 点」なし
    } else {
      const r = storeRaidSquadRect(width);
      const f = this.scene.add.rectangle(r.x, r.y, r.w, r.h, STORE_RAID_ACCENT, STORE_RAID_FLASH_ALPHA).setOrigin(0, 0).setDepth(DEPTH.hud + 0.5);
      this.objs.push(f);
      this.scene.tweens.add({ targets: f, alpha: 0, duration: STORE_RAID_FLASH_MS, ease: 'Quad.easeOut' });
    }
    const p = this.fxPrice;
    this.note.setText(isEn() ? STORE_RAID_EN.spent(p, formatPoints(p)) : storeRaidSpentJa(formatPoints(p))).setVisible(true).setAlpha(1).setY(this.noteY);
    this.noteTween = this.scene.tweens.add({ targets: this.note, y: this.noteY - STORE_RAID_SPENT_RISE, alpha: 0, duration: STORE_RAID_SPENT_MS, ease: 'Quad.easeIn', onComplete: () => this.stopNote() });
  }

  /** 財布の下の一言を止めて隠す */
  private stopNote(): void {
    this.noteTween?.remove();
    this.noteTween = null;
    this.noteAfter = false;
    this.note.setVisible(false).setAlpha(1).setY(this.noteY);
  }
}
