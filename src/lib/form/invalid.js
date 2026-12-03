// CASILLAS INVÁLIDAS — señalar la que falló y llevar a la persona hasta ella.
//
// POR QUÉ EXISTE: cada formulario del sistema resolvía esto a mano o no lo
// resolvía. El error del servidor terminaba en un aviso arriba, lejos de la
// casilla, y encontrar cuál era quedaba a cargo de quien llenaba el formulario.
// Esto lo hace una vez, para todos: recibe `{ campo: mensaje }` —de la
// validación local o del rechazo del servidor—, marca cada casilla con su
// mensaje al lado y enfoca la primera en el orden de la pantalla (o, con
// `prefer: 'nearest'`, la más próxima a donde está la persona).
//
//   <form use:invalidFields={{ errors, onReveal: (campo) => (tab = tabDe(campo)) }}>
//     <Input name="code" label="Código" bind:value={form.code} />
//     <NumberInput name="lines[0].quantity" label="Cantidad" bind:value={q} />
//   </form>
//
//   catch (e) { errors = fromViolations(e.body); }
//
// UNA CASILLA ES CUALQUIER ELEMENTO CON `data-field="nombre"`. Los controles de
// esta familia lo ponen solos a partir de `name`, y su Field pinta el mensaje
// en el lugar de siempre. Una casilla hecha a mano (`<div data-field="x">` con
// su control adentro) recibe `data-invalid`, `aria-invalid` en el control y el
// mensaje: en su `[data-field-error]` si lo tiene, o en uno que se crea. Si
// envuelve un solo control de la librería sin `name`, el mensaje lo pinta ése.
//
// LOS NOMBRES SE COMPARAN SIN FORMA: `category_id` del servidor encuentra a
// `categoryId` de la pantalla, y `item.name` encuentra a `name` (el prefijo de
// la entidad se descarta si no hay casilla con el nombre entero). Los índices
// sí cuentan: `lines[2].quantity` es la tercera fila DEL PAYLOAD, así que el
// formulario nombra sus filas con ese índice o las traduce con `map`.
//
// LO QUE NO SABE, Y PIDE: qué pestaña o sección contiene una casilla. Si la
// primera está oculta o sin montar, llama a `onReveal(campo, elemento|null)`,
// espera a que el DOM se asiente y recién ahí enfoca. Un `<details>` cerrado
// lo abre solo.
//
// Sin dependencias y sin Svelte: se prueba con node (test/invalid.test.mjs).

const FALLBACK = 'Revisá este dato.';
const CONTROLS = 'input,select,textarea,button,[tabindex],[contenteditable],[data-field-focus]';
const STATEFUL = 'input,select,textarea,[aria-checked],[aria-pressed],[aria-selected]';
const SELF = 'input,select,textarea,button';
const MSG_STYLE =
  'margin:var(--sx-s-2,4px) 0 0;flex-basis:100%;font-size:var(--sx-t-xs,12px);line-height:1.5;' +
  'font-weight:var(--sx-w-semi,600);color:var(--sx-critical,#b3261e)';

let seq = 0;

// ── Nombres ────────────────────────────────────────────────────────────────

/** `lines[2].unit_cost` → `lines[2].unitCost`. La forma en que se nombra una casilla. */
export function fieldKey(path) {
  return String(path ?? '')
    .trim()
    .split('.')
    .map((seg) => {
      const at = seg.indexOf('[');
      const name = (at < 0 ? seg : seg.slice(0, at)).replace(/[_-]+([a-zA-Z0-9])/g, (_m, c) => c.toUpperCase());
      return name + (at < 0 ? '' : seg.slice(at).replace(/\s+/g, ''));
    })
    .join('.');
}

const matchKey = (path) => fieldKey(path).toLowerCase();
const pattern = (path) => matchKey(path).replace(/\[[^\]]*\]/g, '[]');

// `item.name` también es `name`: se prueba sin los prefijos que no llevan índice.
function candidates(path) {
  const segs = matchKey(path).split('.');
  const out = [segs.join('.')];
  while (segs.length > 1 && !segs[0].includes('[')) {
    segs.shift();
    out.push(segs.join('.'));
  }
  return out;
}

