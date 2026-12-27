// 殴り込みの軽巡の星弾の絵（v0.13.9 の追加装備。core/raid-star-shell の状態を読むだけ＝世界は 1 ビットも変えない・乱数を引かない）。
// 照らされた敵の艦の上に落下傘の光を 1 つ出し、艦に付いて動かす（照らされた艦へ撃つ友軍艦の砲がみな締まる＝どの艦が効いているかを光で見せる）: 青みの白のやわらかい光の溜まり
// （海は systems/sea-light の照らされた海。船体の上には艦の傷みの照り返しの絵を弱く加算で＝艦そのものも明るく見える）と、上から降りてくる芯（ブラックキャットの照明弾と同じ縁の溶ける玉）。1 秒かけてともり、終わり（艦の starUntilS）へ向けて薄れる。
// v0.13.10（ユーザーの実機の言葉 2026-12-25「照明弾の星がストロボ的な白色すぎて少し眩しく感じます。」）: 芯の光芒・速い明滅・開く瞬間の閃きをやめた。
// 敵の星弾とブラックキャットの照明弾は縁のある円（TEXTURE_KEYS.starshell）のまま＝形で見分ける（同じ円では、探照灯の扇と円が重なる深い面でどれが味方の星弾か分からなかった）。
// 水上機母艦の「魚雷艇の誘導」（ブラックキャットが艇の求めで旗艦を照らした）も同じ形の光を金色で旗艦の上に出す: 光っている間（data の distract_s）が、旗艦の見張りが引かれている＝突撃の好機。
// 枠は軽巡 1 隻に 1 つ（1 隻は gap_s に 1 発・光るのは duration_s ≦ gap_s＝重ならない）と誘導に 1 つを作る時だけ確保する。どちらも持っていない夜は作らない（of が null）。音は systems/raid-art の口。
import type Phaser from 'phaser';
import { ensureShipDamageTextures } from '../assets/ship-damage-art';
import { BLEND_ADD } from '../config/fx-art-config';
import { DEPTH } from '../config/game-config';
import {
  RAID_CALL_TINT, RAID_STAR_ALPHA, RAID_STAR_CORE_ALPHA, RAID_STAR_CORE_FLICKER, RAID_STAR_CORE_FLICKER_HZ, RAID_STAR_CORE_M, RAID_STAR_FALL_M, RAID_STAR_GLOW_DEPTH, RAID_STAR_OPEN_S, RAID_STAR_OPEN_SCALE, RAID_STAR_RADIUS_M, RAID_STAR_TINT,
} from '../config/raid-art-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import { SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX } from '../config/ship-damage-art-config';
import { STAR_HULL_SHARE } from '../config/water-art-config';
import { RAID_FLAGSHIP, type RaidWorld } from '../core/raid-types';
import { castPool, dressFlareCore } from './sea-light';

/** 船体に重ねる光は弱く小さく（海の明るさは systems/sea-light の照らされた海が見せる。円盤を塗り重ねない） */
const HULL_GLOW = RAID_STAR_ALPHA * STAR_HULL_SHARE;
const HULL_GLOW_REACH = 0.7;
/** 光の半径 1 m → 照り返しの絵の scale */
const PER_M = 2 / SHIP_GLOW_TEX_PX;

export class RaidStarView {
  private readonly glows: Phaser.GameObjects.Image[] = [];
  private readonly cores: Phaser.GameObjects.Image[] = [];
  /** 味方の艦の番号 → 枠（星弾を持たない艦は -1。誘導の枠は一番後ろ）・枠ごとの照らしている艦（-1 は消えている）・開いてからの見た目の実秒・光の終わりの世界の秒と光る長さ */
  private readonly slotOf: Int8Array;
  private readonly ship: Int16Array;
  private readonly age: Float32Array;
  private readonly until: Float64Array;
  private readonly dur: Float64Array;

