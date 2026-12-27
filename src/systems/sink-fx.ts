// 沈没の段（v0.7.0 IP1b から。v0.13.16 で作り直し）: fire-fx の沈没の始まり（見えていた発生源の sinking が立ったフレーム）から、船体の絵の写しが海へ呑まれていく（systems/sink-hull。艇・駆逐艦・巡洋艦は端から、
// 戦艦と殴り込みの旗艦は折れて）。甲板の誘爆（explosion-fx の secondary。大きい艦は systems/sink-capital がもっと大きく）・呑まれる線に湧き立つ泡（水の絵＝systems/wreck-foam）・油の膜と、海の上で燃える油の面
// （systems/oil-fire-fx）・風に流れる油煙。海を照らす光は火の光の持ち主（systems/light-fx）の枠を借りる。小艇は速い（ガソリンの火が海に残る。煙は薄く小さく＝隣の艇を隠さない）。
// 音（沈み始め・2 次の爆発）は前と同じ秒に同じ数だけ。§7: 確保は constructor だけ。start・update は書くだけ。乱数は絵だけ（ART_SEED_SINK）。論理の状態は読まない（fire-fx が位置・向き・寸法・船体の絵を渡す）。
import type Phaser from 'phaser';
import { sinkBlastAtInto, sinkBlastTimes } from '../assets/blast-shape';
import { OIL_FRAMES } from '../assets/fire-atlas';
import { ART_SEED_SINK } from '../config/blast-art-config';
import { FIRE_SMOKE_BUSY_STRETCH, FIRE_TEX_B, LIGHT_AIR_SHARE, OIL_PX, SMOKE_OIL, SMOKE_PYRE, SMOKE_PYRE_LIT, WIND_DEG } from '../config/fire-art-config';
import {
  CAPITAL_BEAM_M, CAPITAL_LATE_BLAST, CAPITAL_OIL_FROM_S, PYRE, SINK_BOAT_S, SINK_DECK_FIRES, SINK_FIRE_BOAT, SINK_FIRE_CAPITAL, SINK_FIRE_SHIP, SINK_OIL_ALPHA, SINK_OIL_R, SINK_OIL_TAIL_S,
  SINK_REF_BEAM_M, SINK_SHIP_PER_BEAM_S, SINK_SHIP_S, SINK_SPLIT_S, SINK_WRECK_SLOTS,
} from '../config/sink-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { SFX_SINK_SMALL_RATE } from '../config/sfx-config';
import { SeededRng } from '../core/rng';
import type { ExplosionFx } from './explosion-fx';
import { OilFireFx } from './oil-fire-fx';
import { sfxAt } from './sfx-bus';
import { CapitalSink } from './sink-capital';
import { SinkHullArt } from './sink-hull';
import type { SparkFx } from './spark-fx';
import { WreckFoam } from './wreck-foam';

/** 沈む船体の絵の読む所（Phaser の Image がそのまま満たす。tests の偽物は texture が無い＝写しなし） */
export interface SinkHull {
  readonly visible: boolean;
  readonly rotation: number;
  readonly displayWidth: number;
  readonly displayHeight: number;
  readonly texture?: { readonly key: string };
  readonly tintTopLeft?: number;
}
const N = SINK_WRECK_SLOTS;
const DEG = Math.PI / 180;
/** 枠の種類: 艇・艦・大きい艦（戦艦と旗艦） */
const BOAT = 0;
const SHIP = 1;
const CAPITAL = 2;

export class SinkFx {
  private readonly oil: Phaser.GameObjects.Image[] = [];
  private readonly hull: SinkHullArt;
  private readonly foam: WreckFoam;
  private readonly fires: OilFireFx;
  private readonly capital: CapitalSink;
  private readonly lightAt: number;
  private readonly age = new Float32Array(N).fill(Infinity);
  private readonly dur = new Float32Array(N);
  private readonly fireS = new Float32Array(N);
  private readonly x = new Float32Array(N);
  private readonly y = new Float32Array(N);
  private readonly rot = new Float32Array(N);
  private readonly len = new Float32Array(N);
  private readonly beam = new Float32Array(N);
  private readonly kind = new Uint8Array(N);
  private readonly blastsDone = new Uint8Array(N);
  private readonly smokeIn = new Float32Array(N);
  private readonly smokeN = new Uint16Array(N);
  /** 船体が沈み切った（1） */
  private readonly gone = new Uint8Array(N);
  private readonly silent = new Uint8Array(N);
  private readonly tilt = new Float32Array(N);
  private readonly at = new Float32Array(2);
  private readonly rng = new SeededRng(ART_SEED_SINK);

