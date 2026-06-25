const fs = require('fs');
const src = fs.readFileSync('public/js/lessons.js', 'utf8');
const lessonNames = ['0 · The big idea','1 · Pixels','2 · The neuron','3 · The network','4 · Training','5 · Draw','6 · Recap'];
const parts = src.split(/const lesson\d+ = \{/);
let out = '# Lesson copy (English) — for editorial review\n';
parts.slice(1).forEach((block, li) => {
  out += `\n========================================\n## LESSON ${lessonNames[li]||li}\n========================================\n`;
  const steps = block.split(/\(s\) => \{/);
  steps.slice(1).forEach((stepSrc, si) => {
    let buf = '';
    const r2 = /(?:s\.(kicker|title|lede|note)\(|(question|t|why):\s*)L\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;
    let mm;
    while ((mm = r2.exec(stepSrc)) !== null) {
      let role = (mm[1] || mm[2] || 'TEXT').toUpperCase();
      if (role === 'T') role = 'OPTION';
      if (role === 'WHY') role = '   ↳why';
      if (role === 'QUESTION') role = 'QUIZ-Q';
      const txt = mm[3].slice(1, -1);
      buf += `[${role}] ${txt}\n`;
    }
    if (buf) out += `\n--- step ${si+1} ---\n` + buf;
  });
});
fs.writeFileSync('/tmp/content-en.md', out);
console.log('wrote', (fs.statSync('/tmp/content-en.md').size/1024).toFixed(1), 'KB,', out.split('\n').length, 'lines');
