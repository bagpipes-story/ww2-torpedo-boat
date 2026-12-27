// 爆発の組み立て（v0.7.0 S3b から。v0.13.16 で絵を作り直し）: 呼ぶ口（play・secondary・magazineSecondary・setDaylight・update・destroy）は前のまま、中身を火の道具箱（systems/fire-kit）で組む。
// 絵のコマ送りの火の玉を大きさと時刻をずらして重ね、海と船体を照らす光・飛び散る火の筋と鉄片・風に流れて残る黒煙を足す。細い線の輪はやめた（画面の印に見えた。結果は 2 行目の文が言う）。
// - 大きい版（撃破・沈没・主砲の直撃・爆弾の命中）: 火の玉 2〜4 つ・光・破片・黒煙。
// - 魚雷の命中（torpedo）: 水の中の淡い光 → 舷側の短い火の玉 → 大きな水柱（systems/torpedo-column-fx。水の絵の持ち主）・水柱が崩れた後に薄い煙と、船体に残る穴と炎。
// - 機の撃墜（plane）: 小さな火の玉と、火と煙を引いて落ちる跡。
// - 誘爆（size が BLAST_PILLAR_FROM 以上。systems/magazine-fx）: 火の柱が画面の上へ伸び、きのこの形に開いて長く煙る。
// - 小さい版（小さな被弾・座礁）: 火花と小さな煙だけ。魚雷の不発（dud ＋ torpedo）: 当たった舷側に細い水しぶきと小さな泡と跳ねる火花（火の玉も煙も無し＝当たったが爆発しなかったと読める）。
// 世界の作成時に作り（world-art・raid-art）、mission-effects に登録し、破棄で外す（R12）。§7: 確保は constructor だけ。乱数は絵だけ。音の呼び方は前のまま。
import type Phaser from 'phaser';
import { BLAST_BIG_R_M, BLAST_PILLAR_FROM, BLAST_TORP_R_M, LIGHT_BLAST, LIGHT_DEEP, SMOKE_BLAST, SMOKE_GUN, SMOKE_HIT, WIND_MPS } from '../config/fire-art-config';
import { EXPLOSION_DAY_ADD_DIM } from '../config/fx-art-config';
import { SFX_SECONDARY_BLAST } from '../config/sfx-config';
import { WIND_X, WIND_Y, type FireKit } from './fire-kit';
import { hullAt } from './hull-near';
import { LIGHT_KIND } from './light-slots';
import { PLANE_FALL_N, PLANE_FALL_S, PLANE_FALL_STEP_S, planeFallInto } from './plane-fall';
import { sfxAt } from './sfx-bus';
import type { SparkFx } from './spark-fx';
import { TorpedoColumnFx } from './torpedo-column-fx';
import { shipDay } from './ship-lights';

export class ExplosionFx {
  private readonly kit: FireKit;
  /** 魚雷の命中の水柱（IP2） */
  private readonly column: TorpedoColumnFx;
  private readonly at = { x: 0, y: 0 };

  /** 小艇が沈んだ所のガソリンの火（systems/sink-fx が付ける） */
  onCraftLost: ((x: number, y: number) => void) | null = null;

  constructor(private readonly scene: Phaser.Scene, private readonly sparks: SparkFx) {
    this.kit = sparks.kit;
    this.column = new TorpedoColumnFx(scene);
  }

  /** 爆発を置く（mission-effects の playExplosion から。dud は小さい版、torpedo は魚雷の命中＝見た目だけの印。size は大きさの倍） */
  play(x: number, y: number, dud: boolean, torpedo = false, size = 1): void {
    if (dud && torpedo) this.dud(x, y);
    else if (dud) this.small(x, y);
    else if (torpedo) this.torpedo(x, y, size);
    else if (size >= BLAST_PILLAR_FROM) this.pillar(x, y, size);
    else this.big(x, y, size);
    this.sound(x, y, dud, torpedo);
  }

