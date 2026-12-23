// 出撃準備（v0.13.5）の置き方を文から組んで、破れを数える道具（tests/briefing-layout と、任務ごとの試験が使う）。テストではない（vitest は *.test.ts だけ拾う）。
// 幅は見積もり（titleEm: 半角 0.602 em・全角 1 em）。本当の字の重なりは scripts/headless/en-sweep がビルドした画面で日本語と英語の両方を見る。
import { recogLength } from '../src/assets/briefing-recog';
import { BRF_BOTTOM, BRF_LABEL_PX, BRF_M, BRF_MIN_PX, BRF_RAIL_PAD, BRF_X } from '../src/config/briefing-layout-config';
import { enemyNameJa, getBriefingRecord, riskLabelJa } from '../src/config/briefing-data';
import { gameData } from '../src/config/game-data';
import { briefingRows, type BriefingRow } from '../src/core/briefing';
import { briefLayout, type BriefLayout, type BriefLayoutInput, type RaidTexts } from '../src/ui/briefing-layout';
import { bareGroup, briefView, type BriefFigure, type BriefView } from '../src/ui/briefing-typeset';
import { wrapLines, type Fit } from '../src/ui/briefing-wrap';
import { titleEm, type TitleRect } from '../src/ui/title-layout';
import { briefingNumbers, buildWorldSetup } from '../src/systems/world-setup';

/** 見る論理幅（iPhone SE・間・iPhone 15・上限） */
export const BRIEF_WIDTHS = [1280, 1420, 1560, 1584] as const;

export interface LayoutCase {
  rows: readonly BriefingRow[];
  title: string;
  note: string;
  noteLabel: string;
  enemyIds: readonly string[];
  trophy?: string;
  loadout?: boolean;
  raid?: RaidTexts;
  /** 一言の行の最後に足す文（港内空襲の無い静かな夜） */
  calm?: string;
}

export function inputOf(c: LayoutCase): BriefLayoutInput {
  const view = briefView(c.rows);
  if (c.calm) view.notes.push(c.calm);
  return { view, title: c.title, trophy: c.trophy ?? '', history: c.note, historyLabel: c.noteLabel, loadout: c.loadout ?? false, shipLengths: c.enemyIds.map(recogLength), raid: c.raid ?? null };
}

/** 任務の日本語の画面の置き方（今夜は data のまま・見越し点の句つき） */
export function missionLayoutJa(id: string, hard: boolean, W: number, aim = '見越し点マーカー 使用可', o: { trophy?: string; loadout?: boolean } = {}): { q: BriefLayoutInput; l: BriefLayout } {
  const s = buildWorldSetup(gameData, id, { hard });
  const rec = { ...getBriefingRecord(gameData, id, hard), hazardIds: s.hazardsTonight, absentHazardIds: s.absentHazards };
  const rows = briefingRows(rec, briefingNumbers(s, aim), (e) => enemyNameJa(gameData, e), (h) => riskLabelJa(gameData, h));
  const q = inputOf({ rows, title: rec.titleJa, note: rec.noteJa, noteLabel: '史実', enemyIds: [...new Set(rec.enemyIds)], ...o });
  return { q, l: briefLayout(W, q) };
}

/** 空白と区切りを除いた字（折り返しと置き分けで字が落ちていないかの比べ） */
export const inkOf = (s: string): string => s.replace(/[\s\u00a0]/g, '');

/** 行の頭に来てはいけない字（英語は語の間でしか折らない） */
const BAD_HEAD = /^[、。，．・）」』］！？ー…／ぁぃぅぇぉっゃゅょァィゥェォッャュョ]/;

