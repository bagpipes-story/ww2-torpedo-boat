// 任務の選択画面（v0.13.3。ユーザーの要望 2026-12-23「シナリオ選択画面を凄腕のゲームクリエイターとして改良して欲しい」）の置き方と決め。
// - ui/title-layout: 論理幅 1,280〜1,584 の 8 刻みの全部で、どのボタンも画面の内・重ならない・押せる大きさ。ビルド番号（上中央）と題にかからない
// - 字: 日本語も英語も、ボタン・札・左の列に収まる（縮めても 16 px 以上）。達成の条件は 3 行まで（日本語は 2 行）
// - 札の題の割り方・操作の一言の割り方・初めに選ぶ任務
// - 配線（ソース）: 札は選ぶ・もう一度で出撃準備・曲と音・支度金の順
// menu-config・game-config は DOM を読むので import しない（要る値はソースを読んで結ぶ）
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { missionAchieveEn, missionAchieveJa } from '../src/config/briefing-data';
import { getCampaigns, getMenuEntries } from '../src/config/campaign-data';
import { gameData } from '../src/config/game-data';
import { LANG_BUTTON_PAD_X, LANG_BUTTON_SUB_PX, LANG_BUTTON_TITLE_PX } from '../src/config/lang-config';
import { TITLE_RAID_JA, TITLE_RAID_PX, TITLE_RAID_SUB_PX } from '../src/config/raid-menu-config';
import { TITLE_STORE_JA, TITLE_STORE_PX, TITLE_STORE_SUB_PX } from '../src/config/store-layout-config';
import { TITLE_HINT_BY_CAMPAIGN_JA, TITLE_HINT_PX } from '../src/config/title-hint-config';
import * as T from '../src/config/title-layout-config';
import { BRIEF_TROPHY_HARD_JA } from '../src/config/trophy-config';
import { setLang } from '../src/i18n/lang';
import { BRIEF_TROPHY_EN } from '../src/i18n/en/briefing';
import { EN_TITLE } from '../src/i18n/en/title';
import { formatPoints } from '../src/ui/store-texts';
import { titleCardLines, titleHintLines, titleInitialIndex, titleLayout, titleNextIndex, type TitleRect } from '../src/ui/title-layout';
import { textWidthPx } from './pt-ui-kit';

const src = (f: string): string => readFileSync(join(__dirname, '..', 'src', f), 'utf8');
const strConst = (file: string, name: string): string => new RegExp(`export const ${name} = '([^']*)';`).exec(src(file))![1]!;
const WIDTHS: number[] = [];
for (let w = 1280; w <= 1584; w += 8) WIDTHS.push(w);
/** 表示倍率 852 / 1560（iPhone 15 横）で pt に */
const PT = 852 / 1560;
const HUD_FONT_DEBUG_PX = 18;
const over = (a: TitleRect, b: TitleRect): boolean => a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h && b.y < a.y + a.h;
const all = (w: number, n: number): { name: string; r: TitleRect }[] => {
  const l = titleLayout(w, n);
  return [
    { name: '曲', r: l.music }, { name: '音', r: l.sound }, { name: '言語', r: l.lang }, { name: '出撃準備', r: l.cta },
    ...l.tabs.map((r, i) => ({ name: `タブ ${i}`, r })), ...l.doors(2).map((r, i) => ({ name: `入口 ${i}`, r })), ...l.toggles.map((r, i) => ({ name: `切り替え ${i}`, r })), ...l.cards.map((r, i) => ({ name: `札 ${i}`, r })),
  ];
};
afterEach(() => setLang('ja'));

