// 日本語の文の棚の走査（v0.11.0 S0。英語版の網）。src の TypeScript を構文木で読み、日本語の字（かな・漢字・全角の記号）を含む字の値
// （'…'・`…`・`…${x}…`・/…/）を全部集め、画面に出る文（ui）か開発者だけが見る文（dev＝throw・new Error・console・戻りが never の関数の引数）か
// 模擬（sim）か試聴の場（lab）かに分け、ui の文が英語で選ばれているか（picked）を見る。ゲームは import しない（開発の道具と tests だけ）。
// - 選ばれている（picked）: その字が `isEn() ? 英語 : 日本語` の日本語の側（whenFalse）か `pick(日本語, 英語)` の 1 つ目の引数の中にある（v0.11.0 S7: `if (isEn()) return 英語;` の後の同じブロックの文も）。または字を持つ
//   一番外の宣言（file の頭の const・function）の参照が 1 つ以上あり、どれも選ばれている所にある（参照の無い宣言は選ばれていない扱い。tests だけが使う宣言は
//   UNUSED_OWNERS に名を書いて 'unused'＝ratchet に数えない）。宣言の参照は型検査器で解く（import の別名も）。isEn・pick も記号で解く（別名の import でも同じ）。
// - 規則（tests/i18n-literals と tests/i18n-scan-rules が見る）: R2 pick() の引数は参照か字だけ（呼び出し・呼び出しを含む . の鎖・`${}` のある字は不可＝日本語の時も
//   英語を作るから）・R5 isEn()・pick() を import の時に走る所で呼ばない（file の頭・頭ですぐ呼ぶ関数＝IIFE と頭の呼び出しの引数の関数・class の static の
//   初期値と static ブロック。言語は Boot が全部の import の後に決める。頭の宣言から呼ぶ別の関数の中は構文では見えない＝S1 から lang.ts の数えで試験が見る）・
//   R6 英語の側（whenTrue）に日本語の字を置かない・R7 src/i18n の日本語の字は表の鍵（プロパティの名前）だけ・R8 src/i18n/en の値の import と export … from は
//   src/i18n の中だけ（ui・core からは import type だけ＝循環で落ちない）・R9 src の module を名前空間（import * as）と値の import() で読まない（参照を記号で数えられない）。
//   例外は 1 つだけ: ページの入口 boot.ts の `import('./main')` の `void import(…)` か `.then(名, 名)`（v0.13.13。main は何も export しない＝名前を読まないので数えに関わらない）。
// - 分け方: 模擬の file の名（SIM_FILE）でも main.ts から値の import で届く file は ui（ゲームが読むので）。
// - 保存の基準（tests/fixtures/i18n/ja-literals.json）: src/i18n を除く日本語の字の多重集合（字の中身だけ。`${}` の中の式は比べない）。動かすのは良く、
//   書き換え・消し・足しは不可（足してよいのは ALLOWED_ADDITIONS だけ）。後の版で日本語の文を変えた時は --write-baseline で作り直す（CHANGELOG に書く）。
// - ratchet（tests/fixtures/i18n/pending.json）: file ごとの選ばれていない ui の字の数。英語を足すたびに減り、S7 で 0。--write-pending は増えた file があれば
//   書かずに止まる（--allow-increase で書く）。
// - 見ない物（字の網の外）: 関数の中の字の位置の入れ替え・`${}` の式の変更・data/*.json の字（data-bytes が bytes を固定。英語は id ごとの表）＝画面は screens-ab と単体の試験が見る。
// 実行: node scripts/i18n/scan-ja.mjs [--summary] [--list=<file の一部>] [--write-baseline] [--write-pending [--allow-increase]]
// scan({ src }) は別の src の木（tests/i18n-scan-rules の一時の file）も読む。
import { readdirSync, readFileSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ts = require('typescript');

export const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = join(REPO, 'src');
export const BASELINE_PATH = join(REPO, 'tests', 'fixtures', 'i18n', 'ja-literals.json');
export const PENDING_PATH = join(REPO, 'tests', 'fixtures', 'i18n', 'pending.json');
/** 基準を取った commit（v0.10.4 のマージ） */
export const BASELINE_COMMIT = '2a7ce73';
/** 日本語の字: 全角の句読点・かな・漢字（拡張 A も）・全角の英数と記号（・（）［］！：など） */
export const CJK = /[　-〿぀-ヿ㐀-䶿一-鿿＀-￯]/;
/** 保存の基準に無くても足してよい日本語の字（Title の言語のボタン。v0.11.0 S1） */
export const ALLOWED_ADDITIONS = ['日本語', '言語'];
/** 模擬・較正・探りの file（ゲームの画面に出ない） */
const SIM_FILE = /(calibration|sim-setup|sim-bands|sim-knobs|-sim\.ts$|-sim-|sim-cell|probe)/;
/** 試聴の場（?sfxlab）と ?debug の読み出し（画面に出ない・出ても開発者だけ） */
const LAB_FILES = new Set(['pwa/service-worker.ts', 'config/music-lab-config.ts', 'config/sound-lab-config.ts', 'scenes/music-lab-scene.ts', 'scenes/sound-lab-scene.ts', 'assets/sfx-variants.ts', 'systems/sfx-lab-demo.ts']);
const DEBUG_FILE = /^config\/debug-[^/]+\.ts$/;
/** data の読み出しと検査の file（字は検査の文と場所の名だけ）。画面の字を持つ file は UI_DATA_FILES に置く */
const DATA_FILE = /^(config|core)\/[^/]+-data\.ts$/;
/** data の file でも画面の字を持つ（core/landing-data の joinDirsJa の「と」「・」・config/pt-look-data の「炎上」） */
const UI_DATA_FILES = new Set(['core/landing-data.ts', 'config/pt-look-data.ts']);
/** 型の規則では分けられない開発者の字（file と字の中身）: data の source に書く文 */
const DEV_KEYS = new Set(['config/custom-loadout.ts\u0000design (ストアの品 ${}。config/custom-loadout)']);
/** 英語の表の置き場（保存の基準の外） */
const I18N_DIR = 'i18n/';
/** src に参照の無い（tests だけが使う）画面の字の宣言（file:名前）。'unused'＝ratchet に数えない（字は保存の基準に残る）。tests/i18n-literals が参照 0 のままかを見る */
export const UNUSED_OWNERS = ['core/briefing.ts:PT_GUN_BRIEFING_JA'];
/**
 * 運ぶ日本語（v0.11.0 S7）: 英語の画面に出さず、値として運ぶか英語の表の鍵・形の決めに使うだけの日本語の字を持つ宣言（file:名 → わけ）。'carried'＝ratchet に数えない。
 * 英語の画面に日本語が出ないことは scripts/headless/en-sweep が見る（ここは字の網の外の道の宣言だけ。英語を選ぶ所で選べる物はここに入れずに選ぶ）。
 * tests/i18n-literals が「どの鍵もまだ運ぶ日本語の字を持つ」を見る（古い鍵を残さない）
 */
export const CARRIED_OWNERS = {
  'config/pt-config.ts:PT_NAME_DEFAULT_JA': 'PT の隊の名の既定をテレメトリと Result の材料に入れて運ぶ（英語は id か値で i18n/en の表が選ぶ）',
  'config/pt-config.ts:PT_SUNK_DEFAULT_JA': '沈め方の言葉をテレメトリの ptNames.sunkJa に入れて運ぶ（英語は i18n/en/pt の ptSunkWordEn が値で選ぶ）',
  'config/pt-look-data.ts:PT_SUNK_BY_FUEL_JA': '同上（燃料ごとの言葉）',
  'config/strait-hud-config.ts:BOW_ON_NOUN_BY_CLASS_JA': '艦種の名詞をテレメトリと Result の材料に入れて運ぶ（英語は i18n/en/recon の classNounEn が値で選ぶ）',
  'core/briefing.ts:formatDateJa': '日付の日本語（英語の画面は i18n/en/format の dateEn。日本語の Briefing の副題が呼ぶ）',
  'core/briefing.ts:shortLabelJa': '資料の注記を落とす「（」の探し（文字の操作。名は英語の表の鍵になる）',
  'core/briefing.ts:COMPASS_JA': '8 方位の日本語（英語の表 dirEn・dirShortEn の鍵）',
  'core/briefing.ts:compassJa': '同上（海域の中心の「中央」）',
  'core/dawn-withdraw.ts:retireDirJa': '退く方角の日本語（英語の表 dirEn の鍵）',
  'core/dawn-withdraw.ts:dawnWithdrawFromData': 'data の検査の例外の頭（開発者の文）',
  'core/dawn-air.ts:dawnAirFromData': 'data の検査の例外の頭（開発者の文）',
  'core/landing-data.ts:joinDirsJa': 'PT の来る方角の並び（英語は i18n/en/hud の dirsShortInOrderEn が読む）',
  'config/shoal-art-config.ts:SHOAL_KIND_BY_LABEL': '浅瀬の名（data の label_ja）→ 絵の種類の表の鍵（画面に出さない。v0.13.2）',
  'core/shallows.ts:shallowsFromData': '浅瀬の札の既定の名（英語は i18n/en/hud の shoalLabelEn が値で選ぶ）',
  'systems/anchor-result-part.ts:anchorResultPart': '艦の名の既定（英語は i18n/en/anchor の anchorShipNameEn が値で選ぶ）',
  'systems/pt-telemetry.ts:ptResult': '機銃の名から「機銃」を外す文字の操作（砲の口径だけが残る）',
  'systems/recon-telemetry.ts:reconTelemetryPart': '列の向きと速さの句（英語は i18n/en/recon の fleetEn が読む）',
  'systems/strait-result-part.ts:straitResultPart': '列の呼び名の既定（英語は i18n/en/strait の表が値で選ぶ）',
  'systems/telemetry-create.ts:createTelemetry': '大発の狩り場の手引き（英語は i18n/en/barge の bargeHintEn が読む）',
  'ui/anchor-result.ts:anchorShipNameJa': '記録の名から艦の名を取り出す（英語の表の鍵になる）',
  'ui/briefing-typeset.ts:GRAMMAR': '出撃準備の 6 行の文を計器と識別表に分ける時の形（日本語と英語の両方を読むだけの正規表現。画面に出さない。v0.13.5）',
  'config/custom-loadout.ts:withHeavyGun': 'ストアの重い砲を足した砲の組の名（data の label_ja。英語は i18n/en/briefing の gunLabelEn が区切りと語を英語にする＝tests/i18n-us-s5）',
  'ui/result-doc.ts:WHEN': '見出しの「（夜明け後 N 秒）」を切り出す形（文字の操作。英語の形も同じ式に。v0.13.6）',
  'ui/result-doc.ts:bare': '札と注の括弧を外す文字の操作（v0.13.6）',
  'ui/result-doc.ts:splitScore': 'スコアの行を語とストアの点に分ける区切り（日英の両方の区切りを読む文字の操作。v0.13.6）',
  'ui/result-wrap.ts:NO_HEAD': '行の頭に置けない字（折り返しの文字の操作。v0.13.6）',
  'ui/result-wrap.ts:breakAt': '折ってよい所の句読点と括弧（文字の操作。v0.13.6）',
  'ui/result-wrap.ts:best': '文の途中の短い行を見分ける句点（文字の操作。v0.13.7）',
  'ui/store-info-layout.ts:IDS': '説明の文の中の任務の id の並びの区切り（日本語と英語の両方を読むだけの正規表現。画面に出さない。v0.13.7）',
  'ui/store-info-layout.ts:IDS_IN_PAREN': '同上（括弧ごと消す時の括弧）',
  'ui/result-wrap.ts:cutsOf': '同上（括弧の深さ・行の終わりの区切り）',
  'ui/result-wrap.ts:kindOf': '同上（漢字・片仮名・平仮名の見分け）',
  'ui/result-layout.ts:resultStoreLines': 'ストアの行を括弧と区切りで折る文字の操作（v0.13.6）',
  'ui/result-layout.ts:reasonLines': '終わりの理由を括弧の前で折る文字の操作（v0.13.6）',
  'ui/evac-announce.ts:planesJa': '予告の行の機数の日本語（形の決めに使う。下と同じ）',
  'ui/evac-announce.ts:evacAnnounceJa': '予告の行の形を日本語の幅で決める（英語は ui/evac-announce の evacAnnounceForm が形だけを読む＝v0.11.0 S4b）',
  'ui/raid-end-doc.ts:SEP': '殴り込みの夜の終わりの行を切る形（日本語と英語の両方を読むだけ。画面に出さない。v0.13.20）',
  'ui/raid-end-doc.ts:raidEndTile': '同上（括弧の始まり）',
  'ui/raid-end-doc.ts:pieces': '同上（括弧の外の区切り）',
  'ui/raid-end-doc.ts:raidEndDoc': '同上（ストアの行の頭の区切り）',
  'ui/raid-end-layout.ts:unwrapNote': '同上（全部を包む括弧だけを外す）',
  'ui/line-desk.ts:saidPiece': '行の文から板と 1 行へ分ける形（日本語と英語の両方を読むだけ。画面に出さない。v0.13.20）',
  'ui/line-desk.ts:HOME_M': '同上（帰投の行の距離。印が言う）',
  'ui/line-desk.ts:RECON_LOOK': '同上（報告の任務のわけ。する事は［任務］の行が言う）',
  'ui/line-desk.ts:deskOf': '同上（止まれ・減速・暴風の切れ端）',
  'ui/line-desk.ts:orderOf': '同上（「！」の付いた知らせ）',
  'ui/line-desk.ts:need': '同上（落とす順）',
  'ui/line-desk.ts:PLANE_NO': '同上（何番機か）',
  'ui/line-split.ts:ACTS': '同上（する事の語の順）',
  'ui/line-split.ts:isWarning': '同上（警告の語）',
  'ui/line-split.ts:linePieces': '同上（区切り）',
  'ui/line-split.ts:cutNote': '同上（括弧の注）',
  'ui/line-split.ts:bare': '同上（括弧の殻を外す）',
  'ui/line-split.ts:SEP_JA': '切れ端をつなぐ区切り（joinPieces が切れ端の字から日本語か英語を選ぶ。v0.13.20）',
  'ui/line-split.ts:joinPieces': '同上（「！」の後は空き）',
  'ui/line-split.ts:DIRS_JA': '行の方位 → 回す矢印の角（読むだけ。英語は DIRS_EN。v0.13.20）',
  'ui/line-split.ts:turnDegOf': '同上',
  'ui/line-split.ts:wantsTurn': '同上（曲がれの合図）',
  'ui/line-split.ts:wantsOpposite': '同上（逆へ転舵）',
  'ui/line-split.ts:isAlarm': '同上（場所や敵そのものが危ない語）',
  'ui/line-split.ts:limitKtOf': '同上（守る速さの数）',
  'ui/line-runs.ts:TAG': '上の 2 行の字を札・語・数・注に分ける形（日本語と英語の両方を読むだけ。画面に出さない。v0.13.20）',
  'ui/line-runs.ts:SPLIT': '同上（区切り）',
  'ui/line-runs.ts:NUMS': '同上（数と括弧の注）',
  'ui/line-runs.ts:NOTE': '同上（括弧の注）',
  'ui/line-runs.ts:BANG': '同上（「！」で終わる切れ端）',
  'ui/mission-desk.ts:BOMB': '行の文から危ない間かを読む形（画面に出さない。v0.13.20）',
  'ui/mission-desk.ts:MINE': '同上（機雷）',
  'ui/mission-desk.ts:TURN_TAIL': '同上（壕へ入る途中は「転舵」を外す）',
  'ui/mission-desk.ts:SENTENCE': '成功の文の頭の 1 文を切り出す句点（文字の操作。v0.13.20）',
  'ui/mission-desk.ts:HARD_NOTE': '同上（ハードだけの注の括弧）',
  'ui/mission-desk.ts:SHOAL_ACT': '板の文から守る速さの種類を読む形（画面に出さない。v0.13.20）',
  'ui/mission-desk.ts:CRUISE_ACT': '同上（巡航の上限）',
  'ui/turn-cue.ts:BOMB_READY': '行の文から曲がれの段を読む形（画面に出さない。v0.13.20）',
  'ui/turn-cue.ts:BOMB_RUN': '同上（今すぐかわす）',
  'ui/turn-cue.ts:BOMB_DROP': '同上（落ちてくる）',
  'ui/turn-cue.ts:BOMB_DROP': '同上（投下）',
};

function walk(d, out, other = []) {
  for (const name of readdirSync(d).sort()) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p, out, other);
    else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
    else if (/\.(m?js|cjs|jsx|tsx)$/.test(p)) other.push(p);
  }
  return out;
}

