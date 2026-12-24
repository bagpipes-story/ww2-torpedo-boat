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
import { ADD_DEPTH_STEP, BLEND_ADD, FIRE_SMOKE_DEPTH, FLAME_BODY_SHARE, FLAME_FRAME_S, FLAME_TEX_PX } from '../config/fx-art-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import {
  SHIP_BURN_ALPHA, SHIP_BURN_DEPTH, SHIP_BURN_TEX_H, SHIP_BURN_TEX_KEY, SHIP_BURN_TEX_W, SHIP_DAMAGE_SPOTS, SHIP_EMBER_INTERVAL_S, SHIP_FLAME_GROW_S, SHIP_FLAME_LEAN, SHIP_FLAME_M, SHIP_FLAME_SPOT_SCALE,
  SHIP_FLAME_STRETCH, SHIP_FLAME_TINT, SHIP_FLAMES, SHIP_GLOW_ALPHA, SHIP_GLOW_BEAMS, SHIP_GLOW_DEPTH, SHIP_GLOW_LENGTHS, SHIP_GLOW_SWING, SHIP_GLOW_TEX_KEY, SHIP_GLOW_TEX_PX, SHIP_GLOW_TINT, SHIP_HULL_TINT,
  SHIP_SMOKE_DRIFT_DEG, SHIP_SMOKE_INTERVAL_S, SHIP_SMOKE_LIFE_S,
} from '../config/ship-damage-art-config';
import { SHIP_DAMAGE_HEAVY, SHIP_DAMAGE_LIGHT, SHIP_DAMAGE_MEDIUM, SHIP_DAMAGE_NONE, shipDamageSize, shipDamageStage } from '../core/ship-damage';
import { emitEmber } from './fx-bus';
import { SMOKE_OWNER_HIDDEN, SMOKE_OWNER_SHOWN, SMOKE_OWNER_SUNK, ShipSmokeFx } from './ship-smoke-fx';

type Img = Phaser.GameObjects.Image;
/** 船体の絵（位置・向き・大きさ・見え方を読む。沈む絵の縮みと薄れもここから。書くのは色だけ） */
type Hull = {
  readonly visible: boolean; readonly alpha: number; readonly x: number; readonly y: number; readonly rotation: number; readonly displayWidth: number; readonly displayHeight: number;
  setTint(color: number): unknown;
};

/** 艦 1 隻（任務の entities/destroyer がそのまま満たす。out は沈み始めたか去った・sinking は沈み始めた・gunShare は砲で失った割合＝殴り込みの艦と輸送船だけ） */
export interface DamagedShip {
  readonly sprite: Hull;
  readonly hitsTaken: number;
  readonly out: boolean;
  readonly sinking: boolean;
  readonly spec: { readonly hitsToSink: number };
  readonly gunShare?: number;
}

/** 37mm・40mm で傷んだ輸送船（v0.9.1 IP1・IP2。systems/transport-gunfire の溜まり）・味方の輸送船（jp_04。systems/world-landing） */
interface GunnedTransport { readonly index: number; readonly state: { readonly damage: number }; readonly p: { readonly sinkDamage: number } }
interface LandingTransport { readonly hull: Hull; readonly state: { readonly hits: number; readonly sinking: boolean }; readonly p: { readonly hitsToSink: number } }

/** 世界から読む物（MissionWorld がそのまま満たす） */
export interface ShipDamageWorldView {
  readonly destroyers: { readonly ships: readonly DamagedShip[] } | null;
  readonly arms?: { readonly tgun: GunnedTransport | null } | null;
  readonly landing?: LandingTransport | null;
}

const MIN_ALPHA = 0.1;
const SPOTS = SHIP_DAMAGE_SPOTS.length;
/** 風下の向き（炎の伸びと傾き） */
const WIND_RAD = (SHIP_SMOKE_DRIFT_DEG * Math.PI) / 180;
const WIND_X = Math.sin(WIND_RAD);
const WIND_Y = -Math.cos(WIND_RAD);

export class ShipDamageFx {
  private readonly burns: Img[] = [];
  private readonly glows: Img[] = [];
  private readonly flames: Img[] = [];
  private readonly smoke: ShipSmokeFx;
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

  private constructor(scene: Phaser.Scene, private readonly ships: readonly DamagedShip[]) {
    ensureShipDamageTextures(scene);
    const n = ships.length;
    const add = scene.sys.game.renderer.type === RENDERER_WEBGL;
    this.stage = new Uint8Array(n);
    this.vis = new Uint8Array(n);
    this.glowNow = new Float32Array(n);
    this.flameNow = new Float32Array(n * SPOTS);
    this.emitIn = new Float32Array(n);
    this.emberIn = new Float32Array(n);
    this.count = new Uint32Array(n);
    this.beam = Float32Array.from(ships, (s) => s.sprite.displayWidth);
    this.len = Float32Array.from(ships, (s) => s.sprite.displayHeight);
    this.size = Float32Array.from(this.beam, (b) => shipDamageSize(b));
    for (let i = 0; i < n; i++) {
      const glow = scene.add.image(0, 0, SHIP_GLOW_TEX_KEY).setTint(SHIP_GLOW_TINT).setDepth(SHIP_GLOW_DEPTH).setVisible(false);
      if (add) glow.setBlendMode(BLEND_ADD);
      this.glows.push(glow);
      this.burns.push(scene.add.image(0, 0, SHIP_BURN_TEX_KEY, 'p0').setFlipX(mirror(i) < 0).setDepth(SHIP_BURN_DEPTH).setVisible(false));
      for (let k = 0; k < SPOTS; k++) {
        const f = scene.add.image(0, 0, TEXTURE_KEYS.flame, 'p0').setTint(SHIP_FLAME_TINT).setFlipX((i + k) % 2 === 1).setRotation(WIND_RAD).setDepth(FIRE_SMOKE_DEPTH + ADD_DEPTH_STEP).setVisible(false);
        if (add) f.setBlendMode(BLEND_ADD);
        this.flames.push(f);
      }
    }
    this.smoke = new ShipSmokeFx(scene, n);
  }