describe('置き方（ui/title-layout。論理幅 1,280〜1,584 の全部・6〜8 任務）', () => {
  it('どのボタンも画面の内（左右 24）で、互いに重ならない', () => {
    for (const w of WIDTHS) {
      for (const n of [6, 7, 8]) {
        const rs = all(w, n);
        for (const { name, r } of rs) {
          expect(r.x, `${w} ${name}`).toBeGreaterThanOrEqual(T.TITLE_M - 1e-6);
          expect(r.x + r.w, `${w} ${name}`).toBeLessThanOrEqual(w - T.TITLE_M + 1e-6);
          expect(r.y >= 0 && r.y + r.h <= 720, `${w} ${name}`).toBe(true);
        }
        for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) expect(over(rs[i]!.r, rs[j]!.r), `${w}: ${rs[i]!.name} と ${rs[j]!.name}`).toBe(false);
      }
    }
  });
  it('押しやすさ: iPhone 15 横でどれも高さ 41 pt・幅 60 pt 以上、札は 77 × 67 pt 以上、「出撃準備」は一番大きい（180 × 48 pt）', () => {
    for (const n of [6, 7]) {
      for (const { name, r } of all(1560, n)) {
        expect(r.h * PT, name).toBeGreaterThanOrEqual(41);
        expect(r.w * PT, name).toBeGreaterThanOrEqual(60);
      }
      const c = titleLayout(1560, n).cards[0]!;
      expect(c.w * PT).toBeGreaterThanOrEqual(77);
      expect(c.h * PT).toBeGreaterThanOrEqual(67);
    }
    const cta = titleLayout(1560, 7).cta;
    expect([Math.round(cta.w * PT), Math.round(cta.h * PT)]).toEqual([180, 48]);
  });
  it('上中央のビルド番号（長い枝の名でも）と題・曲のボタンは重ならない。題とタブ・任務の中身の列も', () => {
    const label = 'claude/v0.13.3-title@0000000';
    for (const w of WIDTHS) {
      const l = titleLayout(w, 7);
      const half = textWidthPx(label, HUD_FONT_DEBUG_PX) / 2;
      expect(l.music.x - (w / 2 + half), `${w}`).toBeGreaterThanOrEqual(24);
      expect(w / 2 - half - (T.TITLE_M + textWidthPx(T.TITLE_LOGO_TEXT, T.TITLE_LOGO_PX)), `${w}`).toBeGreaterThanOrEqual(24);
      expect(l.doors(2)[0]!.x - (l.tabs[1]!.x + l.tabs[1]!.w), `${w}`).toBeGreaterThanOrEqual(24);
    }
    expect(T.TITLE_LOGO_Y + T.TITLE_LOGO_PX * 1.25).toBeLessThanOrEqual(T.TITLE_NAV_Y);
    expect(T.TITLE_NAV_Y + T.TITLE_BAR_H).toBeLessThan(T.TITLE_INFO_META_Y);
    expect(T.TITLE_HINT_BOTTOM).toBeLessThan(T.TITLE_ACTION_Y);
    expect(T.TITLE_ACTION_Y + T.TITLE_ACTION_H).toBeLessThan(T.TITLE_CARD_Y);
  });
  it('入口は右から詰める（片方だけなら右端・無ければ何も置かない）', () => {
    const l = titleLayout(1560, 7);
    expect(l.doors(0)).toEqual([]);
    expect(l.doors(1)[0]).toEqual(l.doors(2)[1]);
    expect(l.doors(1)[0]!.x + l.doors(1)[0]!.w).toBe(1560 - T.TITLE_M);
  });
  it('任務の中身の縦の並び: 見出し → 題 → 場所 → 条件（3 行）→ 印 → 操作の一言（2 行）が重ならない', () => {
    const lh = 1.22;
    expect(T.TITLE_INFO_META_Y + T.TITLE_INFO_META_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_TITLE_Y + 2);
    expect(T.TITLE_INFO_TITLE_Y + T.TITLE_INFO_TITLE_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_PLACE_Y + 2);
    expect(T.TITLE_INFO_PLACE_Y + T.TITLE_INFO_PLACE_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_COND_LABEL_Y);
    expect(T.TITLE_INFO_COND_LABEL_Y + T.TITLE_INFO_COND_LABEL_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_COND_Y);
    expect(T.TITLE_INFO_COND_Y + T.TITLE_INFO_COND_LINES * T.TITLE_INFO_COND_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_MARK_Y);
    expect(T.TITLE_INFO_COND_Y + T.TITLE_INFO_COND_AIR + 2 * T.TITLE_INFO_COND_PX * lh).toBeLessThanOrEqual(T.TITLE_INFO_MARK_Y); // 2 行までは下げて間を空ける
    expect(T.TITLE_INFO_MARK_Y + T.TITLE_INFO_TROPHY_PX).toBeLessThanOrEqual(T.TITLE_HINT_BOTTOM - 2 * TITLE_HINT_PX * lh);
  });
});

/** 縮めて収めても字の下限 px 以上か */
const fits = (text: string, px: number, w: number): void => {
  const eff = px * Math.min(1, w / textWidthPx(text, px));
  expect(eff, `${text}（${px} px・幅 ${Math.round(w)}）`).toBeGreaterThanOrEqual(T.TITLE_MIN_PX - 1e-6);
};
/** 折り返した行の数の見積もり（日本語は字ごと・英語は語ごと） */
const linesOf = (text: string, px: number, w: number): number => {
  let n = 1;
  let x = 0;
  for (const tok of text.split(/(?<= )|(?=[^\x20-\x7e])|(?<=[^\x20-\x7e])/)) {
    const tw = textWidthPx(tok, px);
    if (x + tw > w && x > 0) { n++; x = 0; }
    x += tw;
  }
  return n;
};