  private sound(x: number, y: number, dud: boolean, torpedo: boolean): void {
    sfxAt(dud ? 'blast_s' : torpedo ? 'torp_hit' : 'blast_l', x, y); // 爆発音（v0.7.1 S2。呼び方は前のまま）
  }

  /** 機の撃墜（v0.13.16）: 小さな火の玉の後、火を引いて落ちていく（道は systems/plane-fall＝落ちる機の絵と同じ）。音は爆発の大きい版のまま */
  plane(x: number, y: number): void {
    const { kit, at } = this;
    const r = kit.rng;
    kit.blast(x, y, 30, 0, 0.85, 0.6);
    for (let k = 1; k <= PLANE_FALL_N; k++) {
      const s = PLANE_FALL_STEP_S * k;
      planeFallInto(at, x, y, s);
      kit.blast(at.x + r.nextRange(-2, 2), at.y, 17 - 1.1 * k, s, 0.75, 0.3);
      kit.smoke.puff(r, SMOKE_BLAST, at.x, at.y, 8 + 0.4 * k, 0.12 + s);
    }
    planeFallInto(at, x, y, PLANE_FALL_S);
    kit.blast(at.x, at.y, 20, PLANE_FALL_S, 0.8, 0.2);
    kit.shock.put(true, at.x, at.y, 62, 44, 0, 1.8, 0.7, 0xc8d8e6, 0.4, PLANE_FALL_S); // 海に落ちた所の泡
    kit.light.flash(x, y, 150, LIGHT_BLAST, 0.55, 0.8, LIGHT_KIND.pop);
    kit.light.flash(at.x, at.y, 120, LIGHT_BLAST, 0.45, 0.6, LIGHT_KIND.pop, undefined, PLANE_FALL_S);
    this.sparks.debris(x, y, 9, 0.7);
    this.sparks.chunks(x, y, 6);
    this.sound(x, y, false, false);
  }

  private small(x: number, y: number): void {
    const { kit } = this;
    this.sparks.debris(x, y, 6, 0.55);
    kit.light.flash(x, y, 46, LIGHT_BLAST, 0.3, 0.22, LIGHT_KIND.pop);
    kit.smoke.puff(kit.rng, SMOKE_GUN, x, y, 9);
  }

  /** 魚雷の不発: 舷側の細い水しぶき・外へ跳ねる火花・弱い光 */
  private dud(x: number, y: number): void {
    this.column.dud(x, y);
    const h = hullAt(this.scene, x, y);
    let ex = x;
    let ey = y;
    let ang = 0;
    if (h) {
      const q = (x - h.x) * -h.fy + (y - h.y) * h.fx; // 右舷へ何 m
      const side = q < 0 ? -1 : 1;
      const out = side * h.beam * 0.47 - q;
      ex -= h.fy * out;
      ey += h.fx * out;
      ang = Math.atan2(-h.fy * side, -h.fx * side); // 舷の外の向き（0＝画面の上・右回り）
    }
    this.sparks.clang(ex, ey, ang, 6);
    this.kit.light.flash(ex, ey, 52, LIGHT_BLAST, 0.34, 0.24, LIGHT_KIND.pop);
  }

