// 殴り込みの重巡の VT 信管の絵（v0.13.9 の追加装備。見た目だけ＝世界は読むだけ・乱数を引かない）: 重巡の両用砲の射程（夜の設定の aaRangeM）の内を飛ぶ敵の水上機の近くで、
// 小さな炸裂の光と煙が続けて開く＝重巡が艇を守って撃っているのが見える（落とした瞬間は今までの空中の爆発と「水上機を撃墜！」）。撃つ決まりは core/raid-ship-aa（ここは同じ条件を読むだけ＝
// 炸裂の数は撃墜の確率ではない）。1 機に同時に RAID_VT_PUFFS_PER_PLANE つまで。絵は火の束（v0.13.16: 小さな火の玉のコマ送り → 黒い煙の玉。高射砲の炸裂）で、同時に飛ぶ機の数ぶんを作る時だけ確保する。
// 時計は世界の秒（倍速では炸裂も速い）。持っている重巡のいない夜・水上機のいない面では作らない（of が null）。
import type Phaser from 'phaser';
import { BLAST_FRAMES, SMOKE_FRAMES } from '../assets/fire-atlas';
import { ensureFxArt } from '../assets/fx-art-queue';
import { BLAST_BODY, BLAST_PX, FIRE_TEX_A, FIRE_TEX_B } from '../config/fire-art-config';
import { DEPTH } from '../config/game-config';
import {
  RAID_VT_ALPHA, RAID_VT_FLASH_M, RAID_VT_FLASH_S, RAID_VT_PUFFS_PER_PLANE, RAID_VT_PUFF_FROM_M, RAID_VT_PUFF_GAP_S, RAID_VT_PUFF_S, RAID_VT_PUFF_TO_M, RAID_VT_SMOKE_TINT, RAID_VT_SPREAD_M,
} from '../config/raid-art-config';
import type { RaidWorld } from '../core/raid-types';
import { SMOKE_PER_M, smokeFrame } from './smoke-field';

/** 半径 1 m → 火の玉の絵の scale・光っている間に進めるコマ（初めの火の所だけ） */
const FLASH_PER_M = 1 / (BLAST_PX * BLAST_BODY);
const FLASH_FROM = 1;
const FLASH_FRAMES = 9;
/** 炸裂の場所の回し方（黄金角。続けて同じ側に開かない） */
const TURN_RAD = 2.39996;

export class RaidVtPuffs {
  private readonly puffs: Phaser.GameObjects.Image[] = [];
  /** 枠ごとの開いた世界の秒（NaN は消えている）・光っている（1）か煙（0）か・枠の次の番号・開いた数 */
  private readonly at: Float64Array;
  private readonly hot: Uint8Array;
  private readonly shown: Int8Array;
  private next = 0;
  private count = 0;
  /** 発進の番号ごとの、次の炸裂の世界の秒 */
  private readonly nextAt: Float64Array;

  private constructor(scene: Phaser.Scene, private readonly w: RaidWorld, sorties: number, airborne: number) {
    ensureFxArt(scene);
    const n = airborne * RAID_VT_PUFFS_PER_PLANE;
    this.at = new Float64Array(n).fill(NaN);
    this.hot = new Uint8Array(n);
    this.shown = new Int8Array(n).fill(-1);
    this.nextAt = new Float64Array(sorties);
    for (let i = 0; i < n; i++) this.puffs.push(scene.add.image(0, 0, FIRE_TEX_A, BLAST_FRAMES[0]![FLASH_FROM]).setDepth(DEPTH.aircraft).setVisible(false));
  }

  static of(scene: Phaser.Scene, w: RaidWorld): RaidVtPuffs | null {
    if (w.air === null) return null;
    for (const a of w.allies) if (w.setup.allyTiers[a.tier]!.fit.aaRangeM > 0) return new RaidVtPuffs(scene, w, w.air.sorties.length, w.air.setup.airborneMax);
    return null;
  }