describe('字が収まる（いちばん狭い 1,280）', () => {
  const L = titleLayout(1280, 7);
  const inner = (r: TitleRect, pad = T.TITLE_SMALL_PAD_X): number => r.w - 2 * pad;
  it('日本語: 曲・音・言語・入口・タブ・切り替え', () => {
    for (const t of [T.TITLE_MUSIC_ON_JA, T.TITLE_MUSIC_OFF_JA]) fits(t, T.TITLE_SOUND_PX, inner(L.music));
    for (const t of [T.TITLE_SOUND_ON_JA, T.TITLE_SOUND_OFF_JA]) fits(t, T.TITLE_SOUND_PX, inner(L.sound));
    fits(T.TITLE_SOUND_SUB_JA, T.TITLE_SOUND_SUB_PX, inner(L.sound));
    for (const t of ['English', '日本語']) fits(t, LANG_BUTTON_TITLE_PX, inner(L.lang, LANG_BUTTON_PAD_X));
    for (const t of ['言語', EN_TITLE.langSub]) fits(t, LANG_BUTTON_SUB_PX, inner(L.lang, LANG_BUTTON_PAD_X));
    const door = L.doors(2)[0]!;
    fits(TITLE_STORE_JA, TITLE_STORE_PX, inner(door));
    fits(`${formatPoints(9_999_999)} 点`, TITLE_STORE_SUB_PX, inner(door));
    fits(TITLE_RAID_JA, TITLE_RAID_PX, inner(door));
    fits('届いた面 99 面', TITLE_RAID_SUB_PX, inner(door));
    const tab = inner(L.tabs[0]!, T.TITLE_TAB_PAD_X);
    for (const c of getCampaigns(gameData)) fits(c.nameJa, T.TITLE_TAB_PX, tab);
    for (const t of ['タップで切替 ・ 達成 7/7', '米PT 3 任務の帰投で解放 0/3']) fits(t, T.TITLE_TAB_SUB_PX, tab);
    const tog = inner(L.toggles[0], T.TITLE_TOGGLE_PAD_X);
    for (const t of ['難易度: ノーマル', '史実モード: オフ', '見越し点マーカー: 使わない', '見越し点マーカー: 未解放']) fits(t, T.TITLE_TOGGLE_PX, tog);
    for (const t of ['ハードは敵の数が増える', 'タップで切替', '敵の回避 ×1.5 ・ 不発 10%', '史実モードでは出ない', 'あと 12 回の任務で解放']) fits(t, T.TITLE_TOGGLE_SUB_PX, tog);
    fits(T.TITLE_CTA_JA, T.TITLE_CTA_PX, L.cta.w - 64);
    // 試験の文は本当の文と同じ（menu-config のソース）
    const menu = src('config/menu-config.ts');
    for (const [n, v] of [['TITLE_DIFF_SUB_JA', 'ハードは敵の数が増える'], ['TITLE_MARKER_SUB_JA', '史実モードでは出ない'], ['TITLE_TAB_SUB_JA', 'タップで切替']] as const) expect(strConst('config/menu-config.ts', n)).toBe(v);
    expect(menu).toContain('  return `${prereqName} ${total} 任務の帰投で解放 ${done}/${total}`;');
  });
  for (const lang of ['ja', 'en'] as const) {
    it(`${lang}: 札の題は 2 行まで・16 px 以上で札の内、見出し・題・場所・条件は左の列の内（条件は 3 行まで・日本語は 2 行。ハードの文も）`, () => {
      setLang(lang);
      for (const c of getCampaigns(gameData)) {
        const es = getMenuEntries(gameData, c.id).entries;
        for (const w of [1280, 1560]) {
          const room = titleLayout(w, es.length).cards[0]!.w - 2 * T.TITLE_CARD_PAD_X;
          for (const e of es) {
            const lines = titleCardLines(e.title, T.TITLE_CARD_TITLE_PX, room);
            expect(lines.length, e.title).toBeLessThanOrEqual(2);
            expect(lines.join('').replace(/ /g, '')).toBe(e.title.replace(/ /g, ''));
            for (const l of lines) fits(l, T.TITLE_CARD_TITLE_PX, room);
            // 題の 2 行と番号の段は重ならない
            expect(T.TITLE_CARD_H - T.TITLE_CARD_PAD_Y - 2 * T.TITLE_CARD_TITLE_PX * 1.22).toBeGreaterThan(T.TITLE_CARD_PAD_Y + T.TITLE_CARD_NO_PX * 1.22 + 20);
          }
        }
        es.forEach((e, i) => {
          const meta = lang === 'ja' ? T.titleMetaJa(i + 1, es.length, e.type, e.date) : EN_TITLE.meta(i + 1, es.length, e.type, e.date);
          expect(textWidthPx(meta, T.TITLE_INFO_META_PX), meta).toBeLessThanOrEqual(T.TITLE_INFO_W + 20);
          expect(T.TITLE_TYPE_JA[e.type], e.type).toBeDefined();
          expect(meta).not.toContain('_');
          fits(e.title, T.TITLE_INFO_TITLE_PX, T.TITLE_INFO_W);
          expect(textWidthPx(e.title, T.TITLE_INFO_TITLE_PX) / T.TITLE_INFO_W, `${e.title} は縮めても 0.8 倍以上`).toBeLessThanOrEqual(1.25);
          expect(textWidthPx(e.place, T.TITLE_INFO_PLACE_PX), e.place).toBeLessThanOrEqual(T.TITLE_INFO_W);
          for (const hard of [false, true]) {
            const cond = lang === 'ja' ? missionAchieveJa(gameData, e.id, hard) : missionAchieveEn(gameData, e.id, hard);
            expect(linesOf(cond, T.TITLE_INFO_COND_PX, T.TITLE_INFO_W), `${e.id} ${hard}: ${cond}`).toBeLessThanOrEqual(lang === 'ja' ? 2 : T.TITLE_INFO_COND_LINES);
          }
        });
      }
      const cup = lang === 'ja' ? BRIEF_TROPHY_HARD_JA : BRIEF_TROPHY_EN.hard;
      expect(textWidthPx(cup, T.TITLE_INFO_MARK_PX)).toBeLessThanOrEqual(T.TITLE_INFO_W - 40);
    });
  }
  it('操作の一言は 2 行まで・幅の内（どちらの言語・どちらのタブも）', () => {
    for (const h of [...Object.values(TITLE_HINT_BY_CAMPAIGN_JA), EN_TITLE.hint, ...Object.values(EN_TITLE.hintByCampaign)]) {
      const lines = titleHintLines(h, TITLE_HINT_PX, T.TITLE_HINT_W);
      expect(lines.length, h).toBeLessThanOrEqual(2);
      for (const l of lines) expect(textWidthPx(l, TITLE_HINT_PX), l).toBeLessThanOrEqual(T.TITLE_HINT_W);
    }
    expect(titleHintLines(TITLE_HINT_BY_CAMPAIGN_JA['us_pt']!, TITLE_HINT_PX, T.TITLE_HINT_W)).toHaveLength(1);
  });
});

