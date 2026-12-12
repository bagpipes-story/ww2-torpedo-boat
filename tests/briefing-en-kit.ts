// 英語の Briefing の全部（v0.11.0 S2）: 遊べる 13 任務 × ノーマル・ハード（ハードの違いがある任務だけ）× 史実モードあり・なし × 今夜の seed 4 つの、題・副題・6 行・史実メモ。
// 日本語の同じ形（行の数字を比べるため）も並べる。setLang('en') と setLang('ja') の間で呼ぶ（呼ぶ側の tests が戻す）。テストではない（vitest は *.test.ts だけ拾う）。
import { gameData, getAimAssistLevels } from '../src/config/game-data';
import { briefingRecordEn, enemyNameEn, enemyNameJa, getBriefingRecord, riskLabelEn, riskLabelJa } from '../src/config/briefing-data';
import { hasHardVariant } from '../src/config/mission-data';
import { playableMissionIds } from '../src/config/campaign-data';
import { briefingRows, type BriefingRow } from '../src/core/briefing';
import { briefingRowsEn } from '../src/core/briefing-en';
import { aimAssistStatusEn, aimAssistStatusJa } from '../src/core/progress';
import { directSortie } from '../src/core/sortie';
import { ptLookOf } from '../src/config/pt-look-data';
import { setLang } from '../src/i18n/lang';
import { ptNameEn } from '../src/i18n/en/briefing';
import { briefingNumbers, buildWorldSetup } from '../src/systems/world-setup';

export interface BriefingCaseEn {
  id: string;
  hard: boolean;
  historical: boolean;
  seed: number;
  title: string;
  place: string;
  note: string;
  rows: BriefingRow[];
  /** 同じ夜の日本語（数の比べ） */
  ja: { title: string; note: string; rows: BriefingRow[] };
}

/** 終えた任務の回数（条件の行の見越し点の句。0 回＝解放まであと何回の一番長い形） */
const SORTIES = 0;
const SEEDS = [1, 2, 3, 12345];

/** 英語と日本語の Briefing の全部（言語は呼ぶ間だけ英語・日本語に替え、最後に日本語へ戻す） */
export function briefingCasesEn(): BriefingCaseEn[] {
  const out: BriefingCaseEn[] = [];
  const levels = getAimAssistLevels(gameData);
  for (const id of [...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')]) {
    for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) {
      for (const historical of [false, true]) {
        for (const seed of SEEDS) {
          const setup = buildWorldSetup(gameData, id, { sortie: directSortie(id, seed, 'none', hard, historical), hard });
          const r = { ...getBriefingRecord(gameData, id, hard), hazardIds: setup.hazardsTonight, absentHazardIds: setup.absentHazards };
          setLang('ja');
          const jaRows = briefingRows(r, briefingNumbers(setup, aimAssistStatusJa(levels, SORTIES, historical), ptLookOf(gameData, setup.mission.enemyId).nameJa), (e) => enemyNameJa(gameData, e), (h) => riskLabelJa(gameData, h));
          setLang('en');
          const e = briefingRecordEn(gameData, r, hard);
          const rows = briefingRowsEn(e, briefingNumbers(setup, aimAssistStatusEn(levels, SORTIES, historical), ptNameEn(setup.mission.enemyId)), (x) => enemyNameEn(gameData, x), (h) => riskLabelEn(gameData, h));
          out.push({ id, hard, historical, seed, title: e.titleJa, place: e.place, note: e.noteJa, rows, ja: { title: r.titleJa, note: r.noteJa, rows: jaRows } });
        }
      }
    }
  }
  setLang('ja');
  return out;
}