/** 字の日本語（全角を含む文字列）を data/*.json から全部（src/i18n の表の鍵に使ってよい字＝R7b） */
function dataJaStrings() {
  const out = new Set();
  const visit = (v) => {
    if (typeof v === 'string') { if (CJK.test(v)) out.add(v); return; }
    if (Array.isArray(v)) { for (const x of v) visit(x); return; }
    if (v && typeof v === 'object') for (const x of Object.values(v)) visit(x);
  };
  const dataDir = join(REPO, 'data');
  for (const f of readdirSync(dataDir).sort()) if (f.endsWith('.json')) visit(JSON.parse(readFileSync(join(dataDir, f), 'utf8')));
  return out;
}

/** 基準の多重集合の鍵（分け方 \0 字）から字だけ */
export const keyOfBaseline = (k) => k.slice(k.indexOf('\u0000') + 1);

/** 型つきの program（tsconfig.json の設定。別の src の木では vite/client の型を読まない） */
function makeProgram(files, own) {
  const cfg = ts.readConfigFile(join(REPO, 'tsconfig.json'), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, REPO);
  return ts.createProgram(files, { ...parsed.options, noEmit: true, ...(own ? {} : { types: [] }) });
}

const unparen = (n) => { while (n && ts.isParenthesizedExpression(n)) n = n.expression; return n; };
/** 言語の口の file（isEn・pick の宣言の在りか。同じ名前のほかの関数＝音楽の pick などは数えない） */
const LANG_MODULE = 'i18n/lang.ts';
/**
 * 呼び出しの口: 型検査器で callee（識別子か名前空間の . の名前）を記号に解き、別名を元へたどって、src/i18n/lang.ts で宣言した isEn（引数なし）と pick だけを
 * 見分ける（import { isEn as en } の en() も、書いた名前ではなく宣言の名前で）
 */
