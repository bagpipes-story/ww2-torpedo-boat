// v0.7.0 IP1b（U3「もっと派手な演出、数でも大丈夫」）: 火花のプール。爆発の破片（橙の火の筋が弧を描いて飛ぶ）・砲口の火花（大砲と機銃）・船体で跳ね返る火花・火災の火の粉・飛び散る鉄片（v0.13.16）。
// 火の玉と光と残る煙は火の道具箱（systems/fire-kit。ここが 1 つ持つ）。火の筋は ADD。尽きたら一番古いものを使い回す。水滴と泡は水の絵の中（systems/water-spouts・wreck-foam）＝ここには無い。
// 呼ぶ口: explosion-fx（爆発）、SplashPool の impact・muzzle（fx-bus 経由。船体への命中と砲口）、fire-fx（火の粉）。持ち主は world-art・raid-art。
// §7: 確保は constructor だけ（Image・型付き配列）。update は読んで書くだけ。乱数は絵だけ（ART_SEED_SPARK）。論理の状態は読まない（呼ぶ側が位置を渡す）。
import type Phaser from 'phaser';
import { sparkPoseInto } from '../assets/blast-shape';
import { CHUNK_FRAMES } from '../assets/fire-atlas';
import {
  ART_SEED_SPARK, SPARK_CHUNK_POOL, SPARK_HOT_POOL, SPARK_KINDS, SPARK_MUZZLE_BIG, SPARK_MUZZLE_SMALL, SPARK_TEX_W, type SparkKindArt,
} from '../config/blast-art-config';
import { CHUNK_PX, EARTH_SHARE, FIRE_TEX_B, MUZZLE_BIG_FROM_MM, SMOKE_EARTH } from '../config/fire-art-config';
import { BLEND_ADD } from '../config/fx-art-config';
import { FX_DEPTH } from '../config/fx-depth-config';
import { TEXTURE_KEYS } from '../config/game-config';
import { RENDERER_WEBGL } from '../config/sea-art-config';
import { SeededRng } from '../core/rng';
import { FireKit } from './fire-kit';

/** 1 つのプール（同じ絵・同じ重ね方の粒）の型付き配列 */
class Pool {
  readonly imgs: Phaser.GameObjects.Image[] = [];
  readonly age: Float32Array;
  readonly life: Float32Array;
  readonly x0: Float32Array;
  readonly y0: Float32Array;
  readonly vx: Float32Array;
  readonly vy: Float32Array;
  readonly lift: Float32Array;
  readonly size: Float32Array;
  next = 0;
  constructor(readonly n: number) {
    this.age = new Float32Array(n).fill(Infinity);
    this.life = new Float32Array(n).fill(1);
    this.x0 = new Float32Array(n);
    this.y0 = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.lift = new Float32Array(n);
    this.size = new Float32Array(n);
  }
}

export class SparkFx {
  private readonly hot = new Pool(SPARK_HOT_POOL);
  private readonly chunk = new Pool(SPARK_CHUNK_POOL);
  private readonly rng = new SeededRng(ART_SEED_SPARK);
  private readonly pose = new Float32Array(3);
  /** 火の道具箱（v0.13.16。火の玉・砲口・光・残る煙。爆発・火災・沈没・傷みの演出もここから借りる） */
  readonly kit: FireKit;

  constructor(scene: Phaser.Scene) {
    this.kit = new FireKit(scene);
    const add = scene.sys.game.renderer.type === RENDERER_WEBGL;
    for (let i = 0; i < SPARK_HOT_POOL; i++) {
      const im = scene.add.image(0, 0, TEXTURE_KEYS.spark, 'p0').setDepth(FX_DEPTH.spark).setVisible(false);
      if (add) im.setBlendMode(BLEND_ADD);
      this.hot.imgs.push(im);
    }
    for (let i = 0; i < SPARK_CHUNK_POOL; i++) this.chunk.imgs.push(scene.add.image(0, 0, FIRE_TEX_B, CHUNK_FRAMES[i % CHUNK_FRAMES.length]!).setDepth(FX_DEPTH.chunk).setVisible(false));
  }

