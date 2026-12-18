// 殴り込みモード（v0.10.1 S1b。CLAUDE.md §2「殴り込みモード」の設計の既定「届いた面を保存・負けた面はやり直せる」）の面の進みと編成の覚え: localStorage の night-hunters.raid の
// 1 つの JSON の形（systems/raid-storage が読み書き）・壊れた値を既定へ寄せる読み・勝った夜の進み（勝った面の次の面が開く）・出撃の選びの覚え。
// 編成の画面の手持ち（何も買っていない手持ちは data の player.squads_start 隊・駆逐艦 0。v0.10.2 からストアの味方の品の分を足す＝core/raid-allies）と初めの選び（初めての出撃は手持ちの全戦力・
// 2 回目からは前の選びを手持ちの内へ。v0.10.2: 前の出撃で手持ちの全部を選んでいた項目は、買い足した後は今の手持ちの全部へ＝買った味方がすぐ編成に入る）も。
// v0.10.3: 編成の画面の「装備: デフォルト／カスタム」の選び（loadout。任務の Briefing の選び＝ストアの保存の mode とは別に覚える。初めはカスタム）。
// v0.13.1 S1（ユーザーの要望「4隻を1隻ずつスロットで管理するようにしてください」）: 駆逐艦の数の代わりに選んだドック（docks＝ビット 0 が第 1 ドック）を覚える。
//   ドックは前から順に配備する（ストアの駆逐艦 N 番艦＝第 N ドック。前の品の鎖）ので、持っているドックはいつも第 1〜n ドック（ビットは raidDockMask(n)）。
//   前の版の保存（destroyers＝駆逐艦の数 n）は第 1〜n ドックへ読み替える。書く時は前の版のために destroyers（選んだドックの数）も書く。
// Phaser 非依存・window を読まない・乱数なし（tests/raid-progress）。
import type { RaidRules } from './raid-data';

/** 編成の画面の「装備」の選び（v0.10.3。custom＝ストアの艇の装備のうち殴り込みで効く品を当てる） */
export type RaidLoadout = 'default' | 'custom';

/** 届いた面と最後の出撃の選び（編成の画面の初めの値） */
export interface RaidProgress {
  /** 届いた面（編成の画面で選べる一番先の面。1 から。面を勝つと次の面が開く＝ユーザーの決め U-A4） */
  readonly reached: number;
  /** 最後に出撃した面・全体方針の語・隊の数・選んだドック（v0.13.1 S1。ビット 0 が第 1 ドック。編成の画面の初めの値。手持ちと届いた面の範囲へは画面が収める） */
  readonly stage: number;
  readonly doctrine: string;
  readonly squads: number;
  readonly docks: number;
  /** 出撃したことがある（無ければ編成の画面は手持ちの全戦力から始める） */
  readonly chosen: boolean;
  /** 最後に出撃した時の手持ち（v0.10.2。全部を選んでいた項目は買い足した後に今の手持ちの全部へ。v0.10.1 の保存には無い＝その頃の手持ちは 1 隊・駆逐艦 0 しか無かった）。ownedDestroyers は配備していたドックの数 */
  readonly ownedSquads: number;
  readonly ownedDestroyers: number;
  /** 「装備」の選び（v0.10.3。無い保存はカスタム＝殴り込みには杯や記録の形が無く、デフォルトを選ぶ理由が薄い） */
  readonly loadout: RaidLoadout;
}

/** 何も保存していない端末（1 面だけ・自動・1 隊・駆逐艦なし・まだ選んでいない） */
export const RAID_PROGRESS_DEFAULT: RaidProgress = { reached: 1, stage: 1, doctrine: 'auto', squads: 1, docks: 0, chosen: false, ownedSquads: 1, ownedDestroyers: 0, loadout: 'custom' };

/** ドックのビットの上限（保存の値が壊れていても膨らまない。data の destroyers_max は 4） */
export const RAID_DOCK_BITS = 16;

