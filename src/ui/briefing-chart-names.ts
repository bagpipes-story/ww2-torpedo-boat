// 出撃準備の海図の語と名（v0.13.5。今の言語で）: 新しい語は「出発」「帰投」「北」「掃海された水路」「陰」だけ。陸・艦・上陸地点は任務の画面の札と同じ data の名（英語は名ごとの表。表に無ければ一般の語）。
import { CHART_COVER_JA, CHART_HOME_JA, CHART_LANE_JA, CHART_NORTH_JA, CHART_START_JA } from '../config/briefing-layout-config';
import { CONVOY_LANDING_MARK_LABEL } from '../config/convoy-config';
import { isEn, pick } from '../i18n/lang';
import { CHART_EN } from '../i18n/en/briefing';
import { coastLabelEn } from '../i18n/en/hud';
import { landingNameEn } from '../i18n/en/landing';
import { CONVOY_LABEL_EN } from '../i18n/en/pt';
import { rescueNameEn } from '../i18n/en/rescue';
import { shoreLabelEn } from '../i18n/en/strait';
import type { WorldSetup } from '../systems/world-setup-types';
import type { ChartNames } from './briefing-chart-model';
import type { ChartWords } from './briefing-chart-plan';

const same = (ja: string): string => ja;

export function chartNames(s: WorldSetup): ChartNames {
  return {
    coast: isEn() ? coastLabelEn : same,
    shore: isEn() ? shoreLabelEn : same,
    ship: isEn() ? (s.rescue ? rescueNameEn : landingNameEn) : same, // 艦の名の表: 救助の任務はフィッチとコリー、揚陸の任務は輸送船と卯月
    landing: pick(CONVOY_LANDING_MARK_LABEL, CONVOY_LABEL_EN.landingPoint),
    lane: pick(CHART_LANE_JA, CHART_EN.lane),
    cover: pick(CHART_COVER_JA, CHART_EN.cover),
  };
}

export function chartWords(): ChartWords {
  return isEn() ? { start: CHART_EN.start, home: CHART_EN.home, north: CHART_EN.north } : { start: CHART_START_JA, home: CHART_HOME_JA, north: CHART_NORTH_JA };
}
