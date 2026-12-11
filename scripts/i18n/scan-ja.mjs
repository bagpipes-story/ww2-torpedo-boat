// 日本語の文の棚の走査（v0.11.0 S0。英語版の網）。src の TypeScript を構文木で読み、日本語の字（かな・漢字・全角の記号）を含む字の値
// （'…'・`…`・`…${x}…`・/…/）を全部集め、画面に出る文（ui）か開発者だけが見る文（dev＝throw・new Error・console・戻りが never の関数の引数）か
// 模擬（sim）か試聴の場（lab）かに分け、ui の文が英語で選ばれているか（picked）を見る。ゲームは import しない（開発の道具と tests だけ）。
// - 選ばれている（picked）: その字が `isEn() ? 英語 : 日本語` の日本語の側（whenFalse）か `pick(日本語, 英語)` の 1 つ目の引数の中にある。または字を持つ
//   一番外の宣言（file の頭の const・function）のどの参照も選ばれている所にある（参照のない宣言も選ばれている扱い）。宣言の参照は型検査器で解く（import の別名も）。
// - 規則（tests/i18n-literals が見る）: R2 pick() の引数は参照か字だけ（呼び出しと `${}` のある字は不可＝日本語の時も英語を作るから）・R5 isEn()・pick() を
//   file の頭（関数の外）で呼ばない（言語は Boot が全部の import の後に決める）・R6 英語の側（whenTrue）に日本語の字を置かない・R7 src/i18n の日本語の字は
//   表の鍵（プロパティの名前）だけ・R8 src/i18n/en の値の import は src/i18n の中だけ（ui・core からは import type だけ＝循環で落ちない）。
// - 保存の基準（tests/fixtures/i18n/ja-literals.json）: src/i18n を除く日本語の字の多重集合（字の中身だけ。`${}` の中の式は比べない）。動かすのは良く、
//   書き換え・消し・足しは不可（足してよいのは ALLOWED_ADDITIONS だけ）。後の版で日本語の文を変えた時は --write-baseline で作り直す（CHANGELOG に書く）。
// - ratchet（tests/fixtures/i18n/pending.json）: file ごとの選ばれていない ui の字の数。英語を足すたびに減り、S7 で 0。
// 実行: node scripts/i18n/scan-ja.mjs [--summary] [--list=<file の一部>] [--write-baseline] [--write-pending]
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