/** 第 1〜n ドックのビット（n が 0 以下なら 0） */
export function raidDockMask(n: number): number {
  const k = Math.min(RAID_DOCK_BITS, Math.max(0, Math.floor(n)));
  return k === 0 ? 0 : (1 << k) - 1;
}

/** ビットの数（選んだドックの数） */
export function raidDockCount(mask: number): number {
  let n = 0;
  for (let k = 0; k < RAID_DOCK_BITS; k++) if (mask & (1 << k)) n++;
  return n;
}

/** ビットからドックの番号（1 から・昇順。出撃の値の docks へ。呼ぶのは出撃の時だけ） */
export function raidDocksOf(mask: number): number[] {
  const out: number[] = [];
  for (let k = 0; k < RAID_DOCK_BITS; k++) if (mask & (1 << k)) out.push(k + 1);
  return out;
}

/** 面の数の上限（6 面からの伸びは data に終わりが無い。保存の値が壊れていても画面の数が膨らまないための天井） */
export const RAID_STAGE_CAP = 999;

/** 形の版（変えた時に古い保存を読み替えるため） */
const VERSION = 1;

function intIn(v: unknown, lo: number, hi: number, fallback: number): number {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : fallback;
}

/** 保存の文字列から（無い・壊れた・形の違う値はその項目だけ既定。届いた面より先の面は届いた面へ） */
export function parseRaidProgress(json: string | null): RaidProgress {
  if (json === null) return RAID_PROGRESS_DEFAULT;
  let o: unknown;
  try {
    o = JSON.parse(json);
  } catch {
    return RAID_PROGRESS_DEFAULT;
  }
  if (typeof o !== 'object' || o === null || Array.isArray(o)) return RAID_PROGRESS_DEFAULT;
  const r = o as Record<string, unknown>;
  const d = RAID_PROGRESS_DEFAULT;
  const reached = intIn(r['reached'], 1, RAID_STAGE_CAP, d.reached);
  // v0.13.1 S1: docks が無い前の版の保存は destroyers（駆逐艦の数 n）を第 1〜n ドックへ
  const docks = intIn(r['docks'], 0, raidDockMask(RAID_DOCK_BITS), -1);
  return {
    reached,
    stage: Math.min(reached, intIn(r['stage'], 1, RAID_STAGE_CAP, d.stage)),
    doctrine: typeof r['doctrine'] === 'string' && r['doctrine'] !== '' ? r['doctrine'] : d.doctrine,
    squads: intIn(r['squads'], 1, 99, d.squads),
    docks: docks >= 0 ? docks : raidDockMask(intIn(r['destroyers'], 0, 99, 0)),
    chosen: r['chosen'] === true,
    ownedSquads: intIn(r['ownedSquads'], 1, 99, d.ownedSquads),
    ownedDestroyers: intIn(r['ownedDestroyers'], 0, 99, d.ownedDestroyers),
    loadout: r['loadout'] === 'default' ? 'default' : 'custom',
  };
}

/** 保存の文字列へ */
export function serializeRaidProgress(p: RaidProgress): string {
  return JSON.stringify({
    v: VERSION, reached: p.reached, stage: p.stage, doctrine: p.doctrine, squads: p.squads, docks: p.docks, destroyers: raidDockCount(p.docks), chosen: p.chosen, ownedSquads: p.ownedSquads,
    ownedDestroyers: p.ownedDestroyers, loadout: p.loadout,
  });
}

/** 勝った夜の進み: stage を勝てば stage + 1 まで届く（届いていた面より先が開いた時だけ opened） */
export function raidProgressAfterWin(p: RaidProgress, stage: number): { readonly progress: RaidProgress; readonly opened: boolean } {
  const next = Math.min(RAID_STAGE_CAP, Math.max(1, Math.floor(stage)) + 1);
  if (next <= p.reached) return { progress: p, opened: false };
  return { progress: { ...p, reached: next }, opened: true };
}

