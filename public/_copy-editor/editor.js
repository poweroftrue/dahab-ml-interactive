(function () {
  const $ = (selector) => document.querySelector(selector);
  let catalog = [], draft = {}, published = {}, savedDraft = {}, dirty = false, audit = null;
  const clone = (value) => JSON.parse(JSON.stringify(value));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const original = (entry) => ({ en: entry.en, ar: entry.ar });
  const valueFor = (entry, values) => values[entry.id] || original(entry);
  const changedFromOriginal = (entry) => !same(valueFor(entry, draft), original(entry));
  function locationText(location) {
    if (location.course) {
      const parts = [`Course ${location.course.n}: ${location.course.title.en}`];
      if (location.lesson) parts.push(location.lesson.en);
      if (location.step) parts.push(`Step ${location.step}: ${location.stepTitle.en}`);
      else if (location.stepTitle) parts.push(location.stepTitle.en);
      return parts.join(' · ');
    }
    return location.label ? location.label.en : 'Course interface';
  }
  function locationRow(location, source) {
    const row = document.createElement('div'); row.className = 'location';
    if (location.course) {
      const pill = document.createElement('span'); pill.className = 'course-pill'; pill.textContent = `Course ${location.course.n}`; row.appendChild(pill);
    }
    const title = document.createElement('span'); title.className = 'location-title';
    title.textContent = location.lesson ? location.lesson.en : (location.label ? location.label.en : location.course ? location.course.title.en : 'Course interface'); row.appendChild(title);
    if (location.step) { const step = document.createElement('span'); step.className = 'location-step'; step.textContent = `› Step ${location.step}: ${location.stepTitle.en}`; row.appendChild(step); }
    else if (location.stepTitle) { const step = document.createElement('span'); step.className = 'location-step'; step.textContent = `› ${location.stepTitle.en}`; row.appendChild(step); }
    const link = document.createElement('a'); link.className = 'open-page'; link.href = location.preview; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Open page ↗'; row.appendChild(link);
    return row;
  }

  function setDirty(value) {
    dirty = value; $('#save-state').textContent = value ? 'Unsaved changes' : 'Draft saved';
    $('#save-state').classList.toggle('dirty', value); $('#save').disabled = !value;
  }
  function toast(message, error) {
    const el = $('#toast'); el.textContent = message; el.className = `toast show${error ? ' error' : ''}`;
    clearTimeout(toast.timer); toast.timer = setTimeout(() => { el.className = 'toast'; }, 2600);
  }
  async function request(url, options) {
    const response = await fetch(url, options);
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error || `Request failed (${response.status})`);
    return body;
  }
  function compactDraft() {
    const result = {};
    for (const entry of catalog) if (changedFromOriginal(entry)) result[entry.id] = valueFor(entry, draft);
    return result;
  }
  function refreshSummary(shown) {
    const changed = catalog.filter(changedFromOriginal).length;
    const coverage = audit ? ` · coverage: ${audit.literalCalls}/${audit.jsCalls - audit.dynamicCalls.length} authored lines + ${audit.embedPairs}/${audit.embedPairs} interactive examples` : '';
    $('#summary').textContent = `Showing ${shown} of ${catalog.length} copy blocks · ${changed} changed in draft${coverage}`;
    $('#publish').disabled = dirty || same(compactDraft(), published);
  }
  function render() {
    const host = $('#entries'), query = $('#search').value.trim().toLowerCase(), filter = $('#filter').value, pageFilter = $('#page-filter').value;
    host.innerHTML = '';
    const visible = catalog.filter((entry) => {
      if (filter === 'changed' && !changedFromOriginal(entry)) return false;
      if (pageFilter !== 'all') {
        const onCourse = entry.locations.some((location) => pageFilter === 'home' ? !location.course : String(location.course && location.course.n) === pageFilter);
        if (!onCourse) return false;
      }
      const value = valueFor(entry, draft);
      return !query || `${value.en} ${value.ar} ${entry.source} ${entry.locations.map(locationText).join(' ')}`.toLowerCase().includes(query);
    });
    refreshSummary(visible.length);
    if (!visible.length) { host.innerHTML = '<div class="empty">No copy blocks match this filter.</div>'; return; }
    for (const entry of visible) {
      const value = valueFor(entry, draft), card = document.createElement('article');
      card.className = `entry${changedFromOriginal(entry) ? ' changed' : ''}`; card.dataset.id = entry.id;
      const uses = entry.uses.length > 1 ? `<span class="uses">Used ${entry.uses.length} times</span>` : '';
      card.innerHTML = `<div class="entry-head"><span class="source"></span>${uses}<button class="reset" type="button">Reset</button></div><div class="locations"></div><div class="fields"><div class="field"><label>English</label><textarea data-lang="en"></textarea></div><div class="field ar"><label>العربية</label><textarea data-lang="ar"></textarea></div></div>`;
      card.querySelector('.source').textContent = `${entry.source}:${entry.line}`;
      const locationHost = card.querySelector('.locations');
      entry.locations.slice(0, 3).forEach((location) => locationHost.appendChild(locationRow(location, entry.source)));
      if (entry.locations.length > 3) {
        const more = document.createElement('details'); more.className = 'more-locations';
        const summary = document.createElement('summary'); summary.textContent = `Show ${entry.locations.length - 3} more pages`; more.appendChild(summary);
        entry.locations.slice(3).forEach((location) => more.appendChild(locationRow(location, entry.source))); locationHost.appendChild(more);
      }
      for (const lang of ['en', 'ar']) {
        const area = card.querySelector(`[data-lang="${lang}"]`); area.value = value[lang];
        area.addEventListener('input', () => {
          draft[entry.id] = draft[entry.id] || original(entry); draft[entry.id][lang] = area.value;
          if (!changedFromOriginal(entry)) delete draft[entry.id];
          card.classList.toggle('changed', changedFromOriginal(entry)); setDirty(!same(compactDraft(), savedDraft)); refreshSummary(visible.length);
        });
      }
      card.querySelector('.reset').addEventListener('click', () => { delete draft[entry.id]; setDirty(!same(compactDraft(), savedDraft)); render(); });
      host.appendChild(card);
    }
  }
  async function save() {
    try {
      const body = await request('/api/content/draft', { method:'PUT', headers:{ 'Content-Type':'application/json', 'X-Content-Editor':'1' }, body:JSON.stringify({ entries:compactDraft() }) });
      savedDraft = clone(body.entries); draft = clone(body.entries); setDirty(false); render(); toast('Draft saved');
    } catch (error) { toast(error.message, true); }
  }
  function confirm(title, copy) {
    return new Promise((resolve) => {
      const dialog = $('#confirm-dialog'); $('#confirm-title').textContent = title; $('#confirm-copy').textContent = copy;
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once:true }); dialog.showModal();
    });
  }
  async function publish() {
    if (!await confirm('Publish these changes?', 'Every learner will see the saved draft immediately. A backup of the current version will be kept.')) return;
    try {
      const body = await request('/api/content/publish', { method:'POST', headers:{ 'X-Content-Editor':'1' } });
      published = clone(body.entries); savedDraft = clone(body.entries); draft = clone(body.entries); setDirty(false); updateMeta(body); render(); toast(`Published version ${body.version}`);
    } catch (error) { toast(error.message, true); }
  }
  function updateMeta(doc) {
    $('#meta').textContent = doc.updatedAt ? `Published v${doc.version} · ${new Date(doc.updatedAt).toLocaleString()}` : 'Nothing published yet';
  }
  async function resetAll() {
    if (!await confirm('Discard unpublished edits?', 'The draft will return to the currently published copy. Learners are not affected.')) return;
    draft = clone(published); setDirty(!same(compactDraft(), savedDraft)); render(); await save();
  }
  async function init() {
    try {
      const data = await request('/api/content/catalog'); catalog = data.entries; audit = data.audit; draft = clone(data.draft.entries); savedDraft = clone(data.draft.entries); published = clone(data.published.entries);
      setDirty(false); updateMeta(data.published); render();
    } catch (error) { $('#entries').innerHTML = `<div class="empty">${error.message}</div>`; $('#save-state').textContent = 'Could not load'; }
  }
  $('#search').addEventListener('input', render); $('#filter').addEventListener('change', render); $('#page-filter').addEventListener('change', render);
  $('#save').addEventListener('click', save); $('#publish').addEventListener('click', publish); $('#reset-all').addEventListener('click', resetAll);
  $('#preview').addEventListener('click', () => { if (dirty) toast('Save the draft before previewing', true); else window.open('/copy/preview', '_blank', 'noopener'); });
  window.addEventListener('beforeunload', (event) => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
  init();
})();
