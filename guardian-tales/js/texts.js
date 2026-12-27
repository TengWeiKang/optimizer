'use strict';

/* =====================================================================
   The texts of data.js: paragraphs, lists and the names of actions, with every change that comes with ascent or the myth form marked

   {300%>360%} was 300%, now 360%        {+new words} added        {-old words} gone
   ===================================================================== */
(function () {
  const G = window.GT, esc = G.esc;
  const MARK = /\{([^{}>]*)>([^{}]*)\}|\{([+-])([^{}>]*)\}/g;
  const marked = t => t.search(MARK) >= 0;
  // The text with only its new words, or only its old ones.
  const side = (t, old) => t.replace(MARK, (m, from, to, sign, words) => sign ? (sign === '-') === !!old ? words : '' : old ? from : to);

  /* ---------- a change ---------- */
  const said = t => '<span class="sr-only">' + t + '</span>';
  const arrow = '<svg width="13" height="13" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10h13M11 5l5 5-5 5"/></svg>';
  const plus = '<svg width="12" height="12" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M10 3.5v13M3.5 10h13"/></svg>';
  // Puts a sign and the word after it on the same line.
  const lead = (sign, tag, t) => { const [, first, rest] = t.match(/^(\S*)([\s\S]*)$/); return '<' + tag + '><span class="chg-to">' + sign + esc(first) + '</span>' + esc(rest) + '</' + tag + '>'; };
  // Old and new side by side, or only one of them. Short ones stay on one line.
  function mark(from, to) {
    if (from && to) return '<span class="chg' + (from.length + to.length < 24 ? ' short' : '') + '">' + said('was ') + '<del>' + esc(from) + '</del> ' + lead(arrow + said('now ') + ' ', 'ins', to) + '</span>';
    // The comma or slash before an added part, and the space around it, isn't part of what is marked.
    const [, before, text, after] = (from || to).match(/^([\s;,./]*)([\s\S]*?)(\s*)$/);
    return esc(before) + (to ? '<span class="chg add">' + lead(plus + said('new: '), 'ins', text) + '</span>' : '<span class="chg gone">' + said('no longer: ') + '<del>' + esc(text) + '</del></span>') + after;
  }
  // The same for the pictures of two states of a chain.
  const states = (from, to) => '<span class="chg short">' + said('was ') + '<del>' + from + '</del>' + arrow + said('now ') + '<ins>' + to + '</ins></span>';
  // The sign of the form a change came with, and a word next to it.
  const via = (form, word) => '<span class="via"><i class="star-' + (form === 'a' ? 'ascent' : 'myth') + '" aria-hidden="true"></i>' + word + '</span>';

  /* ---------- a text ---------- */
  // "for 3 s" never breaks before the s.
  const tie = t => t.replace(/(\d|<\/span>) s(?![\p{L}\d])/gu, '$1\u00a0s');
  function line(t) {
    let out = '', at = 0;
    for (const m of t.matchAll(MARK)) {
      out += esc(t.slice(at, m.index)) + (m[3] ? mark(m[3] === '-' ? m[4] : '', m[3] === '+' ? m[4] : '') : mark(m[1], m[2]));
      at = m.index + m[0].length;
    }
    return tie(out + esc(t.slice(at)));
  }
  // "Ice Slice: Swings a sword" begins with the name of what the hero does.
  function named(t) {
    const m = t.match(/^([^:{}]{2,40}):( [\s\S]+)$/);
    return m ? '<b>' + esc(m[1]) + ':</b>' + line(m[2]) : line(t);
  }
  // A new line is a new paragraph, or an item of a list after "- ". One that is new as a whole gets a sign in front.
  function html(t) {
    let out = '', items = '';
    const list = () => { if (items) out += '<ul class="points">' + items + '</ul>'; items = ''; };
    t.split('\n').forEach(l => {
      const all = l.match(/^\{\+([^{}>]*)\}$/), text = all ? all[1] : l, item = text.startsWith('- '), body = named(item ? text.slice(2) : text);
      const inside = all ? plus + '<span>' + said('new: ') + body + '</span>' : body, look = all ? ' class="gain"' : '';
      if (item) items += '<li' + look + '>' + inside + '</li>'; else { list(); out += '<p' + look + '>' + inside + '</p>'; }
    });
    list();
    return out;
  }

  G.texts = { marked: marked, side: side, mark: mark, states: states, via: via, line: line, html: html };
})();
