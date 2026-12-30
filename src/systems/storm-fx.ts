// 暴風の絵の持ち主（v0.13.4。定数は config/storm-art-config・絵は assets/storm-art）: 南から順に 前の影 → 縁の白い泡（＝規則の縁の線）→ 棚雲 → 荒れた海と雨 → 疲れた泡の線 → 晴れ間。
// 帯の範囲・叩きつけの判断は systems/storm-front と core/storm のまま（ここは state を読むだけ）。
// §7: 確保は constructor だけ。毎フレームは位置・α・uv だけ（字の書き直し・Graphics なし）。画面がまだ無い間（worldView の幅 0）は何もしない＝v0.3.4 から雨筋が一度も見えていなかった原因（幅 0 の余りが NaN）を断つ。
import type Phaser from 'phaser';
import { ensureStormTextures, STORM_TEX } from '../assets/storm-art';
import { clamp01, lerp, smooth } from '../assets/storm-noise';
import { mixRgb } from '../assets/sea-shape';
import { SEA_LIGHT_STEPS } from '../config/dawn-config';
import { RENDERER_WEBGL, SEA_TILE_LOCAL_H, SEA_TILE_LOCAL_W } from '../config/sea-art-config';
import {
  ART_SEED_STORM, STORM_CAPS, STORM_CAP_FRAMES, STORM_CAP_LIFE_S, STORM_CAP_PX_PER_M, STORM_CAP_RUN_MPS, STORM_CAP_SCALE, STORM_CAP_TOP_SHARE, STORM_CLEAR_M, STORM_CLOUD_H, STORM_CLOUD_M_PER_PX,
  STORM_CLOUD_W, STORM_DEPTH, STORM_FRONT_LINE, STORM_FRONT_SLIDE_MPS, STORM_FRONT_W, STORM_LABEL_AHEAD_M, STORM_LABEL_COLOR, STORM_LABEL_FADE_M, STORM_LEAN, STORM_LEAN_MAX_M, STORM_LEAN_MIN_M,
  STORM_LEE_M, STORM_LIGHT, STORM_RAG_SLIDE_MPS, STORM_RAIN_COUNT, STORM_RAIN_DIM, STORM_RAIN_SCALE, STORM_RAIN_SPEED, STORM_RAIN_TEX, STORM_REAR_LINE, STORM_REAR_SLIDE_MPS, STORM_ROLL2_BACK_M,
  STORM_ROLL2_SLIDE_MPS, STORM_ROLL_BACK_M, STORM_ROLL_SLIDE_MPS, STORM_SEA_DRIFT_MPS, STORM_SEA_H, STORM_SEA_M_PER_PX, STORM_SEA_W, STORM_SHADE_M, STORM_WIND_SLOPE, type StormLight,
} from '../config/storm-art-config';
import { STORM_LABEL_FONT_PX, hudTextStyle } from '../config/ui-config';
import type { BoatState } from '../core/boat-motion';
import { SeededRng } from '../core/rng';
import type { StormParams, StormState } from '../core/storm';
import type { MoonPhase } from '../core/visibility';
import { StormSprayFx } from './storm-spray-fx';

const mod = (a: number, b: number): number => ((a % b) + b) % b;
const CLOUD_M = STORM_CLOUD_W * STORM_CLOUD_M_PER_PX;
const CLOUD_H_M = STORM_CLOUD_H * STORM_CLOUD_M_PER_PX;
const RAIN_W_M = STORM_RAIN_TEX[0];
const RAIN_H_M = STORM_RAIN_TEX[1];

