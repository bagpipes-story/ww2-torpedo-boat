// 艦と艇の絵を焼く仕事の列（Boot の間に全部は焼かない）: Boot は鍵と大きさだけの空の絵を作って仕事を積み（reliefLater.on）、Title と出撃準備の間に 1 フレームに 1 つずつ進める（1 隻 5 つ）。
// 戦う画面（任務・殴り込み）は始めに finishRelief で残りを済ませる＝ふつうは何も残っていない。編成の画面とストアは全部を待たず、自分の出す艦だけを列の前へ出して（hurry）、できた物から出す
// （開いた瞬間に 0.4〜0.8 秒止まらない。待つ口は assets/store-art-queue の wait）。
// 作業の配列（relief-field の scratch）は 1 隻ずつ使い回すので、1 隻の仕事の途中に別の艦を挟まない。Phaser に依らない・乱数なし・世界は読まない。
import { releaseScratch } from './relief-field';
import type { Steps } from './steps';

/** 仕事 1 つ。Steps を返す仕事は、さらに 1 切れずつ進む（大きな砲台の絵。v0.13.17） */
export type ReliefStep = () => void | Steps;
/** 真の間は積むだけ（Boot の create の間と、lateRelief の中だけ真） */
export const reliefLater = { on: false };
interface Work { readonly key: string; readonly steps: readonly ReliefStep[]; at: number; gen: Steps | null }
/** 残っている艦（先頭だけが途中のことがある） */
const list: Work[] = [];

/** 1 隻ぶんの仕事（key は絵の鍵）: 後で（reliefLater）か、今すぐ */
export function runRelief(key: string, steps: readonly ReliefStep[]): void {
  if (reliefLater.on) {
    list.push({ key, steps, at: 0, gen: null });
    return;
  }
  while (begun()) stepRelief(); // 途中の 1 隻だけ先に済ませる
  const old = list.findIndex((w) => w.key === key);
  if (old >= 0) list.splice(old, 1); // 同じ絵の描き直し（任務ごとの敵機）: 前の仕事は要らない
  for (const s of steps) {
    const g = s();
    if (g) while (!g.next().done);
  }
}
/** 先頭の 1 隻が途中か（作業の配列を使っている） */
const begun = (): boolean => list.length > 0 && (list[0]!.at > 0 || list[0]!.gen !== null);

/** 仕事を積むだけにして f を呼ぶ（編成の画面とストアが、まだ無い艦の絵を頼む） */
export function lateRelief(f: () => void): void {
  const was = reliefLater.on;
  reliefLater.on = true;
  f();
  reliefLater.on = was;
}

/** 1 つ進める。残りがあれば真 */
export function stepRelief(): boolean {
  const w = list[0];
  if (w === undefined) return false;
  w.gen ??= w.steps[w.at]!() ?? null;
  if (w.gen === null || w.gen.next().done) {
    w.gen = null;
    w.at++;
  }
  if (w.at >= w.steps.length) list.shift();
  if (list.length > 0) return true;
  releaseScratch();
  return false;
}

/** 絵 key の中身ができているか（仕事が残っていない） */
export function reliefReady(key: string): boolean {
  for (const w of list) if (w.key === key) return false;
  return true;
}

/** 絵 key を先に: 途中の 1 隻のすぐ後ろへ出して 1 つ進める。戻りはできたか */
export function stepReliefOf(key: string): boolean {
  const i = list.findIndex((w) => w.key === key);
  if (i < 0) return true;
  const to = begun() ? 1 : 0;
  if (i > to) list.splice(to, 0, ...list.splice(i, 1));
  stepRelief();
  return reliefReady(key);
}

/** 絵 key の仕事を捨てる（別の任務を選んだ。途中でもよい: 作業の配列は次の絵が始めに埋め直す） */
export function cancelRelief(key: string): void {
  const i = list.findIndex((w) => w.key === key);
  if (i < 0) return;
  list.splice(i, 1);
  if (list.length === 0) releaseScratch();
}

/** 残りを全部済ませる */
export function finishRelief(): void {
  while (stepRelief());
}
