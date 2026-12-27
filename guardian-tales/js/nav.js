'use strict';

/* =====================================================================
   Switches between the tools of this category
   ===================================================================== */
(function () {
  // An old link or bookmark may still end in index.html: show the address of the folder instead.
  if (location.protocol !== 'file:' && /\/index\.html$/.test(location.pathname)) {
    history.replaceState(history.state, '', './' + location.search + location.hash);
  }

  const tabs = Array.from(document.querySelectorAll('.tab[data-tool]'));
  const sections = Array.from(document.querySelectorAll('.tool[data-tool]'));

  // Tell screen readers which tab controls which section.
  tabs.forEach(t => {
    const s = sections.find(x => x.dataset.tool === t.dataset.tool);
    if (!s) return;
    t.id = t.id || 'tab-' + t.dataset.tool;
    s.id = s.id || 'panel-' + t.dataset.tool;
    t.setAttribute('aria-controls', s.id);
    s.setAttribute('aria-labelledby', t.id);
  });

  function showTool(id) {
    if (!tabs.some(t => t.dataset.tool === id)) id = tabs[0].dataset.tool;
    tabs.forEach(t => {
      const on = t.dataset.tool === id;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
    });
    sections.forEach(s => { s.hidden = s.dataset.tool !== id; });
    document.body.dataset.tool = id;
    try { if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id); } catch (e) { /* ignore */ }
    window.dispatchEvent(new CustomEvent('toolchange', { detail: id }));
  }

  tabs.forEach((t, i) => {
    t.addEventListener('click', () => showTool(t.dataset.tool));
    // Tab moves into the tab list once; the arrow keys, Home and End move between the tabs.
    t.addEventListener('keydown', e => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined || tabs.length < 2) return;
      e.preventDefault();
      const next = tabs[(to + tabs.length) % tabs.length];
      showTool(next.dataset.tool);
      next.focus();
    });
  });
  // The skip link must not put its own #main in the address: the hash names the open tool.
  document.querySelectorAll('.skip').forEach(a => a.addEventListener('click', e => {
    e.preventDefault();
    document.querySelector('main').focus();
  }));

  showTool(location.hash.slice(1));
})();