function langCalls(checker, relOf) {
  const declaredInLang = (callee, name) => {
    const e = unparen(callee);
    const id = e && ts.isIdentifier(e) ? e : e && ts.isPropertyAccessExpression(e) ? e.name : null;
    if (!id) return false;
    let s = checker.getSymbolAtLocation(id);
    if (s && (s.flags & ts.SymbolFlags.Alias)) s = checker.getAliasedSymbol(s);
    const d = s && s.declarations && s.declarations[0];
    return !!d && s.name === name && relOf(d.getSourceFile().fileName) === LANG_MODULE;
  };
  return {
    isIsEnCall: (n) => { n = unparen(n); return !!n && ts.isCallExpression(n) && n.arguments.length === 0 && declaredInLang(n.expression, 'isEn'); },
    isPickCall: (n) => ts.isCallExpression(n) && declaredInLang(n.expression, 'pick'),
  };
}

/** 値の import か（import type・名前の全部が type の import は消える＝実行の依存ではない） */
function valueImport(st) {
  if (ts.isImportDeclaration(st)) {
    const c = st.importClause;
    if (!c) return true; // 副作用の import
    if (c.isTypeOnly) return false;
    if (c.name || (c.namedBindings && ts.isNamespaceImport(c.namedBindings))) return true;
    return !!c.namedBindings && c.namedBindings.elements.some((e) => !e.isTypeOnly);
  }
  if (ts.isExportDeclaration(st)) return !!st.moduleSpecifier && !st.isTypeOnly && !(st.exportClause && ts.isNamedExports(st.exportClause) && st.exportClause.elements.every((e) => e.isTypeOnly));
  return false;
}

