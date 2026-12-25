// 殴り込みの編成の画面の左の列＝面の中身（v0.13.11）: 番号（勝ったかは上の帯）・面の名・旗艦・数の升 4 つ（旗艦を沈める魚雷・護衛・速力・夜明けまで）・護衛の艦種ごとの数・気を付ける事・勝ちの条件。
// 字の物は 1 回だけ作り、面を替えた時だけ書き替える（§7）。文は ui/raid-menu-texts（英語は -en）、値は面の組み立て（systems/raid-setup）から。
import type Phaser from 'phaser';
import { GAME_WIDTH } from '../config/game-config';
import type { GameData } from '../config/game-data';
import {
  RAID_MENU_FLAG_JA, RAID_MENU_INFO as I, RAID_MENU_LEAD_JA, RAID_MENU_META_JA, RAID_MENU_SHORT_NIGHT_S, RAID_MENU_STATS, RAID_MENU_STAT_JA, RAID_MENU_THREAT_JA, RAID_MENU_UNIT_JA, raidMenuInfoW,
} from '../config/raid-menu-config';
import { STAGE_COL } from '../config/store-stage-config';
import { raidStageNameJa, type RaidRules } from '../core/raid-data';
import type { RaidStageSetup } from '../core/raid-types';
import { mpsToKt } from '../core/units';
import { isEn, pick } from '../i18n/lang';
import { RAID_MENU_EN, raidFlagshipClassEn } from '../i18n/en/raid';
import { raidClockJa } from './raid-lines';
import { raidStageNameEn } from './raid-lines-en';
import { raidEnemyNameJa, raidEscortsJa } from './raid-menu-texts';
import { raidEscortsEn } from './raid-menu-texts-en';
import { wrapPara } from './store-info-layout';
import { StoreLabel } from './store-label';

/** 気を付ける事（面の data から。日本語と英語で同じ並び） */
export function raidStageThreats(sg: RaidStageSetup, planes: number): string[] {
  const t = isEn() ? RAID_MENU_EN.threat : RAID_MENU_THREAT_JA;
  return [...(sg.durationS < RAID_MENU_SHORT_NIGHT_S ? [t.dawn] : []), ...(sg.radarShip >= 0 ? [t.radar] : []), ...(planes > 0 ? [t.planes(planes)] : [])];
}

interface Stat {
  readonly label: StoreLabel;
  readonly num: StoreLabel;
  readonly unit: StoreLabel;
  readonly x: number;
  readonly w: number;
}

export class RaidMenuInfo {
  private readonly labels: StoreLabel[] = [];
  private readonly meta: StoreLabel;
  private readonly name: StoreLabel;
  private readonly flag: StoreLabel;
  private readonly stats: Stat[] = [];
  private readonly escorts: StoreLabel;
  private readonly threat: StoreLabel;
  private readonly w = raidMenuInfoW(GAME_WIDTH);

  constructor(private readonly scene: Phaser.Scene, private readonly data: GameData, private readonly rules: RaidRules) {
    this.meta = this.label(I.x, I.metaY, I.metaPx, STAGE_COL.amber, true);
    this.name = this.label(I.x, I.nameY, I.namePx, STAGE_COL.name, true);
    this.flag = this.label(I.x, I.flagY, I.flagPx, STAGE_COL.gold, true);
    // 1 つ目の升（旗艦を沈める魚雷）だけ題が長い
    const share = [0.36, 0.19, 0.2, 0.25];
    let x: number = I.x;
    RAID_MENU_STATS.forEach((k, i) => {
      const w = this.w * share[i]!;
      const s: Stat = { x, w, label: this.label(x, I.statY, I.statLabelPx, STAGE_COL.soft), num: this.label(x, I.statNumY, I.statNumPx, STAGE_COL.points, true), unit: this.label(x, I.statNumY + 15, I.statUnitPx, STAGE_COL.soft) };
      s.label.set(pick(RAID_MENU_STAT_JA[k], RAID_MENU_EN.stat[k]), w - 6, 0.8);
      this.stats.push(s);
      x += w;
    });
    this.escorts = this.label(I.x, I.escortY, I.escortPx, STAGE_COL.body, false, I.escortLh);
    this.threat = this.label(I.x, I.escortY, I.threatPx, STAGE_COL.amber, true);
    this.label(I.x, I.ruleY, I.rulePx, STAGE_COL.note).set(pick(RAID_MENU_LEAD_JA, RAID_MENU_EN.lead), this.w);
  }

  private label(x: number, y: number, px: number, color: string, bold = false, lineH?: number): StoreLabel {
    const t = new StoreLabel(this.scene, x, y, px, color, { bold, ...(lineH === undefined ? {} : { lineH }) });
    this.labels.push(t);
    return t;
  }

  /** 面 n の中身 */
  set(n: number, sg: RaidStageSetup, planes: number): void {
    const flag = sg.kits[0]!;
    this.meta.set(isEn() ? RAID_MENU_EN.meta(n) : RAID_MENU_META_JA(n));
    this.name.set(isEn() ? raidStageNameEn(this.rules, n) : raidStageNameJa(this.rules, n), this.w, I.nameMinK);
    this.flag.set(isEn() ? RAID_MENU_EN.flag(raidFlagshipClassEn(flag.enemyId)) : RAID_MENU_FLAG_JA(raidEnemyNameJa(this.data, flag.enemyId)), this.w);
    const values: readonly (readonly [string, string])[] = [
      [String(flag.hitsToSink), isEn() ? '' : RAID_MENU_UNIT_JA.hits], [String(sg.kits.length - 1), isEn() ? '' : RAID_MENU_UNIT_JA.escorts], [String(Math.round(mpsToKt(sg.fleetSpeedMps))), 'kt'], [raidClockJa(sg.durationS), ''],
    ];
    this.stats.forEach((s, i) => {
      const [v, u] = values[i]!;
      const uw = s.unit.set(u);
      const nw = s.num.set(v, s.w - uw - (u ? I.statGap : 0) - 6, 0.7, i === 3 && sg.durationS < RAID_MENU_SHORT_NIGHT_S ? '#ff9a8a' : STAGE_COL.points);
      s.unit.move(s.x + nw + I.statGap);
    });
    const lines = wrapPara(isEn() ? raidEscortsEn(sg) : raidEscortsJa(sg), I.escortPx, this.w).slice(0, 2);
    this.escorts.set(lines.join('\n'));
    this.threat.set(raidStageThreats(sg, planes).join(isEn() ? ' · ' : ' ・ '), this.w);
    this.threat.move(I.x, I.escortY + lines.length * I.escortLh + I.threatDy);
  }

  destroy(): void {
    for (const t of this.labels) t.destroy();
    this.labels.length = 0;
  }
}
