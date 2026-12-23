// 英語の Briefing の全部（v0.11.0 S2）: 遊べる 13 任務 × ノーマル・ハード（ハードの違いがある任務だけ）× 史実モードあり・なし × 今夜の seed 4 つ × 見越し点の句の 4 つの状態の、題・副題・6 行・史実メモ。
// 日本語の同じ形（行の数字を比べるため）も並べる。言語は呼ぶ間だけ替え、例外の時も日本語へ戻す。テストではない（vitest は *.test.ts だけ拾う）。
import { gameData, getAimAssistLevels } from '../src/config/game-data';
import { briefingRecordEn, enemyNameEn, enemyNameJa, getBriefingRecord, riskLabelEn, riskLabelJa } from '../src/config/briefing-data';
import { sortieGameData, withCustomLoadout } from '../src/config/custom-loadout';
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
  /** 終えた任務の回数とマーカーの入り切り（条件の行の見越し点の句） */
  sorties: number;
  enabled: boolean;
  title: string;
  place: string;
  note: string;
  /** 敵の行ごとの id（重なりは 1 つ）と、今夜いる危険の id（v0.13.5 の識別表と印） */
  enemyIds: readonly string[];
  hazardIds: readonly string[];
  rows: BriefingRow[];
  /** 同じ夜の日本語（数の比べ） */
  ja: { title: string; note: string; rows: BriefingRow[] };
}

/**
 * 条件の行の見越し点の句の状態（終えた任務の回数・マーカーの入り切り）: 0 回（解放まであと 3 回）・3 回で入（英語の一番長い形「Lead marker available (lead marker + time in 3 more missions)」）・
 * 3 回で切（「… off (switch it on the mission list)」）・6 回で入（全部解放）。史実モードはどれも「Historical mode: no lead marker」
 */
const AIM_STATES: readonly (readonly [number, boolean])[] = [[0, true], [3, true], [3, false], [6, true]];
const SEEDS = [1, 2, 3, 12345];

/**
 * 英語と日本語の Briefing の全部（言語は呼ぶ間だけ英語・日本語に替え、最後に日本語へ戻す）。items = ストアの品（v0.13.5: 画面と同じ道でカスタムの data に替えた夜だけを返す。効く品の無い任務は無い）
 */
export function briefingCasesEn(items: readonly string[] = []): BriefingCaseEn[] {
  const out: BriefingCaseEn[] = [];
  const levels = getAimAssistLevels(gameData);
  try {
    for (const id of [...playableMissionIds(gameData, 'us_pt'), ...playableMissionIds(gameData, 'jp_hard')]) {
      for (const hard of hasHardVariant(gameData, id) ? [false, true] : [false]) {
        for (const historical of [false, true]) {
          for (const seed of SEEDS) {
            const sortie = withCustomLoadout(directSortie(id, seed, 'none', hard, historical), gameData, items);
            if (items.length > 0 && !sortie.custom) continue;
            const data = sortieGameData(gameData, sortie);
            const setup = buildWorldSetup(data, id, { sortie, hard });
            const r = { ...getBriefingRecord(data, id, hard), hazardIds: setup.hazardsTonight, absentHazardIds: setup.absentHazards };
            for (const [sorties, enabled] of AIM_STATES) {
              setLang('ja');
              const jaRows = briefingRows(r, briefingNumbers(setup, aimAssistStatusJa(levels, sorties, historical, enabled), ptLookOf(data, setup.mission.enemyId).nameJa), (e) => enemyNameJa(data, e), (h) => riskLabelJa(data, h));
              setLang('en');
              const e = briefingRecordEn(data, r, hard);
              const rows = briefingRowsEn(e, briefingNumbers(setup, aimAssistStatusEn(levels, sorties, historical, enabled), ptNameEn(setup.mission.enemyId)), (x) => enemyNameEn(data, x), (h) => riskLabelEn(data, h));
              out.push({ id, hard, historical, seed, sorties, enabled, title: e.titleJa, place: e.place, note: e.noteJa, enemyIds: [...new Set(r.enemyIds)], hazardIds: r.hazardIds, rows, ja: { title: r.titleJa, note: r.noteJa, rows: jaRows } });
            }
          }
        }
      }
    }
  } finally {
    setLang('ja');
  }
  return out;
}
