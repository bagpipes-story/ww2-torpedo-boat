// 艦と艇の絵を焼く仕事の列（Boot の間に全部は焼かない）: Boot は鍵と大きさだけの空の絵を作って仕事を積み（reliefLater.on）、Title と出撃準備の間に 1 フレームに 1 つずつ進める（1 隻 4 つ）。
// 絵が要る画面（任務・殴り込み・編成・ストア）は始めに finishRelief で残りを済ませる＝ふつうは何も残っていない。列の外（殴り込みの艦など）で焼く時は、先に列を済ませてからその場で焼く。
// 作業の配列（relief-field の scratch）は 1 隻ずつ使い回すので、仕事は必ず積んだ順。Phaser に依らない・乱数なし・世界は読まない。
import { releaseScratch } from './relief-field';

export type ReliefStep = () => void;
/** 真の間は積むだけ（Boot の create の間だけ真） */
export const reliefLater = { on: false };
const steps: ReliefStep[] = [];
let at = 0;

/** 1 隻ぶんの仕事: 後で（Boot）か、今すぐ */
export function runRelief(work: readonly ReliefStep[]): void {
  if (reliefLater.on) {
    steps.push(...work);
    return;
  }
  finishRelief();
  for (const s of work) s();
}

/** 1 つ進める。残りがあれば真 */
export function stepRelief(): boolean {
  if (at < steps.length) steps[at++]!();
  if (at < steps.length) return true;
  if (steps.length > 0) {
    steps.length = at = 0;
    releaseScratch();
  }
  return false;
}

/** 残りを全部済ませる */
export function finishRelief(): void {
  while (stepRelief());
}