export class StormFx {
  readonly spray: StormSprayFx;
  private readonly cam: Phaser.Cameras.Scene2D.Camera;
  private readonly sea: Phaser.GameObjects.TileSprite | null;
  private readonly front: Phaser.GameObjects.Image[];
  private readonly rear: Phaser.GameObjects.Image[];
  private readonly roll: Phaser.GameObjects.Image[];
  private readonly roll2: Phaser.GameObjects.Image[];
  private readonly rag: Phaser.GameObjects.Image[];
  private readonly shade: Phaser.GameObjects.Image;
  private readonly clear: Phaser.GameObjects.Image;
  private readonly lee: Phaser.GameObjects.Image;
  private readonly label: Phaser.GameObjects.Text;
  private readonly rain: Phaser.GameObjects.Image[] = [];
  private readonly caps: Phaser.GameObjects.Image[] = [];
  private readonly rx = new Float32Array(STORM_RAIN_COUNT);
  private readonly ry = new Float32Array(STORM_RAIN_COUNT);
  private readonly cx = new Float32Array(STORM_CAPS);
  private readonly cy = new Float32Array(STORM_CAPS);
  private readonly ca = new Float32Array(STORM_CAPS);
  private readonly cl = new Float32Array(STORM_CAPS);
  private readonly cs = new Float32Array(STORM_CAPS);
  private readonly rng = new SeededRng(ART_SEED_STORM + 7);
  private readonly night: StormLight;
  private step = -1;
  private t = 0;
  private foamA = 0;
  private leeMax = 0;
  private leeA = 0;
  private placed = false;
  private gone = false;
  private wide = false;

  /** label ＝ 縁の前に出す字（文は storm-front が持つ） */
  constructor(scene: Phaser.Scene, private readonly p: StormParams, moon: MoonPhase, label: string) {
    ensureStormTextures(scene);
    this.cam = scene.cameras.main;
    this.night = STORM_LIGHT[moon];
    const W = p.boundsWidth;
    const image = (key: string, depth: number): Phaser.GameObjects.Image => scene.add.image(0, 0, key).setOrigin(0, 0).setDepth(depth);
    const webgl = scene.sys.game.renderer.type === RENDERER_WEBGL;
    // TileSprite は世界の座標に 1 枚・局所 128 × 64 px のまま広げる（SeaFx と同じ。R21）。動かすのは y と uv だけ
    const tile = (key: string, m: number, depth: number): Phaser.GameObjects.TileSprite | null => {
      if (!webgl) return null;
      const lw = SEA_TILE_LOCAL_W;
      const lh = SEA_TILE_LOCAL_H;
      return scene.add.tileSprite(0, 0, lw, lh, key).setOrigin(0, 0).setDepth(depth).setScale(W / lw, p.depthM / lh).setTileScale((lw * m) / W, (lh * m) / p.depthM);
    };
    /** 横に並べる帯: 海域の幅を周期で割った枚数（画面より広い。見えない分は GPU が切る） */
    const strip = (key: string, periodM: number, m: number, depth: number): Phaser.GameObjects.Image[] => {
      const out: Phaser.GameObjects.Image[] = [];
      for (let i = 0; i < Math.ceil(W / periodM) + 1; i++) out.push(image(key, depth).setScale(m));
      return out;
    };
    this.sea = tile(STORM_TEX.sea, STORM_SEA_M_PER_PX, STORM_DEPTH.sea);
    this.shade = image(STORM_TEX.ramp, STORM_DEPTH.shade).setDisplaySize(W, STORM_SHADE_M).setTint(0x03060e);
    this.clear = image(STORM_TEX.ramp, STORM_DEPTH.shade).setOrigin(0, 1).setFlipY(true).setDisplaySize(W, STORM_CLEAR_M);
    this.lee = image(STORM_TEX.lee, STORM_DEPTH.lee).setOrigin(0.5, 0.5).setDisplaySize(STORM_LEE_M[0], STORM_LEE_M[1]).setAlpha(0);
    this.front = strip(STORM_TEX.front, STORM_FRONT_W, 1, STORM_DEPTH.edge);
    this.rear = strip(STORM_TEX.rear, STORM_FRONT_W, 1, STORM_DEPTH.edge);
    this.rag = strip(STORM_TEX.cloud, CLOUD_M, STORM_CLOUD_M_PER_PX, STORM_DEPTH.rag);
    for (const g of this.rag) g.setFlipY(true);
    this.roll2 = strip(STORM_TEX.cloud, CLOUD_M, STORM_CLOUD_M_PER_PX, STORM_DEPTH.rear);
    this.roll = strip(STORM_TEX.cloud, CLOUD_M, STORM_CLOUD_M_PER_PX, STORM_DEPTH.roll);
    for (let i = 0; i < STORM_CAPS; i++) {
      this.caps.push(image(STORM_TEX.cap, STORM_DEPTH.cap).setFrame(`p${i % STORM_CAP_FRAMES}`).setOrigin(0.5, 0.65).setVisible(false));
      this.ca[i] = 1; // 最初のフレームで置く（年齢はばらばらに）
    }
    for (let i = 0; i < STORM_RAIN_COUNT; i++) {
      const s = STORM_RAIN_SCALE[i % 3]!;
      this.rain.push(image(STORM_TEX.rain, STORM_DEPTH.rain).setFrame(`p${i % 4}`).setOrigin(0.5, 1).setScale(s).setVisible(false));
    }
    this.spray = new StormSprayFx(scene, p.safeSpeedMps, p.speedFullMps);
    this.label = scene.add.text(0, 0, label, hudTextStyle(STORM_LABEL_FONT_PX, STORM_LABEL_COLOR)).setOrigin(0.5, 0).setDepth(STORM_DEPTH.label).setShadow(0, 0, '#050a16', 8, true, true);
  }

