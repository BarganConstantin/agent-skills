({ firstScreen = [], touch = false }) => {
  const width = document.documentElement.clientWidth;
  const errors = [];
  const hints = [];
  const name = e => `"${(e.innerText || e.value || e.getAttribute('aria-label') || e.id || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 32)}"`;
  const ignored = e => e.closest('[inert], [aria-hidden="true"], svg, canvas, noscript, template') || e.closest('.sr-only, .visually-hidden');
  const shown = (e, opacity = true) => e.checkVisibility({ visibilityProperty: true, opacityProperty: opacity });
  const tiny = e => { const box = e.getBoundingClientRect(); return box.width <= 2 || box.height <= 2; };
  const lines = e => {
    const range = document.createRange();
    return [...e.childNodes].filter(node => node.nodeType === 3 && node.textContent.trim()).flatMap(node => { range.selectNodeContents(node); return [...range.getClientRects()]; }).filter(box => box.width > 1);
  };
  const clipsX = e => /hidden|clip|auto|scroll/.test(getComputedStyle(e).overflowX);
  const scrolls = e => /auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1;
  const clipper = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (clipsX(p)) return p; return null; };
  const inScroller = e => { for (let p = e; p && p !== document.body; p = p.parentElement) if (scrolls(p)) return true; return false; };

  const sideways = document.scrollingElement.scrollWidth - width;
  if (sideways > 1) errors.push(`page scrolls sideways by ${sideways}px`);

  const all = [...document.body.querySelectorAll('*')].filter(e => !ignored(e));
  const texts = all.map(e => ({ e, rows: lines(e) })).filter(({ e, rows }) => rows.length && shown(e, false) && !tiny(e));

  for (const { e, rows } of texts) {
    if (inScroller(e)) continue;
    const left = Math.min(...rows.map(r => r.left));
    const right = Math.max(...rows.map(r => r.right));
    const box = clipper(e);
    if (box) {
      const edge = box.getBoundingClientRect();
      const partly = right > edge.left && left < edge.right;
      if (partly && edge.width > 2 && getComputedStyle(box).textOverflow !== 'ellipsis' && (right > edge.right + 2 || left < edge.left - 2)) errors.push(`text is cut: ${name(e)}`);
    } else if (shown(e) && (right > width + 1.5 || left < -1.5)) errors.push(`text leaves the screen: ${name(e)}`);
  }

  // Text that spills out of its own box (a flex item shrunk below its longest word, a nowrap line) and lands on another
  // element's text or button. The boxes themselves do not touch, so the "too close" check below cannot see it.
  const related = (a, b) => a === b || a.contains(b) || b.contains(a);
  for (const { e, rows } of texts) {
    if (inScroller(e) || clipper(e) || !shown(e)) continue;
    const box = e.getBoundingClientRect();
    const spill = rows.find(r => r.right > box.right + 2 || r.left < box.left - 2);
    if (!spill) continue;
    const x = spill.right > box.right + 2 ? (Math.max(spill.left, box.right) + spill.right) / 2 : (spill.left + Math.min(spill.right, box.left)) / 2;
    const y = (spill.top + spill.bottom) / 2;
    if (x < 0 || x > width || y < 0 || y > innerHeight) continue;
    const under = document.elementsFromPoint(x, y).find(o => !related(o, e) && !ignored(o) && o !== document.documentElement && (
      lines(o).some(r => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) ||
      (o.matches('a, button, [role=button]') && getComputedStyle(o).backgroundColor !== 'rgba(0, 0, 0, 0)')));
    if (under) errors.push(`text runs into another element: ${name(e)} over ${name(under)}`);
  }

  // A column squeezed beside a wider one: its text, often an address, breaks into a tall thin strip.
  const besideAnother = e => {
    for (let p = e.parentElement, i = 0; p && p !== document.body && i < 4; p = p.parentElement, i++) {
      const style = getComputedStyle(p);
      if (!/grid/.test(style.display) && !(/flex/.test(style.display) && /^row/.test(style.flexDirection))) continue;
      const kids = [...p.children].filter(k => shown(k) && !tiny(k)).map(k => k.getBoundingClientRect());
      if (kids.some((a, j) => kids.some((b, k) => j < k && a.top < b.bottom - 2 && b.top < a.bottom - 2))) return true;
    }
    return false;
  };
  for (const { e, rows } of texts) {
    const box = e.getBoundingClientRect();
    const count = new Set(rows.map(r => Math.round(r.top))).size;
    if (count >= 4 && box.width < width * 0.25 && !inScroller(e) && besideAnother(e)) hints.push(`squeezed column, text takes ${count} lines in ${Math.round(box.width)}px: ${name(e)}`);
  }

  for (const e of all.filter(e => e.matches('input:not([type=hidden]), select, textarea') && shown(e) && !tiny(e))) {
    if (e.scrollWidth > e.clientWidth + 1) errors.push(`field value is cut: ${name(e)}`);
    if (touch && !/checkbox|radio|range/.test(e.type) && parseFloat(getComputedStyle(e).fontSize) < 16) hints.push(`iPhone zooms on focus, field text is under 16px: ${name(e)}`);
  }

  for (const e of all.filter(e => e.matches('a, button, [role=button]') && shown(e) && !tiny(e))) {
    const style = getComputedStyle(e);
    const box = e.getBoundingClientRect();
    const button = parseFloat(style.paddingLeft) >= 8 && (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(style.borderLeftWidth) > 0);
    const rows = [e, ...e.querySelectorAll('*')].filter(x => !ignored(x)).flatMap(lines).map(r => r.bottom).sort((a, b) => a - b);
    const count = rows.filter((bottom, i) => !i || bottom - rows[i - 1] > 8).length;
    if (button && count > 1 && box.height < 90) hints.push(`button text takes ${count} lines: ${name(e)}`);
    // a small box can answer a wider touch through its own ::after, unless it clips its overflow and cuts the ::after back to its box
    const wider = getComputedStyle(e, '::after');
    const reach = wider.content !== 'none' && wider.position === 'absolute' && wider.pointerEvents !== 'none' && /visible/.test(style.overflow) ? { width: parseFloat(wider.width) || 0, height: parseFloat(wider.height) || 0 } : { width: 0, height: 0 };
    if (touch && style.display !== 'inline' && Math.min(Math.max(box.width, reach.width), Math.max(box.height, reach.height)) < 24) hints.push(`small touch target ${Math.round(box.width)}x${Math.round(box.height)}: ${name(e)}`);
  }

  for (const e of all.filter(e => e.matches('h1, h2, h3') && shown(e) && !tiny(e))) {
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) for (const found of walker.currentNode.data.matchAll(/[^\s\u2060]+/g)) {
      const range = document.createRange();
      range.setStart(walker.currentNode, found.index);
      range.setEnd(walker.currentNode, found.index + found[0].length);
      const box = range.getBoundingClientRect();
      if (box.width) words.push({ text: found[0], top: box.top, middle: (box.top + box.bottom) / 2, height: box.height });
    }
    const rows = [];
    for (const word of words) rows.length && Math.abs(rows.at(-1)[0].middle - word.middle) < word.height / 3 ? rows.at(-1).push(word) : rows.push([word]);
    const alone = rows.slice(1).find(row => row.length === 1 && /^\p{L}{1,3}$/u.test(row[0].text) && !/\p{Script=Han}/u.test(row[0].text));
    if (alone) hints.push(`short word alone on a title line: "${alone[0].text}" in ${name(e)}`);
  }

  // An element without colour or border ends where its content does: a quiet button pulled over its own padding touches nothing.
  const seen = e => {
    const { left, right, top, bottom } = e.getBoundingClientRect();
    const style = getComputedStyle(e);
    if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.backgroundImage !== 'none' || parseFloat(style.borderLeftWidth) || parseFloat(style.borderRightWidth)) return { left, right, top, bottom };
    return { left: left + parseFloat(style.paddingLeft), right: right - parseFloat(style.paddingRight), top, bottom };
  };
  for (const e of all) {
    const style = getComputedStyle(e);
    if (!/flex/.test(style.display) || !/^row/.test(style.flexDirection) || !shown(e)) continue;
    const kids = [...e.children].filter(k => shown(k) && !tiny(k) && !/absolute|fixed/.test(getComputedStyle(k).position)).map(k => ({ k, box: seen(k), order: Number(getComputedStyle(k).order) })).sort((a, b) => a.order - b.order);
    kids.slice(1).forEach(({ k, box }, i) => {
      const before = kids[i];
      const row = box.top < before.box.bottom - 2 && box.bottom > before.box.top + 2;
      // row-reverse draws the items from the right: measure the gap on screen, whichever side each item is on
      const gap = Math.max(box.left - before.box.right, before.box.left - box.right);
      if (row && (gap < -1 || (style.justifyContent === 'space-between' && gap < (before.k.matches('svg') || k.matches('svg') ? 4 : 8)))) errors.push(`too close, ${Math.round(gap)}px apart: ${name(before.k)} and ${name(k)}`);
    });
  }

  const cards = all.filter(e => {
    const style = getComputedStyle(e);
    const box = e.getBoundingClientRect();
    return style.position === 'absolute' && shown(e) && box.width * box.height < width * innerHeight * 0.4 && e.innerText?.trim() && (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(style.borderLeftWidth) > 0);
  });
  for (const card of cards) {
    const box = card.getBoundingClientRect();
    const hit = texts.find(({ e, rows }) => !card.contains(e) && !e.contains(card) && shown(e) && rows.some(r => Math.min(r.right, box.right) - Math.max(r.left, box.left) > 1 && Math.min(r.bottom, box.bottom) - Math.max(r.top, box.top) > 1));
    if (hit) hints.push(`${name(card)} may cover ${name(hit.e)}`);
  }

  for (const selector of firstScreen) {
    const e = document.querySelector(selector);
    if (!e) errors.push(`missing: ${selector}`);
    else if (e.getBoundingClientRect().bottom + scrollY > innerHeight) errors.push(`below the first screen: ${name(e)}`);
  }
  return { errors: [...new Set(errors)], hints: [...new Set(hints)] };
}
