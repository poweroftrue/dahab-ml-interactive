const fs = require('fs');
const path = require('path');
const vm = require('vm');

function contentId(en, ar) {
  const input = `${en}\u0000${ar}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `copy_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function splitCallArguments(source, open) {
  const args = [];
  let start = open + 1;
  let round = 0, square = 0, curly = 0;
  let quote = null, escaped = false, lineComment = false, blockComment = false;
  for (let i = start; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && n === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && n === '/') { lineComment = true; i++; continue; }
    if (c === '/' && n === '*') { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === '(') round++;
    else if (c === ')') {
      if (round === 0 && square === 0 && curly === 0) {
        args.push(source.slice(start, i).trim());
        return { args, end: i };
      }
      round--;
    } else if (c === '[') square++;
    else if (c === ']') square--;
    else if (c === '{') curly++;
    else if (c === '}') curly--;
    else if (c === ',' && round === 0 && square === 0 && curly === 0) {
      args.push(source.slice(start, i).trim()); start = i + 1;
    }
  }
  return null;
}

function literalPair(args) {
  if (args.length < 2) return null;
  try {
    const value = vm.runInNewContext(`[${args[0]}, ${args[1]}]`, Object.create(null), { timeout: 50 });
    return typeof value[0] === 'string' && typeof value[1] === 'string' ? value : null;
  } catch (_) { return null; }
}

function extractLPairs(source, file, audit) {
  const found = [];
  let quote = null, escaped = false, lineComment = false, blockComment = false;
  for (let i = 0; i < source.length - 1; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && n === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && n === '/') { lineComment = true; i++; continue; }
    if (c === '/' && n === '*') { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c !== 'L' || !/\s|\(/.test(n) || /[\w$]/.test(source[i - 1] || '')) continue;
    let open = i + 1;
    while (/\s/.test(source[open])) open++;
    if (source[open] !== '(') continue;
    const parsed = splitCallArguments(source, open);
    if (!parsed) continue;
    const pair = literalPair(parsed.args);
    if (audit) {
      audit.jsCalls++;
      if (!pair) audit.dynamicCalls.push({ source: file, line: source.slice(0, i).split('\n').length, expression: parsed.args.slice(0, 2).join(', ') });
    }
    if (pair) {
      found.push({ id: contentId(pair[0], pair[1]), en: pair[0], ar: pair[1], source: file,
        line: source.slice(0, i).split('\n').length, position: i });
    }
    i = parsed.end;
  }
  return found;
}

function findMatching(source, open, opening, closing) {
  let depth = 0, quote = null, escaped = false, lineComment = false, blockComment = false;
  for (let i = open; i < source.length; i++) {
    const c = source[i], n = source[i + 1];
    if (lineComment) { if (c === '\n') lineComment = false; continue; }
    if (blockComment) { if (c === '*' && n === '/') { blockComment = false; i++; } continue; }
    if (quote) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '/' && n === '/') { lineComment = true; i++; continue; }
    if (c === '/' && n === '*') { blockComment = true; i++; continue; }
    if (c === "'" || c === '"' || c === '`') { quote = c; continue; }
    if (c === opening) depth++;
    else if (c === closing && --depth === 0) return i;
  }
  return -1;
}

const COURSE_INFO = {
  'public/js/lessons.js': { n: 1, id: 'ml-basics', title: { en: 'Teach a machine to see', ar: 'علّم آلة تشوف' } },
  'public/js/lessons2.js': { n: 2, id: 'llm', title: { en: 'How AI writes', ar: 'كيف يكتب الذكاء الاصطناعي' } },
  'public/js/lessons3.js': { n: 3, id: 'rag', title: { en: 'How AI answers from your notes', ar: 'كيف الذكاء الاصطناعي يجاوب من ملاحظاتك' } },
};

function pairFollowing(source, pattern, start, end) {
  const slice = source.slice(start, end); const match = pattern.exec(slice);
  if (!match) return null;
  const l = start + match.index + match[0].lastIndexOf('L');
  const open = source.indexOf('(', l); const parsed = splitCallArguments(source, open);
  return parsed ? literalPair(parsed.args) : null;
}

