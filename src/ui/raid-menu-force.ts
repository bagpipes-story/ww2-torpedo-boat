// 殴り込みの編成の画面の味方の段（v0.13.11）: 左にドック 4 つ（友軍艦を同じ縮尺で上から。押すたびに出す・残す）・右に魚雷艇の隊（−・隊の札・＋。札を押せばその数に）。
// 出す味方は青く明るく、残す味方は薄く、まだ持っていない所は番号と錠だけ。物は 1 回だけ作り、替わった時だけ見た目を替える（§7）。
import type Phaser from 'phaser';
import type { StoreArtQueue } from '../assets/store-art-queue';
import { dockShipPiece, menuBoatPiece } from '../assets/raid-menu-art';
import { PATH_ART_K, PATH_MARK, markRef } from '../assets/store-path-paint';
import { DEPTH, GAME_WIDTH } from '../config/game-config';
import type { GameData } from '../config/game-data';
import {
  RAID_MENU_BERTH as B, RAID_MENU_DOCK as K, RAID_MENU_FORCE as F, RAID_MENU_MINUS_JA, RAID_MENU_PLUS_JA, RAID_MENU_SKIN_GLASS, RAID_MENU_SKIN_OFF, RAID_MENU_SKIN_ON, RAID_MENU_SHIPS_JA, RAID_MENU_SQUADS_JA, RAID_MENU_STEP_PX,
  raidMenuDockRect, raidMenuSquadRects,
} from '../config/raid-menu-config';
import { DOCK_CLASS_JA, DOCK_EMPTY_JA } from '../config/store-dock-config';
import { STAGE_COL, STAGE_M } from '../config/store-stage-config';
import { RAID_TIER_IDS } from '../core/raid-refit';
import { isEn, pick } from '../i18n/lang';
import { RAID_MENU_EN } from '../i18n/en/raid';
import { MenuButton } from './menu-ui';
import { StoreLabel } from './store-label';
import { StorePic } from './store-pic';

export interface RaidMenuForceSpec {
  readonly squadsMax: number;
  readonly docksMax: number;
  readonly boatsPerSquad: number;
  readonly ownedSquads: number;
  readonly ownedShips: number;
  /** ドックごとの改装の段（core/raid-refit の番号） */
  readonly tiers: readonly number[];
  /** 友軍艦の見出しの尾（持っている補強） */
  readonly upgrades: string;
  /** 魚雷艇の補強の数（見出しの尾。v0.14.0） */
  readonly boatUpgrades: number;
}
interface Dock {
  readonly btn: MenuButton;
  readonly ship: StorePic | null;
  readonly title: StoreLabel;
  readonly num: StoreLabel;
  readonly mark: StorePic;
}
interface Berth {
  readonly btn: MenuButton;
  readonly boats: readonly StorePic[];
  readonly num: StoreLabel;
}

export class RaidMenuForce {
  readonly squadPrev: MenuButton;
  readonly squadNext: MenuButton;
  /** ドックのボタン（第 1 ドックから。道具が押す） */
  readonly dockBtns: MenuButton[] = [];
  readonly berthBtns: MenuButton[] = [];
  private readonly docks: Dock[] = [];
  private readonly berths: Berth[] = [];
  private readonly shipCap: StoreLabel;
  private readonly squadCap: StoreLabel;