describe('札の題の割り方', () => {
  const at = (t: string, w = 147): string[] => titleCardLines(t, 17, w);
  it('入れば 1 行・「・」や ": " の後で割る・片仮名の語の途中では割らない・助詞の後で割る', () => {
    expect(at('夜の輸送護衛')).toEqual(['夜の輸送護衛']);
    expect(at('スリガオ海峡・最初の接触')).toEqual(['スリガオ海峡・', '最初の接触']);
    expect(at('ブラケット海峡の夜')).toEqual(['ブラケット', '海峡の夜']);
    expect(at('オルモック湾の決着')).toEqual(['オルモック', '湾の決着']);
    expect(at('東京急行を迎え撃て')).toEqual(['東京急行を', '迎え撃て']);
    expect(at('Surigao: First Contact', 160)).toEqual(['Surigao:', 'First Contact']);
    expect(at('Night in Blackett Strait', 160)).toEqual(['Night in', 'Blackett Strait']);
  });
  it('どう割っても入らない題は入る所まで上の行に詰める（落ちない）', () => {
    const l = at('とても長い任務の名前でどうやっても二行に入らないもの', 100);
    expect(l).toHaveLength(2);
    expect(l.join('')).toBe('とても長い任務の名前でどうやっても二行に入らないもの');
  });
});

