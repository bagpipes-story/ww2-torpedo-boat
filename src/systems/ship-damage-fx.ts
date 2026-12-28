// 艦の傷みの 3 段階（小破・中破・大破）の絵の持ち主（v0.13.1 IP6。ユーザーの要望 2026-12-22「艦の耐久の幅が出てきたため、ダメージのグラフィック表現を現在の一種類から小破、中破、大破の3段階で
// ダメージを表現してください」）。段の規則は core/ship-damage（沈むまでに失った割合: 1/4・1/2・3/4。魚雷は 1 本でも小破から）・値は config/ship-damage-art-config。
//   小破: 甲板の焦げと薄い煙（炎なし）／中破: 炎 1 つと濃い煙・海への弱い照り返し／大破: 船体の 4 か所の大きな炎・炎に照らされた橙から黒の煙・強い照り返し・炎の周りの焼け跡（船体は少し暗くなるだけ＝艦の色と艤装が見える）。大きさは艦の船幅で伸びる。
// 対象は艦（敵の艦の隊・殴り込みの味方の艦・jp_04 の味方の輸送船）。艇の火災は今までどおり systems/fire-fx（艦の炎はここへ移した＝枠 6 つでは艦の多い殴り込みで足りず、味方の艦に出なかった）。
// 段が進むと、もう燃えている炎と照り返しは今の大きさから次の大きさへ伸びる（0 から出し直さない＝大破になる瞬間に火が消えて見えない）。
// v0.13.9（殴り込みの重巡の追加装備「排水ポンプ」は船体を戻す＝大破 → 中破 → 小破へ戻る初めての夜）: 段が戻る時は炎と照り返しを今の大きさから縮めて消す（前は 1 フレームで消えた）。
// 沈み始めたら段はそのまま、船体の絵の薄れ（α）と一緒に炎・照り返し・焼け跡が消え、煙は船体が薄れるまで出て、出ていた煙はそのまま流れて薄れる（沈没の段＝systems/sink-fx に続く）。
// 見えない艦・去った艦は出さず、見えなくなった艦の煙の玉はすぐ消す（systems/ship-smoke-fx。隠れた敵の位置を指さない＝fire-fx の R26 と同じ）。
// 世界は読むだけ（art-rules。船体の絵の色だけ段が変わった時に 1 回替える）・乱数を引かない＝世界は 1 ビットも変わらない。§7: 確保は constructor だけ。
import type Phaser from 'phaser';
import { flameFlicker } from '../assets/fire-shape';
import { ensureShipDamageTextures } from '../assets/ship-damage-art';
import { FLAME_FRAMES } from '../assets/fire-atlas';
import { FIRE_SMOKE_BUSY_STRETCH, FIRE_TEX_A, FLAME_BASE_Y, FLAME_BODY_PX, FLAME_LOOP_S, FLAME_N, LIGHT_FIRE, WIND_DEG } from '../config/fire-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import {
  SHIP_BURN_ALPHA, SHIP_BURN_TEX_H, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_DAMAGE_SPOTS, SHIP_EMBER_INTERVAL_S, SHIP_FLAME_GROW_S, SHIP_FLAME_LEAN, SHIP_FLAME_M, SHIP_FLAME_SPOT_SCALE,
  SHIP_FLAME_STRETCH, SHIP_FLAME_TINT, SHIP_FLAMES, SHIP_GLOW_ALPHA, SHIP_GLOW_BEAMS, SHIP_GLOW_LENGTHS, SHIP_HULL_LIGHT_BEAMS, SHIP_HULL_LIGHT_LENGTH, SHIP_HULL_LIGHT_SHARE, SHIP_HULL_TINT,
  SHIP_COOKOFF_R_M, SHIP_COOKOFF_S, SHIP_SMOKE_INTERVAL_S, SHIP_SMOKE_LIFE_S,
} from '../config/ship-damage-art-config';
import { SHIP_DAMAGE_HEAVY, SHIP_DAMAGE_LIGHT, SHIP_DAMAGE_MEDIUM, SHIP_DAMAGE_NONE, shipDamageSize, shipDamageStage } from '../core/ship-damage';
import type { FireKit } from './fire-kit';
import { emitEmber } from './fx-bus';
import { HullWounds } from './hull-wounds';
import { LIGHT_KIND } from './light-slots';
import { gunnedShip, landingShip, type DamagedShip, type Hull, type ShipDamageWorldView } from './ship-damage-view';
import { SMOKE_OWNER_HIDDEN, SMOKE_OWNER_SHOWN, SMOKE_OWNER_SUNK, ShipSmokeFx } from './ship-smoke-fx';

