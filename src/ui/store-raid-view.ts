// ストアの「殴り込み」のタブ＝母港（v0.13.8）: 左に説明の列（選んだ物の数の前 → 後・働き・強化の段の升）、中に魚雷艇の桟橋（隊 8 つ）、右に 4 つのドック、下に強化の札 5 枚（v0.13.9。前は帯 2 本）と今のドックの改装の道。
// StoreTabView を満たす（シーンは流れだけ）。選びと見せ方は ui/store-raid-panel、説明の中身は ui/store-raid-info、背景は assets/store-port-paint。絵は 1 コマに 1 つずつ描き（assets/store-art-queue）、作り直しの後は同じコマで出る。
import type Phaser from 'phaser';
import { StoreArtQueue } from '../assets/store-art-queue';
import { scrimPiece } from '../assets/store-pier-paint';
import { portPiece } from '../assets/store-port-paint';
import { DEPTH } from '../config/game-config';
import { PORT_BAR, PORT_BARS, PORT_INFO, PORT_LADDER as L, PORT_PATH, portBarRect, portGeo, portLadderRect, portPathRect } from '../config/store-port-config';
import { PORT_COL } from '../config/store-raid-config';
import { STAGE_AMBER, STAGE_BLUE, STAGE_COL, STAGE_H, STAGE_INFO, STAGE_MS } from '../config/store-stage-config';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { isEn } from '../i18n/lang';
import type { StoreDockRow } from './store-dock';
import type { StoreInfo } from './store-info';
import { storeNoteLines } from './store-info-layout';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';
import { raidInfoOf, type RaidLadderCell } from './store-raid-info';
import { raidInfoOfEn } from './store-raid-info-en';
import { StoreRaidPanel, type RaidSelection } from './store-raid-panel';
import { storeHintLines } from './store-scene-parts';
import type { StoreShell } from './store-shell';
import type { StoreHost, StoreTabCard, StoreTabView } from './store-view';

/** 段の升 1 つ（強化を初めて選んだ時に作り、使う分だけ見せる） */
interface Rung {
  readonly box: Phaser.GameObjects.Rectangle;
  readonly level: StoreLabel;
  readonly value: StoreLabel;
}
/** 升の色: [塗り, 塗りの α, 枠, 枠の太さ, 段の字, 値の字] */
const RUNG_LOOK: Readonly<Record<RaidLadderCell['state'], readonly [number, number, number, number, string, string]>> = {
  owned: [PORT_COL.serviceFill, 0.95, STAGE_BLUE, 1.5, '#d6ecff', '#ffffff'],
  next: [PORT_COL.buyFill, 0.95, STAGE_AMBER, 3, STAGE_COL.amber, STAGE_COL.to],
  later: [PORT_COL.darkFill, 0.8, PORT_COL.pipLater, 1.5, PORT_COL.dimText, PORT_COL.lockedText],
};

export class StoreRaidView implements StoreTabView {
  /** 0 番目が魚雷艇の桟橋（隊の札）。強化の札とドックは raid.rows・docks の btn */
  readonly cards: readonly StoreTabCard[];
  /** ヘッドレスの道具が raid.chips.N・raid.rows.N.btn・docks.N.btn を読む */
  readonly raid: StoreRaidPanel;
  private readonly art: StoreArtQueue;
  private readonly back: StorePic[] = [];
  private readonly base: Phaser.GameObjects.Rectangle;
  private readonly barsRight: number;
  private readonly rungs: Rung[] = [];
  private readonly hints: StoreLabel[] = [];
  private readonly colW: number;
  private readonly fade = { v: 0 };

