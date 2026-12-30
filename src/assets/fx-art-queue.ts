// 起動の後に作る絵の 1 本の列（v0.13.16）: 海の面 → 艦と艇の絵（assets/relief-queue に積んだ仕事）→ 水と光の束 → 火と煙の束 → 艦の焼け跡。全部で約 1 秒かかる＝1 コマで作ると止まって見えるので、起動の後は画面の裏で 1 コマに artBudgetMs まで進める
// （Phaser の poststep＝Title・出撃準備・編成・ストアのどの画面でも続く。並んだ 2 本の列が同じコマに仕事を重ねない）。作り終える前に出撃した時と ?debug の直行だけ、残りを世界を作る所（画面の切り替えの裏）で作り切る。
// 新しい束は PARTS に 1 行足す（has＝もうあるか・work＝1 回の next が数 ms の仕事の列）。テクスチャはページの間残る。
import type Phaser from 'phaser';
import { artBudgetMs } from '../config/fx-queue-config';
import { DEBUG_ENABLED } from '../config/game-config';
import { fireArtWork, hasFireArt } from './fire-atlas';
import { hasHudArt, hudArtWork } from './hud-atlas';
import { ensureMenuSeaArt } from './raid-menu-sea-art';
import { finishRelief, stepRelief } from './relief-queue';
import { hasShipDamageArt, shipDamageWork } from './ship-damage-art';
import { ensureSeaRelief, hasWaterArt, stepSeaRelief, waterArtWork } from './water-art';

/** このコマのほかの仕事がこの ms を超えていれば休む・続けて休む上限のコマ数 */
const FX_ART_BUSY_MS = 14;
const FX_ART_RESTS = 3;

interface ArtPart {
  has(game: Phaser.Game): boolean;
  work(game: Phaser.Game): Generator<void>;
}
const PARTS: readonly ArtPart[] = [
  { has: hasHudArt, work: hudArtWork }, // 戦闘の計器の 1 枚（v0.13.20）
  { has: hasWaterArt, work: waterArtWork },
  { has: hasFireArt, work: fireArtWork },
  { has: hasShipDamageArt, work: shipDamageWork },
];

let job: Generator<void> | null = null;
let doneFor: Phaser.Game | null = null;
/** 作るのにかかった ms・仕事の数・一番長い仕事（?debug の測り。window.__fxArt） */
export const fxArtStats = { ms: 0, steps: 0, worstMs: 0, ensuredMs: 0 };

function* everything(game: Phaser.Game): Generator<void> {
  ensureMenuSeaArt(game); // 編成の画面の航跡と探照灯（小さい 2 枚）
  yield;
  while (stepSeaRelief(game)) yield; // 海と艦艇が先（編成の画面とストアも読む。急ぐ画面は自分の分を先に進める＝ここは残りを通るだけ）
  while (stepRelief()) yield;
  for (const p of PARTS) if (!p.has(game)) yield* p.work(game);
}

/** 仕事を 1 つ進める（もう全部あれば false） */
export function stepFxArt(game: Phaser.Game): boolean {
  if (doneFor === game) return false;
  if (!job) job = everything(game);
  const t0 = performance.now();
  const r = job.next();
  const ms = performance.now() - t0;
  fxArtStats.ms += ms;
  fxArtStats.steps++;
  fxArtStats.worstMs = Math.max(fxArtStats.worstMs, ms);
  if (r.done) {
    doneFor = game;
    job = null;
  }
  return !r.done;
}

/** 列がもう済んでいるか（選択画面の先回り systems/title-bake が待つ） */
export const fxArtDone = (game: Phaser.Game): boolean => doneFor === game;

/** Boot の終わり: 画面の裏で作り始める（終われば外す） */
export function startFxArt(game: Phaser.Game): void {
  if (DEBUG_ENABLED) (window as unknown as Record<string, unknown>)['__fxArt'] = fxArtStats;
  let began = 0;
  let rests = 0;
  const begin = (): void => {
    began = performance.now();
  };
  const tick = (): void => {
    const t0 = performance.now();
    // 画面を開いた瞬間など、もう重いコマには重ねない（続けて休むのは FX_ART_RESTS コマまで＝遅い端末でも必ず進む）
    if (t0 - began > FX_ART_BUSY_MS && rests < FX_ART_RESTS) {
      rests++;
      return;
    }
    rests = 0;
    const budget = artBudgetMs(game.loop?.rawDelta ?? 0);
    do {
      if (!stepFxArt(game)) {
        game.events.off('prestep', begin);
        game.events.off('poststep', tick);
        return;
      }
    } while (performance.now() - t0 < budget);
  };
  game.events.on('prestep', begin);
  game.events.on('poststep', tick);
}

/** 戦う画面（任務・殴り込み）の始め: 海の面と艦艇の絵の残りを済ませる（ふつうは Title と出撃準備の間に済んでいる。編成の画面とストアは全部を待たず、出す物だけを assets/store-art-queue の wait で待つ） */
export function ensureScreenArt(game: Phaser.Game): void {
  ensureSeaRelief(game);
  finishRelief();
}

/** 世界を作る所: 残りを全部作る（もうできていれば何もしない） */
export function ensureFxArt(scene: Phaser.Scene): void {
  const game = scene.sys?.game;
  if (!game?.textures || doneFor === game || PARTS.every((p) => p.has(game))) return;
  const t0 = performance.now();
  while (stepFxArt(game)) { /* 残りを続けて */ }
  fxArtStats.ensuredMs += performance.now() - t0;
}