function walk(d, out) {
  for (const name of readdirSync(d).sort()) {
    const p = join(d, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (p.endsWith('.ts') && !p.endsWith('.d.ts')) out.push(p);
  }
  return out;
}

/** src の型つきの program（tsconfig.json の設定） */
function makeProgram() {
  const cfgPath = join(REPO, 'tsconfig.json');
  const cfg = ts.readConfigFile(cfgPath, ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(cfg.config, ts.sys, REPO);
  const files = walk(SRC, []);
  return { program: ts.createProgram(files, { ...parsed.options, noEmit: true }), files };
}

const relOf = (f) => relative(SRC, f).split(sep).join('/');
const isIdent = (n, name) => n && ts.isIdentifier(n) && n.text === name;
const unparen = (n) => { while (n && ts.isParenthesizedExpression(n)) n = n.expression; return n; };
/** 言語の口の file（isEn・pick の宣言の在りか。同じ名前のほかの関数＝音楽の pick などは数えない） */
const LANG_MODULE = 'i18n/lang.ts';
/** 呼び出しの口: 型検査器で callee を解き、src/i18n/lang.ts の isEn（引数なし）と pick だけを見分ける */
function langCalls(checker) {
  const declaredInLang = (id, name) => {
    if (!isIdent(id, name)) return false;
    let s = checker.getSymbolAtLocation(id);
    if (s && (s.flags & ts.SymbolFlags.Alias)) s = checker.getAliasedSymbol(s);
    const d = s && s.declarations && s.declarations[0];
    return !!d && relOf(d.getSourceFile().fileName) === LANG_MODULE;
  };
  return {
    isIsEnCall: (n) => { n = unparen(n); return !!n && ts.isCallExpression(n) && n.arguments.length === 0 && declaredInLang(n.expression, 'isEn'); },
    isPickCall: (n) => ts.isCallExpression(n) && declaredInLang(n.expression, 'pick'),
  };
}

/** 字の中身（テンプレートは字の部分を `${}` でつなぐ。式は比べない） */
function literalKey(n) {
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return n.text;
  if (ts.isTemplateExpression(n)) return n.head.text + n.templateSpans.map((s) => '${}' + s.literal.text).join('');
  if (ts.isRegularExpressionLiteral(n)) return n.text;
  return null;
}

/** n が選ばれている位置（isEn() の日本語の側か pick の 1 つ目）にあるか。英語の側にあれば 'en' */
function pickedPosition(n, lc) {
  const { isIsEnCall, isPickCall } = lc;
  for (let a = n; a.parent && !ts.isSourceFile(a); a = a.parent) {
    const p = a.parent;
    if (ts.isConditionalExpression(p) && isIsEnCall(p.condition)) {
      if (p.whenFalse === a) return 'ja';
      if (p.whenTrue === a) return 'en';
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

/** 関数の外（file の頭の文の中で、関数の本体の外）か */
function atModuleTop(n) {
  for (let a = n.parent; a; a = a.parent) {
    if (ts.isFunctionLike(a) || ts.isClassStaticBlockDeclaration(a)) return false;
    if (ts.isSourceFile(a)) return true;
  }
  return true;
}

/** 開発者だけが見る文か: throw・new …Error・console.…・戻りが never の関数（検査の bad など）の引数 */
function isDev(n, checker) {
  for (let a = n.parent; a && !ts.isSourceFile(a); a = a.parent) {
    if (ts.isThrowStatement(a)) return true;
    if (ts.isNewExpression(a) && /Error$/.test(a.expression.getText())) return true;
    if (ts.isCallExpression(a)) {
      const t = a.expression.getText();
      if (/^console\./.test(t) || /Error$/.test(t)) return true;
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

function classOf(rel, n, checker) {
  if (SIM_FILE.test(rel)) return 'sim';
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
 * 走査: 戻りは { rows, rules }。rows は日本語の字ごと（file・line・kind・key・cls・state: picked | unpicked | en | i18n）。
 * rules は規則の違反（R2・R5・R6・R7・R8）の文の配列。
 */
export function scan() {
  const { program, files } = makeProgram();
  const checker = program.getTypeChecker();
  const lc = langCalls(checker);
  const { isIsEnCall, isPickCall } = lc;
  const sources = files.map((f) => program.getSourceFile(f)).filter(Boolean);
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
        }
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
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
            const ok = ts.isIdentifier(u) || ts.isPropertyAccessExpression(u) || ts.isStringLiteral(u) || ts.isNoSubstitutionTemplateLiteral(u) || ts.isNumericLiteral(u)
              || (ts.isElementAccessExpression(u) && (ts.isIdentifier(u.expression) || ts.isPropertyAccessExpression(u.expression)) && (ts.isIdentifier(u.argumentExpression) || ts.isNumericLiteral(u.argumentExpression) || ts.isStringLiteral(u.argumentExpression)));
            if (!ok) rules.push(`R2 ${at}: pick() の引数に式（${u.getText().slice(0, 40)}）。式は isEn() ? 英語 : 日本語 にする`);
          }
        }
      }
      // R8: src/i18n/en の値の import
      if (inI18n && rel.startsWith('i18n/en/') && ts.isImportDeclaration(n) && !(n.importClause && n.importClause.isTypeOnly)) {
        const spec = n.moduleSpecifier.text;
        const target = join(dirname(sf.fileName), spec);
        const tRel = relative(SRC, target).split(sep).join('/');
        if (!tRel.startsWith(I18N_DIR)) rules.push(`R8 ${rel}: '${spec}' を値で import している（src/i18n の外は import type だけ）`);
      }
      const key = literalKey(n);
      if (key !== null && CJK.test(key)) {
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        const kind = ts.isRegularExpressionLiteral(n) ? 'regex' : ts.isTemplateExpression(n) ? 'tpl' : 'str';
        let cls; let state;
        if (inI18n) {
          cls = 'i18n';
          state = 'i18n';
          const p = n.parent;
          const isKey = (ts.isPropertyAssignment(p) && p.name === n) || ts.isComputedPropertyName(p);
          if (!isKey && !ALLOWED_ADDITIONS.includes(key)) rules.push(`R7 ${rel}:${line}: src/i18n の日本語の字は表の鍵だけ（${key.slice(0, 30)}）`);
        } else {
          cls = classOf(rel, n, checker);
          const pos = pickedPosition(n, lc);
          if (pos === 'en') { state = 'en'; if (!ALLOWED_ADDITIONS.includes(key)) rules.push(`R6 ${rel}:${line}: 英語の側に日本語の字（${key.slice(0, 30)}）`); }
          else if (pos === 'ja') state = 'picked';
          else {
            const o = ownerNameOf(n);
            state = o && ownerPicked(o) ? 'picked' : 'unpicked';
          }
        }
        rows.push({ file: rel, line, kind, key, cls, state });
        if (ts.isTemplateExpression(n)) { for (const s of n.templateSpans) visit(s.expression); return; }
        return;
      }
      ts.forEachChild(n, visit);
    };
    visit(sf);
  }
  return { rows, rules };
}

/** 保存の基準の多重集合（src/i18n の外の日本語の字の中身 → 数） */
export function literalMultiset(rows) {
  const m = {};
  for (const r of rows) if (r.cls !== 'i18n' && r.state !== 'en') m[r.key] = (m[r.key] ?? 0) + 1;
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
    writeFileSync(PENDING_PATH, JSON.stringify({ note: 'v0.11.0: file ごとの英語で選ばれていない画面の日本語の字の数（scripts/i18n/scan-ja.mjs）。英語を足すたびに減らす。S7 で空', total: Object.values(pend).reduce((a, b) => a + b, 0), files: pend }, null, 1) + '\n');
    console.log('wrote', PENDING_PATH);
  }
}