/** 相対の module の指定を file へ（.ts か /index.ts。無ければ null） */
function resolveRel(fromFile, spec, have) {
  if (!spec.startsWith('.')) return null;
  const base = join(dirname(fromFile), spec.replace(/\.m?js$/, ''));
  for (const c of [base, `${base}.ts`, join(base, 'index.ts')]) if (have.has(c)) return c;
  return null;
}

/** main.ts から値の import でたどれる file（模擬の名の file でもゲームが読む物を見分ける。main.ts が無い木では空） */
function reachableFromMain(srcDir, sources) {
  const byName = new Map(sources.map((sf) => [sf.fileName, sf]));
  const have = new Set(byName.keys());
  const start = join(srcDir, 'main.ts');
  const out = new Set();
  const todo = have.has(start) ? [start] : [];
  while (todo.length) {
    const f = todo.pop();
    if (out.has(f)) continue;
    out.add(f);
    for (const st of byName.get(f).statements) {
      if (!valueImport(st)) continue;
      const t = resolveRel(f, st.moduleSpecifier.text, have);
      if (t && !out.has(t)) todo.push(t);
    }
  }
  return out;
}

/** 字の中身（テンプレートは字の部分を `${}` でつなぐ。式は比べない） */
function literalKey(n) {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => '${}' + s.literal.text).join('');
  if (ts.isRegularExpressionLiteral(n)) return n.text;
  return null;
}

/** 文がいつも抜ける（return・throw か、最後の文がそうであるブロック） */
function exitsAlways(st) {
  if (ts.isReturnStatement(st) || ts.isThrowStatement(st)) return true;
  return ts.isBlock(st) && st.statements.length > 0 && exitsAlways(st.statements[st.statements.length - 1]);
}

/**
 * n が選ばれている位置（isEn() の日本語の側か pick の 1 つ目）にあるか。英語の側にあれば 'en'。
 * v0.11.0 S7: 同じブロックの前の文が else の無い `if (isEn()) …` で、その then がいつも抜ける（return・throw）なら、後ろの文は日本語の側（早く戻る形＝if/else と同じ）
 */
function pickedPosition(n, lc) {
  const { isIsEnCall, isPickCall } = lc;
  for (let a = n; a.parent && !ts.isSourceFile(a); a = a.parent) {
    const p = a.parent;
    if (ts.isBlock(p) && !ts.isFunctionDeclaration(a)) { // 巻き上げられる function の宣言は英語の側からも呼べる（v0.11.0 S7 の見直し）
      const at = p.statements.indexOf(a);
      for (let i = 0; i < at; i++) {
        const s = p.statements[i];
        if (ts.isIfStatement(s) && !s.elseStatement && isIsEnCall(s.expression) && exitsAlways(s.thenStatement)) return 'ja';
      }
    }
    if (ts.isConditionalExpression(p) && isIsEnCall(p.condition)) {
      if (p.whenFalse === a) return 'ja';
      if (p.whenTrue === a) return 'en';
    }
    if (ts.isIfStatement(p) && isIsEnCall(p.expression)) {
      if (p.elseStatement === a) return 'ja';
      if (p.thenStatement === a) return 'en';
    }
    if (isPickCall(p)) {
      if (p.arguments[0] === a) return 'ja';
      if (p.arguments[1] === a) return 'en';
    }
  }
  return null;
}

/** file の頭の宣言（字を持つ一番外の const か function）の名前の node。class・式文・分割代入は無い */
function ownerNameOf(n) {
  let a = n;
  while (a.parent && !ts.isSourceFile(a.parent)) a = a.parent;
  if (ts.isFunctionDeclaration(a) && a.name) return a.name;
  if (ts.isVariableStatement(a)) {
    for (const d of a.declarationList.declarations) {
      if (d.pos <= n.pos && n.end <= d.end) return ts.isIdentifier(d.name) ? d.name : null;
    }
  }
  return null;
}

/** 関数の式がその場で呼ばれるか（IIFE・呼び出しの引数＝.map(…) など。頭の呼び出しの引数は後で呼ぶ物も import の時と見る＝安全な側に倒す） */
function invokedAtOnce(fn) {
  if (!(ts.isArrowFunction(fn) || ts.isFunctionExpression(fn))) return false;
  let a = fn;
  while (a.parent && ts.isParenthesizedExpression(a.parent)) a = a.parent;
  const p = a.parent;
  if (!p) return false;
  if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && (p.expression === a || (p.arguments ?? []).includes(a))) return true;
  if (ts.isTaggedTemplateExpression(p) && p.tag === a) return true;
  // (function () {…}).call(…)・.apply(…)・.bind(…)()
  if (ts.isPropertyAccessExpression(p) && p.expression === a && p.parent && ts.isCallExpression(p.parent) && p.parent.expression === p) {
    const m = p.name.text;
    if (m === 'call' || m === 'apply') return true;
    if (m === 'bind') { const c = p.parent; return !!c.parent && ts.isCallExpression(c.parent) && c.parent.expression === c; }
  }
  return false;
}