function violations(source) {
  if (!source) return [];
  if (Array.isArray(source)) return source.map((v) => [v?.field, v?.description]);
  if (typeof source !== 'object') return [];
  if (source.fieldErrors && typeof source.fieldErrors === 'object') return Object.entries(source.fieldErrors);
  const gateway = Array.isArray(source.details) || (typeof source.code === 'number' && typeof source.message === 'string');
  if (gateway) {
    return (source.details ?? []).flatMap((d) =>
      (d?.fieldViolations ?? d?.field_violations ?? []).map((v) => [v?.field, v?.description])
    );
  }
  if (source instanceof Error) return [];
  return Object.entries(source);
}

/**
 * Lo que dijo el servidor, como `{ campo: mensaje }`.
 *
 * `source` es el cuerpo del gateway (`{ details: [{ fieldViolations }] }`), la
 * lista de violaciones, un error con `fieldErrors`, o un mapa ya armado.
 * `map` renombra: un objeto `{ 'items[].unit_cost': 'lines[].price' }` —los
 * índices viajan en orden— o una función `(campo, crudo) => nombre`. `message`
 * traduce la descripción: `(descripción, campo) => texto`.
 */
export function fromViolations(source, { map, message } = {}) {
  const table =
    map && typeof map === 'object' ? new Map(Object.entries(map).map(([k, v]) => [pattern(k), v])) : null;
  const out = {};
  for (const [raw, description] of violations(source)) {
    if (!raw || typeof raw !== 'string') continue;
    if (description != null && typeof description !== 'string') continue;
    let key = fieldKey(raw);
    if (typeof map === 'function') key = map(key, raw) || key;
    else if (table?.get(pattern(key))) {
      const indices = key.match(/\[[^\]]*\]/g) ?? [];
      let i = 0;
      key = table.get(pattern(key)).replace(/\[\]/g, () => indices[i++] ?? '[]');
    }
    if (key in out) continue;
    const text = String((message ? message(description ?? '', key) : description) ?? '').trim();
    out[key] = text || FALLBACK;
  }
  return out;
}

// ── El DOM ─────────────────────────────────────────────────────────────────

const STATE = new WeakMap(); // raíz → { marks: Map<casilla, registro>, run }
const all = (el, sel) => [...el.querySelectorAll(sel)];
const stateOf = (root) => STATE.get(root) ?? (STATE.set(root, { marks: new Map(), run: 0 }), STATE.get(root));

const visible = (el) => el.getClientRects().length > 0;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
// Svelte vuelca sus cambios en una microtarea; un macrotask después el DOM ya es el nuevo.
const settle = () => new Promise((r) => setTimeout(r, 0));

const usable = (el) =>
  !el.disabled && el.type !== 'hidden' && el.getAttribute('tabindex') !== '-1' && !el.closest('[data-field-skip]');

/** El control que recibe el foco dentro de una casilla. */
function controlOf(host) {
  if (host.matches(SELF)) return host;
  const found = all(host, CONTROLS);
  const marked = found.find((el) => el.hasAttribute('data-field-focus'));
  if (marked) return marked;
  const id = host.getAttribute('data-field-control');
  const byId = id ? found.find((el) => el.id === id) : null;
  if (byId && usable(byId)) return byId;
  return found.find(usable) ?? null;
}

// Lo que un control «vale» a la vista del DOM: sirve para notar que cambió
// aunque no haya emitido `input` ni `change` (tarjetas, un switch).
function signature(host) {
  const els = host.matches(SELF) ? [host] : all(host, STATEFUL);
  return els
    .map((el) =>
      [el.value, el.checked, el.getAttribute('aria-checked'), el.getAttribute('aria-pressed'), el.getAttribute('aria-selected')].join('|')
    )
    .join('¦');
}