type Img = Phaser.GameObjects.Image;
const MIN_ALPHA = 0.1;
const SPOTS = SHIP_DAMAGE_SPOTS.length;
/** 風下の向き（炎の伸びと傾き） */
const WIND_RAD = (WIND_DEG * Math.PI) / 180;
const WIND_X = Math.sin(WIND_RAD);
const WIND_Y = -Math.cos(WIND_RAD);

export class ShipDamageFx {
  private readonly burns: Img[] = [];
  private readonly flames: Img[] = [];
  /** 海と船体を照らす火の光の枠の最初の番号（v0.13.16。systems/light-fx から借りる。道具箱が無い時は −1＝光なし） */
  private readonly lightAt: number;
  /** 炎の今のコマ・次の小さな誘爆までの秒（v0.13.16） */
  private readonly flameFrame: Int8Array;
  private readonly cookIn: Float32Array;
  private readonly smoke: ShipSmokeFx;
  private readonly wounds: HullWounds | null;
  /** 艦ごと: 段・見え方（SMOKE_OWNER_*）・照り返しの今の濃さ・煙と火の粉の次までの秒・出した玉の数・大きさの倍・満ちた時の船体の寸法 */
  private readonly stage: Uint8Array;
  private readonly vis: Uint8Array;
  private readonly glowNow: Float32Array;
  private readonly emitIn: Float32Array;
  private readonly emberIn: Float32Array;
  private readonly count: Uint32Array;
  private readonly size: Float32Array;
  private readonly beam: Float32Array;
  private readonly len: Float32Array;
  /** 炎の今の直径 m（艦 × 傷の場所） */
  private readonly flameNow: Float32Array;
  private readonly flick = new Float32Array(2);
  /** 傷の場所（世界の点。spotAt の書き先） */
  private readonly at = new Float64Array(2);
  private t = 0;

  private constructor(scene: Phaser.Scene, private readonly ships: readonly DamagedShip[], private readonly kit: FireKit | null) {
    ensureShipDamageTextures(scene);
    const n = ships.length;
    this.lightAt = kit ? kit.light.borrow(n) : -1;
    this.stage = new Uint8Array(n);
    this.vis = new Uint8Array(n);
    this.glowNow = new Float32Array(n);
    this.flameNow = new Float32Array(n * SPOTS);
    this.flameFrame = new Int8Array(n * SPOTS).fill(-1);
    this.cookIn = new Float32Array(n).fill(SHIP_COOKOFF_S[0]);
    this.emitIn = new Float32Array(n);
    this.emberIn = new Float32Array(n);
    this.count = new Uint32Array(n);
    this.beam = Float32Array.from(ships, (s) => s.sprite.displayWidth);
    this.len = Float32Array.from(ships, (s) => s.sprite.displayHeight);
    this.size = Float32Array.from(this.beam, (b) => shipDamageSize(b));
    for (let i = 0; i < n; i++) {
      this.burns.push(scene.add.image(0, 0, SHIP_BURN_TEX_KEY, 'p0').setFlipX(mirror(i) < 0).setDepth(FX_DEPTH.burn).setVisible(false));
      for (let k = 0; k < SPOTS; k++) {
        const f = scene.add.image(0, 0, FIRE_TEX_A, FLAME_FRAMES[(i + k) % FLAME_FRAMES.length]![0]).setOrigin(0.5, FLAME_BASE_Y).setTint(SHIP_FLAME_TINT).setFlipX((i + k) % 2 === 1);
        this.flames.push(f.setRotation(WIND_RAD + (((i * 3 + k * 5) % 7) - 3) * 0.05).setDepth(FX_DEPTH.flame).setVisible(false));
      }
    }
    this.smoke = new ShipSmokeFx(scene, ships, kit ? kit.view : null);
    this.wounds = kit ? new HullWounds(scene, ships, kit.rng, kit.smoke, kit.light) : null; // 命中した所に残る穴・燃え残り・炎（v0.13.16。爆発と命中が道具箱の wounds から呼ぶ）
    if (kit) kit.wounds = this.wounds;
  }

