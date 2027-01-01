// 灯り: 探照灯の扇・星弾と照明弾の光の溜まり・火が照らす海。持ち主が作った Image（位置・向き・大きさ・濃さ・見える／見えないは今のまま）は値を読む所にして、絵は画面ごとの 5 枚の層がまとめて描く
// （海の上の溜まり・海の上の扇と火・照らされた陸・艦の上の探照灯の灯・落下傘の玉）。海の上は照らされた波と空気の光を一緒に（systems/sea-pipeline）: 光の溜まりは幾つ重なっても画面いっぱいの 1 回の塗り（systems/sea-pool-sheet）・扇と火は 1 つにつき 1 回（iPhone は塗りの回数が一番効く）。
// 中身は「照らされた海」（いつもの海と同じ波・同じ流れ）を灯りの形の格子に貼った物＝灯りの中だけ波が浮き上がる。灰色を塗り重ねないので、扇が何本重なっても夜は暗いまま。
// 海の上の層は陸の下（波が森の上に出ない）。陸の上では、同じ形の中の木と砂が照らされる（systems/land-light）。
// 見える広さ＝論理の広さ（扇の角 cone_deg・射程・照明半径）。火（砲口・爆発・燃える船体）が照らす海も同じ層（どの光がいつ・どれだけ明るいかは systems/light-fx が決める）。
// Canvas のレンダラーと、海の描画を作れない端末では差し替えない（今までの絵のまま）。描き方は sea-light-draw。§7: 描く間に確保しない。
import type Phaser from 'phaser';
import { ensureFxArt } from '../assets/fx-art-queue';
import { FX_DEPTH } from '../config/fx-depth-config';
import { SEARCHLIGHT_ALPHA, STARSHELL_ALPHA } from '../config/ui-config';
import {
  BEAM_HAZE_TINT, FLARE_CORE_ALPHA, FLARE_CORE_M, FLARE_CORE_TINT, FLARE_FALL_S, FLARE_HALO_ALPHA, FLARE_HALO_M, FLARE_HALO_TINT, FLARE_HEIGHT_M, FLARE_SWAY_M, FLARE_SWAY_S, LAMP_CORE, LAMP_CORE_M, LAMP_CORE_TINT, LAMP_GLOW, LAMP_GLOW_M,
  POOL_CROWD, POOL_CROWD_RATE, POOL_TINT, WATER_FLIP_KEY,
} from '../config/water-art-config';
import type { LitProbe } from './hull-water-side';
import type { LightSlots } from './light-slots';
import { addQuadLayer, glTextureOf, muteImage, muteImageWhile } from './quad-layer';
import type { QuadPen } from './quad-pen';
import { landBeam, landFire, landPool, litLand } from './land-light';
import { drawBeam, drawFireSea, drawGlow, drawPoolGlow, drawSoftPool } from './sea-light-draw';
import { litAt, radiusOf, type LitBeam, type LitPool } from './sea-light-probe';
import { seaPhase } from './sea-phase';
import { addSeaLightLayer, seaTextures, type SeaPen } from './sea-pen';
import { PoolSheet } from './sea-pool-sheet';
import { hullsLit } from './ship-lights';

type Img = Phaser.GameObjects.Image;
interface Core { readonly img: Img; readonly base: number }

const TAU = Math.PI * 2;
/** 波頭の色: 灯りの色を涼しい白 POOL_TINT へ 7 割寄せる（暖かい灯りの波頭が黄の粒に見えない。灯りの色は玉と照り返しで見せる） */
const cool = (o: Img, sh: number): number => Math.round(((POOL_TINT >> sh) & 255) * 0.7 + ((o.tintTopLeft >> sh) & 255) * 0.3) << sh;
const rgbOf = (o: Img): number => cool(o, 16) | cool(o, 8) | cool(o, 0);
/** 落下傘の玉の今の明るさ 0〜1（ともる 0.9 秒と、終わりの薄れ） */
const ballOf = (p: LitPool): number => Math.min(1, p.img.alpha / p.base) * Math.min(1, Math.max(0, seaPhase.t - p.born) / 0.9);
const haloOf = (o: Img): number => (o.tintTopLeft === 0xffffff ? FLARE_HALO_TINT : o.tintTopLeft);

/** 画面 1 つの灯りの束（作るのは最初の灯りの時） */
class LightStack {
  readonly beams: LitBeam[] = [];
  readonly pools: LitPool[] = [];
  readonly cores: Core[] = [];
  readonly fires: LightSlots[] = [];

