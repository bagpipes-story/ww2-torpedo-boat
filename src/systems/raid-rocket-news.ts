// 殴り込みの魚雷艇のロケット弾の知らせ（v0.14.0。上の 1 行＝core/raid-events → ui/raid-desk）: 行は 1 本しか無いので、乗っている隊の事だけを言う。
// 「ロケット弾 発射」は乗っている隊の夜の最初の斉射で 1 回・「護衛の駆逐艦の灯と砲が沈黙」は乗っている隊の分を RAID_HUSH_EVENT_GAP_S に 1 回（1 回の斉射で 2〜3 隻が黙る）。ほかの隊の分は夜で初めての 1 回だけ。
// systems/raid-fx-bridge が呼ぶ。Phaser 非依存・確保は作る時だけ。
import { RAID_HUSH_EVENT_GAP_S } from '../config/raid-hud-config';
import { RAID_EV_HUSHED, RAID_EV_ROCKET, pushRaidEvent, type RaidEventLog } from '../core/raid-events';
import type { RaidWorld } from '../core/raid-types';

export class RaidRocketNews {
  private fired = false;
  private told = false;
  private lastHushS = -Infinity;

  constructor(private readonly events: RaidEventLog) {}

  /** 隊 squad が斉射を始めた（mine＝乗っている隊） */
  salvo(w: RaidWorld, squad: number, mine: boolean): void {
    if (!mine || this.fired) return;
    this.fired = true;
    pushRaidEvent(this.events, RAID_EV_ROCKET, squad, 0, w.nowS);
  }

  /** 艦 ship の灯と砲が止まった */
  hushed(w: RaidWorld, ship: number, mine: boolean): void {
    if (mine ? w.nowS - this.lastHushS < RAID_HUSH_EVENT_GAP_S : this.told) return;
    this.told = true;
    if (mine) this.lastHushS = w.nowS;
    pushRaidEvent(this.events, RAID_EV_HUSHED, ship, w.ships[ship]!.kit.classCode, w.nowS);
  }
}