function mark(marks, host, path, message) {
  const prev = marks.get(host);
  if (prev && prev.message === message && prev.path === path) return;
  if (prev) unmark(marks, host);

  host.setAttribute('data-invalid', '');
  const detail = { message, handled: false };
  host.dispatchEvent(new CustomEvent('sxinvalid', { detail }));
  let box = detail.handled ? host : null;
  if (!box) {
    // Un contenedor con nombre que envuelve UN control de la librería: pinta ese Field.
    const inner = all(host, '[data-field-box]');
    if (inner.length === 1) {
      inner[0].dispatchEvent(new CustomEvent('sxinvalid', { detail }));
      if (detail.handled) box = inner[0];
    }
  }
  const rec = { path, message, lib: !!box, box, sig: signature(host) };
  marks.set(host, rec);
  if (rec.lib) return;

  // Casilla hecha a mano: el Field no está para pintar, así que se pinta acá.
  const control = controlOf(host);
  if (control) {
    rec.control = control;
    rec.hadInvalid = control.getAttribute('aria-invalid');
    control.setAttribute('aria-invalid', 'true');
  }
  if (host.matches(SELF)) return;
  let slot = host.querySelector('[data-field-error]');
  if (!slot) {
    slot = host.ownerDocument.createElement('p');
    slot.setAttribute('data-field-error', '');
    slot.setAttribute('role', 'alert');
    slot.setAttribute('style', MSG_STYLE);
    host.appendChild(slot);
    rec.made = true;
  }
  if (!slot.id) slot.id = `sxe${++seq}`;
  slot.textContent = message;
  rec.slot = slot;
  if (control) {
    rec.hadDescribed = control.getAttribute('aria-describedby');
    const ids = (rec.hadDescribed ?? '').split(/\s+/).filter(Boolean);
    if (!ids.includes(slot.id)) ids.push(slot.id);
    control.setAttribute('aria-describedby', ids.join(' '));
  }
}

const restore = (el, attr, value) => (value == null ? el.removeAttribute(attr) : el.setAttribute(attr, value));

function unmark(marks, host) {
  const rec = marks.get(host);
  if (!rec) return;
  marks.delete(host);
  host.removeAttribute('data-invalid');
  if (rec.lib) {
    rec.box.dispatchEvent(new CustomEvent('sxinvalid', { detail: { message: '', handled: false } }));
    return;
  }
  if (rec.control) {
    restore(rec.control, 'aria-invalid', rec.hadInvalid);
    if (rec.slot) restore(rec.control, 'aria-describedby', rec.hadDescribed);
  }
  if (rec.made) rec.slot.remove();
  else if (rec.slot) rec.slot.textContent = '';
}

const entriesOf = (errors) =>
  Object.entries(errors ?? {})
    .filter(([, m]) => m && typeof m === 'string')
    .map(([path, message]) => ({ path, message, keys: candidates(path) }));

/** Marca lo que tiene casilla y desmarca lo que ya no. Idempotente. */
function place(root, entries, dismissed) {
  const { marks } = stateOf(root);
  const hosts = all(root, '[data-field]');
  const byKey = new Map();
  for (const host of hosts) {
    const k = matchKey(host.getAttribute('data-field'));
    if (k) (byKey.get(k) ?? byKey.set(k, []).get(k)).push(host);
  }
  const want = new Map();
  const placed = [];
  const unplaced = {};
  for (const e of entries) {
    if (dismissed?.has(e.path)) continue;
    const found = e.keys.map((k) => byKey.get(k)).find(Boolean);
    if (!found) {
      unplaced[e.path] = e.message;
      continue;
    }
    placed.push(e.path);
    for (const host of found) if (!want.has(host)) want.set(host, e);
  }
  for (const host of [...marks.keys()]) if (!want.has(host)) unmark(marks, host);
  const ordered = hosts.filter((host) => want.has(host));
  for (const host of ordered) mark(marks, host, want.get(host).path, want.get(host).message);
  return { ordered: ordered.map((host) => ({ host, path: want.get(host).path })), placed, unplaced };
}

function openDetails(host) {
  for (let n = host.parentElement; n; n = n.parentElement) {
    if (n.tagName === 'DETAILS' && !n.open) n.open = true;
  }
}

function focusHost(host) {
  let control = controlOf(host);
  if (!control) {
    if (!host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');
    control = host;
  }
  // El foco no desplaza: lo hace la línea de abajo, sobre la casilla entera
  // —etiqueta y mensaje incluidos— y respetando a quien pidió menos movimiento.
  control.focus({ preventScroll: true });
  host.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: reduced() ? 'auto' : 'smooth' });
}