  constructor(
    private readonly host: StoreHost,
    shell: StoreShell,
    private readonly info: StoreInfo,
  ) {
    const { scene, data, width } = host;
    const g = portGeo(width);
    this.colW = g.colW;
    this.art = new StoreArtQueue(scene);
    // 背景と暗がり（配備していないドックの水はこの間＝ui/store-dock）
    const full = (img: Phaser.GameObjects.Image): void => void img.setOrigin(0, 0).setDisplaySize(width, STAGE_H);
    let drawn = false; // 港の絵が（作り直しの後のように）もうある
    this.back.push(new StorePic(scene, this.art, 0, 0, DEPTH.hud - 6).set(portPiece(scene, width), (img) => {
      full(img);
      drawn = true;
      if (this.raid as StoreRaidPanel | undefined) this.unveil();
    }));
    this.back.push(new StorePic(scene, this.art, 0, 0, DEPTH.hud - 4).set(scrimPiece(scene, 'raid', width, g.colW), full));
    this.raid = new StoreRaidPanel(host, shell, this.art, (s) => this.write(s));
    if (!drawn) this.raid.veil(0);
    this.cards = [this.raid.basin.btn as unknown as StoreTabCard]; // 押す枠（道具が rect に pointerdown／up を出す）
    // 強化の札の下の青い線（▲ の艦級の物だと分かるように。水上機母艦の ▲ は主ボタンの下＝そこまで伸ばす）。札と改装の道の間だけを通り、▲ の先に触れる
    const bar = portBarRect(0, width);
    const end = portBarRect(PORT_BARS - 1, width);
    this.barsRight = end.x + end.w;
    this.base = scene.add.rectangle(bar.x, bar.y + PORT_BAR.baseDy, this.barsRight - bar.x, PORT_BAR.base, STAGE_BLUE, 0.75).setOrigin(0, 0).setDepth(DEPTH.hud + 0.5);
    storeNoteLines(storeHintLines(data, 'ally')[0] ?? '', g.colW, PORT_INFO.hintPx).forEach((s, i) => {
      const t = new StoreLabel(scene, g.colX, PORT_INFO.hintY + i * PORT_INFO.hintLh, PORT_INFO.hintPx, STAGE_COL.note);
      t.set(s, g.colW);
      this.hints.push(t);
    });
    info.meta.setName('raid-class-header');
  }

  /** 港の絵が描けた: 番号・影・枠・値段の札も一緒に現れる（黒い地に浮かべない） */
  private unveil(): void {
    const at = this.fade;
    this.host.scene.tweens.add({ targets: at, v: 1, duration: STAGE_MS.fadeIn, onUpdate: () => this.raid.veil(at.v), onComplete: () => this.raid.veil(1) });
  }

  get docks(): readonly StoreDockRow[] {
    return this.raid.docks;
  }
  show(i: number): void {
    this.raid.show(i);
  }
  preview(price: number, k: 0 | 1): void {
    this.raid.preview(price, k);
  }
  /** 作り直しへ渡す（今のドック・見せている艦級・強化の札の並びを 1 つの数に） */
  scroll(): number {
    return this.raid.memo;
  }

  /** 説明の列（選びが替わった時だけ） */
  private write(s: RaidSelection): void {
    const { data, state } = this.host;
    const o = { data, state, ...s };
    const v = isEn() ? raidInfoOfEn(o) : raidInfoOf(o);
    const textY = v.ladder ? L.y + L.h + L.bodyGap : STAGE_INFO.bodyY;
    this.info.show({ meta: v.meta, name: v.name, stats: v.stats, text: v.text, textY, textH: PORT_INFO.bodyBottom - textY, warn: v.warn, where: v.where });
    this.ladder(v.ladder ?? []);
    const r = this.raid.tier < RAID_TIER_IDS.length ? portPathRect(this.raid.tier, this.host.width) : null; // 魚雷艇の強化は改装の道に ▲ が無い＝札の幅だけ（v0.14.0）
    this.base.setSize((r ? Math.max(this.barsRight, r.x + (r.w + PORT_PATH.notchW) / 2) : this.barsRight) - this.base.x, PORT_BAR.base);
  }
  private ladder(cells: readonly RaidLadderCell[]): void {
    const { scene } = this.host;
    const word = (px: number, bold: boolean): StoreLabel => new StoreLabel(scene, 0, 0, px, STAGE_COL.text, { align: 'center', v: 'mid', flat: true, bold });
    while (this.rungs.length < cells.length) this.rungs.push({ box: scene.add.rectangle(0, 0, 10, L.h).setOrigin(0, 0).setDepth(DEPTH.hud), level: word(L.lvPx, false), value: word(L.valuePx, true) });
    this.rungs.forEach((q, j) => {
      const c = cells[j];
      q.box.setVisible(c !== undefined);
      q.level.show(c !== undefined);
      q.value.show(c !== undefined);
      if (!c) return;
      const r = portLadderRect(j, cells.length, this.colW);
      const [fill, a, line, w, lv, val] = RUNG_LOOK[c.state];
      const mid = r.x + r.w / 2;
      q.box.setPosition(r.x, r.y).setSize(r.w, r.h).setFillStyle(fill, a).setStrokeStyle(w, line, 0.95);
      q.level.move(mid, r.y + L.lvDy).set(c.level, Infinity, 0, lv);
      q.value.move(mid, r.y + L.valueDy).set(c.value, r.w - 8, 0, val);
    });
  }

  destroy(): void {
    this.host.scene.tweens.killTweensOf(this.fade);
    this.raid.destroy();
    this.art.destroy();
    for (const x of [...this.back, ...this.hints]) x.destroy();
    for (const q of this.rungs) for (const x of [q.box, q.level, q.value]) x.destroy();
    this.back.length = this.hints.length = this.rungs.length = 0;
    this.base.destroy();
  }
}