  constructor(scene: Phaser.Scene, private readonly explosions: ExplosionFx, private readonly sparks: SparkFx) {
    this.foam = new WreckFoam(scene, N * 2);
    this.lightAt = sparks.kit.light.borrow(N);
    for (let i = 0; i < N; i++) this.oil.push(scene.add.image(0, 0, FIRE_TEX_B, OIL_FRAMES[i % OIL_FRAMES.length]!).setDepth(FX_DEPTH.oil).setVisible(false));
    this.hull = new SinkHullArt(scene, N, this.foam);
    this.fires = new OilFireFx(scene, N, this.rng);
    this.capital = new CapitalSink(N, explosions, sparks, this.rng);
    explosions.onCraftLost = (x, y) => this.start(x, y, 0, 49, 12.6, false, null, false, true); // 沈んだ小艇のガソリンの火
  }

  /** 沈没の始まり（fire-fx から）: 位置・艇首の向き（ラジアン・0＝北）・船体の長さと幅 m・艦か・船体の絵（写しを沈める）・殴り込みの旗艦か・音なし（前は沈没の段の無かった小艇＝殴り込みの艇・米PT・大発。音の数は前のまま） */
  start(x: number, y: number, rot: number, lenM: number, beamM: number, ship: boolean, hull: SinkHull | null = null, flagship = false, silent = false): void {
    const s = this.pick(x, y, silent);
    if (s < 0) return;
    const r = this.rng;
    const kind = !ship ? BOAT : flagship || beamM >= CAPITAL_BEAM_M ? CAPITAL : SHIP;
    this.age[s] = 0;
    this.dur[s] = ship ? SINK_SHIP_S + SINK_SHIP_PER_BEAM_S * beamM : SINK_BOAT_S;
    this.x[s] = x;
    this.y[s] = y;
    this.rot[s] = rot;
    this.len[s] = lenM;
    this.beam[s] = beamM;
    this.kind[s] = kind;
    this.blastsDone[s] = 0;
    this.smokeIn[s] = kind === CAPITAL ? PYRE.fromS : 0.5;
    this.smokeN[s] = 0;
    this.gone[s] = 0;
    this.tilt[s] = (r.next() - 0.5) * 30;
    this.silent[s] = silent ? 1 : 0;
    this.hull.start(s, x, y, rot, lenM, beamM, kind === CAPITAL, hull, r, kind === CAPITAL ? SINK_DECK_FIRES : ship ? 3 : 1);
    this.capital.start(s);
    const F = kind === CAPITAL ? SINK_FIRE_CAPITAL : kind === SHIP ? SINK_FIRE_SHIP : SINK_FIRE_BOAT;
    this.fireS[s] = F.lastS;
    this.fires.light(s, ship ? lenM * F.spread : beamM, rot, F.lengthM + F.beams * beamM, F.lastS, F.patches, kind === CAPITAL ? CAPITAL_OIL_FROM_S : undefined);
    if (!silent) sfxAt('sink', x, y, 1, ship ? 1 : SFX_SINK_SMALL_RATE); // 沈み始めの音（v0.7.1 S2。泡ときしみ。小艇は高く短く）
  }

  /** 使う枠: 同じ所で今沈み始めた小艇があれば、それ（音なしの頼みは −1＝もうある）。無ければ空き、尽きれば一番終わりに近い枠 */
  private pick(x: number, y: number, silent: boolean): number {
    let best = 0;
    let most = -1;
    for (let i = 0; i < N; i++) {
      if (this.age[i]! < 0.5 && Math.abs(this.x[i]! - x) < 30 && Math.abs(this.y[i]! - y) < 30) return silent ? -1 : i;
      const u = this.age[i] === Infinity ? 9 : this.age[i]! / this.fireS[i]!;
      if (u > most) {
        most = u;
        best = i;
      }
    }
    return best;
  }

  /** 毎フレーム（fire-fx の update の後に world-art から） */
  update(realDt: number): void {
    this.foam.update(realDt);
    this.fires.update(realDt);
    this.hull.tick(realDt);
    for (let s = 0; s < N; s++) {
      if (this.age[s] === Infinity) continue;
      const a = this.age[s]! + realDt;
      this.age[s] = a;
      this.updateWreck(s, a);
      this.updateSea(s, a, realDt);
      const ship = this.kind[s] !== BOAT;
      const times = sinkBlastTimes(ship);
      while (this.blastsDone[s]! < times.length && a >= times[this.blastsDone[s]!]!) {
        this.blastsDone[s] = this.blastsDone[s]! + 1;
        sinkBlastAtInto(this.at, this.x[s]!, this.y[s]!, this.rot[s]!, this.len[s]!, this.beam[s]!, this.rng.nextRange(-0.5, 0.5), this.rng.nextRange(-0.5, 0.5));
        this.explosions.secondary(this.at[0]!, this.at[1]!, ship ? Math.pow(this.beam[s]! / SINK_REF_BEAM_M, 0.8) * (this.kind[s] === CAPITAL && a > SINK_SPLIT_S ? CAPITAL_LATE_BLAST : 1) : 0.6, this.silent[s] === 1);
      }
      if (a >= this.fireS[s]! + SINK_OIL_TAIL_S) this.close(s);
    }
  }

