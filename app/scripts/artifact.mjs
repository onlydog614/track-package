// 把單檔建置（dist-single/index.html）轉成 Artifact 頁面片段（不含 doctype/html/head/body）
import { readFileSync, writeFileSync } from 'node:fs';
const [, , src = 'dist-single/index.html', out = 'dist-single/artifact.html'] = process.argv;
const html = readFileSync(src, 'utf8');
const pick = (re) => [...html.matchAll(re)].map((m) => m[0]).join('\n');
const title = (html.match(/<title>[\s\S]*?<\/title>/) || ['<title>生活記帳本</title>'])[0];
const styles = pick(/<style[\s\S]*?<\/style>/g);
const scripts = pick(/<script[\s\S]*?<\/script>/g);
const frag = `${title}
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="theme-color" content="#2f5d8a">
${styles}
<div id="root"></div>
${scripts}
`;
writeFileSync(out, frag);
console.log(`wrote ${out} (${(frag.length / 1024).toFixed(0)} KB)`);