  /** 艦の隊か味方の輸送船のいる世界だけ作る（無ければ null＝物も絵の鍵も増えない） */
  static of(scene: Phaser.Scene, w: ShipDamageWorldView, kit: FireKit | null = null): ShipDamageFx | null {
    const tg = w.arms ? w.arms.tgun : null;
    const ships: DamagedShip[] = w.destroyers ? w.destroyers.ships.map((s, i) => (tg !== null && tg.index === i ? gunnedShip(s, tg) : s)) : [];
    if (w.landing) ships.push(landingShip(w.landing));
    return ships.length > 0 ? new ShipDamageFx(scene, ships, kit) : null;
  }

  /** 毎フレーム（世界の絵の持ち主から。船体の絵の同期の後） */
  update(realDt: number): void {
    this.t += realDt;
    const n = this.ships.length;
    let alive = 0;
    for (let i = 0; i < n; i++) {
      const s = this.ships[i]!;
      const hull = s.sprite;
      const shown = hull.visible && hull.alpha >= MIN_ALPHA;
      this.vis[i] = shown ? SMOKE_OWNER_SHOWN : s.sinking ? SMOKE_OWNER_SUNK : SMOKE_OWNER_HIDDEN;
      const st = s.out ? this.stage[i]! : shipDamageStage(s.hitsTaken, s.spec.hitsToSink, s.gunShare ?? 0);
      if (st !== this.stage[i]) {
        this.stage[i] = st;
        hull.setTint(SHIP_HULL_TINT[st]!);
      }
      if (shown && st !== SHIP_DAMAGE_NONE) alive += SHIP_SMOKE_LIFE_S[st]! / SHIP_SMOKE_INTERVAL_S[st]!;
    }
    // 見えている玉がプールを超える夜は、出す間隔をみな同じ割合で延ばす（まだ見えている古い玉を使い直さない）
    const stretch = Math.max(1, (alive * 1.05) / this.smoke.pool) * (this.kit?.view.busy ? FIRE_SMOKE_BUSY_STRETCH : 1);
    for (let i = 0; i < n; i++) {
      if (this.stage[i] === SHIP_DAMAGE_NONE || this.vis[i] !== SMOKE_OWNER_SHOWN) this.hide(i);
      else this.updateShip(i, realDt, stretch);
    }
    this.smoke.update(realDt, this.vis);
    this.wounds?.update(realDt);
  }

  /** 見えない艦・傷みのない艦: 何も出さない（炎と照り返しの今の値は段の値にしておく＝見えた時にはもう燃えている） */
  private hide(i: number): void {
    if (this.burns[i]!.visible) this.burns[i]!.setVisible(false);
    this.dark(i);
    this.glowNow[i] = SHIP_GLOW_ALPHA[this.stage[i]!]!;
    for (let k = 0; k < SPOTS; k++) {
      const f = this.flames[i * SPOTS + k]!;
      if (f.visible) f.setVisible(false);
      this.flameNow[i * SPOTS + k] = this.flameTarget(i, k);
    }
    this.emitIn[i] = 0;
  }

  /** 艦 i の傷の場所 k の炎の、今の段の直径 m（燃えない場所は 0） */
  private flameTarget(i: number, k: number): number {
    const st = this.stage[i]!;
    return k < SHIP_FLAMES[st]! ? SHIP_FLAME_M[st]! * this.size[i]! * SHIP_FLAME_SPOT_SCALE[k]! : 0;
  }

  /** 艦 i の傷の場所 k の世界の点を at へ（焼け跡を左右反転した艦は反対の舷） */
  private spotAt(i: number, k: number, hull: Hull): void {
    const along = SHIP_DAMAGE_SPOTS[k]![0] * this.len[i]!;
    const side = SHIP_DAMAGE_SPOTS[k]![1] * this.beam[i]! * mirror(i);
    const sin = Math.sin(hull.rotation);
    const cos = Math.cos(hull.rotation);
    this.at[0] = hull.x + sin * along + cos * side;
    this.at[1] = hull.y - cos * along + sin * side;
  }