  /** 毎フレーム（realDt は見た目の時計・lightStep は WorldDawn の段） */
  update(realDt: number, s: StormState, boat: BoatState, lightStep: number): void {
    const v = this.cam.worldView;
    if (!(v.width > 0)) return;
    const S = s.southY;
    const N = S - this.p.depthM;
    if (N > this.p.boundsHeight) {
      this.hide();
      this.spray.update(realDt, false, boat);
      return;
    }
    if (lightStep !== this.step) this.applyLight(lightStep);
    this.t += realDt;
    const t = this.t;
    const slope = STORM_WIND_SLOPE;
    if (this.sea) {
      const m = STORM_SEA_M_PER_PX;
      const d = STORM_SEA_DRIFT_MPS * t;
      this.sea.setY(N).setTilePosition(mod((-slope * d) / m, STORM_SEA_W), mod((N - d) / m, STORM_SEA_H)); // 模様は世界に留まり、帯だけがその上を滑る
    }
    this.shade.setY(S);
    this.clear.setY(N);
    this.wide = v.width > this.p.boundsWidth; // 全景（v0.13.18）は画面が海域より広い: 帯は海域の西の端から並べ、海域の外へ出た分は切る
    const vx = this.wide ? Math.max(v.x, 0) : v.x;
    this.slide(this.front, vx, S - STORM_FRONT_LINE, STORM_FRONT_W, STORM_FRONT_SLIDE_MPS * t);
    this.slide(this.rear, vx, N - STORM_REAR_LINE, STORM_FRONT_W, STORM_REAR_SLIDE_MPS * t);
    // 雲は海より高い: 画面の中心から遠いほど外へ傾く（近づくと立ち、頭の上を越えると被さる）
    const lean = this.lean(v.centerY - S);
    this.slide(this.roll, vx, S - STORM_ROLL_BACK_M - CLOUD_H_M - lean, CLOUD_M, STORM_ROLL_SLIDE_MPS * t);
    this.slide(this.roll2, vx, S - STORM_ROLL_BACK_M - STORM_ROLL2_BACK_M - CLOUD_H_M - lean * 1.35, CLOUD_M, CLOUD_M * 0.55 + STORM_ROLL2_SLIDE_MPS * t);
    this.slide(this.rag, vx, N - 2 - 0.3 * Math.max(0, this.lean(v.centerY - N)), CLOUD_M, CLOUD_M * 0.18 + STORM_RAG_SLIDE_MPS * t);
    this.updateRain(realDt, v, N, S);
    this.updateCaps(realDt, v, N, S);
    this.leeA += ((s.inside ? this.leeMax : 0) - this.leeA) * 0.12;
    this.lee.setPosition(boat.x, boat.y).setAlpha(this.leeA);
    // 字は近づいてくる嵐の名札: 前線が艇の北にある間だけ。艇に近づくと消え、通り過ぎた後は出さない（僚艇の字に重ならない）
    const gap = boat.y - S - STORM_LABEL_AHEAD_M - STORM_LABEL_FONT_PX / 2;
    this.label.setPosition(v.centerX, S + STORM_LABEL_AHEAD_M).setAlpha(clamp01((gap - STORM_LABEL_FADE_M[0]) / (STORM_LABEL_FADE_M[1] - STORM_LABEL_FADE_M[0])));
    this.spray.update(realDt, s.over, boat);
  }

