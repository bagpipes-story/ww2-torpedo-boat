// 出撃準備の画面の作り方と配線（v0.13.5）: 入りの動き（ui/briefing-entry。物の位置と濃さだけを書き、終わりは置き方と同じ・装備の切り替えでは動かない）と、
// ソースの配線（出撃の瞬間に止まらないための礁と暴風の絵の順・1 コマに仕事 1 つ・一枚絵を描き直さない・テクスチャを消す・空襲の 2 択の規則・update の中で作らない・1 ファイル 300 行）。
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRF_CAMERA_MS, BRF_ENTRY, BRF_LOADOUT_GUARD_MS, BRF_NAMES, BRF_TITLE_MS, BRF_TITLE_Y, type EntrySpec } from '../src/config/briefing-layout-config';
import { TITLE_INFO_TITLE_Y } from '../src/config/title-layout-config';
import { BriefEntry, easeInOutCubic, easeOutCubic, type EntryItem } from '../src/ui/briefing-entry';

const SRC = join(__dirname, '..', 'src');
const src = (f: string): string => readFileSync(join(SRC, f), 'utf8');
/** クラスの method の中身（字下げ 2 の「  }」まで） */
const method = (code: string, head: string): string => {
  const i = code.indexOf(head);
  expect(i, head).toBeGreaterThan(0);
  return code.slice(i, code.indexOf('\n  }\n', i));
};

interface Fake { x: number; y: number; alpha: number; setAlpha(a: number): Fake }
const fake = (x: number, y: number, alpha = 1): Fake => ({ x, y, alpha, setAlpha(a) { this.alpha = a; return this; } });
const items = (...f: Fake[]): EntryItem[] => f as unknown as EntryItem[];

describe('入りの動き（BriefEntry）', () => {
  const SPEC: EntrySpec = [100, 200, -30, 0];
  it('段の始まりまでは見えない・右へ滑って濃くなり・終わりは作った時の位置と濃さ。2 度目は何も書かない', () => {
    const e = new BriefEntry(false);
    const a = fake(40, 60, 0.8);
    e.add(SPEC, items(a));
    expect([a.x, a.y, a.alpha]).toEqual([10, 60, 0]);
    e.update(50);
    expect(a.alpha).toBe(0);
    let last = -1;
    for (let i = 0; i < 5; i++) {
      e.update(50);
      expect(a.alpha).toBeGreaterThanOrEqual(last);
      last = a.alpha;
    }
    expect([a.x, a.y, a.alpha]).toEqual([40, 60, 0.8]);
    a.alpha = 0.3; // 終わった段の物は、その後に外から変えてよい（2 択の押せない側を薄くする）
    e.update(50);
    expect(a.alpha).toBe(0.3);
  });
  it('重いフレームの後でも 1 フレームに 50 ms より進まない（飛ばない）', () => {
    const e = new BriefEntry(false);
    const a = fake(0, 0);
    e.add([0, 200, 0, 10], items(a));
    e.update(2000);
    expect(a.alpha).toBeLessThan(1);
    expect(a.y).toBeGreaterThan(0);
  });
  it('遅れてできた段は、できた時から始まる（途中から現れない）', () => {
    const e = new BriefEntry(false);
    for (let i = 0; i < 20; i++) e.update(50);
    const a = fake(0, 0);
    e.add([100, 200, 0, 0], items(a));
    expect(a.alpha).toBe(0);
    e.update(50);
    expect(a.alpha).toBeGreaterThan(0);
    expect(a.alpha).toBeLessThan(1);
  });
  it('motion は 0 から 1 まで 1 回ずつ。finish は残りを全部 行き先へ', () => {
    const e = new BriefEntry(false);
    const us: number[] = [];
    const a = fake(5, 5);
    e.motion(0, 100, (u) => us.push(u));
    e.add([500, 100, 0, 8], items(a));
    e.update(50);
    e.finish();
    e.update(50);
    expect(us).toEqual([0, 0.5, 1]);
    expect([a.x, a.y, a.alpha]).toEqual([5, 5, 1]);
  });
  it('still（装備の切り替えの作り直し）は動かさない: 物に触らず・motion はすぐ 1', () => {
    const e = new BriefEntry(true);
    const a = fake(7, 8, 0.6);
    const us: number[] = [];
    e.add([0, 100, 5, 5], items(a));
    e.motion(0, 100, (u) => us.push(u));
    e.update(50);
    expect([a.x, a.y, a.alpha, us]).toEqual([7, 8, 0.6, [1]]);
  });
  it('緩みは 0 から 1 へ増えるだけ・段はどれも 1.5 秒の内に終わる（出撃を待たせない）', () => {
    for (const f of [easeOutCubic, easeInOutCubic]) {
      expect([f(0), f(1)]).toEqual([0, 1]);
      for (let i = 0; i < 20; i++) expect(f((i + 1) / 20)).toBeGreaterThanOrEqual(f(i / 20));
    }
    for (const [k, [at, ms]] of Object.entries(BRF_ENTRY)) expect(at + ms, k).toBeLessThanOrEqual(1500);
    expect(BRF_CAMERA_MS).toBeLessThanOrEqual(1500);
  });
  it('目的の字は、題が上がり切る頃に出始める（題と重ならない）', () => {
    const left = (1 - easeOutCubic(BRF_ENTRY.goal[0] / BRF_TITLE_MS)) * (TITLE_INFO_TITLE_Y - BRF_TITLE_Y);
    expect(left).toBeLessThan(6);
  });
});

