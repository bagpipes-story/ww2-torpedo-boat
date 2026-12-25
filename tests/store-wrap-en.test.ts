// ストアの説明の文の英語の折り方（v0.13.8。ui/store-info-layout の glueEn・wrapPara）: 名と番号・段と値・数と単位や続く語・「前 → 後」を行で割らない（「2 Type / 93 torpedoes」は 93 本に読める）。
// どの品・どの幅（1280〜1584 の 8 ごと）・どの高さでも、列より広い行が無く 16 px 以上。日本語の折り方には触れない。
import { describe, expect, it } from 'vitest';
import { gameData } from '../src/config/game-data';
import { getRaidAllyCatalogue } from '../src/config/raid-store-data';
import { getStoreCatalogue } from '../src/config/store-data';
import { DOCK_ROLE_JA } from '../src/config/store-dock-config';
import { storeMissionNoJa } from '../src/config/store-gear-config';
import { portGeo } from '../src/config/store-port-config';
import { gearGeo } from '../src/config/store-stage-config';
import { DOCK_EN, RAID_ALLY_EN, STORE_DESC_EN } from '../src/i18n/en/store';
import { PORT_EN, STORE_STAGE_EN } from '../src/i18n/en/store-stage';
import { storeGearMissions } from '../src/ui/store-gains';
import { fitBody, glueEn, storeBodyText, storeMissionText } from '../src/ui/store-info-layout';
import { SMALLEST_BODY, est } from './store-stage-kit';

const WIDTHS = Array.from({ length: 39 }, (_, i) => 1280 + i * 8);
const ALLIES = getRaidAllyCatalogue(gameData).allies;
const GEAR = getStoreCatalogue(gameData).items;

describe('説明の文の折り方', () => {
  it('英語は 名と番号・段と値・数と単位や続く語・前 → 後 を行で割らない（どの品のどの幅・どの高さでも・列より広い行なし・16 px 以上）', () => {
    const nos = new Map(storeGearMissions(gameData).map((m) => [m.id, m.no]));
    const raid = [...Object.values(RAID_ALLY_EN).map((r) => r.desc), ...Object.values(DOCK_EN.role), `${DOCK_EN.role.bb}\n${PORT_EN.repairNote('Battleship', 0, 'Heavy cruiser', 3)}`];
    const gear = Object.values(STORE_DESC_EN).map((t) => storeMissionText(t, nos, STORE_STAGE_EN.missionNo));
    const loose = /^(?:and|as|at|but|for|from|in|instead|is|of|on|once|only|or|per|still|than|the|to|vs|when|with)\b/;
    const split = (a: string, b: string): boolean =>
      /\b(?:Elco|Mk|Type|Lv\d+:?|Docks?|Squad|[Mm]issions?|Magazine|cruiser|Battleship|damage|spread|North|Black|PT)$/.test(a) && /^(?:Lv)?\d|^(?:Carolina|Cats?|boats?)\b/.test(b)
      || /\bLv\d+:?$/.test(a) || /(?:→|=)$/.test(a) || /^(?:→|=)/.test(b) || (/\d%?$/.test(a) && /^[A-Za-z]/.test(b) && !loose.test(b)) || (/\d,$/.test(a) && /^\d/.test(b)) || /^\d+\)/.test(b);
    // 網そのもの: 前の画面にあった割れ方を見つける
    for (const [a, b] of [['sink. 2 Type', '93 torpedoes'], ['3 Type 93', 'torpedoes'], ['Elco', '77 and'], ['stock (Lv1', '450 → 600'], ['damage 95', '→ 105)'], ['150 → 225', 'rds/min'], ['95 →', '105'], ['Mk', '8 missions'], ['missions 1,', '2.']] as const) expect(split(a, b), a).toBe(true);
    for (const [a, b] of [['Elco 77', 'and Elco 80'], ['its 16-inch', 'guns by radar'], ['Higgins:', '150 → 225'], ['up to 2', 'per sortie'], ['(300 → 450;', 'battleship']] as const) expect(split(a, b), a).toBe(false);
    const bad = new Set<string>();
    let breaks = 0;
    for (const W of WIDTHS) for (const [texts, w, hs] of [[raid, portGeo(W).colW, [155, 129, 99, 30]], [gear, gearGeo(W).colW, [109, 83, 30]]] as const) for (const text of texts) for (const h of hs) {
      const { lines, px } = fitBody(text, w, h);
      if (px < SMALLEST_BODY || SMALLEST_BODY < 16) bad.add(`px ${px}`);
      lines.forEach((l, i) => {
        if (est(l, px) > w + 0.5) bad.add(`${W} 広い ${l}`);
        if (i > 0 && ++breaks && split(lines[i - 1]!, l)) bad.add(`${lines[i - 1]} | ${l}`);
      });
      const bare = (t: string): string => t.replace(/[\s\u00a0]/g, '');
      if (bare(lines.join('')) !== bare(text)) bad.add(`字が替わった ${text}`);
    }
    expect([...bad]).toEqual([]);
    expect(breaks).toBeGreaterThan(20_000);
    // 新しい文でも効く（表にない組み合わせ）
    expect(glueEn('Mk 14 for Elco 90: 3 Type 95 torpedoes, 12 rds/min (Lv7 9,000 to Lv8 9,500; stock: 4). 1 hit = 9 damage').replace(/\u00a0/g, '_')).toBe('Mk_14 for Elco_90: 3_Type_95_torpedoes, 12_rds/min (Lv7_9,000 to Lv8_9,500; stock:_4). 1_hit_=_9_damage');
  });
  it('日本語の折り方は英語の組の決めに触れない（文に折れない空白が増えない）', () => {
    const nos = new Map(storeGearMissions(gameData).map((m) => [m.id, m.no]));
    const count = (t: string): number => t.split('\u00a0').length;
    for (const text of [...ALLIES.map((a) => a.descJa), ...GEAR.map((g) => storeMissionText(g.descJa, nos, storeMissionNoJa)), ...Object.values(DOCK_ROLE_JA)]) for (const w of [456, 512, 562, 650]) {
      expect(count(fitBody(text, w, 99).lines.join('')), text).toBeLessThanOrEqual(count(storeBodyText(text)));
    }
  });
});