  private lean(d: number): number {
    const l = d * STORM_LEAN;
    return l < STORM_LEAN_MIN_M ? STORM_LEAN_MIN_M : l > STORM_LEAN_MAX_M ? STORM_LEAN_MAX_M : l;
  }

  /** 帯の絵を画面の左端から並べる（off ＝ 横のずれ m） */
  private slide(a: Phaser.GameObjects.Image[], viewX: number, y: number, periodM: number, off: number): void {
    const o = mod(off, periodM);
    const x0 = Math.floor((viewX - o) / periodM) * periodM + o;
    for (let i = 0; i < a.length; i++) {
      const g = a[i]!.setPosition(x0 + i * periodM, y);
      if (this.wide) this.trim(g);
      else if (g.isCropped) g.setCrop();
    }
  }

  /** 海域の東西の外へ出た分を切る（全景だけ） */
  private trim(g: Phaser.GameObjects.Image): void {
    const w = g.frame.width;
    const l = clamp01(-g.x / g.displayWidth) * w;
    const r = clamp01((this.p.boundsWidth - g.x) / g.displayWidth) * w;
    g.setCrop(l, 0, r - l, g.frame.height);
  }

  /** 雨の筋: 風下へ走り画面の外で折り返す。1 枚が丸ごと帯の中にある時だけ出す（縁の外へ雨が出ない） */
  private updateRain(dt: number, v: Phaser.Geom.Rectangle, N: number, S: number): void {
    const mx = RAIN_W_M;
    const my = RAIN_H_M * STORM_RAIN_SCALE[2];
    const first = !this.placed;
    for (let i = 0; i < STORM_RAIN_COUNT; i++) {
      const k = i % 3;
      const h = RAIN_H_M * STORM_RAIN_SCALE[k]!;
      const x0 = first ? v.x + this.rng.next() * v.width : this.rx[i]!;
      const y0 = first ? v.y + this.rng.next() * v.height : this.ry[i]!;
      const d = STORM_RAIN_SPEED[k]! * dt;
      const x = v.x - mx + mod(x0 + d * STORM_WIND_SLOPE - v.x + mx, v.width + 2 * mx);
      const y = v.y + mod(y0 + d - v.y, v.height + my);
      this.rx[i] = x;
      this.ry[i] = y;
      const on = y <= S && y - h >= N && (!this.wide || (x > 0 && x < this.p.boundsWidth));
      const g = this.rain[i]!;
      if (g.visible !== on) g.setVisible(on);
      if (on) g.setPosition(x, y);
    }
  }