  private at = 0;
  private readonly sheet = new PoolSheet();

  constructor(scene: Phaser.Scene, sea: readonly unknown[], private readonly flip: unknown) {
    addSeaLightLayer(scene, FX_DEPTH.seaLight, sea, 'pool', (pen) => this.gather(pen).draw(pen, false), () => seaPhase.land && this.sheetOn(scene.cameras.main.worldView));
    addSeaLightLayer(scene, FX_DEPTH.seaLight, sea, 'light', (pen) => this.drawSea(pen), () => this.poolsOn() || this.beamsOn() || this.firesOn());
    addSeaLightLayer(scene, FX_DEPTH.landLight, sea, 'land', (pen) => this.drawLand(pen), () => litLand.length > 0 && (this.poolsOn() || this.beamsOn() || this.firesOn()));
    addQuadLayer(scene, FX_DEPTH.lamp, (pen) => this.drawLamps(pen));
    addQuadLayer(scene, FX_DEPTH.flareBall, (pen) => this.drawFlares(pen));
  }

  /** 点を照らす一番強い灯り（systems/sea-light-probe） */
  readonly probe: LitProbe = (x, y, reach, out) => litAt(this.beams, this.pools, x, y, reach, out);

  private poolsOn(): boolean {
    for (const p of this.pools) if (p.img.visible) return true;
    return false;
  }
  private beamsOn(): boolean {
    for (const b of this.beams) if (b.img.visible) return true;
    return false;
  }
  private firesOn(): boolean {
    for (const L of this.fires) for (let i = 0; i < L.n; i++) if (L.now[i]! > 0) return true;
    return false;
  }

  /** 光の溜まりが何枚も重なる所（星弾が続けて撃たれた艦のまわり）は、重なった数だけ 1 枚ずつを弱める＝何枚重なっても波頭の明るさは 1 枚の分（夜が青緑に明るくならない・一面の粒にならない・真下の照り返しが白く飛ばない） */
  private crowd(): void {
    const ease = Math.min(1, Math.max(0, seaPhase.t - this.at) * POOL_CROWD_RATE);
    this.at = seaPhase.t;
    for (const p of this.pools) {
      if (!p.img.visible) {
        p.share = -1; // 次にともる時は、その時の重なりから始める
        continue;
      }
      const R = radiusOf(p);
      let n = 0;
      for (const q of this.pools) {
        if (q === p || !q.img.visible) continue;
        const d = Math.hypot(q.img.x - p.img.x, q.img.y - p.img.y);
        if (d < R) n += (1 - d / R) * Math.min(1, q.img.alpha / q.base);
      }
      const want = 1 / (1 + POOL_CROWD * n);
      p.share = p.share < 0 ? want : p.share + (want - p.share) * ease;
    }
  }

  /** 縁のある光の溜まりが画面に掛かっている（遠くの星弾のために、重い方の海の塗りを選ばない） */
  sheetOn(v: Phaser.Geom.Rectangle): boolean {
    for (const p of this.pools) {
      const o = p.img;
      if (!o.visible || p.softM > 0) continue;
      const dx = Math.max(v.x - o.x, 0, o.x - v.right);
      const dy = Math.max(v.y - o.y, 0, o.y - v.bottom);
      const R = radiusOf(p);
      if (dx * dx + dy * dy < R * R) return true;
    }
    return false;
  }

  /** 縁のある光の溜まりを集める（塗りは全部で 1 回） */
  gather(pen: SeaPen): PoolSheet {
    this.crowd();
    for (const p of this.pools) if (p.img.visible && p.softM === 0) this.sheet.add(pen, p.img.x, p.img.y, radiusOf(p), rgbOf(p.img), this.powerOf(p));
    return this.sheet;
  }

  private powerOf(p: LitPool): number {
    return p.share * Math.min(1, p.img.alpha / p.base);
  }

  /** 海の上: 溜まりの真下の照り返しと縁の無い溜まり・探照灯の扇・火に光る波頭 */
  private drawSea(pen: SeaPen): void {
    this.crowd();
    for (const p of this.pools) {
      const o = p.img;
      if (!o.visible) continue;
      if (p.softM > 0) drawSoftPool(pen, o.x, o.y, p.softM, o.tintTopLeft, haloOf(o), this.powerOf(p));
      else drawPoolGlow(pen, o.x, o.y, radiusOf(p), haloOf(o), this.powerOf(p));
    }
    this.drawBeams(pen);
    for (const L of this.fires) for (let i = 0; i < L.n; i++) if (L.now[i]! > 0) drawFireSea(pen, L, i);
  }