  /** 爆発の火の筋（n 本・向きはばらばら・power は飛ぶ速さの倍） */
  debris(x: number, y: number, n: number, power = 1): void {
    // 出る所と時刻をばらし、片側の扇へ寄せる（1 点から全周へ同時に出すと星形の閃きに見えた）
    const c = this.rng.nextRange(0, Math.PI * 2);
    for (let k = 0; k < n; k++) {
      const a = c + this.rng.nextRange(-1, 1) * this.rng.nextRange(0.6, 2);
      const d = this.rng.nextRange(10, 34) * power;
      this.spawn(this.hot, SPARK_KINDS.debris, x + Math.sin(a) * d, y - Math.cos(a) * d, a + this.rng.nextRange(-0.4, 0.4), power * this.rng.nextRange(0.7, 1.4), this.rng.nextRange(0.04, 0.42));
    }
  }

  /** 爆発で飛び散る鉄片（黒い破片が弧を描いて海へ落ちる。n 個・power は飛ぶ速さと大きさの倍） */
  chunks(x: number, y: number, n: number, power = 1): void {
    for (let k = 0; k < n; k++) {
      const a = this.rng.nextRange(0, Math.PI * 2);
      this.spawn(this.chunk, SPARK_KINDS.chunk, x + Math.sin(a) * 22 * power, y - Math.cos(a) * 22 * power, a, power, this.rng.nextRange(0.05, 0.3)); // 火の玉の縁から（中心に黒い点が固まらない）
    }
  }

  /** 船体への命中（v0.13.16）: 小さな火の玉と短い光と、跳ね返る火花（口径 mm で大きさ） */
  hullHit(x: number, y: number, calMm: number): void {
    this.kit.hit(x, y, calMm);
    const n = calMm >= MUZZLE_BIG_FROM_MM ? 7 : 4;
    const a = this.rng.nextRange(0, Math.PI * 2);
    for (let k = 0; k < n; k++) this.spawn(this.hot, SPARK_KINDS.ricochet, x, y, a + this.rng.nextRange(-1, 1));
  }

  /** 陸への着弾（v0.13.16）: 噴き上がって風に流れる土煙と、飛び散る土くれ。砲弾は根元が一瞬だけ赤く光る（爆弾は火の玉なし＝海の外れと同じ決め）。tallM は水に落ちた時の柱の高さ m */
  earth(x: number, y: number, tallM: number, flash: boolean): void {
    const R = tallM * EARTH_SHARE;
    if (flash) this.kit.blast(x, y, R * 0.7, 0, 0.5);
    for (let k = 0; k < 4; k++) this.kit.smoke.puff(this.rng, SMOKE_EARTH, x + this.rng.nextRange(-0.3, 0.3) * R, y - R * (0.1 + 0.6 * k), R * (0.8 - 0.1 * k), 0.04 * k);
    for (let k = 0; k < 5; k++) this.spawn(this.chunk, SPARK_KINDS.clod, x, y, this.rng.nextRange(-0.9, 0.9), Math.sqrt(tallM / 60), 0.02 * k);
  }

  /** 金属に当たって跳ねる火花だけ（n 本・ang は飛ぶ向き＝ラジアン・0 は画面の上）: 不発の魚雷 */
  clang(x: number, y: number, ang: number, n: number): void {
    for (let k = 0; k < n; k++) this.spawn(this.hot, SPARK_KINDS.clang, x, y, ang + this.rng.nextRange(-0.9, 0.9), 1, 0.015 * k);
  }

  /** 砲口（v0.13.16: 撃つ向き 度・口径 mm・大きさの倍。火の玉と煙と光は道具箱、ここは前へ飛ぶ火花）。向きの無い呼び方（NaN）は右上へ */
  muzzle(x: number, y: number, big: boolean, deg = NaN, calMm = 0, scale = 1): void {
    const d = Number.isNaN(deg) ? 60 : deg;
    this.kit.muzzle(x, y, d, calMm > 0 ? calMm : big ? 127 : 20, scale);
    const n = big ? SPARK_MUZZLE_BIG : SPARK_MUZZLE_SMALL;
    const a = (d * Math.PI) / 180;
    for (let k = 0; k < n; k++) this.spawn(this.hot, SPARK_KINDS.muzzle, x, y, a + this.rng.nextRange(-0.35, 0.35), big ? 1.5 : 1);
  }

