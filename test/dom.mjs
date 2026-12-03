// Un DOM de mentira, lo justo para probar `form/invalid.js` con node a secas.
// La librería no trae jsdom ni corredor de pruebas —sus arneses son node puro—
// y esta utilidad sólo toca una docena de métodos del DOM, así que se imitan.
//
//   const form = h('form', {}, h('div', { 'data-field': 'code' }, h('input')));
//
// Selectores: listas con coma de `tag`, `[attr]`, `[attr="v"]` y `*`.

const match = (el, sel) =>
  sel.split(',').some((raw) => {
    const s = raw.trim();
    if (s === '*') return true;
    const m = /^\[([\w-]+)(?:="([^"]*)")?\]$/.exec(s);
    if (m) return el.hasAttribute(m[1]) && (m[2] === undefined || el.getAttribute(m[1]) === m[2]);
    return el.tagName === s.toUpperCase();
  });

export class El {
  constructor(tag, attrs = {}, kids = []) {
    this.tagName = tag.toUpperCase();
    this.attrs = new Map();
    this.children = [];
    this.parentElement = null;
    this.listeners = {};
    this.shown = true; // false ⇒ `display: none` propio
    this.value = '';
    this.textContent = '';
    this.isConnected = true;
    for (const [k, v] of Object.entries(attrs)) this.setAttribute(k, v);
    for (const k of kids) this.appendChild(k);
  }
  get id() { return this.getAttribute('id') ?? ''; }
  set id(v) { this.setAttribute('id', v); }
  get disabled() { return this.hasAttribute('disabled'); }
  get type() { return this.getAttribute('type') ?? ''; }
  get open() { return this.hasAttribute('open'); }
  set open(v) { v ? this.setAttribute('open', '') : this.removeAttribute('open'); }
  get ownerDocument() { return doc; }
  getRootNode() { return doc; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
  hasAttribute(k) { return this.attrs.has(k); }
  removeAttribute(k) { this.attrs.delete(k); }
  appendChild(k) { k.parentElement = this; this.children.push(k); doc.mutated(); return k; }
  remove() {
    const p = this.parentElement;
    if (p) p.children.splice(p.children.indexOf(this), 1);
    this.parentElement = null;
    doc.mutated();
  }
  contains(o) { for (let n = o; n; n = n.parentElement) if (n === this) return true; return false; }
  matches(sel) { return match(this, sel); }
  closest(sel) { for (let n = this; n; n = n.parentElement) if (match(n, sel)) return n; return null; }
  querySelectorAll(sel) {
    const out = [];
    const walk = (n) => { for (const c of n.children) { if (match(c, sel)) out.push(c); walk(c); } };
    walk(this);
    // Como una NodeList: se itera y se indexa, pero no trae `filter` ni `find`.
    return { length: out.length, item: (i) => out[i] ?? null, [Symbol.iterator]: () => out[Symbol.iterator]() };
  }
  querySelector(sel) { return this.querySelectorAll(sel).item(0); }
  // Visible si ni él ni un ancestro están ocultos, y ningún <details> cerrado lo tapa.
  getClientRects() {
    for (let n = this; n; n = n.parentElement) {
      if (!n.shown) return [];
      const p = n.parentElement;
      if (p && p.tagName === 'DETAILS' && !p.open && n.tagName !== 'SUMMARY') return [];
    }
    return [{}];
  }
  // `at(top, alto)` la ubica en la pantalla; sin eso mide cero en el origen.
  at(top, height = 40, left = 0, width = 300) { this.rect = { top, bottom: top + height, left, right: left + width, height, width }; return this; }
  getBoundingClientRect() { return this.rect ?? { top: 0, bottom: 0, left: 0, right: 0, height: 0, width: 0 }; }
  focus(opts) { doc.activeElement = this; doc.log.push(['focus', this, opts]); }
  scrollIntoView(opts) { doc.log.push(['scroll', this, opts]); }
  addEventListener(t, fn) { (this.listeners[t] ??= []).push(fn); }
  removeEventListener(t, fn) { this.listeners[t] = (this.listeners[t] ?? []).filter((f) => f !== fn); }
  dispatchEvent(ev) {
    const bubbles = ev.bubbles;
    Object.defineProperty(ev, 'target', { value: this, configurable: true });
    for (let n = this; n; n = bubbles ? n.parentElement : null) {
      for (const fn of [...(n.listeners[ev.type] ?? [])]) fn(ev);
    }
    return true;
  }
}

export const doc = {
  activeElement: null,
  log: [],
  observers: new Set(),
  mutated() { for (const o of this.observers) o.cb([]); },
  createElement: (tag) => new El(tag),
  reset() { this.activeElement = null; this.log = []; this.observers.clear(); }
};

export const h = (tag, attrs = {}, ...kids) => new El(tag, attrs, kids);

/** Un evento que burbujea, como `input` o `change`. */
export const fire = (el, type) => el.dispatchEvent(new Event(type, { bubbles: true }));

/** Lo que el módulo espera encontrar en `globalThis` dentro de un navegador. */
export function install({ reducedMotion = false } = {}) {
  doc.reset();
  globalThis.document = doc;
  globalThis.innerHeight = 768;
  globalThis.innerWidth = 1024;
  globalThis.getComputedStyle = (el) => ({ overflowY: el.overflowY ?? 'visible' });
  globalThis.matchMedia = (q) => ({ matches: reducedMotion && /reduce/.test(q) });
  globalThis.MutationObserver = class {
    constructor(cb) { this.cb = cb; }
    observe() { doc.observers.add(this); }
    disconnect() { doc.observers.delete(this); }
  };
}

/** Deja correr microtareas y el `setTimeout(0)` con que el módulo espera al DOM. */
export const settle = () => new Promise((r) => setTimeout(r, 5));