describe('初めに選ぶ任務', () => {
  const ids = ['a', 'b', 'c', 'd'];
  const has = (...x: string[]) => (id: string): boolean => x.includes(id);
  it('覚えが無ければまだの一番早い任務。みな達成していれば先頭', () => {
    expect(titleInitialIndex(ids, has(), null)).toBe(0);
    expect(titleInitialIndex(ids, has('a', 'b'), null)).toBe(2);
    expect(titleInitialIndex(ids, has('a', 'b', 'c', 'd'), null)).toBe(0);
  });
  it('前に選んでいた任務に戻る。その間に新しく達成していたら次のまだの任務へ（後ろが無ければ前へ回る）', () => {
    expect(titleInitialIndex(ids, has(), { id: 'c', achieved: false })).toBe(2);
    expect(titleInitialIndex(ids, has('a'), { id: 'a', achieved: true })).toBe(0);
    expect(titleInitialIndex(ids, has('b'), { id: 'b', achieved: false })).toBe(2);
    expect(titleInitialIndex(ids, has('b', 'c'), { id: 'b', achieved: false })).toBe(3);
    expect(titleInitialIndex(ids, has('d'), { id: 'd', achieved: false })).toBe(0);
    expect(titleInitialIndex(ids, has('a', 'b', 'c', 'd'), { id: 'd', achieved: false })).toBe(3);
    expect(titleInitialIndex(ids, has(), { id: 'zz', achieved: false })).toBe(0);
  });
  it('「次」はまだの一番早い任務。みな達成していれば付けない', () => {
    expect([titleNextIndex(ids, has('a')), titleNextIndex(ids, has('a', 'b', 'c', 'd'))]).toEqual([1, -1]);
  });
});

describe('配線（ソース）', () => {
  const scene = src('scenes/title-scene.ts');
  const toggles = src('ui/title-toggles.ts');
  it('札は選ぶ・選んでいる札をもう一度で出撃準備・「出撃準備」も同じ口。seed と registry の覚え方は今まで通り', () => {
    expect(scene).toContain('(i) => (i === this.index ? this.open() : this.select(i))');
    expect(scene).toContain('skin: TITLE_SKIN_GOLD }, () => this.open());');
    expect(scene).toContain('seed: this.bake!.seedFor(missionId), hard: titleHard(this), historical: titleHistorical(this, this.data0) };');
    expect(scene.split('\n').length).toBeLessThanOrEqual(301);
  });
  it('メニューの曲を頼み、曲と音は別の鍵で切り替えて題を直す。作った物は SHUTDOWN で壊す', () => {
    expect(scene).toContain('    sfxMusic(MUSIC_CTX_MENU); //');
    expect(toggles).toContain('    setSoundEnabled(!soundEnabled());\n    soundBtn.setTitle(soundTitle());\n');
    expect(toggles).toContain('    setMusicEnabled(!musicEnabled());\n    musicBtn.setTitle(musicTitle());\n');
    for (const f of ['this.diff', 'this.hist', 'this.marker', 'this.soundBtn', 'this.musicBtn', 'this.langBtn', 'this.cta']) expect(scene).toMatch(new RegExp(`for \\(const b of \\[[^\\]]*${f.replace('.', '\\.')}[,\\]]`));
    expect(scene).toContain('      this.hero?.destroy(this.keepPoster, under);'); // v0.13.5: 出撃準備へ行く時だけ、選んでいる任務の絵（切り替わりの途中なら下の絵も）を残す
  });
  it('update は絵の動きと札の絵と、余りで進む先回りの仕事（v0.13.17。systems/title-bake）だけ（物を作る・文を替えるを毎コマしない）。札の絵は 1 コマに 1 枚', () => {
    const body = /override update\([^)]*\): void \{\n([\s\S]*?)\n  \}/.exec(scene)![1]!;
    expect(body.trim().split('\n').map((l) => l.trim().replace(/ \/\/.*$/, ''))).toEqual(['this.hero?.update(deltaMs);', 'this.cards?.step();', 'const e = this.entries[this.index];', 'if (e?.playable && !this.leaving) this.bake?.update(deltaMs, e.id, titleHard(this), this.hero?.busy !== false || this.input.activePointer.isDown);']);
    const hero = src('ui/title-hero.ts');
    const upd = hero.slice(hero.indexOf('  update(dtMs: number'), hero.indexOf('  private releaseHeld(): void'));
    expect(upd.length).toBeGreaterThan(200);
    const place = hero.slice(hero.indexOf('  private place('));
    for (const s of [upd, place]) expect(s).not.toMatch(/\bnew\b|\.map\(|\.filter\(|setText|=> \(\{/);
  });
});
