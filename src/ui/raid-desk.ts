// 殴り込みの出来事の記録（core/raid-events）→ 命令の板・上の 1 行・命中の印（v0.13.20）。前の版は 1 行を最新が上書きし、1 秒も出ない知らせが半分以上あった（乗っている隊への警告 2 つも消えた）。
// 決め: 乗っている隊への「照明弾！」「爆撃進路！ 転舵でかわせ」（ユーザーの決め U-A13）は命令の板だけが持つ専用の場所で、危険が過ぎるまで（core/raid-air の段。最短 1.5 秒）何も上書きしない。
// ほかは上の 1 行に 1 つ 1.6 秒は出し、待つのは 1 つだけ（新しくて大事な方）。旗艦と乗っている隊の命中・撃沈は印（ui/stamp）、護衛への不発は印が無いので行で。画面の外で沈んだ護衛は行で知らせる。悪い知らせも琥珀＝赤は乗っている隊への警告（板）と札と舵輪だけ。
// 始まりの 4.5 秒は面の名と全体方針（大事な知らせだけが割り込む）。乗っている隊が無くなって次の隊へ移った時は「第 N 隊 全滅 ・ 第 M 隊に乗った」と 1 つに言う。乗れる隊がもう無い夜（味方の艦だけが戦っている）は、その事をいつも出しておく。
// §7: 新しい出来事の時だけ文を組む。
import {
  RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_RUN_ME, RAID_EV_BOARD, RAID_EV_BOAT_SUNK, RAID_EV_ESCORT_DUD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_CALL, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_MANUAL,
  RAID_EV_SHOT_DOWN, raidEventIndex, type RaidEventLog,
} from '../core/raid-events';
import { RAID_EVENT_EN } from '../i18n/en/raid';
import { isEn, pick } from '../i18n/lang';
import { LINE_EVENT, LINE_GUIDE, LINE_NONE, LINE_URGENT, TONE_BAD, TONE_GOOD, TONE_PLAIN } from './line-level';
import { actRank, linePieces, joinPieces } from './line-split';
import { RAID_NO_SQUAD_JA, RAID_TONE_BAD, RAID_TONE_GOOD, raidEventJa, raidEventTone, raidHandoverJa } from './raid-lines';
import { raidEventEn } from './raid-lines-en';

const SHOW_S = 3.4;
const MIN_S = 1.6;
const INTRO_S = 4.5;
/** 警告の板を出しておく最短の秒（危険が一瞬で過ぎても読める） */
const WARN_MIN_S = 1.5;
/** 乗っている隊の最後の艇が沈んでからこの秒の内の乗り換えは、沈んだから移った。乗り換えは次のフレームに来るので、沈没だけの行はその間 待たせる（前の隊の「残り 0 隻」を、次の隊の画面で読ませない） */
const HANDOVER_S = 0.5;
const LOST_WAIT_S = 0.1;

/** 知らせの大事さ（待っている間に比べる）と、始まりの行に割り込める大事さ */
const weight = (kind: number): number => (kind === RAID_EV_FLAG_CALL ? 3 : kind === RAID_EV_LAUNCH || kind === RAID_EV_MANUAL || kind === RAID_EV_SHOT_DOWN || kind === RAID_EV_ESCORT_DUD ? 0 : raidEventTone(kind) === RAID_TONE_BAD ? 2 : 1);
const OVER_INTRO = 2;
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
  /** 今の行は始まりの行 */
  private intro = true;
  /** 最後の 1 隻を失ったばかりの隊（−1 は無い）と、それからの秒: すぐ続けて乗り換えたら（次のフレームに来る）、2 つを 1 つの知らせに */
  private lost = -1;
  private lostS = 0;
  /** 乗っている隊・沈没の行を待たせる残りの秒・次の行は前の行を待たない */
  private riding = 0;
  private waitS = 0;
  private urgent = false;

  /** onScreen は護衛 i が画面に写っているか（写っていれば撃沈は印が言う） */
  constructor(private readonly ev: RaidEventLog, private readonly onScreen: (ship: number) => boolean, intro: string) {
    this.line = intro;
    this.kind = LINE_EVENT;
  }

  /** danger は 1 爆撃進路か落下中・2 照明弾の光の中・0 なし（systems/raid-strike-feed の airDanger）・alone は乗れる隊がもう無い */
  update(dt: number, danger: number, alone = false): void {
    const { ev } = this;
    this.lostS += dt;
    if (this.lostS > HANDOVER_S) this.lost = -1;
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
    const idle = this.line === '' || this.kind === LINE_GUIDE;
    this.waitS -= dt;
    if (this.nextW >= 0 && this.waitS <= 0 && (idle || this.ageS >= (this.intro && this.nextW < OVER_INTRO ? INTRO_S : MIN_S))) {
      this.intro = false;
      this.line = this.nextText;
      this.tone = this.nextTone;
      this.kind = this.urgent ? LINE_URGENT : LINE_EVENT;
      this.urgent = false;
      this.nextW = -1;
      this.ageS = 0;
      this.leftS = SHOW_S;
    }
    if (this.leftS > 0) return;
    this.line = alone ? pick(RAID_NO_SQUAD_JA, RAID_EVENT_EN.noSquad) : '';
    this.kind = alone ? LINE_GUIDE : LINE_NONE;
    this.tone = TONE_PLAIN;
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
    if (kind === RAID_EV_FLAG_HIT || kind === RAID_EV_FLAG_SUNK || kind === RAID_EV_ESCORT_HIT) return; // 印が言う（ほかの隊が護衛に当てた分は爆発で分かる）
    if (kind === RAID_EV_ESCORT_SUNK && this.onScreen(b)) return;
    if (kind === RAID_EV_AIR_FLARE_ME || kind === RAID_EV_AIR_RUN_ME) return this.setWarn(kind === RAID_EV_AIR_RUN_ME ? 1 : this.warn === 1 ? 1 : 2);
    if (kind === RAID_EV_BOARD) this.riding = a;
    if (kind === RAID_EV_BOARD && this.seq === 1) return; // 始まりの「第 1 隊に乗った」は面の名に譲る
    if (kind === RAID_EV_BOAT_SUNK && b === 0 && a === this.riding) {
      this.lost = a;
      this.lostS = 0;
      this.waitS = LOST_WAIT_S;
    }
    if (kind === RAID_EV_BOARD && this.lost >= 0) {
      // 乗っていた隊が無くなって移った: 画面が別の所へ動いた訳なので、待たせずに出す（沈没の知らせはこの文が言う）
      this.ageS = INTRO_S;
      this.nextW = 3;
      this.nextText = isEn() ? RAID_EVENT_EN.handover(this.lost + 1, a + 1) : raidHandoverJa(this.lost, a);
      this.nextTone = TONE_BAD;
      this.lost = -1;
      this.waitS = 0;
      this.urgent = true;
      return;
    }
    const w = weight(kind);
    if (w < this.nextW) return;
    this.nextW = w;
    this.nextText = textOf(kind, a, b);
    const tone = raidEventTone(kind);
    this.nextTone = tone === RAID_TONE_GOOD ? TONE_GOOD : tone === RAID_TONE_BAD ? TONE_BAD : TONE_PLAIN;
  }
}