  /** 照らされた木と砂（systems/land-light。陸の見える任務だけ） */
  private drawLand(pen: SeaPen): void {
    for (const p of this.pools) if (p.img.visible) landPool(pen, p, this.powerOf(p));
    for (const b of this.beams) if (b.img.visible) landBeam(pen, b);
    for (const L of this.fires) for (let i = 0; i < L.n; i++) if (L.now[i]! > 0) landFire(pen, L, i);
  }

  private drawBeams(pen: SeaPen): void {
    for (const b of this.beams) if (b.img.visible) drawBeam(pen, b.img.x, b.img.y, b.img.angle, b.img.displayHeight, b.img.displayWidth / 2 / b.img.displayHeight, Math.min(1, b.img.alpha / b.base));
  }

  /** 艦艇の上: 探照灯の灯 */
  private drawLamps(pen: QuadPen): void {
    pen.use(this.flip);
    for (const b of this.beams) {
      const o = b.img;
      if (!b.lamp || !o.visible || !pen.near(o.x, o.y, 120)) continue;
      const k = Math.min(1, o.alpha / b.base);
      const a = (o.angle * Math.PI) / 180;
      drawGlow(pen, o.x + Math.sin(a) * 6, o.y - Math.cos(a) * 6, LAMP_GLOW_M, BEAM_HAZE_TINT, LAMP_GLOW * k);
      drawGlow(pen, o.x + Math.sin(a) * 6, o.y - Math.cos(a) * 6, LAMP_CORE_M, LAMP_CORE_TINT, LAMP_CORE * k);
    }
  }

  /** 機の下: 落下傘の玉（燃える間に揺れながら降りてくる）と、自分で動く玉 */
  private drawFlares(pen: QuadPen): void {
    pen.use(this.flip);
    for (const p of this.pools) if (p.flare) this.drawBall(pen, p);
    for (const c of this.cores) {
      const o = c.img;
      if (!o.visible || !pen.near(o.x, o.y, FLARE_HALO_M)) continue;
      const k = Math.min(1, o.alpha / c.base);
      drawGlow(pen, o.x, o.y, FLARE_HALO_M * 0.6 * (1 + 0.05 * Math.sin(seaPhase.t * 2.1 + o.x)), o.tintTopLeft, 0.45 * k);
      drawGlow(pen, o.x, o.y, FLARE_CORE_M * 1.7, FLARE_CORE_TINT, FLARE_CORE_ALPHA * k);
    }
  }

  private drawBall(pen: QuadPen, p: LitPool): void {
    const img = p.img;
    if (!img.visible) {
      p.bx = NaN;
      return;
    }
    if (img.x !== p.bx || img.y !== p.by) {
      p.bx = img.x;
      p.by = img.y;
      p.born = seaPhase.t;
    }
    const age = seaPhase.t - p.born;
    const k = ballOf(p);
    let same = k;
    for (const q of this.pools) if (q !== p && q.flare && q.img.visible && Math.abs(q.bx - p.bx) < FLARE_CORE_M && Math.abs(q.by - p.by) < FLARE_CORE_M) same += ballOf(q);
    const h = p.heightM * (1 - 0.8 * Math.min(1, age / FLARE_FALL_S));
    const w = (age / FLARE_SWAY_S) * TAU + p.bx * 0.01;
    const x = p.bx + Math.sin(w) * FLARE_SWAY_M;
    const y = p.by - h + Math.cos(w * 2) * FLARE_SWAY_M * 0.18;
    if (!pen.near(x, y, FLARE_HALO_M)) return;
    const breathe = 1 + 0.05 * Math.sin(age * 2.1) + 0.03 * Math.sin(age * 3.7);
    drawGlow(pen, x, y, FLARE_HALO_M * breathe, haloOf(img), FLARE_HALO_ALPHA * k * p.share);
    drawGlow(pen, x, y, FLARE_CORE_M * 2, FLARE_CORE_TINT, (FLARE_CORE_ALPHA * k) / Math.max(1, same)); // 同じ所に続けて撃たれた星弾の玉は、合わせて 1 つの明るさ（真っ白な玉にならない）
  }
}

const stacks = new WeakMap<Phaser.Scene, LightStack>();