  /** 白波: 画面と帯の重なりの中に湧き、風下へ少し走って崩れる。字のある画面の上 2 割には湧かない */
  private updateCaps(dt: number, v: Phaser.Geom.Rectangle, N: number, S: number): void {
    const y0 = Math.max(N + 34, v.y + v.height * STORM_CAP_TOP_SHARE);
    const y1 = Math.min(S - 44, v.bottom + 20);
    const room = y1 - y0 > 30;
    const first = !this.placed;
    this.placed = true;
    for (let i = 0; i < STORM_CAPS; i++) {
      const g = this.caps[i]!;
      let a = this.ca[i]! + dt / (this.cl[i]! || 1);
      if (a >= 1) {
        if (!room) {
          this.ca[i] = 1;
          if (g.visible) g.setVisible(false);
          continue;
        }
        a = first || !g.visible ? this.rng.next() : 0;
        this.cl[i] = this.rng.nextRange(STORM_CAP_LIFE_S[0], STORM_CAP_LIFE_S[1]);
        this.cs[i] = this.rng.nextRange(STORM_CAP_SCALE[0], STORM_CAP_SCALE[1]) / STORM_CAP_PX_PER_M;
        this.cx[i] = this.wide ? this.rng.next() * this.p.boundsWidth : v.x + this.rng.next() * v.width;
        this.cy[i] = this.rng.nextRange(y0, y1);
        g.setVisible(true);
      }
      this.ca[i] = a;
      const x = (this.cx[i] = this.cx[i]! + STORM_CAP_RUN_MPS * STORM_WIND_SLOPE * dt);
      const y = (this.cy[i] = this.cy[i]! + STORM_CAP_RUN_MPS * dt);
      // 湧いて 0.2 で一番白く、広がりながら消える。北の縁に近づいたら薄く
      const rise = a < 0.2 ? a / 0.2 : 1 - (a - 0.2) / 0.8;
      const k = this.cs[i]!;
      g.setPosition(x, y).setScale(k * (0.72 + 0.4 * a), k * (0.6 + 0.6 * a)).setAlpha(this.foamA * rise * smooth(N + 12, N + 50, y));
    }
  }

  /** 夜明けの段が変わった時だけ: 夜の光から昼の光へ */
  private applyLight(step: number): void {
    this.step = step;
    const f = clamp01(step / SEA_LIGHT_STEPS);
    const n = this.night;
    const d = STORM_LIGHT.day;
    const foam = mixRgb(n.foam, d.foam, f);
    const cloud = mixRgb(n.cloud, d.cloud, f);
    const cloudA = lerp(n.cloudA, d.cloudA, f);
    const rain = mixRgb(n.rain, d.rain, f);
    const rainA = lerp(n.rainA, d.rainA, f);
    this.foamA = lerp(n.foamA, d.foamA, f);
    this.leeMax = lerp(n.leeA, d.leeA, f);
    this.sea?.setTint(mixRgb(n.sea, d.sea, f)).setAlpha(lerp(n.seaA, d.seaA, f));
    this.look(this.front, foam, this.foamA);
    this.look(this.rear, foam, this.foamA * 0.82);
    this.look(this.roll, cloud, cloudA);
    this.look(this.roll2, mixRgb(cloud, 0x000000, 0.28), cloudA * 0.75);
    this.look(this.rag, cloud, cloudA * 0.42);
    this.shade.setAlpha(lerp(n.shadeA, d.shadeA, f));
    this.clear.setTint(rain).setAlpha(lerp(n.clearA, d.clearA, f));
    for (let i = 0; i < this.rain.length; i++) this.rain[i]!.setTint(rain).setAlpha(rainA * STORM_RAIN_DIM[i % 3]!);
    for (let i = 0; i < this.caps.length; i++) this.caps[i]!.setTint(foam);
    this.spray.tint(foam);
  }

  private look(a: Phaser.GameObjects.Image[], tint: number, alpha: number): void {
    for (let i = 0; i < a.length; i++) a[i]!.setTint(tint).setAlpha(alpha);
  }

  private everything(): (Phaser.GameObjects.Image | Phaser.GameObjects.TileSprite | Phaser.GameObjects.Text)[] {
    const out = [...this.front, ...this.rear, ...this.roll, ...this.roll2, ...this.rag, ...this.rain, ...this.caps, this.shade, this.clear, this.lee, this.label];
    return this.sea ? [...out, this.sea] : out;
  }

  /** 帯が海域の南へ抜けたら 1 回だけ全部を隠す */
  private hide(): void {
    if (this.gone) return;
    this.gone = true;
    for (const g of this.everything()) g.setVisible(false);
  }

  destroy(): void {
    for (const g of this.everything()) g.destroy();
    this.spray.destroy();
  }
}