  private big(x: number, y: number, size: number): void {
    const { kit } = this;
    const r = kit.rng;
    const R = BLAST_BIG_R_M * Math.pow(size, 0.8);
    kit.blast(x, y, R);
    const a0 = r.nextRange(0, Math.PI * 2);
    const n = size < 0.6 ? 1 : 3; // 小さい爆発は玉を重ねない（花びらに見えた）
    for (let k = 0; k < n; k++) {
      const a = a0 + k * 2.1 + r.nextRange(-0.5, 0.5);
      kit.blast(x + Math.cos(a) * R * 0.72, y + Math.sin(a) * R * 0.6, R * r.nextRange(0.3, 0.52), 0.09 + 0.12 * k);
    }
    kit.light.flash(x, y, 120 + 310 * size, LIGHT_BLAST, 0.72, 0.6 + 0.6 * size);
    this.sparks.debris(x, y, Math.round(4 + 10 * Math.min(1.2, size)), 0.5 + 0.5 * size);
    this.sparks.chunks(x, y, size < 0.6 ? 3 : 7);
    if (size < 0.6) this.pall(x, y, R, 2, 0.4, SMOKE_HIT); // 小艇への命中の煙は、早く引き伸ばされて消える
    else this.pall(x, y, R, 6, 0.4, SMOKE_BLAST);
    if (size < 0.95) kit.wounds?.shell(x, y, 120 + 400 * size); // 主砲と爆弾の直撃の跡（船体の上だけ）
  }

  /** 黒煙（後から湧く。n 個）: 命中の点を丸く覆わず、風下へ帯になって流れる（甲板が見える） */
  private pall(x: number, y: number, R: number, n: number, delayS: number, kind: number): void {
    const { kit } = this;
    const r = kit.rng;
    const k0 = 1 / WIND_MPS;
    for (let k = 0; k < n; k++) {
      const d = R * 1.6 * ((k + r.next()) / n) * k0;
      kit.smoke.puff(r, kind, x + WIND_X * d + r.nextRange(-0.3, 0.3) * R, y + WIND_Y * d + r.nextRange(-0.3, 0.3) * R, R * r.nextRange(0.34, 0.5), delayS + k * 0.14);
    }
  }

  /** 魚雷の命中: 火は水柱のための根元の光。0.35 秒でほとんど消え、水柱が崩れた後に薄い煙が風下へ。舷側の穴と小さな炎が残る（systems/hull-wounds）。船体に当たっていない水中の爆発は、水の中の光と柱だけ */
  private torpedo(x: number, y: number, size: number): void {
    const { kit } = this;
    const r = kit.rng;
    const R = BLAST_TORP_R_M * size;
    const hull = kit.wounds === null || kit.wounds.torpedo(x, y);
    kit.light.flash(x, y - 1, 170 * size, LIGHT_DEEP, 0.5, 0.2, LIGHT_KIND.deep); // 水の中で光る
    if (hull) {
      kit.blast(x, y + R * 0.1, R, 0.03, 0.62);
      for (let k = -1; k <= 1; k += 2) kit.blast(x + k * R * r.nextRange(0.7, 0.95), y + r.nextRange(0, 0.4) * R, R * 0.35, 0.11 + 0.03 * k, 0.75);
      kit.light.flash(x + 1, y, 420 * size, LIGHT_BLAST, 0.78, 1.4, LIGHT_KIND.blast);
      this.sparks.debris(x, y, 14, 1.15);
      this.sparks.chunks(x, y, 9);
      for (let k = 0; k < 3; k++) kit.smoke.puff(r, SMOKE_BLAST, x + WIND_X * 0.5 * k, y + WIND_Y * 0.5 * k, R * r.nextRange(0.34, 0.46), 1.6 + 0.3 * k);
    } else {
      kit.light.flash(x + 1, y, 230 * size, LIGHT_BLAST, 0.34, 0.6);
      this.sparks.chunks(x, y, 2);
    }
    this.column.play(x, y, size);
  }