/** この画面の灯りの束（海の描画が使えなければ null＝元の絵のまま） */
function stackOf(scene: Phaser.Scene): LightStack | null {
  const had = stacks.get(scene);
  if (had) return had;
  ensureFxArt(scene);
  const sea = seaTextures(scene);
  const flip = glTextureOf(scene, WATER_FLIP_KEY);
  if (sea === null || flip === null) return null;
  const s = new LightStack(scene, sea, flip);
  stacks.set(scene, s);
  scene.events.once('shutdown', () => stacks.delete(scene)); // 層は画面と一緒に消える（同じ Scene が次の出撃でまた使われる）
  return s;
}

/** いつもの海（systems/sea-surface）と一緒に塗る光の溜まり（画面に無ければ null）。陸の見える任務では、岸の陰と陸の間の層が別に塗るので null */
export function poolsWithSea(scene: Phaser.Scene, pen: SeaPen): PoolSheet | null {
  const s = seaPhase.land ? null : stacks.get(scene);
  return s && s.sheetOn(scene.cameras.main.worldView) ? s.gather(pen) : null;
}

/** この画面の灯り（探照灯の筋と光の溜まり）。船体を照らす側（systems/hull-lights）が、海に描いている物と同じ場所・広さ・明るさで読む。灯りがまだ無ければ null */
export function litSourcesOf(scene: Phaser.Scene): { readonly beams: readonly LitBeam[]; readonly pools: readonly LitPool[] } | null {
  return stacks.get(scene) ?? null;
}

/** この画面の灯りを読む口（灯りがまだ 1 つも無ければ null）。船体の長い影（systems/hull-water-side）が使う */
export function litProbeOf(scene: Phaser.Scene): LitProbe | null {
  return stacks.get(scene)?.probe ?? null;
}

/** 列へ足す（絵は束が描く・Image が消えたら列から外す） */
function join<T extends { readonly img: Img }>(list: T[], item: T): void {
  list.push(item);
  muteImage(item.img);
  item.img.once('destroy', () => list.splice(list.indexOf(item), 1));
}

/** 探照灯の扇の Image（原点は光源・角度 0 が北・大きさは射程）を光の筋に。lamp は光源の輝き（艦艇の上）も出すか */
export function dressBeam(scene: Phaser.Scene, img: Img, baseAlpha = SEARCHLIGHT_ALPHA, lamp = true): Img {
  const s = stackOf(scene);
  if (s) join(s.beams, { img, base: baseAlpha, lamp });
  return img;
}

/** 星弾・照明弾の円の Image（大きさは照明半径の 2 倍）を光の溜まりと落下傘の玉に。色は Image の tint（無ければ暖かい白） */
export function dressPool(scene: Phaser.Scene, img: Img, baseAlpha = STARSHELL_ALPHA, flare = true, heightM = FLARE_HEIGHT_M): Img {
  const s = stackOf(scene);
  if (s) join(s.pools, { img, base: baseAlpha, flare, heightM, softM: 0, bx: NaN, by: NaN, born: 0, share: -1 });
  return img;
}

/** 照明半径の規則を持たない光（味方の軽巡の星弾・魚雷艇の誘導）の下の海: Image の位置・色・濃さを読み、半径 radiusM の縁の無いやわらかい溜まりを海に描く。船体の絵が光を受ける時は Image は描かない（船体は systems/hull-lights が同じ光で照らす）。受けられない時は Image が船体の光を重ねる */
export function castPool(scene: Phaser.Scene, img: Img, baseAlpha: number, radiusM: number): void {
  const s = stackOf(scene);
  if (!s) return;
  const item: LitPool = { img, base: baseAlpha, flare: false, heightM: FLARE_HEIGHT_M, softM: radiusM, bx: NaN, by: NaN, born: 0, share: -1 };
  s.pools.push(item);
  muteImageWhile(img, hullsLit);
  img.once('destroy', () => s.pools.splice(s.pools.indexOf(item), 1));
}

/** 自分で動く落下傘の玉の Image（ブラックキャットの照明弾）を縁の溶ける光の玉に */
export function dressFlareCore(scene: Phaser.Scene, img: Img, baseAlpha: number): Img {
  const s = stackOf(scene);
  if (s) join(s.cores, { img, base: baseAlpha });
  return img;
}

/** 火の光（砲口・爆発・燃える船体）の枠を海の上の層へ渡す。枠の持ち主は systems/light-fx（ここは読んで描くだけ＝海の上の火の光はこの 1 か所だけ）。戻りは外す口 */
export function addSeaLights(scene: Phaser.Scene, L: LightSlots): () => void {
  const s = stackOf(scene);
  if (!s) return () => {};
  s.fires.push(L);
  return () => {
    const i = s.fires.indexOf(L);
    if (i >= 0) s.fires.splice(i, 1);
  };
}
