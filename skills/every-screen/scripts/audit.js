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
    if (touch && style.display !== 'inline' && Math.min(box.width, box.height) < 24) hints.push(`small touch target ${Math.round(box.width)}x${Math.round(box.height)}: ${name(e)}`);
  }

  for (const e of all) {
    const style = getComputedStyle(e);
    if (!/flex/.test(style.display) || !/^row/.test(style.flexDirection) || !shown(e)) continue;
    const kids = [...e.children].filter(k => shown(k) && !tiny(k) && !/absolute|fixed/.test(getComputedStyle(k).position)).map(k => ({ k, box: k.getBoundingClientRect() }));
    kids.slice(1).forEach(({ k, box }, i) => {
      const before = kids[i];
      const row = box.top < before.box.bottom - 2 && box.bottom > before.box.top + 2;
      const gap = box.left - before.box.right;
      if (row && (gap < -1 || (style.justifyContent === 'space-between' && gap < 8))) errors.push(`too close, ${Math.round(gap)}px apart: ${name(before.k)} and ${name(k)}`);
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
