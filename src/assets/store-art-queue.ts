// ストアの絵の列（v0.13.7）: 桟橋・母港・艇・品の絵は 1 回だけ Canvas に描き、仕事を 1 コマに 1 つずつ進める（開いた瞬間・選んだ瞬間に止まらない。文とボタンはすぐ出る）。
// 描いている間の Canvas は鍵の後ろに「~」を付け、描き終わったら本当の鍵に替える＝鍵があれば描き終わっている（作り直し〔交換・タブ〕の後は同じコマで濃いまま出せる）。
// シーンの update は仕事が残っている間だけ聞く（終われば外す。ストアのシーンは update を持たない）。待っている物へは描けた時に 1 回だけ知らせる（fresh ＝ 今描けた → 薄くから、前からある → すぐ）。
// 大きい品の絵は今の品と前の品だけ持つ（画面に出ている絵は消さない）。ストアを出る時に dropStoreTextures で全部消す（タブと作り直しでは消さない）。
import type Phaser from 'phaser';
import { RENDER_SCALE } from '../config/game-config';
import type { StoreCat, StoreGearArt } from '../config/store-gear-config';
import {
  paintStoreBoat, paintStoreCrew, paintStoreDome, paintStoreHullCut, paintStoreTorp, STORE_BOAT_BOX, STORE_CREW_BOX, STORE_CUT_BOX, STORE_DOME_BOX, STORE_TORP_BOX, type StorePaintBox, type StoreTorpLook,
} from './store-boat-paint';
import { GEAR_BOX_H, GEAR_BOX_W, paintStoreGear, STORE_GEAR_PAINTERS } from './store-gear-paint';
import { reliefReady } from './relief-queue';
import { dropPenScratch, type PenCtx } from './store-pen';

const PREFIX = 'tex-store-';
/** 描いている途中の Canvas の鍵の尾 */
const DRAFT = '~';

/** ストアの絵の鍵（pier・port・boat・thumb-gun_37mm …） */
export function storeKey(name: string): string {
  return PREFIX + name;
}

export type StoreArtJob = () => void;

/** 絵 1 枚: 鍵と、描く仕事の並び（1 つ 20 ms まで。もう描いてあれば空）と、描く前に要る元の絵を待つ口（1 回で 1 つ進めて、できれば真。戦闘の艦の絵・海の面） */
export interface StoreArtPiece {
  readonly key: string;
  readonly jobs: readonly StoreArtJob[];
  readonly wait?: () => boolean;
}

/** 描き手: 論理 px の ctx（倍率 k は掛けてある）を渡すと、描く仕事を並べて返す */
export type StoreArtSteps = (ctx: CanvasRenderingContext2D) => readonly StoreArtJob[];

/**
 * 絵 1 枚の仕事を作る（w・h は論理 px・k は 1 論理 px の画素数）。Canvas は 1 つ目の仕事が作り、最後の仕事が GPU へ上げて鍵を替える（描く仕事が 2 つ以上の大きい絵は、上げるだけの仕事を後ろに 1 つ足す＝
 * 描くのと上げるのを同じコマでしない）。番が来た時に鍵があれば何もしない（同じ部品を 2 つの艇が頼んでも、出ている絵を替えない＝古い GPU の絵が残らない）
 */
export function storePiece(scene: Phaser.Scene, name: string, w: number, h: number, k: number, steps: StoreArtSteps, count = 1): StoreArtPiece {
  const key = storeKey(name);
  const tx = scene.textures;
  if (tx.exists(key)) return { key, jobs: [] };
  let left: readonly StoreArtJob[] = [];
  const open = (): void => {
    if (tx.exists(key + DRAFT)) tx.remove(key + DRAFT); // 前の画面が描きかけたまま閉じた物
    if (tx.exists(key)) return; // 積んだ後に別の頼みが描いた
    const tex = tx.createCanvas(key + DRAFT, Math.ceil(w * k), Math.ceil(h * k));
    if (!tex) return;
    tex.context.scale(k, k);
    left = steps(tex.context);
  };
  const close = (): void => {
    if (!tx.exists(key + DRAFT)) return;
    (tx.get(key + DRAFT) as Phaser.Textures.CanvasTexture).refresh();
    tx.renameTexture(key + DRAFT, key);
  };
  const jobs: StoreArtJob[] = [];
  for (let i = 0; i < count; i++) {
    jobs.push(() => {
      if (i === 0) open();
      left[i]?.();
      if (i < count - 1) return;
      for (let j = count; j < left.length; j++) left[j]!(); // 数えた数より多ければ最後の仕事がまとめて（絵が欠けない）
      if (count === 1) close();
    });
  }
  if (count > 1) jobs.push(close);
  return { key, jobs };
}