/** static の印があるか */
const isStatic = (n) => !!(ts.getCombinedModifierFlags(n) & ts.ModifierFlags.Static);

/**
 * import の時に走る所か（R5）: file の頭の文・その場で呼ぶ関数の式の中・class の static の初期値と static ブロック。関数の宣言・後で呼ぶ関数・method・
 * constructor・instance の欄の初期値（作る時に走る）は境
 */
function atModuleTop(n) {
  let prev = n;
  for (let a = n.parent; a; prev = a, a = a.parent) {
    if (ts.isSourceFile(a)) return true;
    // 名前の [ ] の中と decorator は、その member を定義する時に走る（関数の本体の外）
    const fromHead = a.name === prev || ts.isDecorator(prev);
    if (ts.isClassStaticBlockDeclaration(a)) continue;
    if (ts.isPropertyDeclaration(a) && a.parent && ts.isClassLike(a.parent)) { if (isStatic(a) || fromHead) continue; return false; }
    if (ts.isFunctionLike(a)) { if (fromHead || invokedAtOnce(a)) continue; return false; }
  }
  return true;
}

/**
 * import の時に走る call・new の引数の中の字か（file の頭の宣言の初期値の中で、関数の境を越えずに。R5 の後の owner の数え＝F6）。
 * v0.11.0 S3b: 引数を見つけても file の頭まで関数の境（その場で呼ぶ関数でない物）を越えないことを確かめる（前は関数の中の `line('…')` も import の時と数えた＝
 * 選ばれている宣言の中の字が選ばれていない扱いになった。F6 の頭の `register('…')` は今も選ばれていない）。境の関数が名のある関数で file の頭で呼ばれていれば
 * （calledAtImport＝`export const ROW = build();` の build の中の `register('…')`）import の時と数える（見直しの指摘。1 段だけ＝その関数から呼ぶ別の関数の中は見ない）
 */
function importTimeCallArg(n, calledAtImport) {
  let prev = n;
  let inCallArg = false;
  for (let a = n.parent; a && !ts.isSourceFile(a); prev = a, a = a.parent) {
    if (ts.isFunctionLike(a) && !invokedAtOnce(a)) return inCallArg && calledAtImport(a);
    if ((ts.isCallExpression(a) || ts.isNewExpression(a)) && (a.arguments ?? []).includes(prev)) inCallArg = true;
  }
  return inCallArg;
}

/** pick() に渡してよい参照の鎖か（識別子か this から . と [字・数・識別子] だけ。呼び出しを含まない） */
function refChain(u) {
  for (;;) {
    u = unparen(u);
    if (ts.isNonNullExpression(u)) { u = u.expression; continue; }
    if (ts.isPropertyAccessExpression(u)) { u = u.expression; continue; }
    if (ts.isElementAccessExpression(u)) {
      const k = unparen(u.argumentExpression);
      if (!(ts.isIdentifier(k) || ts.isNumericLiteral(k) || ts.isStringLiteral(k))) return false;
      u = u.expression;
      continue;
    }
    return ts.isIdentifier(u) || u.kind === ts.SyntaxKind.ThisKeyword;
  }
}

/** 開発者だけが見る文か: throw・new …Error・console.…・戻りが never の関数（検査の bad など）の引数 */
function isDev(n, checker) {
  for (let a = n.parent; a && !ts.isSourceFile(a); a = a.parent) {
    if (ts.isThrowStatement(a)) return true;
    if (ts.isNewExpression(a) && /Error$/.test(a.expression.getText())) return true;
    if (ts.isCallExpression(a)) {
      const t = a.expression.getText();
      if (/^console\./.test(t)) return true;
      const sig = checker.getResolvedSignature(a);
      if (sig) {
        const rt = checker.getReturnTypeOfSignature(sig);
        if (rt && (rt.flags & ts.TypeFlags.Never) !== 0) return true;
      }
    }
    if (ts.isFunctionLike(a)) break;
  }
  return false;
}

function classOf(rel, n, checker, reached) {
  if (SIM_FILE.test(rel) && !reached) return 'sim';
  if (LAB_FILES.has(rel) || DEBUG_FILE.test(rel)) return 'lab';
  if (DATA_FILE.test(rel) && !UI_DATA_FILES.has(rel)) return 'dev';
  if (DEV_KEYS.has(`${rel}\u0000${literalKey(n)}`)) return 'dev';
  if (isDev(n, checker)) return 'dev';
  return 'ui';
}

/** 型の位置の識別子か（typeof X など＝実行の参照ではない） */
function inTypePosition(id) {
  for (let a = id.parent; a && !ts.isSourceFile(a); a = a.parent) {
    if (ts.isTypeNode(a) && !ts.isExpressionWithTypeArguments(a)) return true;
    if (ts.isStatement(a) || ts.isExpression(a) && !ts.isIdentifier(a)) { if (!ts.isTypeQueryNode(a)) return false; }
  }
  return false;
}

/**
 * 走査: 戻りは { rows, rules, unusedRefs }。rows は日本語の字ごと（file・line・kind・key・cls・state: picked | unpicked | unused | carried | en | i18n）。
 * rules は規則の違反（R2・R5・R6・R7・R8・R9）の文の配列。unusedRefs は UNUSED_OWNERS のうち src に参照ができた物（空であるべき）。
 * opts.src は読む src の木（既定は本当の src）。
 */