// La zona que la persona tiene a la vista para una casilla: la ventana,
// recortada por cada ancestro que hace scroll o recorta (el cuerpo de un
// Dialog). Sube también por el anfitrión de un shadow root.
function clipOf(host) {
  const clip = { top: 0, bottom: globalThis.innerHeight ?? 0, left: 0, right: globalThis.innerWidth ?? 0 };
  if (typeof getComputedStyle !== 'function') return clip;
  for (let n = host.parentElement ?? host.getRootNode?.().host; n; n = n.parentElement ?? n.getRootNode?.().host) {
    if (!/auto|scroll|hidden|clip/.test(getComputedStyle(n).overflowY)) continue;
    const r = n.getBoundingClientRect();
    clip.top = Math.max(clip.top, r.top);
    clip.bottom = Math.min(clip.bottom, r.bottom);
    clip.left = Math.max(clip.left, r.left);
    clip.right = Math.min(clip.right, r.right);
  }
  return clip;
}

/**
 * La más próxima a donde está la persona, entre las visibles: la que ya tiene
 * el foco; si no, la que está a la vista más cerca del centro de su zona; si
 * ninguna está a la vista, la que menos hay que desplazar. Empate: la primera.
 */
function nearest(root, list) {
  const active = root.getRootNode?.().activeElement ?? globalThis.document?.activeElement;
  let best = null;
  let bestScore = null;
  for (const o of list) {
    if (active && o.host.contains(active)) return o;
    const r = o.host.getBoundingClientRect();
    const c = clipOf(o.host);
    const seen = r.bottom > c.top && r.top < c.bottom && r.right > c.left && r.left < c.right;
    const far =
      Math.abs((r.top + r.bottom) / 2 - (c.top + c.bottom) / 2) + Math.abs((r.left + r.right) / 2 - (c.left + c.right) / 2);
    const score = [seen ? 0 : 1, far];
    if (!bestScore || score[0] < bestScore[0] || (score[0] === bestScore[0] && score[1] < bestScore[1])) {
      best = o;
      bestScore = score;
    }
  }
  return best;
}

async function run(root, errors, { onReveal, focus = true, prefer = 'first', dismissed } = {}) {
  const state = stateOf(root);
  const turn = ++state.run;
  const entries = entriesOf(errors);
  let res = place(root, entries, dismissed);

  if (focus && entries.length) {
    const head = res.ordered[0];
    // 'first' va a la primera aunque haya que abrirla; 'nearest' sólo abre o
    // pide revelar cuando no hay ninguna montada a la vista.
    const some = prefer === 'nearest' && res.ordered.some((o) => visible(o.host));
    if (head && !some) openDetails(head.host);
    const lost = some ? false : head ? !visible(head.host) : Object.keys(res.unplaced).length > 0;
    if (lost && onReveal) {
      await onReveal(head ? head.path : Object.keys(res.unplaced)[0], head?.host ?? null);
      await settle();
      if (turn !== state.run) return null;
      res = place(root, entries, dismissed);
    }
  }

  const shown = res.ordered.filter((o) => visible(o.host));
  const first = (prefer === 'nearest' ? nearest(root, shown) : shown[0]) ?? (focus ? null : res.ordered[0]) ?? null;
  if (focus && first) focusHost(first.host);
  return { first: first?.path ?? null, placed: res.placed, unplaced: res.unplaced };
}

/**
 * Marca las casillas de `errors` dentro de `root` y enfoca la primera.
 * Resuelve a `{ first, placed, unplaced }`: `unplaced` es lo que no tiene
 * casilla, para que el formulario lo diga en su aviso general.
 * Opciones: `onReveal(campo, elemento|null)`, `focus` (true) y `prefer`:
 * 'first' (la primera en el orden de la pantalla) o 'nearest' (la más próxima
 * a donde está la persona; ver `nearest`).
 */