  private constructor(scene: Phaser.Scene, private readonly w: RaidWorld, slotOf: Int8Array, stars: number, private readonly call: number) {
    const slots = stars + (call >= 0 ? 1 : 0);
    ensureShipDamageTextures(scene);
    this.slotOf = slotOf;
    this.ship = new Int16Array(slots).fill(-1);
    this.age = new Float32Array(slots);
    this.until = new Float64Array(slots);
    this.dur = new Float64Array(slots).fill(w.setup.rules.allies.fittings.star.durationS);
    if (call >= 0) this.dur[call] = w.setup.blackCat.distractS;
    const add = scene.sys.game.renderer.type === RENDERER_WEBGL;
    for (let k = 0; k < slots; k++) {
      const tint = k === call ? RAID_CALL_TINT : RAID_STAR_TINT;
      const glow = scene.add.image(0, 0, SHIP_GLOW_TEX_KEY).setTint(tint).setDepth(RAID_STAR_GLOW_DEPTH).setScale(RAID_STAR_RADIUS_M * HULL_GLOW_REACH * PER_M).setVisible(false);
      const core = scene.add.image(0, 0, SHIP_GLOW_TEX_KEY).setTint(tint).setDepth(DEPTH.aircraft).setVisible(false);
      if (add) {
        glow.setBlendMode(BLEND_ADD);
        core.setBlendMode(BLEND_ADD);
      }
      castPool(scene, glow, HULL_GLOW, RAID_STAR_RADIUS_M); // 照らされた海（縁の無い溜まり）
      dressFlareCore(scene, core, RAID_STAR_CORE_ALPHA);
      this.glows.push(glow);
      this.cores.push(core);
    }
  }

  /** 星弾を持つ軽巡か、誘導を持つ水上機母艦のいる夜だけ作る（値は夜の設定の starFactor＝1 未満で持っている・flagCallS＝0 より大きければ持っている） */
  static of(scene: Phaser.Scene, w: RaidWorld): RaidStarView | null {
    const slotOf = new Int8Array(w.allies.length).fill(-1);
    let n = 0;
    for (let i = 0; i < w.allies.length; i++) if (w.setup.allyTiers[w.allies[i]!.tier]!.fit.starFactor < 1) slotOf[i] = n++;
    const call = w.cats !== null && w.setup.rules.allies.fittings.flagCallS > 0 ? n : -1;
    return n > 0 || call >= 0 ? new RaidStarView(scene, w, slotOf, n, call) : null;
  }

  /** 軽巡 ally が艦 ship を照らした（systems/raid-fx-bridge から） */
  open(ally: number, ship: number): void {
    const k = this.slotOf[ally] ?? -1;
    if (k >= 0) this.light(k, ship, this.w.ships[ship]!.starUntilS);
  }

  /** ブラックキャットが艇の求めで旗艦を照らした（systems/raid-fx-bridge から） */
  flagCall(): void {
    if (this.call >= 0) this.light(this.call, RAID_FLAGSHIP, this.w.ships[RAID_FLAGSHIP]!.distractUntilS);
  }

  private light(k: number, ship: number, untilS: number): void {
    this.ship[k] = ship;
    this.until[k] = untilS;
    this.age[k] = 0;
    this.place(k, 0);
    this.glows[k]!.setVisible(true);
    this.cores[k]!.setVisible(true);
  }

  /** 枠 k の位置と濃さと芯の大きさ（fell は降りた割合 0 → 1） */
  private place(k: number, fell: number): void {
    const s = this.w.ships[this.ship[k]!]!;
    const t = this.age[k]!;
    const a = Math.min(1, t / RAID_STAR_OPEN_S);
    const f = Math.min(1, 1.3 - fell); // ほかの照明弾と同じ終わりの薄れ
    const size = (1 + (RAID_STAR_OPEN_SCALE - 1) * (1 - a)) * (1 + RAID_STAR_CORE_FLICKER * Math.sin(t * RAID_STAR_CORE_FLICKER_HZ * 2 * Math.PI));
    this.glows[k]!.setPosition(s.state.x, s.state.y).setAlpha(HULL_GLOW * f * a);
    this.cores[k]!.setPosition(s.state.x, s.state.y - RAID_STAR_FALL_M * (1 - fell)).setScale(RAID_STAR_CORE_M * PER_M * size).setAlpha(RAID_STAR_CORE_ALPHA * f * a);
  }

  /** 毎フレーム（艦の絵の後）。点いている枠だけ */
  update(realDt: number): void {
    for (let k = 0; k < this.ship.length; k++) {
      const i = this.ship[k]!;
      if (i < 0) continue;
      const left = this.until[k]! - this.w.nowS;
      if (left <= 0) {
        this.ship[k] = -1;
        this.glows[k]!.setVisible(false);
        this.cores[k]!.setVisible(false);
        continue;
      }
      this.age[k] = this.age[k]! + realDt;
      this.place(k, 1 - Math.min(1, left / this.dur[k]!));
    }
  }

  destroy(): void {
    for (const x of this.glows) x.destroy();
    for (const x of this.cores) x.destroy();
    this.glows.length = 0;
    this.cores.length = 0;
  }
}