/** 小さい絵を 1 つの仕事でまとめて描く（1 枚 2 ms までの物） */
export function storeTogether(pieces: readonly StoreArtPiece[]): StoreArtPiece[] {
  const jobs = pieces.flatMap((p) => p.jobs);
  return pieces.map((p, i) => ({ key: p.key, jobs: i === 0 && jobs.length > 0 ? [() => { for (const j of jobs) j(); }] : [] }));
}

/** 待っている物（鍵が全部そろったら show を 1 回） */
interface Waiter {
  readonly keys: readonly string[];
  readonly show: (fresh: boolean) => void;
}

export class StoreArtQueue {
  private readonly jobs: StoreArtJob[] = [];
  /** 元の絵を待っている物（頼んだ順・now の物が先。待っている間も、ほかの絵は先に描く） */
  private readonly waits: { readonly wait: () => boolean; readonly jobs: readonly StoreArtJob[]; readonly now: boolean }[] = [];
  private waiters: Waiter[] = [];
  /** 仕事が列に残っている絵の鍵（同じ絵を札と艇の両方が頼んでも 1 回だけ描く） */
  private readonly asked = new Set<string>();
  private listening = false;
  private dead = false;

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once('shutdown', this.destroy, this);
  }

  /** 仕事を積む（1 コマに 1 つ。now ＝ 残りの列の前へ割り込む＝押した品の大きい絵） */
  add(jobs: readonly StoreArtJob[], now = false): void {
    if (this.dead || jobs.length === 0) return;
    if (now) this.jobs.unshift(...jobs);
    else this.jobs.push(...jobs);
    this.listen(true);
  }

  /**
   * 絵を頼む: まだの絵の仕事を積み、全部描けたら show(true)。全部もうあれば今すぐ show(false)（薄くから出さない）。
   * show は後のコマで来る＝その間に別の品を選んでいれば、呼ぶ側が古い知らせを捨てる
   */
  want(pieces: StoreArtPiece | readonly StoreArtPiece[], show: (fresh: boolean) => void, now = false): void {
    const list = 'key' in pieces ? [pieces] : pieces;
    const fresh: StoreArtJob[] = [];
    for (const p of list) {
      if ((p.jobs.length === 0 && !p.wait) || this.asked.has(p.key)) continue;
      this.asked.add(p.key);
      const last = p.jobs[p.jobs.length - 1];
      const jobs = [...p.jobs.slice(0, -1), () => { last?.(); this.asked.delete(p.key); }];
      if (p.wait) this.waits.splice(now ? this.waits.filter((w) => w.now).length : this.waits.length, 0, { wait: p.wait, jobs, now });
      else fresh.push(...jobs);
    }
    this.add(fresh, now);
    if (this.waits.length > 0) this.listen(true);
    this.ready(list.map((p) => p.key), show);
  }

  /** 鍵が全部そろったら show（もうあれば今すぐ show(false)） */
  ready(keys: readonly string[], show: (fresh: boolean) => void): void {
    if (this.dead) return;
    if (this.has(keys)) show(false);
    else {
      this.waiters.push({ keys, show });
      if (!keys.every(reliefReady)) this.listen(true); // 裏の列（assets/relief-queue）が描き終わるのを見に行く
    }
  }

  /** 残っている仕事の数 */
  get left(): number {
    return this.jobs.length + this.waits.length;
  }

  /** 列を捨てる（シーンが閉じる時に自分で呼ぶ） */
  destroy(): void {
    this.dead = true;
    this.jobs.length = this.waits.length = 0;
    this.waiters = [];
    this.asked.clear();
    this.listen(false);
    this.scene.events.off('shutdown', this.destroy, this);
  }

  private has(keys: readonly string[]): boolean {
    for (const k of keys) if (!this.scene.textures.exists(k) || !reliefReady(k)) return false;
    return true;
  }

  private listen(on: boolean): void {
    if (on === this.listening) return;
    this.listening = on;
    if (on) this.scene.events.on('update', this.step, this);
    else this.scene.events.off('update', this.step, this);
  }

  /** 1 コマに 1 つ進め、鍵がそろった物へ知らせる（描ける絵が先。無ければ元の絵を 1 つ進める） */
  private step(): void {
    const job = this.jobs.shift();
    if (job) job();
    else if (this.waits.length > 0 && this.waits[0]!.wait()) this.jobs.push(...this.waits.shift()!.jobs);
    const done = this.waiters.filter((w) => this.has(w.keys));
    if (done.length > 0) {
      this.waiters = this.waiters.filter((w) => !done.includes(w));
      for (const w of done) w.show(true);
    }
    if (this.left === 0 && this.waiters.every((w) => w.keys.every(reliefReady))) this.listen(false);
  }
}