export async function focusInvalid(root, errors, { onReveal, focus = true, prefer = 'first' } = {}) {
  return (await run(root, errors, { onReveal, focus, prefer })) ?? { first: null, placed: [], unplaced: {} };
}

/** Quita todas las marcas que esta utilidad puso dentro de `root`. */
export function clearInvalid(root) {
  const state = stateOf(root);
  state.run++;
  for (const host of [...state.marks.keys()]) unmark(state.marks, host);
}

const digest = (errors) => entriesOf(errors).map((e) => `${e.path}\u0000${e.message}`).join('\u0001');

/**
 * La acción: `use:invalidFields={{ errors, onReveal, onUnplaced, onClear, focus, prefer }}`.
 *
 * Enfoca cada vez que `errors` es OTRO mapa (o el mismo con otro contenido):
 * dale el resultado de un intento de guardar, no un derivado que se recalcula
 * con cada tecla. Si tu mapa está vivo, pasá `focus: false` y llamá a
 * `focusInvalid` al guardar.
 *
 * Al corregir una casilla su marca se va sola y se avisa con `onClear(campo)`.
 * Las casillas que se montan después (otra fila, otra pestaña) quedan marcadas
 * sin mover el foco. `onUnplaced({ campo: mensaje })` recibe lo que no tiene
 * casilla cada vez que ese conjunto cambia.
 */
export function invalidFields(node, params) {
  let p = {};
  let lastRef;
  let lastDigest = '';
  let lastUnplaced = '{}';
  let dismissed = new Set();
  let entries = [];
  let observer = null;
  let queued = false;
  const marks = stateOf(node).marks;

  function report(res) {
    if (!res) return;
    const u = JSON.stringify(res.unplaced);
    if (u === lastUnplaced) return;
    lastUnplaced = u;
    p.onUnplaced?.(res.unplaced);
  }

  function resync() {
    if (queued) return;
    queued = true;
    queueMicrotask(() => {
      queued = false;
      if (entries.length) report(place(node, entries, dismissed));
    });
  }

  function watch(on) {
    if (on && !observer && typeof MutationObserver === 'function') {
      observer = new MutationObserver(resync);
      observer.observe(node, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-field'] });
    } else if (!on && observer) {
      observer.disconnect();
      observer = null;
    }
  }

  function dismiss(host) {
    const rec = marks.get(host);
    if (!rec) return;
    dismissed.add(rec.path);
    unmark(marks, host);
    // La misma casilla puede estar dos veces (dos secciones): se van juntas.
    for (const [other, r] of [...marks]) if (r.path === rec.path) unmark(marks, other);
    p.onClear?.(rec.path);
  }

  const hostOf = (e) => e.target?.closest?.('[data-field]');
  const edited = (e) => {
    const host = hostOf(e);
    if (host && marks.has(host)) dismiss(host);
  };
  // Un control sin `input` ni `change` propios: se mira si cambió lo que vale.
  const maybeEdited = (e) => {
    const host = hostOf(e);
    if (!host || !marks.has(host)) return;
    setTimeout(() => {
      const rec = marks.get(host);
      if (rec && signature(host) !== rec.sig) dismiss(host);
    }, 0);
  };
  const LISTEN = [['input', edited], ['change', edited], ['click', maybeEdited], ['keyup', maybeEdited], ['focusout', maybeEdited]];
  for (const [type, fn] of LISTEN) node.addEventListener(type, fn);

  function apply(next) {
    p = next ?? {};
    const errors = p.errors ?? null;
    const d = digest(errors);
    if (errors === lastRef && d === lastDigest) return;
    lastRef = errors;
    lastDigest = d;
    dismissed = new Set();
    entries = entriesOf(errors);
    if (!entries.length) {
      watch(false);
      clearInvalid(node);
      lastUnplaced = '{}';
      return;
    }
    watch(true);
    run(node, errors, { focus: p.focus !== false, prefer: p.prefer, onReveal: (...a) => p.onReveal?.(...a), dismissed }).then(report);
  }

  apply(params);

  return {
    update: apply,
    destroy() {
      watch(false);
      for (const [type, fn] of LISTEN) node.removeEventListener(type, fn);
      entries = [];
      clearInvalid(node);
    }
  };
}
