// 殴り込みモード（v0.10.1 S1b）の面の進みの保存: localStorage の鍵 night-hunters.raid（core/raid-progress の 1 つの JSON＝届いた面と最後の出撃の選び）。
// 書くのは出撃（編成の画面の「出撃」で選びを覚える）と夜の終わり（勝った時だけ届いた面を進める）の 1 回ずつ（update では触らない。§7）。読めない・書けない（プライベートブラウズ・容量・無効）時は
// 既定（1 面だけ）のまま／覚えないだけで、例外を外へ出さない（store-storage・progress-storage と同じ作法）。
// ?debug の殴り込みの上書き（&raid=<面> の直行・&raidopen・&raidown・&raidreached。config/debug-raid の DEBUG_RAID_MEMORY）では Boot が enableRaidMemory を 1 回呼び、ページを閉じるまでの写しを読み書きする
// （localStorage は書かない＝試しの全戦力の勝ちで本当の進みが開かない。?debug&points の財布の写しと同じ考え）。
// iOS の注意: Safari とホーム画面のアプリ（PWA）は保存場所が別＝届いた面も別。window を読まない（config/game-config を import しない＝tests が node で読める）。
import { raidClearedStage } from '../core/raid-eras';
import { parseRaidProgress, raidProgressAfterWin, raidProgressReached, raidProgressWithChoice, serializeRaidProgress, type RaidEndNote, type RaidOwned, type RaidProgress } from '../core/raid-progress';

const RAID_KEY = 'night-hunters.raid';

/** ?debug の写し（null なら localStorage） */
let memory: string | null = null;

/**
 * Boot が 1 回（?debug の殴り込みの上書きの時だけ）: 保存の値から写しを始める（保存は変えない）。
 * reached（v0.14.0。?debug&raidreached=N）は写しの届いた面だけを替える＝N−1 面まで勝った端末の編成の画面とストアを試す（NaN は保存のまま）
 */
export function enableRaidMemory(reached = NaN): void {
  memory = null;
  const p = loadRaidProgress();
  memory = serializeRaidProgress(Number.isFinite(reached) ? raidProgressReached(p, reached) : p);
}

/** tests: 写しをやめる */
export function clearRaidMemory(): void {
  memory = null;
}

/** 写しで動いているか（結果の板の「試し（保存しない）」） */
export function raidMemoryOn(): boolean {
  return memory !== null;
}

function getItem(): string | null {
  if (memory !== null) return memory;
  try {
    return globalThis.localStorage?.getItem(RAID_KEY) ?? null;
  } catch {
    return null;
  }
}

/** 書けたら true（localStorage が無い・投げた → false） */
function setItem(value: string): boolean {
  if (memory !== null) {
    memory = value;
    return true;
  }
  try {
    const s = globalThis.localStorage;
    if (!s) return false;
    s.setItem(RAID_KEY, value);
    return true;
  } catch {
    return false;
  }
}

/** 届いた面と最後の選び（読めなければ既定） */
export function loadRaidProgress(): RaidProgress {
  return parseRaidProgress(getItem());
}

/** 勝った一番先の面（ストアの時代の品が交換できるか。v0.14.0。core/raid-eras の raidClearedStage） */
export function loadRaidCleared(): number {
  return raidClearedStage(loadRaidProgress().reached);
}

/** 出撃の選び（docks は選んだドックのビット。v0.13.1 S1）とその時の手持ち（v0.10.2）を覚える（編成の画面の「出撃」で 1 回）。書けたら true */
export function recordRaidChoice(stage: number, doctrine: string, squads: number, docks: number, owned: RaidOwned): boolean {
  return setItem(serializeRaidProgress(raidProgressWithChoice(loadRaidProgress(), stage, doctrine, squads, docks, owned)));
}

/** 夜の終わりに 1 回: 勝てば届いた面を進める（次の面が開いた時だけ書く）。結果の板の面の進みの材料を返す */
export function recordRaidNight(stage: number, won: boolean): RaidEndNote {
  const p = loadRaidProgress();
  const mem = memory !== null;
  if (!won) return { won, stage, reached: p.reached, opened: false, memory: mem, saveFailed: false };
  const r = raidProgressAfterWin(p, stage);
  const saved = r.opened ? setItem(serializeRaidProgress(r.progress)) : true;
  return { won, stage, reached: r.progress.reached, opened: r.opened, memory: mem, saveFailed: !saved };
}
