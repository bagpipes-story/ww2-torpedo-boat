// iOS のシミュレータの画面写しを、Actions のジョブのログから取り出す（v0.12.0 S0）。
// .github/workflows/ios-build.yml が縮めた JPEG を base64 で IOS_SHOT_BEGIN〜IOS_SHOT_END の行の間に出す。
// クラウドのセッションは Actions の成果物（Azure の blob）を取り寄せられないが、ジョブのログ（api.github.com）は読めるため。
// 使い方: gh api repos/<owner>/<repo>/actions/jobs/<job id>/logs > job.log && node scripts/ios/decode-shot.mjs job.log out.jpg
import { readFileSync, writeFileSync } from 'node:fs';

const [, , logPath, outPath] = process.argv;
if (!logPath || !outPath) {
  console.error('usage: node scripts/ios/decode-shot.mjs <job.log> <out.jpg>');
  process.exit(2);
}
/** ログの行の頭の時刻（2026-12-15T10:00:00.0000000Z ）を外す */
const strip = (line) => line.replace(/^\d{4}-\d\d-\d\dT[\d:.]+Z /, '').trim();
const lines = readFileSync(logPath, 'utf8').split('\n').map(strip);
const begin = lines.indexOf('IOS_SHOT_BEGIN');
const end = lines.indexOf('IOS_SHOT_END', begin + 1);
if (begin < 0 || end < 0) {
  console.error('no screenshot in the log (IOS_SHOT_BEGIN / IOS_SHOT_END not found)');
  process.exit(1);
}
const buf = Buffer.from(lines.slice(begin + 1, end).join(''), 'base64');
writeFileSync(outPath, buf);
console.log(`${outPath} ${buf.length} bytes`);