/** 形のある絵の細かさ（1 論理 px の画素数。端末の倍率そのまま） */
const SHARP_K = Math.max(1, RENDER_SCALE);

const CRATE = 'crate-';
/** 品の絵の名（描き手が無ければ種類の木箱）。ensureThumb・ensureBig に渡す */
export function storeArtId(a: Pick<StoreGearArt, 'art'>, cat: StoreCat): string {
  return a.art in STORE_GEAR_PAINTERS ? a.art : CRATE + cat;
}

/** 札と艇の上の絵・吊りの大きい絵の幅（論理 px。高さは 760 : 400 の箱の比） */
export const STORE_THUMB_W = 152;
export const STORE_BIG_W = 356;
function object(scene: Phaser.Scene, name: string, artId: string, w: number): StoreArtPiece {
  const u = w / GEAR_BOX_W;
  return storePiece(scene, name, w, GEAR_BOX_H * u, SHARP_K, (ctx) => [() => {
    ctx.scale(u, u);
    paintStoreGear(ctx, artId, artId.slice(CRATE.length) as StoreCat); // 種類は木箱の時だけ読む
  }]);
}

/** 札の絵（tex-store-thumb-…。艇の上の絵も同じ物を縮めて使う） */
export function ensureThumb(scene: Phaser.Scene, artId: string): StoreArtPiece {
  return object(scene, `thumb-${artId}`, artId, STORE_THUMB_W);
}

/** 大きい絵を頼んだ順（新しい物が先。作り直しをまたいで覚える） */
let bigs: string[] = [];
/** 吊りの大きい絵（tex-store-big-…）。今の品と前の品だけ残し、ほかは消す（まだ画面に出ている物は次の時まで残す） */
export function ensureBig(scene: Phaser.Scene, artId: string): StoreArtPiece {
  bigs = [artId, ...bigs.filter((id) => id !== artId)];
  const keep = bigs.slice(0, 2);
  for (const id of bigs.slice(2)) {
    const key = storeKey(`big-${id}`);
    if (!scene.textures.exists(key)) continue;
    if (shown(scene.children.list, key)) keep.push(id);
    else scene.textures.remove(key);
  }
  bigs = keep;
  const p = object(scene, `big-${artId}`, artId, STORE_BIG_W);
  // 描く番が来る前に 2 つ先の品へ移っていれば描かない（列に残った仕事が消した絵を作り直さない）
  return { key: p.key, jobs: p.jobs.map((job) => () => { if (bigs.includes(artId)) job(); }) };
}
/** この鍵の絵を出している物があるか（組の中も。押した時だけ呼ぶ） */
function shown(list: readonly Phaser.GameObjects.GameObject[], key: string): boolean {
  for (const o of list) {
    const g = o as { texture?: { key: string }; list?: readonly Phaser.GameObjects.GameObject[] };
    if (g.texture?.key === key || (g.list && shown(g.list, key))) return true;
  }
  return false;
}

/** 艇に重ねる魚雷（torp-long／short。大きさと基準の点は store-boat-parts の STORE_*_BOX） */
const TORPS: readonly StoreTorpLook[] = ['long', 'short'];
function boxed(scene: Phaser.Scene, name: string, b: StorePaintBox, paint: (ctx: PenCtx) => void): StoreArtPiece {
  return storePiece(scene, name, b.w, b.h, SHARP_K, (ctx) => [() => paint(ctx)]);
}
/** 図の艇（いつも同じ 1 隻）: boat・crew（金の縁の 2 人）と、torp-*・cut（開いた船腹）・dome（レーダーの覆い）。仕事は 2 つ */
export function ensureBoat(scene: Phaser.Scene): StoreArtPiece[] {
  return [
    boxed(scene, 'boat', STORE_BOAT_BOX, paintStoreBoat),
    ...storeTogether([
      boxed(scene, 'crew', STORE_CREW_BOX, paintStoreCrew),
      ...TORPS.map((look) => boxed(scene, `torp-${look}`, STORE_TORP_BOX, (ctx) => paintStoreTorp(ctx, look))),
      boxed(scene, 'cut', STORE_CUT_BOX, paintStoreHullCut),
      boxed(scene, 'dome', STORE_DOME_BOX, paintStoreDome),
    ]),
  ];
}

/** ストアの絵を全部消す（Title か編成の画面へ出る時の、シーンの shutdown で。物が消えた後） */
export function dropStoreTextures(scene: Phaser.Scene): void {
  for (const key of scene.textures.getTextureKeys()) if (key.startsWith(PREFIX)) scene.textures.remove(key);
  bigs = [];
  dropPenScratch();
}