  /** 火災の火の粉（上へ舞う小さな橙） */
  ember(x: number, y: number): void {
    this.spawn(this.hot, SPARK_KINDS.ember, x, y, this.rng.nextRange(0, Math.PI * 2));
  }

  private spawn(p: Pool, k: SparkKindArt, x: number, y: number, ang: number, power = 1, delayS = 0): void {
    const i = p.next;
    p.next = (i + 1) % p.n;
    const sp = this.rng.nextRange(k.speed[0], k.speed[1]) * power;
    p.age[i] = -delayS;
    p.life[i] = this.rng.nextRange(k.life[0], k.life[1]);
    p.x0[i] = x;
    p.y0[i] = y;
    p.vx[i] = Math.sin(ang) * sp;
    p.vy[i] = -Math.cos(ang) * sp;
    p.lift[i] = this.rng.nextRange(k.lift[0], k.lift[1]) * power;
    p.size[i] = this.rng.nextRange(k.size[0], k.size[1]);
    const img = p.imgs[i]!;
    if (delayS > 0) img.setVisible(false);
    img.setTint(k.tint).setAngle((ang * 180) / Math.PI - 90);
  }

  /** 毎フレーム（world-art から。realDt は見た目の時計） */
  update(realDt: number): void {
    this.updateHot(realDt);
    this.updateChunks(realDt);
    this.kit.update(realDt);
  }

  /** 火の筋: 弧を描いて飛び、縮みながら消える */
  private updateHot(dt: number): void {
    const p = this.hot;
    const o = this.pose;
    for (let i = 0; i < p.n; i++) {
      if (p.age[i] === Infinity) continue;
      const img = p.imgs[i]!;
      const a = p.age[i]! + dt;
      if (a >= p.life[i]!) {
        p.age[i] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      p.age[i] = a;
      if (a < 0) continue;
      sparkPoseInto(o, a, p.life[i]!, p.x0[i]!, p.y0[i]!, p.vx[i]!, p.vy[i]!, p.lift[i]!);
      const s = p.size[i]!;
      img.setScale((s / SPARK_TEX_W) * (0.45 + 0.55 * o[2]!), (s * 0.5) / SPARK_TEX_W);
      img.setPosition(o[0]!, o[1]!).setAlpha(o[2]!);
      if (!img.visible) img.setVisible(true);
    }
  }

  /** 鉄片: 火花と同じ弧を、回りながら（落ちる前まで黒く残る） */
  private updateChunks(dt: number): void {
    const p = this.chunk;
    const o = this.pose;
    for (let i = 0; i < p.n; i++) {
      if (p.age[i] === Infinity) continue;
      const img = p.imgs[i]!;
      const a = p.age[i]! + dt;
      if (a >= p.life[i]!) {
        p.age[i] = Infinity;
        if (img.visible) img.setVisible(false);
        continue;
      }
      p.age[i] = a;
      if (a < 0) continue;
      sparkPoseInto(o, a, p.life[i]!, p.x0[i]!, p.y0[i]!, p.vx[i]!, p.vy[i]!, p.lift[i]!);
      const u = a / p.life[i]!;
      img.setPosition(o[0]!, o[1]!).setScale((p.size[i]! / CHUNK_PX) * (1 + 0.5 * Math.sin(Math.PI * u))).setAlpha(u < 0.8 ? 1 : (1 - u) / 0.2);
      img.rotation += dt * (3 + (i % 5) * 1.7) * (i % 2 === 0 ? 1 : -1);
      if (!img.visible) img.setVisible(true);
    }
  }

  destroy(): void {
    this.kit.destroy();
    for (const p of [this.hot, this.chunk]) {
      for (const im of p.imgs) im.destroy();
      p.imgs.length = 0;
    }
  }
}
