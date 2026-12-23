// 出撃準備の中身（v0.13.5）: 記録と今夜の組み立て（WorldSetup）から、画面に出す文を今の言語で 1 回だけ作る。6 行は core/briefing（英語は briefing-en）の字のままで、置き場に分けるのは ui/briefing-typeset。
// 新しい語は海図の「出発」「帰投」「北」「掃海された水路」「陰」だけ。陸と艦の名は data の名（英語は名ごとの表）。
import type { BriefGlyph } from '../assets/briefing-glyphs';
import { BRF_HIST_TAG, BRF_WARN } from '../config/briefing-layout-config';
import { briefingRecordEn, mirrorObjective, enemyNameEn, enemyNameJa, getBriefingRecord, riskLabelEn, riskLabelJa } from '../config/briefing-data';
import { getAimAssistLevels, type GameData } from '../config/game-data';
import { BRIEF_HISTORICAL_JA, BRIEF_NOTE_LABEL_JA } from '../config/menu-config';
import { hasHardVariant } from '../config/mission-data';
import { ptLookOf } from '../config/pt-look-data';
import { briefTrophyJa } from '../config/trophy-config';
import { briefingRows, difficultyJa, formatDateJa } from '../core/briefing';
import { briefingRowsEn } from '../core/briefing-en';
import { aimAssistStatusEn, aimAssistStatusJa } from '../core/progress';
import { RAID_CALM_JA, RAID_ALERT_JA, RAID_DISPERSE, RAID_EVENT_ID, RAID_STAY, raidChoiceText, raidChoiceTextEn, raidOutcomeText, raidOutcomeTextEn, type RaidParams, type Sortie } from '../core/sortie';
import { isEn, pick } from '../i18n/lang';
import { BRIEF_EN, BRIEF_LABELS_EN, BRIEF_TROPHY_EN, RAID_EN, ptNameEn } from '../i18n/en/briefing';
import { SEP, dateEn } from '../i18n/en/format';
import { leadMarkerEnabled, sortiesDone } from '../systems/progress-storage';
import { briefingNumbers, type WorldSetup } from '../systems/world-setup';
import { chartModel } from './briefing-chart-model';
import { chartNames, chartWords } from './briefing-chart-names';
import type { RaidTexts } from './briefing-layout';
import type { BriefContent, BriefTag } from './briefing-stage';
import { briefView, moonGlyphOf } from './briefing-typeset';

export interface BriefContentInput {
  /** この出撃の data（カスタムの装備込み） */
  data: GameData;
  missionId: string;
  hard: boolean;
  setup: WorldSetup;
  sortie: Sortie;
  /** 港内空襲のある任務だけ */
  raid: RaidParams | null;
  /** 「装備」のボタンを出すか */
  loadout: boolean;
  /** 金の杯（systems/sortie-loadout の briefingTrophy） */
  trophy: { readonly hard: boolean } | null;
}

/** 行の頭の区切り「 ・ 」「 · 」を落とす（難易度と史実モードの句は札にするので） */
const tagText = (t: string): string => t.replace(/^ [\u30fb\u00b7] /, '');

function tagsOf(data: GameData, id: string, hard: boolean, historical: boolean): BriefTag[] {
  const variant = hasHardVariant(data, id);
  const out: BriefTag[] = [];
  if (hard) out.push({ text: tagText(isEn() ? (variant ? BRIEF_EN.hard : BRIEF_EN.hardSame) : difficultyJa(hard, variant)), color: BRF_WARN });
  if (historical) out.push({ text: tagText(isEn() ? BRIEF_EN.historical : BRIEF_HISTORICAL_JA), color: BRF_HIST_TAG });
  return out;
}