describe('配線（ソース）', () => {
  const scene = src('scenes/briefing-scene.ts');
  const view = src('ui/briefing-view.ts');
  it('礁・浅瀬の絵と暴風の絵は前のまま: Briefing の間に礁を先に・1 コマに 1 つ', () => {
    expect(scene).toContain('prepareMissionArt(this, setup);'); // v0.13.17: 礁・壕・沿岸砲・陸・暴風の 1 本の列（assets/mission-art。tests/mission-art）
    expect(method(scene, 'override update(')).toMatch(/this\.view\?\.update\(deltaMs\);\n {4}this\.artMs \+= deltaMs;\n {4}stepMissionArt\(this, frameRoomMs\(/); // 画面の仕事が先・絵は残った時間だけ
  });
  it('画面の仕事は 1 コマに 1 つ・一枚絵を描く仕事は、ほかの仕事が無いコマだけ', () => {
    expect(method(view, '  private step(): boolean')).toContain('this.jobs.shift()');
    const up = method(view, '  update(dtMs: number): void');
    expect(up.match(/this\.step\(\)/g)).toHaveLength(1);
    expect(up).toContain('this.hero.update(dtMs, !busy);');
    expect(src('ui/title-hero.ts')).toContain('if (paint && this.job && runHeroJob(this.job)) {');
  });
  it('一枚絵は描き直さない: 任務の選択画面から出撃準備へ・戻る・装備の切り替えでは絵のテクスチャと動きの時計を渡す。ほかの画面へは渡さない', () => {
    const title = src('scenes/title-scene.ts');
    expect(title).toContain('const missionId = (this.keepPoster = e.id);');
    expect(title).toContain('this.hero?.destroy(this.keepPoster, under);');
    expect(title).toContain('this.registry.set(REGISTRY_KEY_HERO_CLOCK, this.keepPoster ? this.hero?.clock ?? 0 : 0);');
    expect(scene).toContain('hero.destroy(this.keepPoster ? id : undefined);');
    expect(scene).toContain('this.leaving = this.keepPoster = true;\n      this.scene.start(SCENE_KEYS.title);');
    expect(scene).toContain('this.leaving = this.keepPoster = this.keepArt = true;');
    expect(method(scene, '  private sortieNow(): void')).not.toMatch(/keepPoster|keepArt/);
  });
  it('絵が切り替わる途中の「出撃準備」（札の 2 度押し）は、下の絵と濃さを 1 回だけ渡し、切り替わったら下の絵を消す', () => {
    const title = src('scenes/title-scene.ts');
    expect(title).toContain('const under = this.keepPoster ? (this.hero?.under ?? null) : null;');
    expect(title).toContain('this.registry.set(REGISTRY_KEY_HERO_UNDER, under);');
    expect(scene).toContain('this.registry.set(REGISTRY_KEY_HERO_UNDER, null);');
    const hero = src('ui/title-hero.ts');
    expect(method(hero, '  update(dtMs: number, paint = true): void')).toContain('this.hideBack();\n        this.releaseHeld();');
    expect(method(hero, '  private releaseHeld(): void')).toContain('dropHeroTextures(this.scene, [f.id]);');
  });
  it('「装備」は Title の「出撃準備」と同じ所にあるので、開いてすぐの押しを長めに受けない（切り替えの作り直しでは待たせない）', () => {
    expect(BRF_LOADOUT_GUARD_MS).toBeGreaterThanOrEqual(700);
    expect(BRF_LOADOUT_GUARD_MS).toBeLessThanOrEqual(1000);
    expect(src('ui/briefing-loadout.ts')).toContain('() => onToggle(!l.custom), still ? MENU_INPUT_DELAY_MS : BRF_LOADOUT_GUARD_MS);');
    expect(scene).toContain('addLoadoutToggle(this, base, loadout, rail.loadout, this.still, (custom) => {');
  });
  it('出る時に、この画面のテクスチャを全部消す（装備の切り替えだけ残す）', () => {
    expect(scene).toContain('view.destroy(this.keepArt);');
    expect(method(view, '  destroy(keep: boolean): void')).toContain('if (!keep) dropBriefTextures(this.stage.scene);');
    const art = src('assets/briefing-art.ts');
    expect(art).toContain('if (k.startsWith(PREFIX)) scene.textures.remove(k);');
    for (const f of ['ui/briefing-view.ts', 'ui/briefing-chart-view.ts', 'ui/briefing-console.ts', 'ui/briefing-rail.ts', 'ui/briefing-left.ts', 'scenes/briefing-scene.ts']) expect(src(f), f).not.toMatch(/createCanvas|generateTexture/);
  });
  it('空襲の夜: 選ぶまで「出撃」は押せず一言「先に 2 択を選ぶ」・選んだら 1 回だけ・「← 任務一覧」は選ぶ前だけ・二重遷移なし', () => {
    expect(scene).toContain('if (waiting) this.go.setEnabled(false);');
    const c = method(scene, '  choose(c: number): void');
    for (const s of ['s.choice !== RAID_NONE', "this.options[c - 1]?.setSelected(true);", 'this.options[2 - c]?.setEnabled(false);', 'this.back?.setEnabled(false);', 'this.go?.setEnabled(true);', "this.go?.setSub('');", 'this.go?.setSkin(TITLE_SKIN_GOLD);']) expect(c, s).toContain(s);
    expect(c.indexOf('view.finish();')).toBeLessThan(c.indexOf('setEnabled(')); // 入りの段が後から濃さを戻さない
    const g = method(scene, '  private sortieNow(): void');
    expect(g).toContain('if (this.leaving) return;\n    if (this.sortie.raid && this.sortie.choice === RAID_NONE) return;\n    this.leaving = true;');
    expect(g).toContain('this.registry.set(REGISTRY_KEY_PENDING_SORTIE, null);\n    this.scene.start(SCENE_KEYS.mission, this.sortie);');
  });
  it('毎フレームの道（update・place）は作らない・描き直さない・字を替えない（§7）', () => {
    const paths = [method(scene, 'override update('), method(view, '  update(dtMs: number): void'), method(src('ui/briefing-entry.ts'), '  update(dtMs: number): void'), method(src('ui/briefing-entry.ts'), '  private place('), method(src('ui/title-hero.ts'), '  private place(')];
    for (const p of paths) expect(p).not.toMatch(/\bnew |\.map\(|\.filter\(|\.slice\(|\.forEach\(|setText\(|\.clear\(|\.\.\.|= \{|= \[/);
  });
  it('塊ごとの物の名はみな違い、ヘッドレスの道具（scripts/headless/brief-read.mjs）と同じ', () => {
    const names = Object.values(BRF_NAMES);
    expect(new Set(names).size).toBe(names.length);
    const lib = readFileSync(join(SRC, '..', 'scripts', 'headless', 'brief-read.mjs'), 'utf8');
    for (const n of names) {
      expect(n).toMatch(/^brief-[a-z]+$/);
      expect(lib, n).toContain(`'${n}'`);
    }
  });
  it('出撃準備のファイルは 300 行以下・頭に注・乱数は種つき（core/rng）だけ', () => {
    const files = ['ui', 'assets', 'config'].flatMap((d) => readdirSync(join(SRC, d)).filter((f) => /^briefing/.test(f)).map((f) => `${d}/${f}`)).concat('scenes/briefing-scene.ts', 'ui/menu-ui.ts', 'ui/title-hero.ts', 'scenes/title-scene.ts');
    expect(files.length).toBeGreaterThan(25);
    for (const f of files) {
      const t = src(f);
      expect(t.split('\n').length - 1, f).toBeLessThanOrEqual(300);
      expect(t, f).not.toMatch(/Math\.random|Date\.now/);
      expect(t.startsWith('// '), f).toBe(true); // 何の・なぜの頭の注
    }
    expect(existsSync(join(SRC, 'ui/briefing-trophy.ts'))).toBe(false);
  });
});