export function scan(opts = {}) {
  const srcDir = opts.src ?? SRC;
  const own = srcDir === SRC;
  const otherFiles = [];
  const files = walk(srcDir, [], otherFiles);
  // R7b: src/i18n の表の日本語の鍵は、基準の日本語の字か data の日本語の字のどれか（本当の src では基準と data・一時の木では opts.knownJa があれば）
  let knownJa = opts.knownJa ?? null;
  if (!knownJa && own) {
    knownJa = dataJaStrings();
    try { for (const k of Object.keys(JSON.parse(readFileSync(BASELINE_PATH, 'utf8')).literals)) knownJa.add(keyOfBaseline(k)); } catch { /* 基準が無い時（--write-baseline の前） */ }
  }
  const program = makeProgram(files, own);
  const relOf = (f) => relative(srcDir, f).split(sep).join('/');
  const checker = program.getTypeChecker();
  const lc = langCalls(checker, relOf);
  const { isIsEnCall, isPickCall } = lc;
  const sources = files.map((f) => program.getSourceFile(f)).filter(Boolean);
  const reached = reachableFromMain(srcDir, sources);
  /** isEn・pick の記号か（lang.ts で宣言した物。別名は元へ） */
  const isLangFn = (s) => !!s && (s.name === 'isEn' || s.name === 'pick') && !!s.declarations && s.declarations.length > 0 && relOf(s.declarations[0].getSourceFile().fileName) === LANG_MODULE;
  const langIds = [];
  // 宣言の記号 → 参照の node（file を跨いで。import の別名は元へ）
  const refs = new Map();
  const symOf = (id) => {
    let s = ts.isShorthandPropertyAssignment(id.parent) && id.parent.name === id ? checker.getShorthandAssignmentValueSymbol(id.parent) : checker.getSymbolAtLocation(id);
    if (s && (s.flags & ts.SymbolFlags.Alias)) s = checker.getAliasedSymbol(s);
    if (s) s = checker.getExportSymbolOfSymbol(s);
    return s;
  };
  for (const sf of sources) {
    const visit = (n) => {
      if (ts.isIdentifier(n)) {
        const p = n.parent;
        const isDeclName = (ts.isVariableDeclaration(p) || ts.isFunctionDeclaration(p) || ts.isParameter(p) || ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p) || ts.isMethodDeclaration(p) || ts.isClassDeclaration(p) || ts.isPropertySignature(p) || ts.isBindingElement(p)) && p.name === n;
        const isSpec = ts.isImportSpecifier(p) || ts.isExportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p);
        const isMember = ts.isPropertyAccessExpression(p) && p.name === n;
        if (!isDeclName && !isSpec && !isMember && !inTypePosition(n)) {
          const s = symOf(n);
          if (s) { const l = refs.get(s); if (l) l.push(n); else refs.set(s, [n]); }
          if (isLangFn(s)) langIds.push(n);
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  // 宣言の外からの参照の数（UNUSED_OWNERS が 0 のままかを見る）
  const outsideRefs = (nameNode) => {
    const s = symOf(nameNode);
    const decl = nameNode.parent;
    return (s && refs.get(s) ? refs.get(s) : []).filter((r) => !(r.pos >= decl.pos && r.end <= decl.end && r.getSourceFile() === decl.getSourceFile())).length;
  };
  const unusedSeen = new Map();
  // 名のある関数（function の宣言か const の関数の式）が import の時に呼ばれるか（file の頭で callee になる参照がある。importTimeCallArg が読む）
  const calledMemo = new Map();
  const calledAtImport = (fn) => {
    let nameNode = null;
    if (ts.isFunctionDeclaration(fn) && fn.name) nameNode = fn.name;
    else if ((ts.isArrowFunction(fn) || ts.isFunctionExpression(fn)) && fn.parent && ts.isVariableDeclaration(fn.parent) && ts.isIdentifier(fn.parent.name)) nameNode = fn.parent.name;
    if (!nameNode) return false;
    const s = symOf(nameNode);
    if (!s) return false;
    if (calledMemo.has(s)) return calledMemo.get(s);
    const hit = (refs.get(s) ?? []).some((r) => {
      let e = r;
      while (e.parent && ts.isParenthesizedExpression(e.parent)) e = e.parent;
      const p = e.parent;
      return !!p && (ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression === e && atModuleTop(p);
    });
    calledMemo.set(s, hit);
    return hit;
  };
  // 宣言が選ばれているか（参照が 1 つ以上あり、どの参照も選ばれている位置か選ばれている宣言の中）。循環と参照の無い宣言は選ばれていない扱い
  const memo = new Map();
  const ownerPicked = (nameNode) => {
    const s = symOf(nameNode);
    if (!s) return false;
    if (memo.has(s)) return memo.get(s);
    memo.set(s, false);
    const decl = nameNode.parent;
    let ok = true;
    let outside = 0;
    for (const r of refs.get(s) ?? []) {
      if (r.pos >= decl.pos && r.end <= decl.end && r.getSourceFile() === decl.getSourceFile()) continue; // 自分の中（再帰）
      outside++;
      if (pickedPosition(r, lc) === 'ja') continue;
      if (r.parent && ts.isPropertyAccessExpression(r.parent) && r.parent.expression === r && r.parent.name.text === 'length') continue; // 数だけを読む（字を出さない。v0.11.0 S7）
      const o = ownerNameOf(r);
      if (o && ownerPicked(o)) continue;
      ok = false;
      break;
    }
    ok = ok && outside > 0;
    memo.set(s, ok);
    return ok;
  };
  const rows = [];
  const rules = [];
  for (const f of otherFiles) rules.push(`R9 ${relOf(f)}: src に .ts でない module（参照を数えられない。.ts にする）`);
  // R10: isEn・pick は呼び出しの callee としてだけ使う（値の別名・object の欄・callback・.call などにしない＝見分けられない呼び出しを作らない）
  for (const id of langIds) {
    let e = id;
    while (e.parent && (ts.isParenthesizedExpression(e.parent) || ts.isNonNullExpression(e.parent) || ts.isAsExpression(e.parent) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(e.parent)))) e = e.parent;
    const p = e.parent;
    const direct = p && ts.isCallExpression(p) && p.expression === e && e === id;
    if (!direct) rules.push(`R10 ${relOf(id.getSourceFile().fileName)}:${id.getSourceFile().getLineAndCharacterOfPosition(id.getStart()).line + 1}: ${id.text} を呼び出しの外で使っている（${p ? p.getText().slice(0, 40) : ''}）。isEn()・pick(…) と直に呼ぶ`);
  }
  // 画面の日本語の字を持つ宣言の記号（R6b: 英語の側にその参照を置かない）。字の行を作る時に集める
  const jaOwners = new Set();
  const enRefs = [];
  for (const sf of sources) {
    const rel = relOf(sf.fileName);
    const inI18n = rel.startsWith(I18N_DIR);
    const visit = (n) => {
      // R2・R5: pick と isEn の呼び出し
      if (ts.isCallExpression(n) && (isPickCall(n) || isIsEnCall(n))) {
        const at = `${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}`;
        if (atModuleTop(n)) rules.push(`R5 ${at}: ${isPickCall(n) ? 'pick()' : 'isEn()'} を file の頭（関数の外）で呼んでいる`);
        if (isPickCall(n)) {
          if (n.arguments.length !== 2) rules.push(`R2 ${at}: pick() の引数は 2 つ`);
          for (const a of n.arguments) {
            const u = unparen(a);
            const ok = ts.isStringLiteral(u) || ts.isNoSubstitutionTemplateLiteral(u) || ts.isNumericLiteral(u) || refChain(u);
            if (!ok) rules.push(`R2 ${at}: pick() の引数に式（${u.getText().slice(0, 40)}）。式は isEn() ? 英語 : 日本語 にする`);
          }
        }
      }
      // R11: isEn() は三項の条件か if の条件の全体だけ（!isEn()・=== ・&& ・引数にしない＝日本語と英語の側を取り違えない）
      if (ts.isCallExpression(n) && isIsEnCall(n)) {
        let e = n;
        while (e.parent && ts.isParenthesizedExpression(e.parent)) e = e.parent;
        const p = e.parent;
        const ok = p && ((ts.isConditionalExpression(p) && p.condition === e) || (ts.isIfStatement(p) && p.expression === e));
        if (!ok) rules.push(`R11 ${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: isEn() は三項か if の条件の全体だけ（${p ? p.getText().slice(0, 40) : ''}）`);
      }
      // R6b の材料: 英語の側（isEn() ? の whenTrue・if の then・pick の 2 つ目）の識別子
      if (ts.isIdentifier(n) && !inI18n && !(ts.isPropertyAccessExpression(n.parent) && n.parent.name === n) && pickedPosition(n, lc) === 'en') enRefs.push(n);
      // R8: src/i18n の値の import と export … from（src/i18n の中だけ）
      if (inI18n && (ts.isImportDeclaration(n) || ts.isExportDeclaration(n)) && n.moduleSpecifier && valueImport(n)) {
        const spec = n.moduleSpecifier.text;
        const tRel = relative(srcDir, join(dirname(sf.fileName), spec)).split(sep).join('/');
        if (!spec.startsWith('.') || !tRel.startsWith(I18N_DIR)) rules.push(`R8 ${rel}: '${spec}' を値で ${ts.isImportDeclaration(n) ? 'import' : 'export … from'} している（src/i18n の外は import type だけ）`);
      }
      // R9: src の module を名前空間（import * as）と値の import() で読まない
      if (ts.isImportDeclaration(n) && n.moduleSpecifier.text.startsWith('.') && n.importClause && !n.importClause.isTypeOnly && n.importClause.namedBindings && ts.isNamespaceImport(n.importClause.namedBindings)) {
        rules.push(`R9 ${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: '${n.moduleSpecifier.text}' を import * as で読んでいる（名前を並べて import する）`);
      }
      const entryThen = n.parent && ts.isPropertyAccessExpression(n.parent) && n.parent.name.text === 'then' && ts.isCallExpression(n.parent.parent) && n.parent.parent.arguments.every((a) => ts.isIdentifier(a));
      const entryImport = rel === 'boot.ts' && (ts.isVoidExpression(n.parent ?? n) || entryThen) && n.arguments?.length === 1 && n.arguments[0].text === './main'; // 入口だけ
      if (ts.isCallExpression(n) && n.expression.kind === ts.SyntaxKind.ImportKeyword && !entryImport) {
        rules.push(`R9 ${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: 値の import() で読んでいる（静的な import にする）`);
      }
      if (ts.isExportDeclaration(n) && n.moduleSpecifier && n.moduleSpecifier.text.startsWith('.') && n.exportClause && ts.isNamespaceExport(n.exportClause)) {
        rules.push(`R9 ${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: '${n.moduleSpecifier.text}' を export * as で出している（名前を並べる）`);
      }
      if (ts.isCallExpression(n) && n.expression !== undefined) {
        let r = n.expression;
        while (ts.isPropertyAccessExpression(r) || ts.isElementAccessExpression(r) || ts.isParenthesizedExpression(r) || ts.isAsExpression(r) || ts.isNonNullExpression(r)) r = r.expression;
        if (ts.isMetaProperty(r) && r.keywordToken === ts.SyntaxKind.ImportKeyword) rules.push(`R9 ${rel}:${sf.getLineAndCharacterOfPosition(n.getStart()).line + 1}: import.meta の関数（${n.expression.getText().slice(0, 40)}）で module を読んでいる（静的な import にする）`);
      }
      const key = literalKey(n);
      if (key !== null && CJK.test(key)) {
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const kind = ts.isRegularExpressionLiteral(n) ? 'regex' : ts.isTemplateExpression(n) ? 'tpl' : 'str';
        let cls; let state; let carriedOwner = '';
        if (inI18n) {
          cls = 'i18n';
          state = 'i18n';
          const p = n.parent;
          const isKey = (ts.isPropertyAssignment(p) && p.name === n) || ts.isComputedPropertyName(p);
          if (!isKey && !ALLOWED_ADDITIONS.includes(key)) rules.push(`R7 ${rel}:${line}: src/i18n の日本語の字は表の鍵だけ（${key.slice(0, 30)}）`);
          else if (isKey && knownJa && !knownJa.has(key)) rules.push(`R7b ${rel}:${line}: 表の鍵の日本語が画面の日本語の字にも data にも無い（${key.slice(0, 30)}）`);
        } else {
          cls = classOf(rel, n, checker, reached.has(sf.fileName));
          const pos = pickedPosition(n, lc);
          if (pos === 'en') { state = 'en'; if (!ALLOWED_ADDITIONS.includes(key)) rules.push(`R6 ${rel}:${line}: 英語の側に日本語の字（${key.slice(0, 30)}）`); }
          else if (pos === 'ja') state = 'picked';
          else {
            const o = ownerNameOf(n);
            const uKey = o ? `${rel}:${o.text}` : '';
            if (o && UNUSED_OWNERS.includes(uKey)) {
              state = 'unused';
              if (!unusedSeen.has(uKey)) unusedSeen.set(uKey, outsideRefs(o));
            } else if (o && !importTimeCallArg(n, calledAtImport) && ownerPicked(o)) state = 'picked';
            else if (o && Object.prototype.hasOwnProperty.call(CARRIED_OWNERS, uKey)) { state = 'carried'; carriedOwner = uKey; }
            else state = 'unpicked';
          }
          if (cls === 'ui') { const o = ownerNameOf(n); const s = o ? symOf(o) : null; if (s) jaOwners.add(s); }
        }
        rows.push(carriedOwner ? { file: rel, line, kind, key, cls, state, owner: carriedOwner } : { file: rel, line, kind, key, cls, state });
        if (ts.isTemplateExpression(n)) { for (const s of n.templateSpans) visit(s.expression); return; }
        return;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  // R6b: 英語の側に、画面の日本語の字を持つ宣言の参照（pick(EN, JA) の取り違え・英語の側で日本語の関数を呼ぶ）
  for (const id of enRefs) {
    const s = symOf(id);
    if (s && jaOwners.has(s)) rules.push(`R6 ${relOf(id.getSourceFile().fileName)}:${id.getSourceFile().getLineAndCharacterOfPosition(id.getStart()).line + 1}: 英語の側に日本語の字を持つ ${id.text} の参照`);
  }
  const unusedRefs = own ? UNUSED_OWNERS.filter((k) => unusedSeen.get(k) !== 0) : [];
  return { rows, rules, unusedRefs };
}

/** 保存の基準の多重集合（src/i18n の外の日本語の字の「分け方 \0 中身」→ 数。分け方も固める＝ui の字を名前で dev・sim・lab の file へ動かすと消えた＋増えたになる） */
export function literalMultiset(rows) {
  const m = {};
  for (const r of rows) if (r.cls !== 'i18n' && r.state !== 'en') { const k = `${r.cls}\u0000${r.key}`; m[k] = (m[k] ?? 0) + 1; }
  return m;
}

/** ratchet: file ごとの選ばれていない ui の字の数（0 の file は載せない） */
export function pendingByFile(rows) {
  const m = {};
  for (const r of rows) if (r.cls === 'ui' && r.state === 'unpicked') m[r.file] = (m[r.file] ?? 0) + 1;
  return Object.fromEntries(Object.entries(m).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 2 つの多重集合の差（消えた・増えた） */
export function multisetDiff(base, now) {
  const missing = []; const extra = [];
  for (const [k, c] of Object.entries(base)) { const d = c - (now[k] ?? 0); if (d > 0) missing.push({ key: k, n: d }); }
  for (const [k, c] of Object.entries(now)) { const d = c - (base[k] ?? 0); if (d > 0) extra.push({ key: k, n: d }); }
  return { missing, extra };
}

function sorted(obj) { return Object.fromEntries(Object.entries(obj).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))); }

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const t0 = Date.now();
  const { rows, rules } = scan();
  const args = process.argv.slice(2);
  const by = (f) => { const m = {}; for (const r of rows) { const k = f(r); m[k] = (m[k] ?? 0) + 1; } return m; };
  console.log(`rows ${rows.length} (${((Date.now() - t0) / 1000).toFixed(1)} s)`, by((r) => r.cls), by((r) => `${r.cls}:${r.state}`));
  if (rules.length) console.log('rules', rules);
  if (args.includes('--summary')) {
    const pend = pendingByFile(rows);
    console.log('ui unpicked files', Object.keys(pend).length, 'total', Object.values(pend).reduce((a, b) => a + b, 0));
    const dirs = {}; for (const r of rows.filter((x) => x.cls === 'ui')) { const d = r.file.split('/')[0]; dirs[d] = (dirs[d] ?? 0) + 1; }
    console.log('ui by dir', dirs);
  }
  const list = args.find((a) => a.startsWith('--list='));
  if (list) { const q = list.slice(7); for (const r of rows.filter((x) => x.file.includes(q))) console.log(`${r.cls}\t${r.state}\t${r.file}:${r.line}\t${r.key.slice(0, 80)}`); }
  if (args.includes('--write-baseline')) {
    mkdirSync(dirname(BASELINE_PATH), { recursive: true });
    const lit = sorted(literalMultiset(rows));
    writeFileSync(BASELINE_PATH, JSON.stringify({ base: BASELINE_COMMIT, note: 'v0.11.0 S0: src/i18n の外の日本語の字の多重集合（scripts/i18n/scan-ja.mjs）。日本語の文を変える版で --write-baseline で作り直す', total: Object.values(lit).reduce((a, b) => a + b, 0), literals: lit }, null, 1) + '\n');
    console.log('wrote', BASELINE_PATH);
  }
  if (args.includes('--write-pending')) {
    mkdirSync(dirname(PENDING_PATH), { recursive: true });
    const pend = pendingByFile(rows);
    let prev = {};
    try { prev = JSON.parse(readFileSync(PENDING_PATH, 'utf8')).files ?? {}; } catch { /* 初めて */ }
    const up = Object.entries(pend).filter(([f, n]) => n > (prev[f] ?? 0));
    if (up.length > 0 && !args.includes('--allow-increase')) {
      console.error('pending が増えた file（英語の選びが外れたか、dev の字が ui になった）。直すか、わけを CHANGELOG に書いて --allow-increase:', up.map(([f, n]) => `${f} ${prev[f] ?? 0}→${n}`));
      process.exit(1);
    }
    writeFileSync(PENDING_PATH, JSON.stringify({ note: 'v0.11.0: file ごとの英語で選ばれていない画面の日本語の字の数（scripts/i18n/scan-ja.mjs）。英語を足すたびに減らす。S7 で空', total: Object.values(pend).reduce((a, b) => a + b, 0), files: pend }, null, 1) + '\n');
    console.log('wrote', PENDING_PATH);
  }
}