/** 2 択の夜の文: 見出しは警報と、選んだ後にあり得る答えの全部（札の高さを先に取る＝選んでも何も動かない） */
function raidTexts(s: Sortie, p: RaidParams): RaidTexts {
  const after = (choice: number, stayHit: boolean): string => {
    const q: Sortie = { ...s, choice, stayHit };
    return isEn() ? raidOutcomeTextEn(q, p) : raidOutcomeText(q, p);
  };
  const [a, b] = [RAID_DISPERSE, RAID_STAY].map((c) => (isEn() ? raidChoiceTextEn(p, c) : raidChoiceText(p, c))) as [{ title: string; detail: string }, { title: string; detail: string }];
  return { heads: [pick(RAID_ALERT_JA, RAID_EN.alert), after(RAID_DISPERSE, false), after(RAID_STAY, false), after(RAID_STAY, true)], titles: [a.title, b.title], subs: [a.detail, b.detail] };
}

export function briefContent(q: BriefContentInput): BriefContent {
  const { data, missionId: id, hard, setup, sortie } = q;
  const recJa = { ...getBriefingRecord(data, id, hard), hazardIds: setup.hazardsTonight, absentHazardIds: setup.absentHazards };
  const recLang = isEn() ? briefingRecordEn(data, recJa, hard) : recJa; // 英語は題・場所・目的・成功・史実メモ・月の言い換え（v0.11.0 S2）
  const rec = setup.night.mirrored ? { ...recLang, objective: mirrorObjective(recLang.objective) } : recLang; // 敵が反対側から来る夜は目的の向きも（v0.13.5）
  // 条件の行に見越し点マーカーの解放の状態（v0.5.2）・PT の隊の名（v0.8.5 S4。us_07 の「Sボート」の機銃の句）
  const levels = getAimAssistLevels(data);
  const nums = isEn()
    ? briefingNumbers(setup, aimAssistStatusEn(levels, sortiesDone(), sortie.historical, leadMarkerEnabled()), ptNameEn(setup.mission.enemyId))
    : briefingNumbers(setup, aimAssistStatusJa(levels, sortiesDone(), sortie.historical, leadMarkerEnabled()), ptLookOf(data, setup.mission.enemyId).nameJa);
  const rows = isEn() ? briefingRowsEn(rec, nums, (e) => enemyNameEn(data, e), (h) => riskLabelEn(data, h)) : briefingRows(rec, nums, (e) => enemyNameJa(data, e), (h) => riskLabelJa(data, h));
  const view = briefView(rows);
  // 出撃前の港内空襲（任務の危険にある時だけ）: 今夜は無い → 「異状なし」を一言の行の最後に。ある → 右の柱の警報の札
  if (q.raid && !sortie.raid) view.notes.push(pick(RAID_CALM_JA, RAID_EN.calm));
  const trophy = q.trophy ? (isEn() ? (q.trophy.hard ? BRIEF_TROPHY_EN.hard : BRIEF_TROPHY_EN.plain) : briefTrophyJa(q.trophy.hard)) : '';
  const ringGlyph: BriefGlyph = setup.evac ? 'cave' : 'ring';
  return {
    missionId: id,
    view,
    title: rec.titleJa,
    date: isEn() ? dateEn(rec.date, 'long') : formatDateJa(rec.date),
    place: `${isEn() ? SEP : ' \u30fb '}${rec.place}`,
    tags: tagsOf(data, id, hard, sortie.historical),
    trophy,
    history: rec.noteJa,
    historyLabel: pick(BRIEF_NOTE_LABEL_JA, BRIEF_LABELS_EN.note),
    moon: moonGlyphOf(rec.moon, rec.moonLabelJa !== undefined),
    ringGlyph,
    hazardIds: rec.hazardIds.filter((h) => h !== RAID_EVENT_ID),
    enemyIds: [...new Set(rec.enemyIds)],
    chart: chartModel(setup, view.bars, view.from, chartNames(setup)),
    chartWords: chartWords(),
    loadout: q.loadout,
    raid: q.raid && sortie.raid ? raidTexts(sortie, q.raid) : null,
  };
}