  /** 艦の隊か味方の輸送船のいる世界だけ作る（無ければ null＝物も絵の鍵も増えない） */
  static of(scene: Phaser.Scene, w: ShipDamageWorldView): ShipDamageFx | null {
    const tg = w.arms ? w.arms.tgun : null;
    const ships: DamagedShip[] = w.destroyers ? w.destroyers.ships.map((s, i) => (tg !== null && tg.index === i ? gunnedShip(s, tg) : s)) : [];
    if (w.landing) ships.push(landingShip(w.landing));
    return ships.length > 0 ? new ShipDamageFx(scene, ships) : null;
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
    const stretch = Math.max(1, (alive * 1.05) / this.smoke.pool);
    for (let i = 0; i < n; i++) {
      if (this.stage[i] === SHIP_DAMAGE_NONE || this.vis[i] !== SMOKE_OWNER_SHOWN) this.hide(i);
      else this.updateShip(i, realDt, stretch);
    }
    this.smoke.update(realDt, this.vis);
  }

  /** 見えない艦・傷みのない艦: 何も出さない（炎と照り返しの今の値は段の値にしておく＝見えた時にはもう燃えている） */
  private hide(i: number): void {
    if (this.burns[i]!.visible) this.burns[i]!.setVisible(false);
    if (this.glows[i]!.visible) this.glows[i]!.setVisible(false);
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
      const name = Math.floor((this.t + ph) / FLAME_FRAME_S) % 2 === 0 ? 'p0' : 'p1';
      if (f.frame.name !== name) f.setFrame(name);
      const d = grown(now, this.flameTarget(i, k), SHIP_FLAME_M[SHIP_DAMAGE_HEAVY]! * this.size[i]! * SHIP_FLAME_SPOT_SCALE[k]!, realDt);
      this.flameNow[i * SPOTS + k] = d;
      const lean = d * SHIP_FLAME_LEAN;
      const sc = (d / FLAME_BODY_SHARE / FLAME_TEX_PX) * this.flick[1]! * fade;
      this.spotAt(i, k, hull);
      f.setPosition(this.at[0]! + WIND_X * lean, this.at[1]! + WIND_Y * lean).setScale(sc, sc * SHIP_FLAME_STRETCH).setAlpha(this.flick[0]!);
      if (!f.visible) f.setVisible(true);
    }
    this.emberIn[i] = this.emberIn[i]! - realDt;
    if (lit > 0 && this.emberIn[i]! <= 0) {
      this.emberIn[i] = SHIP_EMBER_INTERVAL_S[st]!;
      this.spotAt(i, this.count[i]! % lit, hull);
      emitEmber(this.at[0]!, this.at[1]!);
    }
    this.emitIn[i] = this.emitIn[i]! - realDt;
    if (this.emitIn[i]! > 0) return;
    this.emitIn[i] = SHIP_SMOKE_INTERVAL_S[st]! * stretch;
    const c = this.count[i]!;
    this.count[i] = c + 1;
    this.spotAt(i, lit > 0 ? c % lit : 0, hull); // 煙は燃えている場所を順に（小破は 0 番だけ）
    this.smoke.emit(i, st, c, this.at[0]!, this.at[1]!, this.size[i]!, this.beam[i]!);
  }

  /** 海への照り返し（船体の下。a は今の濃さ。艦ごとに少しずれたちらつき） */
  private updateGlow(i: number, st: number, hull: Hull, a: number): void {
    const glow = this.glows[i]!;
    if (a <= 0) {
      if (glow.visible) glow.setVisible(false);
      return;
    }
    const beat = 1 + SHIP_GLOW_SWING * Math.sin(this.t * 7.3 + i * 1.9) * Math.sin(this.t * 3.1 + i);
    glow.setPosition(hull.x, hull.y).setRotation(hull.rotation).setAlpha(a * beat);
    glow.setScale((this.beam[i]! * SHIP_GLOW_BEAMS[st]!) / SHIP_GLOW_TEX_PX, (this.len[i]! * SHIP_GLOW_LENGTHS[st]!) / SHIP_GLOW_TEX_PX);
    if (!glow.visible) glow.setVisible(true);
  }

  destroy(): void {
    for (const list of [this.burns, this.glows, this.flames]) {
      for (const g of list) g.destroy();
      list.length = 0;
    }
    this.smoke.destroy();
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

/** 砲で撃てる輸送船（魚雷の本数に加えて、37mm・40mm の溜まりの割合も読む） */
function gunnedShip(s: DamagedShip, tg: GunnedTransport): DamagedShip {
  return { sprite: s.sprite, spec: s.spec, get hitsTaken() { return s.hitsTaken; }, get out() { return s.out; }, get sinking() { return s.sinking; }, get gunShare() { return tg.state.damage / tg.p.sinkDamage; } };
}

/** 味方の輸送船（jp_04。絵は entities/ally-ship・状態は core/landing） */
function landingShip(ld: LandingTransport): DamagedShip {
  return { sprite: ld.hull, spec: { hitsToSink: ld.p.hitsToSink }, get hitsTaken() { return ld.state.hits; }, get out() { return ld.state.sinking; }, get sinking() { return ld.state.sinking; } };
}