  constructor(scene: Phaser.Scene, art: StoreArtQueue, data: GameData, private readonly spec: RaidMenuForceSpec, on: { dock(k: number): void; squads(n: number): void; step(d: 1 | -1): void }) {
    const W = GAME_WIDTH;
    const q = raidMenuSquadRects(W, spec.squadsMax);
    this.shipCap = new StoreLabel(scene, STAGE_M + 2, F.capY, F.capPx, STAGE_COL.soft);
    this.squadCap = new StoreLabel(scene, W - STAGE_M - 2, F.capY, F.capPx, STAGE_COL.soft, { align: 'right' });
    for (let k = 0; k < spec.docksMax; k++) {
      const r = raidMenuDockRect(k, spec.docksMax, W, spec.squadsMax);
      const own = k < spec.ownedShips;
      const t = RAID_TIER_IDS[spec.tiers[k] ?? 0] ?? 'dd';
      const btn = new MenuButton(scene, { ...r, title: '', titlePx: K.titlePx, align: 'center', bare: true, skin: own ? RAID_MENU_SKIN_GLASS : RAID_MENU_SKIN_OFF, name: `dock-${k + 1}` }, () => on.dock(k));
      btn.setEnabled(own);
      const num = new StoreLabel(scene, r.x + K.padX, r.y + 17, K.numPx, own ? STAGE_COL.soft : STAGE_COL.dim, { bold: true, v: 'mid' });
      num.set(String(k + 1));
      const title = new StoreLabel(scene, r.x + r.w / 2, r.y + K.titleDy - 6, K.titlePx, own ? STAGE_COL.text : STAGE_COL.dim, { bold: own, align: 'center', v: 'mid', name: `raid-dock-${k + 1}-class` });
      title.set(own ? pick(DOCK_CLASS_JA[t], RAID_MENU_EN.dockClass[t]) : pick(DOCK_EMPTY_JA, RAID_MENU_EN.dockEmpty), r.w - 2 * K.padX, K.titleMinK);
      const ship = own ? new StorePic(scene, art, r.x + r.w / 2, r.y + K.shipDy, DEPTH.hud + 0.5).set(dockShipPiece(scene, data, t, W), (img) => void img.setScale(1 / PATH_ART_K)) : null;
      const mark = new StorePic(scene, art, own ? r.x + r.w - 15 : r.x + r.w / 2, own ? r.y + 14 : r.y + K.shipDy, DEPTH.hud + 1);
      const id = own ? 'check' : 'lock';
      mark.set(markRef(id), (img) => void img.setDisplaySize(PATH_MARK[id].w * 0.85, PATH_MARK[id].h * 0.85).setTint(own ? 0x8fc8ff : 0x8fa9c2));
      if (!own) mark.alpha(0.5);
      this.docks.push({ btn, ship, title, num, mark });
      this.dockBtns.push(btn);
    }
    const step = (r: typeof q.prev, title: string, d: 1 | -1): MenuButton => new MenuButton(scene, { ...r, title, titlePx: RAID_MENU_STEP_PX, align: 'center', padX: 4, skin: RAID_MENU_SKIN_GLASS }, () => on.step(d));
    this.squadPrev = step(q.prev, RAID_MENU_MINUS_JA, -1);
    const boat = menuBoatPiece(scene, data);
    q.berths.forEach((r, k) => {
      const own = k < spec.ownedSquads;
      const btn = new MenuButton(scene, { ...r, title: '', titlePx: B.numPx, align: 'center', bare: true, skin: own ? RAID_MENU_SKIN_GLASS : RAID_MENU_SKIN_OFF, name: `squad-${k + 1}` }, () => on.squads(k + 1));
      btn.setEnabled(own);
      const boats: StorePic[] = [];
      if (own) {
        for (let b = 0; b < spec.boatsPerSquad; b++) {
          const dx = b === 0 ? 0 : (b % 2 === 1 ? -1 : 1) * B.wingDx * Math.ceil(b / 2);
          boats.push(new StorePic(scene, art, r.x + r.w / 2 + dx, r.y + (b === 0 ? B.leadDy : B.wingDy), DEPTH.hud + 0.5).set(boat, (img) => void img.setScale(1 / PATH_ART_K).setAngle(90)));
        }
      } else {
        const lock = new StorePic(scene, art, r.x + r.w / 2, r.y + 32, DEPTH.hud + 0.5).set(markRef('lock'), (img) => void img.setDisplaySize(PATH_MARK.lock.w * 0.8, PATH_MARK.lock.h * 0.8).setTint(0x8fa9c2));
        lock.alpha(0.42);
        boats.push(lock);
      }
      const num = new StoreLabel(scene, r.x + r.w / 2, r.y + B.numDy, B.numPx, own ? STAGE_COL.text : STAGE_COL.dim, { bold: own, align: 'center', v: 'mid' });
      num.set(String(k + 1));
      this.berths.push({ btn, boats, num });
      this.berthBtns.push(btn);
    });
    this.squadNext = step(q.next, pick(RAID_MENU_PLUS_JA, RAID_MENU_EN.plus), 1);
  }

  /** 出す隊の数 */
  setSquads(n: number): void {
    const s = this.spec;
    this.berths.forEach((b, k) => {
      if (k >= s.ownedSquads) return;
      const on = k < n;
      b.btn.setSkin(on ? RAID_MENU_SKIN_ON : RAID_MENU_SKIN_GLASS);
      for (const p of b.boats) p.alpha(on ? 1 : B.offA);
      b.num.color(on ? STAGE_COL.blue : STAGE_COL.dim);
    });
    this.squadPrev.setEnabled(n > 1);
    this.squadNext.setEnabled(n < s.ownedSquads);
    const q = raidMenuSquadRects(GAME_WIDTH, s.squadsMax);
    this.squadCap.set((isEn() ? RAID_MENU_EN.squads : RAID_MENU_SQUADS_JA)(n, n * s.boatsPerSquad, s.ownedSquads, s.boatUpgrades), q.next.x + q.next.w - q.prev.x);
  }
  /** 出すドック（ビット 0 が第 1 ドック） */
  setDocks(mask: number): void {
    const s = this.spec;
    let n = 0;
    this.docks.forEach((d, k) => {
      if (k >= s.ownedShips) return;
      const on = (mask & (1 << k)) !== 0;
      if (on) n++;
      d.btn.setSkin(on ? RAID_MENU_SKIN_ON : RAID_MENU_SKIN_GLASS);
      d.ship?.alpha(on ? 1 : K.offA);
      d.mark.show(on);
      d.title.color(on ? STAGE_COL.text : STAGE_COL.dim);
    });
    this.shipCap.set((isEn() ? RAID_MENU_EN.ships : RAID_MENU_SHIPS_JA)(n, s.ownedShips, s.upgrades), raidMenuSquadRects(GAME_WIDTH, s.squadsMax).prev.x - F.groupGap - STAGE_M);
  }

  destroy(): void {
    this.squadPrev.destroy();
    this.squadNext.destroy();
    this.shipCap.destroy();
    this.squadCap.destroy();
    for (const d of this.docks) {
      d.btn.destroy();
      d.ship?.destroy();
      d.title.destroy();
      d.num.destroy();
      d.mark.destroy();
    }
    for (const b of this.berths) {
      b.btn.destroy();
      b.num.destroy();
      for (const p of b.boats) p.destroy();
    }
    this.docks.length = this.berths.length = this.dockBtns.length = this.berthBtns.length = 0;
  }
}
