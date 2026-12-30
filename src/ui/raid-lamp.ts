// 殴り込みの出来事の記録（core/raid-events）→ 下の知らせの窓と命中の印（v0.13.20）。前の版は 1 行を最新が上書きし、1 秒も出ない知らせが半分以上あった（乗っている隊への警告 2 つも消えた）。
// 決め: 乗っている隊への「照明弾！」「爆撃進路！ 転舵でかわせ」（ユーザーの決め U-A13）は専用の段で、ほかの出来事に替えられない。ほかは 1 つ 1.6 秒は出し、待つのは 1 つだけ（新しくて大事な方）。
// 旗艦と護衛の命中・撃沈は大きい印（ui/stamp）で、窓の行にはしない。始まりの 4 秒は面の名と全体方針。§7: 新しい出来事の時だけ文を組む。
import {
  RAID_EV_AIR_FLARE_ME, RAID_EV_AIR_RUN_ME, RAID_EV_BOARD, RAID_EV_ESCORT_HIT, RAID_EV_ESCORT_SUNK, RAID_EV_FLAG_CALL, RAID_EV_FLAG_HIT, RAID_EV_FLAG_SUNK, RAID_EV_LAUNCH, RAID_EV_MANUAL, RAID_EV_SHOT_DOWN,
  raidEventIndex, type RaidEventLog,
} from '../core/raid-events';
import { TARGET_BATTLESHIP, TARGET_DESTROYER, TARGET_FLAGSHIP, TARGET_HEAVY_CRUISER, TARGET_LIGHT_CRUISER, TARGET_TENDER } from '../core/hud-telemetry';
import { isEn } from '../i18n/lang';
import { LAMP_EVENT, LAMP_NONE, LAMP_ORDER, TONE_BAD, TONE_GOOD, TONE_PLAIN } from './lamp-level';
import { RAID_TONE_BAD, RAID_TONE_GOOD, raidEventJa, raidEventTone } from './raid-lines';
import { raidEventEn } from './raid-lines-en';
import { STAMP_HIT, STAMP_SUNK, type Stamp } from './stamp';

const SHOW_S = 3.2;
const MIN_S = 1.6;
const WARN_S = 3.4;
const INTRO_S = 4;
/** 護衛の艦種の番号（core/raid-events の RAID_SHIP_CLASS_IDS）→ 印の名 */
const CLASS: readonly number[] = [TARGET_DESTROYER, TARGET_LIGHT_CRUISER, TARGET_HEAVY_CRUISER, TARGET_BATTLESHIP, TARGET_TENDER];

/** 知らせの大事さ（待っている間に比べる） */
const weight = (kind: number): number => (kind === RAID_EV_FLAG_CALL ? 3 : kind === RAID_EV_LAUNCH || kind === RAID_EV_MANUAL || kind === RAID_EV_SHOT_DOWN ? 0 : raidEventTone(kind) === RAID_TONE_BAD ? 2 : 1);

export class RaidLamp {
  text = '';
  kind = LAMP_NONE;
  tone = TONE_PLAIN;
  private seq = 0;
  private leftS = INTRO_S;
  private ageS = 0;
  private warnS = 0;
  private warnText = '';
  private nextText = '';
  private nextTone = TONE_PLAIN;
  private nextW = -1;
  private curText: string;
  private curTone = TONE_PLAIN;

  constructor(private readonly ev: RaidEventLog, private readonly stamp: Stamp, intro: string) {
    this.curText = intro;
  }

  update(dt: number): void {
    const { ev } = this;
    for (; this.seq < ev.seq; ) {
      this.seq++;
      const i = raidEventIndex(ev, this.seq);
      if (i >= 0) this.take(ev.kind[i]!, ev.a[i]!, ev.b[i]!);
    }
    this.warnS = Math.max(0, this.warnS - dt);
    this.ageS += dt;
    this.leftS = Math.max(0, this.leftS - dt);
    if (this.nextW >= 0 && (this.curText === '' || this.ageS >= MIN_S)) {
      this.curText = this.nextText;
      this.curTone = this.nextTone;
      this.nextW = -1;
      this.ageS = 0;
      this.leftS = SHOW_S;
    }
    if (this.leftS <= 0) this.curText = '';
    if (this.warnS > 0) {
      this.text = this.warnText;
      this.kind = LAMP_ORDER;
      this.tone = TONE_BAD;
    } else {
      this.text = this.curText;
      this.kind = this.curText === '' ? LAMP_NONE : LAMP_EVENT;
      this.tone = this.curTone;
    }
  }

  private take(kind: number, a: number, b: number): void {
    if (kind === RAID_EV_FLAG_HIT) return this.stamp.fire(STAMP_HIT, TARGET_FLAGSHIP, a, b);
    if (kind === RAID_EV_FLAG_SUNK) return this.stamp.fire(STAMP_SUNK, TARGET_FLAGSHIP);
    if (kind === RAID_EV_ESCORT_SUNK) return this.stamp.fire(STAMP_SUNK, CLASS[a >> 1] ?? TARGET_DESTROYER);
    if (kind === RAID_EV_ESCORT_HIT) return this.stamp.fire(STAMP_HIT, CLASS[b] ?? TARGET_DESTROYER);
    const text = isEn() ? raidEventEn(kind, a, b) : raidEventJa(kind, a, b);
    if (kind === RAID_EV_AIR_FLARE_ME || kind === RAID_EV_AIR_RUN_ME) {
      this.warnS = WARN_S;
      this.warnText = text;
      return;
    }
    if (kind === RAID_EV_BOARD && this.seq === 1) return; // 始まりの「第 1 隊に乗った」は面の名に譲る
    const w = weight(kind);
    if (w < this.nextW) return;
    this.nextW = w;
    this.nextText = text;
    const tone = raidEventTone(kind);
    this.nextTone = tone === RAID_TONE_GOOD ? TONE_GOOD : tone === RAID_TONE_BAD ? TONE_BAD : TONE_PLAIN;
  }
}