/** 置き方の破れ（空なら良い） */
export function layoutProblems(l: BriefLayout, q: BriefLayoutInput): string[] {
  const bad: string[] = [];
  const say = (ok: boolean, why: string): void => { if (!ok) bad.push(why); };
  const v = q.view;
  const { left, rail, console: con } = l;
  const railX = rail.cta.x;
  const fit = (name: string, f: Fit, text: string, w: number, indent = 0): void => {
    if (text === '') return;
    say(f.px >= BRF_MIN_PX, `${name} の字 ${f.px} px`);
    say(inkOf(f.lines.join('')) === inkOf(text), `${name} の字が落ちた「${f.lines.join('/')}」`);
    f.lines.forEach((t, i) => {
      say(titleEm(t) * f.px + (i === 0 ? indent : 0) <= w + 0.5, `${name} の ${i + 1} 行目が幅 ${w} を超える「${t}」`);
      say(i === 0 || !BAD_HEAD.test(t), `${name} の行の頭「${t}」`);
    });
  };
  const inside = (name: string, r: TitleRect): void => say(r.x >= 0 && r.x + r.w <= l.W - BRF_M + 0.5 && r.y >= 16 && r.y + r.h <= BRF_BOTTOM + 0.5, `${name} が画面の外`);
  // 頭
  const titleRight = BRF_X + titleEm(q.title) * l.titlePx;
  say(l.titlePx >= 28, `題の字 ${l.titlePx}`);
  say(titleRight <= railX - 16, '題が右の柱にかかる');
  if (q.trophy) {
    say(l.cupPx >= BRF_MIN_PX, `杯の字 ${l.cupPx}`);
    say(l.cupX >= titleRight + 20 && l.cupX + 48 + titleEm(q.trophy) * l.cupPx <= railX - 15.5, '杯の文が題か右の柱にかかる');
  }
  // 左の列
  const textW = l.L;
  fit('目的', left.goal, v.goal, textW);
  fit('成功', left.success, v.success, textW, left.successIndent);
  fit('成功の輪', left.ring, bareGroup(v.ring), textW - 30);
  fit('手がかり', left.hint, v.hazardHint.join(' '), textW - 30);
  say(inkOf(left.chips.map((c) => c.text).join('')) === inkOf(v.hazards.join('') + v.absent), '危険の項目の字が落ちた');
  for (const c of left.chips) say(c.x + titleEm(c.text) * left.density.body <= BRF_X + textW + 0.5, `危険の項目が列の外「${c.text}」`);
  say(left.bottom <= con.hairY - 6, `左の列の下端 ${left.bottom.toFixed(0)} > 計器の線 ${con.hairY.toFixed(0)} − 6`);
  // 計器
  fit('史実', con.history, q.history, con.C, con.historyIndent);
  say(con.historyY + con.history.h <= BRF_BOTTOM + 0.01, '史実が下にはみ出す');
  say(con.notePx >= BRF_MIN_PX && inkOf(con.notes.map((c) => c.text).join('')) === inkOf(v.notes.join('')), '一言の行の字が落ちた');
  for (const c of con.notes) say(c.x + titleEm(c.text) * con.notePx <= BRF_X + con.C + 0.5 && c.y + 20 <= con.historyY, `一言の行がはみ出す「${c.text}」`);
  const figure = (name: string, r: TitleRect, f: BriefFigure | null, head: number): void => {
    if (!f) return;
    say(titleEm(f.num) * 46 + titleEm(f.unit) * 20 + 5 <= r.w + 0.5, `${name} の数字が枠 ${r.w.toFixed(0)} を超える`);
    say(head + 25 + titleEm(f.label) * con.style.label <= r.w + 3, `${name} の名が枠を超える`);
  };
  figure('時計', con.clock, v.clock, titleEm(v.labels[5]!) * 16 + 10);
  figure('燃料', con.fuel, v.fuel, 0);
  figure('魚雷', con.weapon, v.weapon, 0);
  say(con.gauge.w >= (v.bars.length > 0 ? 330 : 150), `距離の棒の幅 ${con.gauge.w.toFixed(0)}`);
  if (v.bars.length > 0) {
    const b = con.bars;
    say(b.w >= 130, `距離の棒の溝 ${b.w.toFixed(0)}`); // 見える 1500 m と静音 1300 m の差が見える長さ
    v.bars.forEach((q0, i) => say(b.labelX[i]! + titleEm(q0.label) * con.style.bar <= b.x - 6, `距離の名が溝にかかる「${q0.label}」`));
    say(b.ys[b.ys.length - 1]! + con.style.bar <= con.figH, '距離の棒が数字の行を超える');
    say(b.ys.every((y, i) => i === 0 || y - b.ys[i - 1]! >= con.style.bar), '距離の棒の行が重なる');
    const group = v.bars.find((q0) => q0.group !== '')?.group ?? '';
    say(titleEm(group) * con.style.bar <= (b.stacked ? con.gauge.w : Math.max(...b.labelX)) , `組の名が距離の名にかかる「${group}」`);
  }
  const captionBottom = (f: BriefFigure | null, w: number): number => (f?.note ? con.style.capDy + wrapLines(bareGroup(f.note), con.style.cap, w + 2).length * con.style.capLh - 4 : 0);
  say(Math.max(captionBottom(v.clock, con.clockNoteW), captionBottom(v.fuel, con.fuel.w)) <= con.figH + 6, '数字の一言が一言の行にかかる');
  say(titleEm(v.labels[2]!) * BRF_LABEL_PX + 10 + 27 + titleEm(v.moon) * BRF_MIN_PX <= con.gauge.w + 0.5, `月（時）の語が時計にかかる「${v.moon}」（棒の幅 ${con.gauge.w.toFixed(0)}）`);
  const last = v.weapon ? con.weapon : con.fuel;
  say(last.x + last.w <= BRF_X + con.C + 0.5, '数字が右の柱にかかる');
  // 右の柱
  for (const [name, r] of [['出撃', rail.cta], ['柱', rail.panel], ['任務一覧', l.back], ...(q.loadout ? [['装備', rail.loadout] as const] : [])] as const) inside(name, r);
  const above = q.loadout ? rail.loadout : rail.cta;
  say(rail.panel.y >= l.back.y + l.back.h + 8, '柱が「任務一覧」にかかる');
  if (!rail.raid) say(rail.panel.y + rail.panel.h <= above.y - 11.5, '柱が下のボタンにかかる');
  const e = rail.enemy;
  const inner = e.box.w - 2 * BRF_RAIL_PAD;
  fit('敵の見出し', e.head, bareGroup(v.from), inner, e.headIndent);
  fit('敵の句', e.extra, v.enemyExtra.join(' '), inner);
  v.enemy.forEach((q0) => say(e.shipW + 12 + titleEm(q0.name) * e.namePx + 12 + titleEm(q0.count) * 22 <= inner + 2.5, `敵の行がはみ出す「${q0.name}」`));
  say(e.rowY + v.enemy.length * e.pitch <= e.box.y + e.box.h && (e.extra.h === 0 || e.extraY + e.extra.h <= e.box.y + e.box.h), '敵の識別表の中身が枠を超える');
  if (rail.chart) say(rail.chart.h >= e.box.w * 0.55 && Math.abs(rail.chart.y + rail.chart.h - e.box.y) < 0.01, `海図の高さ ${rail.chart.h.toFixed(0)}`);
  const r = rail.raid;
  if (r) {
    say(!rail.chart, '2 択の夜に海図がある');
    say(r.box.y >= e.box.y + e.box.h + 6 && r.box.y + r.box.h <= rail.cta.y - 6, '警報の札が敵の表か「出撃」にかかる');
    say(r.titlePx >= BRF_MIN_PX && r.headPx >= BRF_MIN_PX, '警報の札の字');
    say(r.b.y + r.b.h <= r.box.y + r.box.h && r.a.y + r.a.h <= r.b.y, '2 択のボタンが札を超える');
  }
  return bad;
}

/** 画面に出る字の全部（区切りと、自分の行を貰った括弧を除いた 6 行と同じ字になる） */
export function shownText(v: BriefView): string {
  const fig = (f: BriefFigure | null): string => (f ? f.label + f.num + f.unit + bareGroup(f.note) : '');
  const groups = [...new Set(v.bars.map((b) => b.group))].join('');
  return [
    v.goal, v.success, bareGroup(v.ring), v.moon, groups, ...v.bars.map((b) => `${b.label}${b.m}m`), ...v.skyLines, ...v.enemy.map((e) => e.name + e.count), bareGroup(v.from), ...v.enemyExtra,
    ...v.hazards, v.absent, ...v.hazardHint, fig(v.clock), fig(v.fuel), fig(v.weapon), ...v.notes,
  ].join('');
}
