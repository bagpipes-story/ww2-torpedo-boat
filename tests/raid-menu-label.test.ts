// v0.13.1 IP3 の見直し・v0.13.11 で作り直し: 殴り込みの編成の画面の友軍艦の見出し「友軍艦 4 隻 ・ 遠距離雷撃・応急修理 Lv5 ほか 3」に名で出す補強は駆逐艦の段の前からの 2 本だけ（ui/raid-menu-texts の
// raidLabelUpgrades。艦級の補強は出撃にはみな入る）。scenes/raid-menu-scene は Phaser を読むので source の pin で結ぶ。幅: 濾さない並びは一番狭い 1,280 の見出しの所からはみ出し、濾した並びは収まる。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RAID_MENU_FORCE, RAID_MENU_SHIPS_JA, raidMenuSquadRects } from '../src/config/raid-menu-config';
import { STAGE_M } from '../src/config/store-stage-config';
import { raidUpgradesOwned } from '../src/core/raid-allies';
import { RAID_MENU_EN } from '../src/i18n/en/raid';
import { raidBoatUpgradeCount, raidLabelMore, raidLabelUpgrades, raidUpgradeTailJa } from '../src/ui/raid-menu-texts';
import { raidUpgradeTailEn } from '../src/ui/raid-menu-texts-en';
import { textWidthPx } from './pt-ui-kit';
import { ALLIES, RULES } from './raid-class-kit';

/** 見出しの幅（ドックの段の左の端から隊の組の手前まで） */
const LIMIT = raidMenuSquadRects(1280, RULES.player.squadsMax).prev.x - RAID_MENU_FORCE.groupGap - STAGE_M;
const code = readFileSync(join(__dirname, '..', 'src', 'scenes', 'raid-menu-scene.ts'), 'utf8');
const D = RULES.allies.destroyersMax;

describe('編成の画面の友軍艦の見出しの補強', () => {
  it('配線: 見出しは英語の枝も日本語の枝も raidLabelUpgrades を通す・出撃の upgradeIds は濾さない', () => {
    expect(code).toContain('    const named = raidLabelUpgrades(ups);\n');
    expect(code).toContain('isEn() ? raidUpgradeTailEn(named.map((u) => u.id), raidLabelMore(ups)) : raidUpgradeTailJa(named.map((u) => u.shortJa), raidLabelMore(ups))');
    expect(code).toContain('    this.upgradeIds = ups.map((u) => u.id);');
  });
  const tops = raidUpgradesOwned(ALLIES.map((a) => a.id), ALLIES);
  const shown = raidLabelUpgrades(tops);
  const more = raidLabelMore(tops);
  it('全部の補強を持っていても、濾すと前からの 2 本は名・追加装備の 3 本は数だけで収まる（日本語と英語。一番長い「手持ち N 隻」の時も）。濾さない 30 本（魚雷艇の 5 本も。v0.14.0）ははみ出す', () => {
    expect(tops.length).toBe(30);
    expect(raidBoatUpgradeCount(tops)).toBe(5); // 魚雷艇の見出しの「補強 N」
    expect(shown.map((u) => u.id)).toEqual(['raid_dd_far', 'raid_dd_repair_5']);
    expect(more).toBe(3);
    for (const n of [D, 1]) {
      const ja = RAID_MENU_SHIPS_JA(n, D, raidUpgradeTailJa(shown.map((u) => u.shortJa), more));
      const en = RAID_MENU_EN.ships(n, D, raidUpgradeTailEn(shown.map((u) => u.id), more));
      expect(ja).toContain('応急修理 Lv5 ほか 3');
      expect(en).toContain('Damage control Lv5 +3');
      for (const t of [ja, en]) expect((RAID_MENU_FORCE.capPx * Math.min(1, LIMIT / textWidthPx(t, RAID_MENU_FORCE.capPx))), t).toBeGreaterThanOrEqual(16); // 入らなければ縮める（16 px まで）
    }
    expect(textWidthPx(RAID_MENU_SHIPS_JA(D, D, raidUpgradeTailJa(tops.map((u) => u.shortJa), 0)), RAID_MENU_FORCE.capPx)).toBeGreaterThan(LIMIT);
    expect(textWidthPx(RAID_MENU_EN.ships(D, D, raidUpgradeTailEn(tops.map((u) => u.id), 0)), RAID_MENU_FORCE.capPx)).toBeGreaterThan(LIMIT);
  });
  it('追加装備だけなら数だけ・艦級（軽巡から上）の強化は数えない・配備の無い端末は一言だけ', () => {
    const at = (ids: string[]) => {
      const ups = raidUpgradesOwned(ids, ALLIES);
      return [RAID_MENU_SHIPS_JA(3, 3, raidUpgradeTailJa(raidLabelUpgrades(ups).map((u) => u.shortJa), raidLabelMore(ups))), RAID_MENU_EN.ships(3, 3, raidUpgradeTailEn(raidLabelUpgrades(ups).map((u) => u.id), raidLabelMore(ups)))];
    };
    expect(at([])).toEqual(['友軍艦 3 隻', '3 allied ships']);
    expect(at(['raid_dd_far'])[0]).toBe('友軍艦 3 隻 ・ 遠距離雷撃');
    expect(at(['raid_dd_sonar', 'raid_dd_sonar_2', 'raid_dd_cic'])).toEqual(['友軍艦 3 隻 ・ 補強 2', '3 allied ships · 2 upgrades']);
    expect(at(['raid_cl_star', 'raid_bb_tds'])).toEqual(at([]));
    expect([RAID_MENU_SHIPS_JA(0, 0, ''), RAID_MENU_EN.ships(0, 0, '')]).toEqual(['友軍艦 まだ配備していない', 'Allied ships: none based yet']);
  });
});