/** 出撃の選び（docks は選んだドックのビット）とその時の手持ち・「装備」の選び（v0.10.3。省けば今の選びのまま）を覚える（届いた面は変えない） */
export function raidProgressWithChoice(p: RaidProgress, stage: number, doctrine: string, squads: number, docks: number, owned: RaidOwned, loadout: RaidLoadout = p.loadout): RaidProgress {
  return { ...p, stage: Math.min(p.reached, Math.max(1, Math.floor(stage))), doctrine, squads, docks, chosen: true, ownedSquads: owned.squads, ownedDestroyers: owned.destroyers, loadout };
}

/** 編成の画面の手持ち（隊・駆逐艦） */
export interface RaidOwned {
  readonly squads: number;
  readonly destroyers: number;
}

/**
 * 手持ち: bought（ストアの味方の品を足した手持ち＝core/raid-allies の raidOwnedFromAllies。何も買っていなければ data の player.squads_start 隊・駆逐艦 0）。
 * debugOwn（?debug&raidown の [隊, 駆逐艦]。NaN の項目は bought のまま）は data の上限の内へ
 */
export function raidOwnedOf(rules: RaidRules, debugOwn: readonly [number, number], bought: RaidOwned): RaidOwned {
  const clampInt = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, Math.floor(v)));
  return {
    squads: Number.isFinite(debugOwn[0]) ? clampInt(debugOwn[0], 1, rules.player.squadsMax) : bought.squads,
    destroyers: Number.isFinite(debugOwn[1]) ? clampInt(debugOwn[1], 0, rules.allies.destroyersMax) : bought.destroyers,
  };
}

/** 編成の画面の選び（docks は選んだドックのビット） */
export interface RaidMenuChoice {
  readonly stage: number;
  readonly doctrine: string;
  readonly squads: number;
  readonly docks: number;
}

/**
 * 編成の画面の初めの選び: 面は前の面（届いた面の内）・方針は前の方針（data の enabled に無ければ自動、自動も無ければ先頭）・
 * 隊は出撃したことがあれば前の数を手持ちの内へ（v0.10.2: 前の出撃でその時の手持ちの全部を選んでいた項目は今の手持ちの全部＝買い足した味方がすぐ入る）、無ければ手持ちの全部。
 * ドック（v0.13.1 S1）も同じ: 前の出撃でその時に配備していたドックをみな選んでいたら今配備しているドックの全部・そうでなければ前に選んだドックのうち今配備しているもの・初めては全部
 */
export function raidMenuInitial(p: RaidProgress, owned: RaidOwned, enabled: readonly string[]): RaidMenuChoice {
  const doctrine = enabled.includes(p.doctrine) ? p.doctrine : enabled.includes('auto') ? 'auto' : (enabled[0] ?? 'auto');
  const pick = (chose: number, had: number, now: number, lo: number): number => (!p.chosen || chose >= had ? now : Math.min(now, Math.max(lo, chose)));
  const nowDocks = raidDockMask(owned.destroyers);
  const hadDocks = raidDockMask(p.ownedDestroyers);
  return {
    stage: Math.min(p.reached, Math.max(1, p.stage)),
    doctrine,
    squads: pick(p.squads, p.ownedSquads, owned.squads, 1),
    docks: !p.chosen || (p.docks & hadDocks) === hadDocks ? nowDocks : p.docks & nowDocks,
  };
}

/** 夜の終わりの面の進み（結果の板の 1 行と「次の面へ」。systems/raid-storage の recordRaidNight が作る） */
export interface RaidEndNote {
  readonly won: boolean;
  /** この夜の面と、記録の後の届いた面 */
  readonly stage: number;
  readonly reached: number;
  /** この夜の勝ちで次の面が開いた */
  readonly opened: boolean;
  /** ?debug の上書きの写し（保存しない） */
  readonly memory: boolean;
  /** 保存できなかった（プライベートブラウズ・容量）。写しと、書かなかった夜は false */
  readonly saveFailed: boolean;
}

/** 「次の面へ」が押せるか（次の面まで届いている） */
export function raidNextOpen(note: RaidEndNote): boolean {
  return note.stage + 1 <= note.reached;
}
