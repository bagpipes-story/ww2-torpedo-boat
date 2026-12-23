// Result（結果の画面）を読む道具（v0.13.6。ページの中の __hl に足す。lib.mjs の openGame が pageInit の後に入れる）。
// v0.13.5 までの Result は 1 列の行、v0.13.6 からは 一枚絵の表の面 ＋ 戦闘記録 で、文は 1 つの文書（scene の view.doc。ui/result-view-data）から切り出して置く。
// - resultFinish(): 新しい画面なら finishReveal(true) で現れ終わらせ、絵と戦闘記録も作り切る（戻りは新しい画面か）。写す・読む前に呼ぶ
// - resultShow(log): 戦闘記録を開く・閉じる
// - resultLines(): Result が言っている行の集まり（字の順に並べる）。古い画面は出ている行（ビルド番号とボタンを除く）、新しい画面は文書の切れ端をつないで元の行に戻した物＝同じ夜なら同じ集まり。
//   文書にあって画面の字に無い切れ端は「(描かれていない) …」の行を足す＝比べで違いになる
// - resultTexts()・resultFaults(): 見えている字の本当の四角と、表の面と戦闘記録の違反（字どうしの重なり・板や画面の外・16 px 未満・描かれていない行）
export function resultInit() {
  const hl = window.__hl;
  const scene = () => (window.__game && window.__game.scene.isActive('Result') ? window.__game.scene.getScene('Result') : null);
  const norm = (s) => s.replace(/[\s\u00a0・·／]/g, '');
  const bare = (s) => s.trim().replace(/^[（(]|[）)]$/g, '');
  hl.resultFinish = () => {
    const s = scene();
    if (!s || !s.finishReveal) return false;
    s.finishReveal(true);
    return true;
  };
  hl.resultShow = (log) => {
    const s = scene();
    if (s && s.view && s.view.logOpen !== log) s.toggleLog();
  };
  hl.resultTexts = () => {
    const out = [];
    for (const x of hl.flat('Result')) {
      const o = x.o;
      if (o.type !== 'Text' || !x.v || x.a <= 0 || o.text === '') continue;
      const k = x.sx * o.scaleX;
      const p = o.padding;
      const left = x.x - o.originX * o.width * k + p.left * k;
      const top = x.y - o.originY * o.height * k + p.top * k;
      out.push({ text: o.text, x0: left, y0: top, x1: left + (o.width - p.left - p.right) * k, y1: top + (o.height - p.top - p.bottom) * k, px: parseFloat(o.style.fontSize) * k, button: o.name === 'result-button' });
    }
    return out;
  };
  hl.resultLines = () => {
    const s = scene();
    if (!s) return [];
    if (!s.finishReveal) {
      const texts = s.children.list.filter((o) => o.type === 'Text');
      const d = Math.min(...texts.map((o) => o.depth)); // ボタンの字は 1 つ上の深さ
      return texts.filter((o) => o.depth === d && o.y !== 24).map((o) => o.text).sort();
    }
    hl.resultFinish();
    const d = s.view.doc;
    const sep = d.en ? ' · ' : ' ・ ';
    const status = (d.state ? `${d.state}   ` : '') + d.boat.text;
    const bands = d.bands.map((b) => `${b.band}: ${b.tonight}${b.career ? `   ${b.career}` : ''}`);
    const lines = [d.headLine, d.cond, d.trophy, ...d.night.filter((r) => r.kind !== 'status').map((r) => r.text), status, ...bands, ...d.record.map((r) => r.text), `${d.scoreLabel} ${d.total}${d.store ? sep + d.store : ''}`, d.points.map((p) => `${p.label} ${p.value}${p.note}`).join(sep), d.reward, d.seed].filter((x) => x !== '');
    // 描いた字にあるか: 1 つの字として（戦闘記録の行・升・印）か、折った字をつないだ並びの中に（表の面の行）
    const drawn = hl.flat('Result').filter((x) => x.o.type === 'Text').map((x) => norm(x.o.text));
    const all = drawn.join('');
    const one = [d.headLine, d.boat.text, ...d.night.map((r) => r.text), ...d.record.map((r) => r.text), ...d.bands.flatMap((b) => [b.band, b.tonight, b.career]), ...d.points.flatMap((p) => [p.label, String(p.value), bare(p.note)]), String(d.total), d.scoreLabel, d.trophy, d.reward, d.seed, d.ident, ...d.head.marks.map(bare), bare(d.head.when), d.gauge.hpText, d.gauge.crewText, d.gauge.fuelText, d.gauge.secs];
    for (const t of one) if (t !== '' && !drawn.includes(norm(t))) lines.push(`(描かれていない) ${t}`);
    for (const t of [d.head.word, d.head.reason, d.cond, d.lead, d.store]) if (!all.includes(norm(t))) lines.push(`(描かれていない) ${t}`);
    return lines.sort();
  };
  hl.resultFaults = () => {
    if (!hl.resultFinish()) return ['新しい Result でない'];
    const gw = window.__game.scale.gameSize.width / scene().cameras.main.zoom; // 論理の幅
    const out = hl.resultLines().filter((t) => t.startsWith('(描かれていない)'));
    let bottom = 0;
    for (const log of [false, true]) {
      hl.resultShow(log);
      const where = log ? '戦闘記録' : '表の面';
      const ts = hl.resultTexts();
      if (ts.length < 10) out.push(`${where} の字が ${ts.length} しか無い`);
      ts.forEach((a, i) => {
        const name = `${where} ${JSON.stringify(a.text.slice(0, 40))}`;
        if (a.x0 < 23.5 || a.x1 > gw - 23.5 || a.y1 > 700) out.push(`${name} が余白の外（x ${a.x0.toFixed(0)}〜${a.x1.toFixed(0)}・下端 ${a.y1.toFixed(0)}）`);
        if (a.px < 16 - 1e-6) out.push(`${name} が ${a.px.toFixed(1)} px`);
        if (!a.button) { bottom = Math.max(bottom, a.y1); if (a.y1 > 598) out.push(`${name} がボタンにかかる（下端 ${a.y1.toFixed(1)}）`); }
        for (let k = 0; k < i; k++) {
          const b = ts[k];
          const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
          const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) - 0.22 * Math.min(a.px, b.px) - 0.2 * Math.max(a.px, b.px); // 字の上下の空き（行の高さは字の約 1.2 倍）を除いた重なり
          if (w > 1 && h > 0) out.push(`${name} と ${JSON.stringify(b.text.slice(0, 40))} が重なる（${w.toFixed(0)} × ${h.toFixed(1)}）`);
        }
      });
    }
    hl.resultShow(false);
    hl.resultBottom = bottom;
    return out;
  };
}