  private updateShip(i: number, realDt: number, stretch: number): void {
    const st = this.stage[i]!;
    const hull = this.ships[i]!.sprite;
    const fade = hull.alpha;
    if (this.kit !== null && this.ships[i]!.sinking) return this.sinkOut(i, st, hull, realDt, stretch); // 船体の写しと甲板の火は沈没の段（systems/sink-hull）が出す
    const burn = this.burns[i]!;
    burn.setPosition(hull.x, hull.y).setRotation(hull.rotation).setScale(hull.displayWidth / SHIP_BURN_TEX_W, hull.displayHeight / SHIP_BURN_TEX_H).setAlpha(SHIP_BURN_ALPHA[st]! * fade);
    const frame = st === SHIP_DAMAGE_LIGHT ? 'p0' : st === SHIP_DAMAGE_MEDIUM ? 'p1' : 'p2';
    if (burn.frame.name !== frame) burn.setFrame(frame);
    if (!burn.visible) burn.setVisible(true);
    this.glowNow[i] = grown(this.glowNow[i]!, SHIP_GLOW_ALPHA[st]!, SHIP_GLOW_ALPHA[SHIP_DAMAGE_HEAVY]!, realDt);
    this.updateGlow(i, st, hull, this.glowNow[i]! * fade);
    const lit = SHIP_FLAMES[st]!;
    for (let k = 0; k < SPOTS; k++) {
      const f = this.flames[i * SPOTS + k]!;
      const now = this.flameNow[i * SPOTS + k]!;
      if (k >= lit && now <= 0) {
        if (f.visible) f.setVisible(false);
        continue;
      }
      const ph = i * 2.1 + k * 1.3;
      flameFlicker(this.t, ph, this.flick);
      const fr = Math.floor((this.t / FLAME_LOOP_S + ph) * FLAME_N) % FLAME_N;
      if (fr !== this.flameFrame[i * SPOTS + k]) {
        this.flameFrame[i * SPOTS + k] = fr;
        f.setFrame(FLAME_FRAMES[(i + k) % FLAME_FRAMES.length]![fr]!, false, false);
      }
      const d = grown(now, this.flameTarget(i, k), SHIP_FLAME_M[SHIP_DAMAGE_HEAVY]! * this.size[i]! * SHIP_FLAME_SPOT_SCALE[k]!, realDt);
      this.flameNow[i * SPOTS + k] = d;
      const lean = d * SHIP_FLAME_LEAN;
      const sc = (d / FLAME_BODY_PX) * (0.94 + 0.06 * this.flick[1]!) * fade;
      this.spotAt(i, k, hull);
      if (k === 0 && this.kit !== null) this.kit.light.lampAt(this.lightAt + i, this.at[0]!, this.at[1]!); // 船体を照らす灯は、一番大きい炎の所（自分の上部構造と隣の艦）
      f.setPosition(this.at[0]! + WIND_X * lean, this.at[1]! + WIND_Y * lean).setScale(sc, sc * SHIP_FLAME_STRETCH).setAlpha(0.85 + 0.15 * this.flick[0]!);
      if (!f.visible) f.setVisible(true);
    }
    if (st === SHIP_DAMAGE_HEAVY && this.kit !== null && fade > 0.9) this.cookOff(i, hull, realDt);
    this.emberIn[i] = this.emberIn[i]! - realDt;
    if (lit > 0 && this.emberIn[i]! <= 0) {
      this.emberIn[i] = SHIP_EMBER_INTERVAL_S[st]!;
      this.spotAt(i, this.count[i]! % lit, hull);
      emitEmber(this.at[0]!, this.at[1]!);
    }
    this.puff(i, st, lit, hull, realDt, stretch);
  }

  /** 沈み始めた艦: 焼け跡と炎は隠し（元の船体の絵と一緒に傾くと、沈む写しからずれる）、煙だけ船体が薄れるまで出す */
  private sinkOut(i: number, st: number, hull: Hull, realDt: number, stretch: number): void {
    if (this.burns[i]!.visible) this.burns[i]!.setVisible(false);
    for (let k = i * SPOTS; k < (i + 1) * SPOTS; k++) if (this.flames[k]!.visible) this.flames[k]!.setVisible(false);
    this.dark(i);
    this.puff(i, st, SHIP_FLAMES[st]!, hull, realDt, stretch);
  }

