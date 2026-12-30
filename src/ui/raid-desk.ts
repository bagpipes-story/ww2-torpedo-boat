// 殴り込みの出来事の記録（core/raid-events）→ 命令の板・上の 1 行・命中の印（v0.13.20）。前の版は 1 行を最新が上書きし、1 秒も出ない知らせが半分以上あった（乗っている隊への警告 2 つも消えた）。
// 決め: 乗っている隊への「照明弾！」「爆撃進路！ 転舵でかわせ」（ユーザーの決め U-A13）は命令の板だけが持つ専用の場所で、危険が過ぎるまで（core/raid-air の段。最短 1.5 秒）何も上書きしない。
// ほかは上の 1 行に 1 つ 1.6 秒は出し、待つのは 1 つだけ（新しくて大事な方）。旗艦と乗っている隊の命中・撃沈は印（ui/stamp）。画面の外で沈んだ護衛は行で知らせる。始まりの 4 秒は面の名と全体方針。悪い知らせも琥珀＝赤は乗っている隊への警告（板）と札と舵輪だけ。
// §7: 新しい出来事の時だけ文を組む。
import {
  RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_RUN_ME, RAID_EV_BOARD, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_CALL, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_MANUAL,
  RAID_EV_SHOT_DOWN, raidEventIndex, type RaidEventLog,
} from '../core/raid-events';
import { isEn } from '../i18n/lang';
import { LINE_EVENT, LINE_NONE, TONE_GOOD, TONE_PLAIN, TONE_SLOW } from './line-level';
import { actRank, linePieces, joinPieces } from './line-split';
import { RAID_TONE_BAD, RAID_TONE_GOOD, raidEventJa, raidEventTone } from './raid-lines';
import { raidEventEn } from './raid-lines-en';

const SHOW_S = 3.4;
const MIN_S = 1.6;
const INTRO_S = 4.5;
/** 警告の板を出しておく最短の秒（危険が一瞬で過ぎても読める） */
const WARN_MIN_S = 1.5;

/** 知らせの大事さ（待っている間に比べる） */
const weight = (kind: number): number => (kind === RAID_EV_FLAG_CALL ? 3 : kind === RAID_EV_LAUNCH || kind === RAID_EV_MANUAL || kind === RAID_EV_SHOT_DOWN ? 0 : raidEventTone(kind) === RAID_TONE_BAD ? 2 : 1);
const textOf = (kind: number, a: number, b: number): string => (isEn() ? raidEventEn(kind, a, b) : raidEventJa(kind, a, b));

export class RaidDesk {
  /** 命令の板 */
  act = '';
  why = '';
  readonly red = true;
  /** 上の 1 行 */
  line = '';
  kind = LINE_NONE;
  tone = TONE_PLAIN;
  private seq = 0;
  private leftS = INTRO_S;
  private ageS = 0;
  private warn = 0;
  private warnS = 0;
  private nextText = '';
  private nextTone = TONE_PLAIN;
  private nextW = -1;

  /** onScreen は護衛 i が画面に写っているか（写っていれば撃沈は印が言う） */
  constructor(private readonly ev: RaidEventLog, private readonly onScreen: (ship: number) => boolean, intro: string) {
    this.line = intro;
    this.kind = LINE_EVENT;
  }

  /** danger は 1 爆撃進路か落下中・2 照明弾の光の中・0 なし（systems/raid-strike-feed の airDanger） */
  update(dt: number, danger: number): void {
    const { ev } = this;
    for (; this.seq < ev.seq; ) {
      this.seq++;
      const i = raidEventIndex(ev, this.seq);
      if (i >= 0) this.take(ev.kind[i]!, ev.a[i]!, ev.b[i]!);
    }
    this.warnS -= dt;
    // 危険の間は段がそのまま板を決める。爆撃進路が照明弾に勝つ
    const w = danger === 1 || (this.warn === 1 && this.warnS > 0) ? 1 : danger === 2 || (this.warn === 2 && this.warnS > 0) ? 2 : 0;
    if (w !== this.warn || (w !== 0 && this.act === '')) this.setWarn(w);
    this.ageS += dt;
    this.leftS -= dt;
    if (this.nextW >= 0 && (this.line === '' || this.ageS >= MIN_S)) {
      this.line = this.nextText;
      this.tone = this.nextTone;
      this.kind = LINE_EVENT;
      this.nextW = -1;
      this.ageS = 0;
      this.leftS = SHOW_S;
    }
    if (this.leftS <= 0 && this.line !== '') {
      this.line = '';
      this.kind = LINE_NONE;
    }
  }

  private setWarn(w: number): void {
    this.warn = w;
    if (w === 0) {
      this.act = this.why = '';
      return;
    }
    this.warnS = WARN_MIN_S;
    const p = linePieces(textOf(w === 1 ? RAID_EV_AIR_RUN_ME : RAID_EV_AIR_FLARE_ME, 0, 0));
    const k = Math.max(0, p.findIndex((s) => actRank(s) < 9));
    this.act = p[k] ?? '';
    this.why = joinPieces(p.filter((_, n) => n !== k));
  }

  private take(kind: number, a: number, b: number): void {
    if (kind === RAID_EV_FLAG_HIT || kind === RAID_EV_FLAG_SUNK || kind === RAID_EV_ESCORT_HIT || kind === RAID_EV_ESCORT_DUD) return; // 印が言う（ほかの隊が護衛に当てた分は爆発で分かる）
    if (kind === RAID_EV_ESCORT_SUNK && this.onScreen(b)) return;
    if (kind === RAID_EV_AIR_FLARE_ME || kind === RAID_EV_AIR_RUN_ME) return this.setWarn(kind === RAID_EV_AIR_RUN_ME ? 1 : this.warn === 1 ? 1 : 2);
    if (kind === RAID_EV_BOARD && this.seq === 1) return; // 始まりの「第 1 隊に乗った」は面の名に譲る
    const w = weight(kind);
    if (w < this.nextW) return;
    this.nextW = w;
    this.nextText = textOf(kind, a, b);
    const tone = raidEventTone(kind);
    this.nextTone = tone === RAID_TONE_GOOD ? TONE_GOOD : tone === RAID_TONE_BAD ? TONE_SLOW : TONE_PLAIN;
  }
}
