'use strict';
// Greyline, Forgotten - the game's own mouse cursor. While the mouse is captured, a menu (the pack and every other
// screen at a stash box or stall, the map, the squad menu) shows a drawn arrow that the mouse moves; the mouse is not
// let go. The browser sends every click to the picture while the mouse is captured, so this file finds what is under
// the arrow and hands the click, the wheel and the hover to it. Full screen (with Esc kept for the game) is here too.
(function (G) {
  const F = G.F, $ = id => document.getElementById(id);
  const C = F.cur = { x: 0, y: 0, was: false, force: false };
  let el = null, downAt = null, drag = null, hover = null;

  const locked = () => C.force || document.pointerLockElement === $('view');
  // Is the game's cursor in use now?
  C.on = () => locked() && (F.state === 'menu' || (F.state === 'play' && (F.uiOpen || (F.hud && F.hud.mapOpen))));

  function make() {
    el = document.createElement('div'); el.id = 'gcur';
    el.innerHTML = '<svg width="20" height="26" viewBox="0 0 20 26"><path d="M1.5 1.5 L1.5 20 L6 15.8 L9.4 23.6 L12.6 22.2 L9.3 14.6 L15.4 14.4 Z" fill="#d9dccd" stroke="#14160f" stroke-width="2" stroke-linejoin="round"/></svg>';
    document.body.appendChild(el);
  }
  const place = () => { el.style.transform = 'translate(' + Math.round(C.x) + 'px,' + Math.round(C.y) + 'px)'; };
  // What is under the arrow (the arrow itself lets clicks through).
  const under = () => document.elementFromPoint(Math.max(0, Math.min(innerWidth - 1, C.x)), Math.max(0, Math.min(innerHeight - 1, C.y)));
  const fire = (t, type, button, extra) => t && t.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, view: window, clientX: C.x, clientY: C.y, screenX: C.x, screenY: C.y, button: button | 0, buttons: type === 'mouseup' || type === 'click' ? 0 : 1 }, extra || {})));
  const HOVER = 'button, select, input, textarea, .slot, .wsup, [data-a]';
  function setHover(t) {
    const h = t && t.closest ? t.closest(HOVER) : null;
    if (h === hover) return;
    if (hover) { hover.classList.remove('gh'); fire(hover, 'mouseout', 0, { buttons: 0 }); }
    hover = h;
    if (hover) { hover.classList.add('gh'); fire(hover, 'mouseover', 0, { buttons: 0 }); }
  }
  // A slider follows the arrow while the button is held.
  function slide(r) {
    const b = r.getBoundingClientRect(), lo = +r.min || 0, hi = r.max === '' ? 100 : +r.max, st = +r.step || 1;
    const k = Math.max(0, Math.min(1, (C.x - b.left) / Math.max(1, b.width)));
    const v = Math.round((lo + k * (hi - lo)) / st) * st;
    if (String(v) !== r.value) { r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  // A drop-down list cannot be opened from here: a click steps to the next choice instead (the right button steps back).
  function step(s, back) {
    const n = s.options.length; if (!n || s.disabled) return;
    let i = s.selectedIndex;
    for (let k = 0; k < n; k++) { i = (i + (back ? n - 1 : 1)) % n; if (!s.options[i].disabled) break; }
    s.selectedIndex = i; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true }));
  }

  C.move = function (dx, dy) {
    const k = +F.opts.curs || 1;
    C.x = Math.max(0, Math.min(innerWidth - 2, C.x + dx * k)); C.y = Math.max(0, Math.min(innerHeight - 2, C.y + dy * k));
    place();
    if (drag) { slide(drag); return; }
    const t = under(); setHover(t); fire(t, 'mousemove', 0, { buttons: 0, movementX: dx, movementY: dy });
  };
  C.press = function (button) {
    const t = under(); downAt = t; if (!t) return;
    if (t === $('view')) { if (F.uiOpen) F.ui.close(); return; }      // the picture itself, round a screen
    fire(t, 'mousedown', button);
    if (button === 0 && t.tagName === 'INPUT' && t.type === 'range' && !t.disabled) { drag = t; slide(t); }
  };
  C.release = function (button) {
    const t = under();
    if (drag) { const r = drag; drag = null; r.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (!t || t === $('view')) { downAt = null; return; }
    fire(t, 'mouseup', button);
    const was = downAt; downAt = null;
    if (!was || !(was === t || was.contains(t) || t.contains(was))) return;
    const tag = t.tagName;
    if (tag === 'SELECT') { step(t, button === 2); t.focus(); return; }
    if (button !== 0) return;
    if (tag === 'TEXTAREA' || (tag === 'INPUT' && /^(text|number|search|)$/.test(t.type))) { t.focus(); if (t.readOnly) t.select(); }
    else { const a = document.activeElement; if (a && a !== document.body && a.blur && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) a.blur(); }
    fire(t, 'click', 0);
  };
  C.wheel = function (dy) {
    let t = under();
    for (; t && t !== document.body; t = t.parentElement) {
      const s = getComputedStyle(t);
      if (/(auto|scroll)/.test(s.overflowY) && t.scrollHeight > t.clientHeight + 1) { t.scrollTop += dy; return; }
    }
  };

  // Ahead of the game's own mouse handling (capture on the window): real events only, never the ones made above.
  addEventListener('mousemove', e => { if (!e.isTrusted || !C.on()) return; e.stopPropagation(); C.move(e.movementX || 0, e.movementY || 0); }, true);
  addEventListener('mousedown', e => { if (!e.isTrusted || !C.on()) return; e.stopPropagation(); e.preventDefault(); C.press(e.button); }, true);
  addEventListener('mouseup', e => { if (!e.isTrusted || !C.on()) return; C.release(e.button); }, true);   // goes on: the game lets go of the trigger
  addEventListener('click', e => { if (e.isTrusted && C.on()) e.stopPropagation(); }, true);
  addEventListener('contextmenu', e => { if (C.on()) e.preventDefault(); }, true);
  addEventListener('wheel', e => { if (!e.isTrusted || !C.on() || (F.hud && F.hud.mapOpen && F.state === 'play')) return; e.stopPropagation(); C.wheel(e.deltaY); }, { capture: true, passive: true });

  // Show the arrow when a screen opens (in the middle of the window) and hide it when the last one shuts.
  function tick() {
    const on = C.on();
    if (on !== C.was) {
      C.was = on; if (!el) make();
      if (on) { C.x = innerWidth / 2; C.y = innerHeight / 2; place(); setHover(under()); }
      else { setHover(null); drag = null; downAt = null; }
      el.style.display = on ? 'block' : 'none';
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // ---- full screen. In full screen Chrome and Edge let the game keep Esc (holding it leaves full screen), so Esc can
  // close a screen and open the menu without the mouse being let go.
  const kb = () => navigator.keyboard && navigator.keyboard.lock ? navigator.keyboard : null;
  F.fullscreen = function (on) {
    const d = document; if (on === undefined) on = !d.fullscreenElement;
    if (!on) { if (d.fullscreenElement && d.exitFullscreen) d.exitFullscreen().catch(() => { }); return; }
    const root = d.documentElement;
    if (!root.requestFullscreen) { if (F.hud) F.hud.toast('This browser cannot go full screen from the game. Try F11.', 4); return; }
    root.requestFullscreen({ navigationUI: 'hide' }).then(() => {
      const k = kb(); if (k) k.lock(['Escape']).catch(() => { });
      if (F.state === 'play' && F.relock && !F.uiOpen) F.relock();
    }).catch(() => { if (F.hud) F.hud.toast('The browser did not go full screen.', 3); });
  };
  const label = () => { const b = $('bfull'); if (b) b.textContent = document.fullscreenElement ? 'LEAVE FULL SCREEN' : 'GO FULL SCREEN'; };
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) { const k = kb(); if (k && k.unlock) k.unlock(); } label(); });
  addEventListener('DOMContentLoaded', label);
  label();
})(window.G);
