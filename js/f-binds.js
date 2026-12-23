'use strict';
// Greyline, Forgotten - the controls: which key or mouse button does what. Every action has one key or button, kept
// in the settings (F.opts.binds holds only the ones changed). Mouse buttons are 'Mouse0' (left) to 'Mouse4'.
// The CONTROLS page (in f-hud.js) changes them: click an action, then press a key or button; Esc cancels.
(function (G) {
  const F = G.F;
  // [action, what it says on the CONTROLS page, the key it starts on, the heading it comes under]
  const ACTS = F.ACTS = [
    ['fwd', 'Move forward', 'KeyW', 'MOVING'], ['back', 'Move back', 'KeyS'], ['left', 'Move left', 'KeyA'], ['right', 'Move right', 'KeyD'],
    ['sprint', 'Sprint', 'ShiftLeft'], ['jump', 'Jump (handbrake in a car)', 'Space'], ['crouch', 'Crouch', 'KeyC'], ['prone', 'Prone (from a sprint, a dive)', 'KeyZ'],
    ['fire', 'Fire', 'Mouse0', 'FIGHTING'], ['aim', 'Aim', 'Mouse2'], ['reload', 'Reload', 'KeyR'], ['mode', 'Fire mode', 'KeyB'],
    ['w1', 'Weapon 1', 'Digit1'], ['w2', 'Weapon 2', 'Digit2'], ['w3', 'Weapon 3', 'Digit3'], ['w4', 'Weapon 4', 'Digit4'],
    ['pistol', 'Silenced pistol', 'KeyY'], ['bandage', 'Bandage', 'KeyH'], ['throw', 'Throw a grenade', 'KeyQ'], ['bino', 'Binoculars', 'KeyV'],
    ['use', 'Use, search, get in or out (hold to search or revive)', 'KeyF', 'DOING'], ['light', 'Flashlight or headlights', 'KeyL'],
    ['rest', 'Rest (in a safehouse) or thermal scope', 'KeyT'], ['ping', 'Ping a spot for the squad', 'KeyG'],
    ['grapple', 'Grappling line', 'KeyE'], ['flare', 'Fire a flare', 'KeyJ'],
    ['pack', 'Pack', 'Tab', 'SCREENS'], ['map', 'Map', 'KeyM'], ['calls', 'Radio calls', 'KeyX'], ['chat', 'Chat', 'Enter'], ['pause', 'Squad menu (Esc always opens it too)', 'KeyP'],
    ['photo', 'Hide the gun and screen text, for pictures (press again to bring them back)', 'F8'],      // (0.19.1)
  ];
  const DEF = {}; for (const a of ACTS) DEF[a[0]] = a[2];
  // When nothing else uses them, the old second keys still work: middle click pings, left Ctrl crouches.
  const SPARE = { Mouse1: 'ping', ControlLeft: 'crouch' };
  const B = F.binds = {}; let rev = {};
  function build() { rev = {}; for (const a in B) rev[B[a]] = a; }
  F.loadBinds = function () {
    const mine = (F.opts && F.opts.binds) || {};
    for (const a in DEF) B[a] = typeof mine[a] === 'string' && /^[A-Za-z0-9]{1,24}$/.test(mine[a]) ? mine[a] : DEF[a];
    build();
  };
  function keep() {
    const mine = {}; for (const a in DEF) if (B[a] !== DEF[a]) mine[a] = B[a];
    F.opts.binds = mine; if (F.hud && F.hud.save) F.hud.save();
  }
  // The action a key or button does, or '' if none.
  F.actOf = code => rev[code] || (SPARE[code] && !rev[code] ? SPARE[code] : '');
  // Is the key or button for this action held down?
  F.held = function (a) {
    const k = F.keys; if (!k) return false;
    if (k[B[a]]) return true;
    for (const c in SPARE) if (SPARE[c] === a && !rev[c] && k[c]) return true;
    return false;
  };
  // Give an action a key. If another action had that key, the two swap; returns that action (or '').
  F.setBind = function (a, code) {
    if (!(a in DEF) || !code) return '';
    const old = B[a], other = rev[code] && rev[code] !== a ? rev[code] : '';
    B[a] = code; if (other) B[other] = old;
    build(); keep(); return other;
  };
  F.resetBinds = function () { for (const a in DEF) B[a] = DEF[a]; build(); keep(); };

  const NAMES = { Mouse0: 'Left click', Mouse1: 'Middle click', Mouse2: 'Right click', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', MetaLeft: 'Windows', MetaRight: 'Windows', Space: 'Space', Enter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', CapsLock: 'Caps Lock', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', NumpadEnter: 'Num Enter', Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'Page Up', PageDown: 'Page Down' };
  F.keyName = function (code) {
    if (!code) return '-';
    if (NAMES[code]) return NAMES[code];
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit\d$/.test(code)) return code.slice(5);
    if (/^Numpad\d$/.test(code)) return 'Num ' + code.slice(6);
    if (/^Mouse\d+$/.test(code)) return 'Mouse ' + (+code.slice(5) + 1);
    return code.replace(/([a-z])([A-Z])/g, '$1 $2');
  };
  F.keyOf = a => F.keyName(B[a]);
  // Game text names keys as they start (F, T, Tab): put in the player's own keys if they changed them.
  F.kt = function (s) {
    if (!s || typeof s !== 'string' || (B.use === 'KeyF' && B.rest === 'KeyT' && B.pack === 'Tab')) return s;
    const u = F.keyOf('use'), t = F.keyOf('rest'), p = F.keyOf('pack');
    return s.replace(/<b>F<\/b>/g, '<b>' + u + '</b>').replace(/<b>T<\/b>/g, '<b>' + t + '</b>').replace(/\b(hold|Hold|press|Press) F\b/g, '$1 ' + u).replace(/\bTab\b/g, p);
  };

  // ---- catching the next key or button for the CONTROLS page. These listeners come first of all (this file loads
  // before f-cursor.js and f-main.js), so the press goes to nothing else.
  let wait = '', done = null, eat = 0;
  F.bindWait = function (a, cb) { wait = a; done = cb; };
  F.bindWaiting = () => !!wait;
  function finish(code) { const a = wait, cb = done; wait = ''; done = null; let other = ''; if (code) other = F.setBind(a, code); if (cb) cb(a, code, other); }
  addEventListener('keydown', e => {
    if (!wait) return; e.preventDefault(); e.stopImmediatePropagation();
    finish(e.code === 'Escape' ? '' : e.code);
  }, true);
  addEventListener('keyup', e => { if (wait) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  addEventListener('mousedown', e => {
    if (!wait || !e.isTrusted) return; e.preventDefault(); e.stopImmediatePropagation();
    eat = performance.now() + 1500; finish('Mouse' + e.button);
  }, true);
  // the rest of that click must not press the button under the mouse again
  for (const t of ['mouseup', 'click', 'auxclick', 'contextmenu']) addEventListener(t, e => { if (e.isTrusted && performance.now() < eat) { e.preventDefault(); e.stopImmediatePropagation(); if (t === 'click' || t === 'auxclick') eat = 0; } }, true);
})(window.G);
