'use strict';

/* =====================================================================
   Switches between the tools of this category
   ===================================================================== */
(function () {
  const tabs = Array.from(document.querySelectorAll('.tab[data-tool]'));
  const sections = Array.from(document.querySelectorAll('.tool[data-tool]'));
  function showTool(id) {
    if (!tabs.some(t => t.dataset.tool === id)) id = tabs[0].dataset.tool;
    tabs.forEach(t => {
      const on = t.dataset.tool === id;
      t.classList.toggle('active', on);
      t.setAttribute('aria-selected', String(on));
    });
    sections.forEach(s => { s.hidden = s.dataset.tool !== id; });
    document.body.dataset.tool = id;
    try { if (location.hash.slice(1) !== id) history.replaceState(null, '', '#' + id); } catch (e) { /* ignore */ }
    window.dispatchEvent(new CustomEvent('toolchange', { detail: id }));
  }
  tabs.forEach(t => t.addEventListener('click', () => showTool(t.dataset.tool)));
  showTool(location.hash.slice(1));
})();