  /** 誘爆: 火の柱が立って開く（根元の大きな火の玉 → 上へ 7 段を重ねて → 頭が開く → 風下へ傾く長い煙。上ほど風に流される） */
  private pillar(x: number, y: number, size: number): void {
    const { kit } = this;
    const r = kit.rng;
    const R = BLAST_BIG_R_M * Math.min(1.25, size * 0.55);
    this.big(x, y, Math.min(1.35, size * 0.6));
    for (let k = 0; k < 7; k++) kit.blast(x + r.nextRange(-0.35, 0.35) * R, y - R * (0.5 + 0.42 * k), R * (0.6 + 0.055 * k) * r.nextRange(0.88, 1.14), 0.05 + 0.06 * k, 1.75, 0.35 + 0.09 * k);
    for (let k = 0; k < 3; k++) kit.blast(x + (k - 1) * R * 0.8, y - R * (3.15 - 0.25 * Math.abs(k - 1)), R * 0.84, 0.46 + 0.07 * k, 1.7, 1);
    for (let k = 0; k < 4; k++) kit.blast(x + r.nextRange(-1.5, 1.5) * R, y + r.nextRange(-0.4, 0.7) * R, R * r.nextRange(0.4, 0.62), 0.2 + 0.16 * k, 1.1);
    kit.light.flash(x, y - R * 0.6, 390 * size, LIGHT_BLAST, 0.8, 2.6, LIGHT_KIND.blast, undefined, 0.12); // 火が出てから光る
    this.sparks.debris(x, y - R, 22, 1.6);
    this.sparks.chunks(x, y, 14);
    for (let k = 0; k < 11; k++) {
      const h = k / 10;
      const lean = 0.9 * h; // 上の煙ほど先に流されている
      kit.smoke.puff(r, SMOKE_BLAST, x + WIND_X * lean + r.nextRange(-0.4, 0.4) * R * (0.4 + 1.6 * h * h), y - R * 3.3 * h + WIND_Y * lean, R * (0.46 + 0.36 * h * h), 0.8 + 0.05 * k);
    }
  }

  /** 昼の割合（0＝夜・1＝昼。world-art が毎フレーム渡す）: 明るい海に光を足すと白く飛ぶので弱める（U6） */
  setDaylight(f: number): void {
    shipDay.t = Math.min(1, Math.max(0, f));
    this.kit.light.setDim(1 - EXPLOSION_DAY_ADD_DIM * 1.6 * shipDay.t);
  }

  /** 誘爆の 2 次の爆発（v0.8.2 S2b。magazine-fx から） */
  magazineSecondary(x: number, y: number): void {
    this.big(x, y, 0.7);
    this.secondarySound(x, y);
  }

  /** 沈没の段の 2 次の爆発（sink-fx から。火の玉 1〜2・破片・黒煙。scale は艦の大きさの倍）。silent は音なし（大きい艦の間を埋める爆発＝音の数は前のまま） */
  secondary(x: number, y: number, scale = 1, silent = false): void {
    const { kit } = this;
    const r = kit.rng;
    const R = r.nextRange(20, 32) * scale;
    kit.blast(x, y, R);
    kit.blast(x + r.nextRange(-0.7, 0.7) * R, y + r.nextRange(-0.7, 0.4) * R, R * 0.6, 0.12);
    if (scale > 1.5) kit.blast(x + r.nextRange(-1, 1) * R, y - R * 0.8, R * 0.8, 0.2, 1.2); // 大きい艦は火が上へも伸びる
    kit.light.flash(x, y, 170 * (0.4 + 0.6 * scale), LIGHT_BLAST, 0.5, 0.75);
    this.sparks.debris(x, y, 7, 0.7 + 0.2 * scale);
    this.sparks.chunks(x, y, 2);
    this.pall(x, y, R, 2, 0.35, SMOKE_BLAST);
    if (!silent) this.secondarySound(x, y);
  }

  private secondarySound(x: number, y: number): void {
    sfxAt('blast_s', x, y, SFX_SECONDARY_BLAST.gain, 1, SFX_SECONDARY_BLAST.minIntervalS); // 2 次の爆発の音（v0.7.1 S2。小さめ・0.5 秒の内は重ねない＝S5）
  }

  /** 毎フレーム（world-art から。realDt は見た目の時計。火の玉・光・煙は spark-fx が道具箱ごと進める） */
  update(realDt: number): void {
    this.column.update(realDt);
  }

  destroy(): void {
    this.column.destroy();
  }
}
