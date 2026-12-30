#!/usr/bin/env bash
# 英語版の日本語の門（v0.11.0 S0）: 日本語の画面が基準（A＝2a7ce73＝v0.10.4 の site）とビット同一の証を一度に回す。英語を足した段ごとに回す。
#   1 screens-ab（Title・Briefing・一時停止・ストア・殴り込みの編成・殴り込みの戦闘と結果の板・Result・任務の世界の字。言語のボタン 'lang-toggle' は除く）
#   2 hud-ab（任務の HUD を 1 秒ごと。組 base・jp04base・jp03・us04・us06・us05・us07・hist・custom）
#   3 ab-replay（世界と HUD の文と Result の文をフレームごと。組 all・result・hist・histsmoke・custom・jp03・jp04base・us04・us06・us05・us07）
#   （v0.13.6 から Result は行の集まり＝文の中身を比べる。置き方は 4 と 6 が見る）
#   4 brief-result（Briefing の本当の折り返しと A との文の比べ・Result の字の重なりと下端。既定・EVAC・US04・US05・US06）
#   5 g2.sh（模擬の表の md5。Node は言語を読まない＝英語の表を足しても同じ）
#   6 en-sweep（v0.11.0 S1。英語の画面に漢字・かなが無い・収まる・切り替えの往復で日本語が戻る・Boot の前の isEn 0 回。段ごとに件を足す）
# v0.13.20（操作の画面の作り直し）から: 2 と 3 は「言っている事」だけを比べる（SAYS=1。2 行目の元の文と色・［任務］の行・兵装の上の 1 行・帯・世界・Result の文）＝A の HUD の置き方が違っても、日本語の文が同じことを見る。
#   物ごと（置き方・大きさまで）を比べるのは、A も v0.13.20 から後の時に SAYS=0 で。1 の screens-ab は、画面を作り直した版より前の A とは違って当たり前＝A に 1 つ前の版を渡す。
# A は基準の site（git worktree で 2a7ce73 を出して VITE_BASE=/ww2-torpedo-boat/ npx vite build --outDir <A>）。B を渡さなければ今の木を OUT/siteB に組む。
# QUICK=1 は短い組（screens-ab・hud-ab base・ab-replay result・brief-result の既定）。どれか 1 つでも違えば終了コード 1。
# 実行: A=<基準の site> [B=<今の site>] [OUT=<ログの置き場>] [QUICK=1] [JOBS=3] bash scripts/i18n/gate.sh
set -u
cd "$(dirname "$0")/../.."
: "${A:?A=<基準の site（2a7ce73）> が要る}"
OUT="${OUT:-$(mktemp -d)}"
mkdir -p "$OUT"
JOBS="${JOBS:-3}"
export SAYS="${SAYS:-1}"
fail=0
note() { echo "== $1 $(date +%T)"; }
run() { # 名前 コマンド…（ログは OUT/<名前>.log。最後の行を出し、終了コードを数える）
  local name="$1"; shift
  note "$name"
  if "$@" > "$OUT/$name.log" 2>&1; then echo "   ok   $(tail -1 "$OUT/$name.log" | cut -c1-200)"; else fail=$((fail + 1)); echo "   FAIL $(tail -1 "$OUT/$name.log" | cut -c1-200)"; fi
}
if [ -z "${B:-}" ]; then
  B="$OUT/siteB"
  note "build B"
  VITE_BASE=/ww2-torpedo-boat/ npx vite build --outDir "$B" --emptyOutDir --logLevel warn > "$OUT/build.log" 2>&1 || { echo "build failed"; exit 2; }
fi
export JOBS
run screens-ab env A="$A" B="$B" NAME_DROP=lang-toggle node scripts/headless/screens-ab.mjs
run en-sweep env SITE="$B" node scripts/headless/en-sweep.mjs
if [ "${QUICK:-0}" = "1" ]; then
  run hud-base env A="$A" B="$B" SET=base node scripts/headless/hud-ab.mjs
  run ab-result env A="$A" B="$B" SET=result node scripts/headless/ab-replay.mjs
  run brief env SITE="$B" A="$A" node scripts/headless/brief-result.mjs
else
  for s in base jp04base jp03 us04 us06 us05 us07 hist custom; do run "hud-$s" env A="$A" B="$B" SET="$s" node scripts/headless/hud-ab.mjs; done
  for s in all result hist histsmoke custom jp03 jp04base us04 us06 us05 us07; do run "ab-$s" env A="$A" B="$B" SET="$s" node scripts/headless/ab-replay.mjs; done
  run brief env SITE="$B" A="$A" node scripts/headless/brief-result.mjs
  for v in EVAC US04 US05 US06; do run "brief-$v" env SITE="$B" A="$A" "$v=1" node scripts/headless/brief-result.mjs; done
  run g2 env OUTDIR="$OUT/g2" bash scripts/headless/g2.sh
fi
echo "== done $(date +%T) fail $fail（ログ $OUT）"
exit $((fail > 0 ? 1 : 0))