  /** 煙の玉を間隔ごとに 1 つ（燃えている場所を順に。小破は 0 番だけ） */
  private puff(i: number, st: number, lit: number, hull: Hull, realDt: number, stretch: number): void {
    this.emitIn[i] = this.emitIn[i]! - realDt;
    if (this.emitIn[i]! > 0) return;
    this.emitIn[i] = SHIP_SMOKE_INTERVAL_S[st]! * stretch;
    const c = this.count[i]!;
    this.count[i] = c + 1;
    const q = c % 6; // 半分は一番大きい炎から＝太い煙が切れ目なく続く。残りをほかの炎で順に（みな同じ割合だと、小さい艦では煙が離れた玉に見えた）
    this.spotAt(i, lit > 1 && (q & 1) === 1 ? 1 + ((q >> 1) % (lit - 1)) : 0, hull);
    this.smoke.emit(i, st, c, this.at[0]!, this.at[1]!, this.size[i]!, this.beam[i]!);
  }

  /** 大破の艦の甲板で時々起きる小さな誘爆（v0.13.16。火の玉と短い光だけ＝音も知らせも無し） */
  private cookOff(i: number, hull: Hull, realDt: number): void {
    const kit = this.kit!;
    this.cookIn[i] = this.cookIn[i]! - realDt;
    if (this.cookIn[i]! > 0) return;
    this.cookIn[i] = kit.rng.nextRange(SHIP_COOKOFF_S[0], SHIP_COOKOFF_S[1]);
    // 燃えている所と所の間で（炎の上に煙を重ねると炎が濁った）
    const k = Math.floor(kit.rng.next() * SPOTS);
    this.spotAt(i, k, hull);
    const ax = this.at[0]!;
    const ay = this.at[1]!;
    this.spotAt(i, (k + 1) % SPOTS, hull);
    const x = (ax + this.at[0]!) / 2;
    const y = (ay + this.at[1]!) / 2;
    const r = SHIP_COOKOFF_R_M * this.size[i]! * kit.rng.nextRange(0.7, 1.2);
    kit.blast(x, y, r, 0, 0.8);
    kit.light.flash(x, y, r * 6, LIGHT_FIRE, 0.3, 0.7, LIGHT_KIND.pop);
  }

  /** 海への照り返しと船体に掛かる火の光（a は今の濃さ）: 船体に沿った楕円を火の光の持ち主へ渡す（ゆらぎ・上限・昼の弱めはあちらで） */
  private updateGlow(i: number, st: number, hull: Hull, a: number): void {
    if (this.kit === null) return;
    const W = this.beam[i]! * SHIP_GLOW_BEAMS[st]!;
    const L = this.len[i]! * SHIP_GLOW_LENGTHS[st]!;
    if (a <= 0 || W <= 0) {
      this.dark(i);
      return;
    }
    this.kit.light.burn(this.lightAt + i, hull.x + WIND_X * W * 0.08, hull.y + WIND_Y * W * 0.08, L / 2, W / 2, hull.rotation, a, this.beam[i]! * SHIP_HULL_LIGHT_BEAMS, this.len[i]! * SHIP_HULL_LIGHT_LENGTH[st]!, SHIP_HULL_LIGHT_SHARE);
  }

  /** 艦 i の光を消す */
  private dark(i: number): void {
    if (this.kit !== null) this.kit.light.burn(this.lightAt + i, 0, 0, 1, 1, 0, 0, 1, 1, 0);
  }

  destroy(): void {
    for (const list of [this.burns, this.flames]) {
      for (const g of list) g.destroy();
      list.length = 0;
    }
    this.smoke.destroy();
    this.wounds?.destroy();
    if (this.kit) this.kit.wounds = null;
  }
}

/** 今の値を目標へ伸ばす（0 から SHIP_FLAME_GROW_S で伸び切る。超えない）。目標の方が小さければ（段が戻った）、大破の値 full が同じ秒で消える速さで縮める */
function grown(now: number, target: number, full: number, realDt: number): number {
  if (now > target + 1e-4) return Math.max(target, now - (full * realDt) / SHIP_FLAME_GROW_S); // 1e-4: 今の値は 32 ビットで持つ＝丸めの差を縮みと見ない
  const v = now + (target * realDt) / SHIP_FLAME_GROW_S;
  return v > target ? target : v;
}

/** 焼け跡の左右の向き（1 枚の絵を艦ごとに反転して使う＝同じ跡が並んで見えない） */
function mirror(i: number): number {
  return i % 2 === 1 ? -1 : 1;
}