  /** (x, y) を射程に入れている浮いた重巡がいるか（core/raid-ship-aa と同じ条件） */
  private covered(x: number, y: number): boolean {
    const w = this.w;
    if (w.nowS < w.setup.rules.enemy.openFireS) return false;
    for (let k = 0; k < w.allies.length; k++) {
      const a = w.allies[k]!;
      const r = w.setup.allyTiers[a.tier]!.fit.aaRangeM;
      if (r <= 0 || !a.afloat || a.gone) continue;
      const dx = x - a.state.x;
      const dy = y - a.state.y;
      if (dx * dx + dy * dy <= r * r) return true;
    }
    return false;
  }

  /** 飛んでいる機（発進 sortie）の今の絵の位置（毎フレーム。systems/raid-air-view から）: 間が明けて射程の内なら 1 つ開く */
  plane(sortie: number, x: number, y: number): void {
    const now = this.w.nowS;
    if (now < this.nextAt[sortie]! || !this.covered(x, y)) return;
    this.nextAt[sortie] = now + RAID_VT_PUFF_GAP_S;
    const i = this.next;
    this.next = (i + 1) % this.puffs.length;
    const c = this.count++;
    const ang = c * TURN_RAD;
    const d = RAID_VT_SPREAD_M * (0.55 + 0.45 * Math.sin(c * 1.7) * Math.sin(c * 1.7));
    this.at[i] = now;
    this.hot[i] = 1;
    this.shown[i] = FLASH_FROM;
    this.puffs[i]!.setTexture(FIRE_TEX_A, BLAST_FRAMES[i % BLAST_FRAMES.length]![FLASH_FROM]).setPosition(x + Math.cos(ang) * d, y + Math.sin(ang) * d).setTint(0xffffff).setScale(RAID_VT_FLASH_M * FLASH_PER_M).setRotation(Math.sin(c * 2.3) * 0.5).setAlpha(1).setVisible(true);
  }

  /** 毎フレーム: 光（ごく短い）→ 膨らんで薄れる煙 */
  update(): void {
    const now = this.w.nowS;
    for (let i = 0; i < this.puffs.length; i++) {
      const at = this.at[i]!;
      if (Number.isNaN(at)) continue;
      const a = now - at;
      const g = this.puffs[i]!;
      if (a >= RAID_VT_PUFF_S) {
        this.at[i] = NaN;
        g.setVisible(false);
        continue;
      }
      if (this.hot[i] === 1) {
        if (a < RAID_VT_FLASH_S) {
          const f = FLASH_FROM + Math.min(FLASH_FRAMES - 1, Math.floor((a / RAID_VT_FLASH_S) * FLASH_FRAMES));
          if (f !== this.shown[i]) {
            this.shown[i] = f;
            g.setFrame(BLAST_FRAMES[i % BLAST_FRAMES.length]![f]!, false, false);
          }
          continue;
        }
        this.hot[i] = 0;
        this.shown[i] = -1;
        g.setTexture(FIRE_TEX_B, SMOKE_FRAMES[i % SMOKE_FRAMES.length]![0]).setTint(RAID_VT_SMOKE_TINT);
      }
      const t = a / RAID_VT_PUFF_S;
      const f = smokeFrame(t);
      if (f !== this.shown[i]) {
        this.shown[i] = f;
        g.setFrame(SMOKE_FRAMES[i % SMOKE_FRAMES.length]![f]!, false, false);
      }
      g.setScale((RAID_VT_PUFF_FROM_M + (RAID_VT_PUFF_TO_M - RAID_VT_PUFF_FROM_M) * Math.sqrt(t)) * SMOKE_PER_M).setAlpha(RAID_VT_ALPHA * (1 - t));
    }
  }

  destroy(): void {
    for (const g of this.puffs) g.destroy();
    this.puffs.length = 0;
  }
}