function lessonRanges(source, file) {
  const course = COURSE_INFO[file];
  if (!course) return [];
  const lessons = []; const object = /const\s+([A-Za-z_$][\w$]*)\s*=\s*\{/g;
  let match;
  while ((match = object.exec(source))) {
    const open = source.indexOf('{', match.index), close = findMatching(source, open, '{', '}');
    if (close < 0) continue;
    const head = source.slice(open, Math.min(close, open + 700));
    const idMatch = head.match(/\bid\s*:\s*['"]([^'"]+)['"]/);
    const stepsOffset = head.search(/\bsteps\s*:\s*\[/);
    if (!idMatch || stepsOffset < 0 || idMatch.index > stepsOffset) { object.lastIndex = open + 1; continue; }
    const titlePair = pairFollowing(source, /\btitle\s*:\s*L\s*\(/, open, open + stepsOffset);
    const lesson = { start: open, end: close, id: idMatch[1], title: titlePair ? { en: titlePair[0], ar: titlePair[1] } : { en: idMatch[1], ar: idMatch[1] }, course, steps: [] };
    const stepsOpen = source.indexOf('[', open + stepsOffset), stepsClose = findMatching(source, stepsOpen, '[', ']');
    const stepPattern = /\(s\)\s*=>\s*\{/g; stepPattern.lastIndex = stepsOpen;
    let stepMatch;
    while ((stepMatch = stepPattern.exec(source)) && stepMatch.index < stepsClose) {
      const stepOpen = source.indexOf('{', stepMatch.index), stepClose = findMatching(source, stepOpen, '{', '}');
      if (stepClose < 0 || stepClose > stepsClose) break;
      const stepPair = pairFollowing(source, /s\.title\s*\(\s*L\s*\(/, stepOpen, stepClose);
      lesson.steps.push({ start: stepOpen, end: stepClose, title: stepPair ? { en: stepPair[0], ar: stepPair[1] } : { en: `Step ${lesson.steps.length + 1}`, ar: `الخطوة ${lesson.steps.length + 1}` } });
      stepPattern.lastIndex = stepClose + 1;
    }
    lessons.push(lesson); object.lastIndex = close + 1;
  }
  return lessons;
}

function locationForUse(file, line, position, ranges) {
  if (COURSE_INFO[file]) {
    const lesson = ranges.find((item) => position >= item.start && position <= item.end);
    if (lesson) {
      const index = lesson.steps.findIndex((step) => position >= step.start && position <= step.end);
      return { page: index >= 0 ? 'lesson-step' : 'lesson-overview', course: lesson.course, lessonId: lesson.id,
        lesson: lesson.title, step: index >= 0 ? index + 1 : null, stepTitle: index >= 0 ? lesson.steps[index].title : null,
        preview: `/copy/preview?lesson=${encodeURIComponent(lesson.id)}&step=${Math.max(0, index)}` };
    }
    return { page: 'course-home', course: COURSE_INFO[file], lessonId: null, lesson: null, step: null, stepTitle: null, preview: '/copy/preview' };
  }
  if (file === 'public/js/engine.js') {
    if (line >= 175 && line < 285) return { page: 'home', label: { en: 'Course home', ar: 'الصفحة الرئيسية' }, preview: '/copy/preview' };
    if (line >= 400) return { page: 'completion', label: { en: 'Lesson completion', ar: 'إكمال الدرس' }, preview: '/copy/preview?complete=intro' };
    if (line >= 285) return { page: 'shared-lesson', label: { en: 'Shared across lesson pages', ar: 'مشترك في صفحات الدروس' }, preview: '/copy/preview?lesson=intro&step=0' };
    return { page: 'global', label: { en: 'Global navigation and rewards', ar: 'التنقل والمكافآت العامة' }, preview: '/copy/preview' };
  }
  return { page: 'global', label: { en: 'Global course interface', ar: 'واجهة المسار العامة' }, preview: '/copy/preview' };
}

function sameLocation(a, b) {
  return a.page === b.page && a.lessonId === b.lessonId && a.step === b.step && a.preview === b.preview;
}

function lessonLocation(rangesByFile, lessonId, stepNumber) {
  for (const [file, ranges] of Object.entries(rangesByFile)) {
    const lesson = ranges.find((item) => item.id === lessonId);
    if (!lesson) continue;
    const index = Math.max(0, Math.min(lesson.steps.length - 1, stepNumber - 1));
    return { page: 'lesson-step', course: lesson.course, lessonId: lesson.id, lesson: lesson.title, step: index + 1,
      stepTitle: lesson.steps[index].title, preview: `/copy/preview?lesson=${encodeURIComponent(lesson.id)}&step=${index}` };
  }
  return null;
}

const SHARED_PAGE_HINTS = {
  brightness: [['pixels', 1]], value: [['pixels', 1]],
  'the cat sat on the': [['w-intro', 1], ['w-predict', 1], ['w-temp', 1]],
  'every note is a dot — closer means more similar': [['r-map', 3], ['r-near', 1], ['r-fail', 1], ['r-lab', 1]],
  Pets: [['r-map', 1], ['r-map', 2]], Food: [['r-map', 1], ['r-map', 2]], Drinks: [['r-map', 1], ['r-map', 2]],
  Plants: [['r-map', 1], ['r-map', 2]], Health: [['r-map', 1], ['r-map', 2]], Sleep: [['r-map', 1], ['r-map', 2]],
  Money: [['r-map', 1], ['r-map', 2]], Study: [['r-map', 1], ['r-map', 2]], Tech: [['r-map', 1], ['r-map', 2]],
  Weather: [['r-map', 1], ['r-map', 2]], Home: [['r-map', 1], ['r-map', 2]], Exercise: [['r-map', 1], ['r-map', 2]],
  Art: [['r-map', 1], ['r-map', 2]], History: [['r-map', 1], ['r-map', 2]],
  'concept overlap → closeness': [['r-map', 2]],
};

const DATA_PAGES = [
  ['r-keyword', 1], ['r-keyword', 2], ['r-map', 1], ['r-map', 2], ['r-map', 3], ['r-near', 1], ['r-near', 2],
  ['r-answer', 1], ['r-answer', 2], ['r-fail', 1], ['r-fail', 2], ['r-lab', 1],
];

function buildCatalogReport(root) {
  const publicDir = path.join(root, 'public');
  const entries = [];
  const audit = { jsCalls: 0, literalCalls: 0, dynamicCalls: [], embedPairs: 0 };
  const rangesByFile = {};
  const jsDir = path.join(publicDir, 'js');
  for (const name of fs.readdirSync(jsDir).filter((name) => name.endsWith('.js')).sort()) {
    const rel = `public/js/${name}`;
    const source = fs.readFileSync(path.join(jsDir, name), 'utf8');
    rangesByFile[rel] = lessonRanges(source, rel);
    entries.push(...extractLPairs(source, rel, audit));
  }
  audit.literalCalls = entries.length;

  const embedPath = path.join(publicDir, 'assets', 'embed.js');
  if (fs.existsSync(embedPath)) {
    const source = fs.readFileSync(embedPath, 'utf8');
    const match = source.match(/window\.EMBED_DATA\s*=\s*([\s\S]*);\s*$/);
    if (match) {
      const data = JSON.parse(match[1]);
      for (const group of ['cards', 'queries']) {
        (data[group] || []).forEach((item, index) => {
          if (typeof item.en !== 'string' || typeof item.ar !== 'string') return;
          entries.push({ id: contentId(item.en, item.ar), en: item.en, ar: item.ar,
            source: `public/assets/embed.js · ${group}[${index}]`, line: 1, position: index,
            fixedLocation: { page: 'course-data', course: COURSE_INFO['public/js/lessons3.js'], lessonId: 'r-map',
              lesson: { en: 'Meaning becomes a place', ar: 'المعنى يصير مكان' }, step: null,
              stepTitle: { en: 'Interactive note and query examples', ar: 'أمثلة الملاحظات والأسئلة التفاعلية' },
              preview: '/copy/preview?lesson=r-map&step=0' } });
          audit.embedPairs++;
        });
      }
    }
  }

  const unique = new Map();
  for (const entry of entries) {
    const existing = unique.get(entry.id);
    const use = { source: entry.source, line: entry.line, position: entry.position,
      location: entry.fixedLocation || locationForUse(entry.source, entry.line, entry.position, rangesByFile[entry.source] || []) };
    if (existing) existing.uses.push(use);
    else unique.set(entry.id, { id: entry.id, en: entry.en, ar: entry.ar, source: entry.source, line: entry.line, uses: [use] });
  }
  const result = [...unique.values()].map((entry) => {
    entry.locations = [];
    for (const use of entry.uses) if (!entry.locations.some((location) => sameLocation(location, use.location))) entry.locations.push(use.location);
    const hints = entry.source.startsWith('public/js/lessons') ? SHARED_PAGE_HINTS[entry.en] : null;
    if (hints) {
      entry.locations = entry.locations.filter((location) => location.page !== 'course-home');
      for (const [lessonId, step] of hints) {
        const location = lessonLocation(rangesByFile, lessonId, step);
        if (location && !entry.locations.some((item) => sameLocation(item, location))) entry.locations.push(location);
      }
    }
    if (entry.source.startsWith('public/assets/embed.js')) {
      entry.locations = DATA_PAGES.map(([lessonId, step]) => lessonLocation(rangesByFile, lessonId, step)).filter(Boolean);
    }
    entry.uses = entry.uses.map(({ source, line }) => ({ source, line }));
    return entry;
  }).sort((a, b) => a.source.localeCompare(b.source) || a.line - b.line);
  return { entries: result, audit };
}

function buildCatalog(root) { return buildCatalogReport(root).entries; }

module.exports = { buildCatalog, buildCatalogReport, contentId, extractLPairs };