  private updateWreck(s: number, a: number): void {
    const x = this.x[s]!;
    const y = this.y[s]!;
    const B = this.beam[s]!;
    if (this.kind[s] === CAPITAL) this.capital.update(s, a, x, y, this.rot[s]!, this.len[s]!, B, this.hull.endOf(s));
    if (a < this.dur[s]!) {
      this.hull.update(s, a, this.dur[s]!);
      return;
    }
    if (this.gone[s] !== 0) return;
    this.gone[s] = 1;
    this.hull.clear(s);
    if (this.kind[s] === BOAT) this.sparks.kit.shock.put(true, x, y, B * 4, B * 3, this.rot[s]!, 2.2, 0.5, 0xc8d8e6, 0.5);
    else this.capital.boil(x, y, this.rot[s]!, B); // 沈み切った所に湧く泡
  }

  /** 海に残る物: 油の膜・燃える油と光・油煙 */
  private updateSea(s: number, a: number, dt: number): void {
    const kind = this.kind[s]!;
    const ship = kind !== BOAT;
    const oil = this.oil[s]!;
    const last = this.fireS[s]!;
    const grow = 1 - Math.exp(-a / 5);
    const R = (ship ? this.len[s]! * SINK_OIL_R : this.beam[s]! * 3.2) * (0.35 + 0.65 * grow);
    oil.setPosition(this.x[s]!, this.y[s]!).setRotation((WIND_DEG - 90 + this.tilt[s]!) * DEG).setScale((2.7 * R) / OIL_PX, (1.35 * R) / OIL_PX).setAlpha(Math.min(1, a / 1.6) * Math.min(1, (last + SINK_OIL_TAIL_S - a) / 11) * SINK_OIL_ALPHA); // 風下へ長い膜
    if (!oil.visible) oil.setVisible(true);
    const heat = this.fires.burn(s, this.x[s]!, this.y[s]!, a);
    const w = kind === CAPITAL ? this.len[s]! * PYRE.reach : (ship ? this.len[s]! * 1.15 : 90) / 2;
    this.fires.seatInto(this.at, s, this.x[s]!, this.y[s]!, a, 0); // 光は一番大きい火の所（風下へ流れる火と一緒に動く）
    this.sparks.kit.light.burn(this.lightAt + s, this.at[0]!, this.at[1]!, w, w * 0.8, Math.PI / 2, (kind === CAPITAL ? PYRE.light : 0.6) * heat, w, w * 0.8, LIGHT_AIR_SHARE);
    if (a > last * 0.86 || (heat <= 0.04 && kind !== CAPITAL)) return; // 火が細れば煙も止む
    this.smokeIn[s] = this.smokeIn[s]! - dt;
    if (this.smokeIn[s]! > 0) return;
    this.smokeIn[s] = (kind === CAPITAL ? PYRE.everyS : ship ? 0.45 : 0.7) * (this.sparks.kit.view.busy ? FIRE_SMOKE_BUSY_STRETCH : 1);
    const k = this.smokeN[s]!;
    this.smokeN[s] = k + 1;
    this.fires.seatInto(this.at, s, this.x[s]!, this.y[s]!, a, kind === CAPITAL ? 0 : k % 4 === 3 ? 1 : k % 4 === 1 ? 2 : 0);
    if (kind === CAPITAL) {
      // 太い煙の柱: 根元は火に照らされて赤く、上は黒く、風に傾いて立つ
      this.sparks.kit.smoke.puff(this.rng, k % 3 === 0 ? SMOKE_PYRE_LIT : SMOKE_PYRE, this.at[0]! + this.rng.nextRange(-0.45, 0.45) * this.beam[s]!, this.at[1]! + this.rng.nextRange(-0.1, 0.2) * this.beam[s]!, this.beam[s]! * PYRE.beams * (0.75 + 0.25 * heat) * this.rng.nextRange(0.8, 1.2));
      return;
    }
    this.sparks.kit.smoke.puff(this.rng, SMOKE_OIL, this.at[0]!, this.at[1]!, (ship ? 12 + this.beam[s]! * 0.42 : 8) * (0.4 + 0.6 * heat) * this.rng.nextRange(0.8, 1.2));
  }

  private close(s: number): void {
    this.age[s] = Infinity;
    this.hull.clear(s);
    this.fires.clear(s);
    this.oil[s]!.setVisible(false);
    this.sparks.kit.light.burn(this.lightAt + s, 0, 0, 1, 1, 0, 0, 1, 1, 0);
  }

  destroy(): void {
    this.foam.destroy();
    this.hull.destroy();
    this.fires.destroy();
    for (const g of this.oil) g.destroy();
    this.oil.length = 0;
  }
}
