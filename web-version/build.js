// Builds the single-file game: node build.js
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = __dirname;
const src = path.join(root, 'src');
const fontDefs = [
  ['Black Ops One', 400, 'Black_Ops_One_400.woff2'],
  ['Barlow Condensed', 500, 'Barlow_Condensed_500.woff2'],
  ['Barlow Condensed', 700, 'Barlow_Condensed_700.woff2'],
];
const fonts = fontDefs.map(([fam, w, file]) => {
  const b64 = fs.readFileSync(path.join(root, 'fonts', file)).toString('base64');
  return `@font-face{font-family:"${fam}";font-style:normal;font-weight:${w};font-display:swap;src:url(data:font/woff2;base64,${b64}) format("woff2");}`;
}).join('\n');
const css = fs.readFileSync(path.join(src, 'style.css'), 'utf8');
const jsFiles = fs.readdirSync(src).filter((f) => /^\d\d[a-z]?_.*\.js$/.test(f)).sort();
let js = jsFiles.map((f) => `// ---- ${f} ----\n` + fs.readFileSync(path.join(src, f), 'utf8')).join('\n');
// menu art: stills rendered by the game itself (see tools/render-art.js)
const artDir = path.join(root, 'assets');
const art = {};
if (fs.existsSync(artDir)) for (const f of fs.readdirSync(artDir).sort()) if (f.endsWith('.webp')) art[f.replace('.webp', '')] = 'data:image/webp;base64,' + fs.readFileSync(path.join(artDir, f)).toString('base64');
js = `const ART = ${JSON.stringify(art)};\n${js}`;
js = `(() => {\n'use strict';\n${js}\n})();`;
try { new vm.Script(js, { filename: 'game.js' }); } catch (e) { console.error('Syntax error:', e.message); console.error(e.stack.split('\n').slice(0, 4).join('\n')); process.exit(1); }
const safeJs = js.replace(/<\/script/gi, '<\\/script');
let html = fs.readFileSync(path.join(src, 'template.html'), 'utf8');
html = html.replace('/*__FONTS__*/', () => fonts).replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => safeJs);
const out = path.join(root, 'dist', 'tread-and-thunder.html');
fs.writeFileSync(out, html);
console.log(`Built ${out} (${(html.length / 1024).toFixed(1)} KB) from ${jsFiles.length} scripts`);
