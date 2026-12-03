import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { h, doc, fire, install, settle } from './dom.mjs';
import { fieldKey, fromViolations, focusInvalid, clearInvalid, invalidFields } from '../src/lib/form/invalid.js';

beforeEach(() => install());

// Una casilla cruda: contenedor con nombre y su control adentro.
const box = (name, ...extra) => h('div', { 'data-field': name }, h('input'), ...extra);
// Una casilla de la librería: el Field atiende `sxinvalid` y pinta él el mensaje.
function libField(name) {
  const input = h('input', { id: `f-${name}` });
  const el = h('div', { 'data-field': name, 'data-field-control': `f-${name}` },
    h('div', { 'data-field-skip': '' }, h('button')), input);
  el.shownMessage = '';
  el.addEventListener('sxinvalid', (e) => { el.shownMessage = e.detail.message; e.detail.handled = true; });
  return el;
}
const focused = () => doc.log.filter(([k]) => k === 'focus').map(([, el]) => el);
const scrolled = () => doc.log.filter(([k]) => k === 'scroll');

// ── El nombre de un campo ──────────────────────────────────────────────────

test('fieldKey: snake a camel, conserva índices', () => {
  assert.equal(fieldKey('location_from_id'), 'locationFromId');
  assert.equal(fieldKey('lines[2].unit_cost'), 'lines[2].unitCost');
  assert.equal(fieldKey('categoryId'), 'categoryId');
  assert.equal(fieldKey(' items[0].quantity '), 'items[0].quantity');
});

// ── fromViolations ─────────────────────────────────────────────────────────

test('fromViolations: lee el cuerpo del gateway', () => {
  const body = { code: 3, message: 'x', details: [{ fieldViolations: [
    { field: 'location_from_id', description: 'Falta la bodega.' },
    { field: 'lines[2].quantity', description: 'Tiene que ser mayor a cero.' }
  ] }] };
  assert.deepEqual(fromViolations(body), {
    locationFromId: 'Falta la bodega.',
    'lines[2].quantity': 'Tiene que ser mayor a cero.'
  });
});

test('fromViolations: acepta la lista, un mapa, un error con fieldErrors, y nada', () => {
  assert.deepEqual(fromViolations([{ field: 'code', description: 'En uso.' }]), { code: 'En uso.' });
  assert.deepEqual(fromViolations({ unit_cost: 'Falta.' }), { unitCost: 'Falta.' });
  assert.deepEqual(fromViolations({ fieldErrors: { 'item.name': 'Falta.' } }), { 'item.name': 'Falta.' });
  assert.deepEqual(fromViolations({ details: [{ field_violations: [{ field: 'a', description: 'b' }] }] }), { a: 'b' });
  assert.deepEqual(fromViolations(null), {});
  assert.deepEqual(fromViolations({ code: 5, message: 'no existe', details: [] }), {});
});

test('fromViolations: map por patrón lleva los índices; map función; message traduce', () => {
  const v = [
    { field: 'items[3].unit_cost', description: 'COSTO_INVALIDO: muy alto' },
    { field: 'supplier_id', description: '' }
  ];
  assert.deepEqual(
    fromViolations(v, { map: { 'items[].unit_cost': 'lines[].price', supplierId: 'supplier' }, message: (d) => d.replace(/^[A-Z_]+: /, '') }),
    { 'lines[3].price': 'muy alto', supplier: 'Revisá este dato.' }
  );
  assert.deepEqual(fromViolations(v, { map: (p) => (p === 'supplierId' ? 'prov' : undefined) }), {
    'items[3].unitCost': 'COSTO_INVALIDO: muy alto', prov: 'Revisá este dato.'
  });
});

test('fromViolations: la primera violación de un campo gana', () => {
  assert.deepEqual(fromViolations([{ field: 'a', description: 'uno' }, { field: 'a', description: 'dos' }]), { a: 'uno' });
});

// ── Marcar ─────────────────────────────────────────────────────────────────

test('marca la casilla cruda: data-invalid, aria-invalid, mensaje enlazado', async () => {
  const a = box('code');
  const b = box('name');
  const form = h('form', {}, a, b);
  await focusInvalid(form, { code: 'Ya está en uso.' });
  assert.ok(a.hasAttribute('data-invalid'));
  const input = a.querySelector('input');
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  const msg = a.querySelector('[data-field-error]');
  assert.equal(msg.textContent, 'Ya está en uso.');
  assert.equal(msg.getAttribute('role'), 'alert');
  assert.ok(input.getAttribute('aria-describedby').split(' ').includes(msg.id));
  assert.ok(!b.hasAttribute('data-invalid'));
  assert.equal(b.querySelector('[data-field-error]'), null);
});

test('usa el lugar del mensaje que el formulario ya tiene y conserva aria-describedby', async () => {
  const slot = h('p', { 'data-field-error': '', id: 'mio' });
  const a = box('code', slot);
  a.querySelector('input').setAttribute('aria-describedby', 'ayuda');
  const form = h('form', {}, a);
  await focusInvalid(form, { code: 'Falta.' });
  assert.equal(slot.textContent, 'Falta.');
  assert.equal(a.querySelector('input').getAttribute('aria-describedby'), 'ayuda mio');
  clearInvalid(form);
  assert.equal(slot.textContent, '');
  assert.ok(slot.parentElement, 'el lugar propio no se quita');
  assert.equal(a.querySelector('input').getAttribute('aria-describedby'), 'ayuda');
  assert.equal(a.querySelector('input').getAttribute('aria-invalid'), null);
});

test('la casilla de la librería pinta ella: no se crea un segundo mensaje', async () => {
  const f = libField('code');
  const form = h('form', {}, f);
  await focusInvalid(form, { code: 'Falta el código.' });
  assert.equal(f.shownMessage, 'Falta el código.');
  assert.equal(f.querySelector('[data-field-error]'), null);
  assert.equal(focused()[0], f.querySelector('input'), 'enfoca el control, no el botón de ayuda');
  clearInvalid(form);
  assert.equal(f.shownMessage, '');
  assert.ok(!f.hasAttribute('data-invalid'));
});

test('un contenedor con nombre que envuelve UN control de la librería le delega el mensaje', async () => {
  const input = h('input', { id: 'x' });
  const fieldBox = h('div', { 'data-field-box': '' }, h('div', { 'data-field-skip': '' }, h('button')), input);
  let shown = '';
  fieldBox.addEventListener('sxinvalid', (e) => { shown = e.detail.message; e.detail.handled = true; });
  const wrap = h('div', { 'data-field': 'supplierId' }, fieldBox);
  const form = h('form', {}, wrap);
  await focusInvalid(form, { supplier_id: 'Elegí el proveedor.' });
  assert.equal(shown, 'Elegí el proveedor.');
  assert.equal(wrap.querySelector('[data-field-error]'), null);
  assert.deepEqual(focused(), [input]);
  clearInvalid(form);
  assert.equal(shown, '');
});

test('snake del servidor contra camel de la pantalla, y el prefijo de la entidad', async () => {
  const a = box('categoryId');
  const b = box('name');
  const c = box('lines[1].unitCost');
  const form = h('form', {}, a, b, c);
  const r = await focusInvalid(form, { category_id: 'x', 'item.name': 'y', 'lines[1].unit_cost': 'z', 'lines[7].unit_cost': 'w' });
  for (const el of [a, b, c]) assert.ok(el.hasAttribute('data-invalid'));
  assert.deepEqual(r.placed, ['category_id', 'item.name', 'lines[1].unit_cost']);
  assert.deepEqual(r.unplaced, { 'lines[7].unit_cost': 'w' });
  assert.equal(r.first, 'category_id');
});

// ── Llevar a la persona ────────────────────────────────────────────────────

test('enfoca la primera en el orden de la pantalla, no en el del mapa', async () => {
  const a = box('a'), b = box('b'), c = box('c');
  const form = h('form', {}, a, b, c);
  const r = await focusInvalid(form, { c: '3', b: '2' });
  assert.equal(r.first, 'b');
  assert.deepEqual(focused(), [b.querySelector('input')]);
  assert.deepEqual(focused().length && doc.log.find(([k]) => k === 'focus')[2], { preventScroll: true });
  const [, target, opts] = scrolled()[0];
  assert.equal(target, b);
  assert.deepEqual(opts, { block: 'center', inline: 'nearest', behavior: 'smooth' });
});

test('con prefers-reduced-motion desplaza sin animar', async () => {
  install({ reducedMotion: true });
  const form = h('form', {}, box('a'));
  await focusInvalid(form, { a: '1' });
  assert.equal(scrolled()[0][2].behavior, 'auto');
});

test('saltea controles apagados, ocultos y fuera del orden de Tab', async () => {
  const real = h('input');
  const a = h('div', { 'data-field': 'a' }, h('input', { type: 'hidden' }), h('input', { disabled: '' }), h('select', { tabindex: '-1' }), real);
  const form = h('form', {}, a);
  await focusInvalid(form, { a: '1' });
  assert.deepEqual(focused(), [real]);
});

test('una casilla sin control enfocable recibe el foco ella misma', async () => {
  const a = h('div', { 'data-field': 'a' });
  const form = h('form', {}, a);
  await focusInvalid(form, { a: '1' });
  assert.deepEqual(focused(), [a]);
  assert.equal(a.getAttribute('tabindex'), '-1');
});

test('si el propio control lleva el nombre, es la casilla y el control', async () => {
  const input = h('input', { 'data-field': 'a' });
  const form = h('form', {}, h('div', {}, input));
  await focusInvalid(form, { a: '1' });
  assert.deepEqual(focused(), [input]);
  assert.equal(input.getAttribute('aria-invalid'), 'true');
  assert.equal(input.querySelector('[data-field-error]'), null, 'un input no puede alojar el mensaje');
});

test('focus: false marca y no mueve el foco', async () => {
  const form = h('form', {}, box('a'));
  const r = await focusInvalid(form, { a: '1' }, { focus: false });
  assert.equal(focused().length, 0);
  assert.equal(r.first, 'a');
});

// ── prefer: 'nearest' ──────────────────────────────────────────────────────

test('nearest: si el foco ya está en una casilla inválida, se queda ahí', async () => {
  const a = box('a').at(100), b = box('b').at(300), c = box('c').at(500);
  const form = h('form', {}, a, b, c);
  doc.activeElement = c.querySelector('input');
  const r = await focusInvalid(form, { a: '1', b: '2', c: '3' }, { prefer: 'nearest' });
  assert.equal(r.first, 'c');
  assert.deepEqual(focused(), [c.querySelector('input')]);
  for (const el of [a, b, c]) assert.ok(el.hasAttribute('data-invalid'), 'las demás quedan marcadas');
});

test('nearest: el foco en una casilla sana no cuenta; gana la visible más cerca del centro', async () => {
  const a = box('a').at(-500), b = box('b').at(300), c = box('c').at(700), sana = box('sana').at(720);
  const form = h('form', {}, a, b, c, sana);
  doc.activeElement = sana.querySelector('input');
  const r = await focusInvalid(form, { a: '1', b: '2', c: '3' }, { prefer: 'nearest' });
  assert.equal(r.first, 'b');
});

test('nearest: una visible le gana a una fuera de pantalla aunque esté más lejos del centro', async () => {
  const a = box('a').at(-60), b = box('b').at(720);
  const form = h('form', {}, a, b);
  const r = await focusInvalid(form, { a: '1', b: '2' }, { prefer: 'nearest' });
  assert.equal(r.first, 'b');
});

test('nearest: ninguna a la vista, la de menor desplazamiento', async () => {
  const a = box('a').at(-900), b = box('b').at(1000);
  const form = h('form', {}, a, b);
  const r = await focusInvalid(form, { a: '1', b: '2' }, { prefer: 'nearest' });
  assert.equal(r.first, 'b');
});

test('nearest: «a la vista» es dentro del contenedor con scroll propio', async () => {
  const a = box('a').at(100), b = box('b').at(520);
  const modal = h('div', {}, a, b).at(400, 200);
  modal.overflowY = 'auto';
  const form = h('form', {}, modal);
  const r = await focusInvalid(form, { a: '1', b: '2' }, { prefer: 'nearest' });
  assert.equal(r.first, 'b', 'a está en la ventana pero recortada por el modal');
});

test('nearest: empate, la primera en el orden de la pantalla; ocultas no compiten', async () => {
  const oculta = box('x').at(380);
  oculta.shown = false;
  const a = box('a').at(300), b = box('b').at(428);
  const form = h('form', {}, oculta, a, b);
  const r = await focusInvalid(form, { x: '0', a: '1', b: '2' }, { prefer: 'nearest' });
  assert.equal(r.first, 'a');
});

test('nearest: sólo pide onReveal si ninguna montada está a la vista', async () => {
  const oculta = box('x');
  oculta.shown = false;
  const a = box('a').at(300);
  const form = h('form', {}, oculta, a);
  let n = 0;
  const r = await focusInvalid(form, { x: '0', a: '1' }, { prefer: 'nearest', onReveal: () => n++ });
  assert.equal(n, 0);
  assert.equal(r.first, 'a');
  const solo = h('form', {}, box('x2'));
  solo.children[0].shown = false;
  await focusInvalid(solo, { x2: '0' }, { prefer: 'nearest', onReveal: () => { n++; solo.children[0].shown = true; } });
  assert.equal(n, 1);
});

test('acción: prefer llega desde los parámetros', async () => {
  const a = box('a').at(-500), b = box('b').at(300);
  const form = h('form', {}, a, b);
  const act = invalidFields(form, { errors: { a: '1', b: '2' }, prefer: 'nearest' });
  await settle();
  assert.deepEqual(focused(), [b.querySelector('input')]);
  act.destroy();
});

// ── Secciones y pestañas ───────────────────────────────────────────────────

test('abre el <details> que tapa a la primera', async () => {
  const a = box('a');
  const det = h('details', {}, h('summary'), a);
  const form = h('form', {}, det, box('b'));
  const r = await focusInvalid(form, { a: '1', b: '2' });
  assert.ok(det.open);
  assert.equal(r.first, 'a');
  assert.deepEqual(focused(), [a.querySelector('input')]);
});

test('onReveal: la primera está oculta, el formulario abre su sección', async () => {
  const a = box('a');
  const panel = h('div', {}, a);
  panel.shown = false;
  const form = h('form', {}, panel, box('b'));
  const calls = [];
  const r = await focusInvalid(form, { a: '1', b: '2' }, { onReveal: (name, el) => { calls.push([name, el]); panel.shown = true; } });
  assert.deepEqual(calls, [['a', a]]);
  assert.equal(r.first, 'a');
  assert.deepEqual(focused(), [a.querySelector('input')]);
});

test('onReveal: ninguna está montada; el formulario monta la pestaña (puede ser async)', async () => {
  const form = h('form', {});
  const calls = [];
  const r = await focusInvalid(form, { 'lines[0].qty': 'x' }, {
    onReveal: async (name, el) => { calls.push([name, el]); await settle(); form.appendChild(box('lines[0].qty')); }
  });
  assert.deepEqual(calls, [['lines[0].qty', null]]);
  assert.equal(r.first, 'lines[0].qty');
  assert.equal(focused().length, 1);
});

test('sin onReveal, una oculta cede ante la primera visible', async () => {
  const a = box('a');
  a.shown = false;
  const b = box('b');
  const form = h('form', {}, a, b);
  const r = await focusInvalid(form, { a: '1', b: '2' });
  assert.equal(r.first, 'b');
  assert.deepEqual(focused(), [b.querySelector('input')]);
});

test('no llama a onReveal si la primera ya está a la vista', async () => {
  const form = h('form', {}, box('a'));
  let n = 0;
  await focusInvalid(form, { a: '1', otra: '2' }, { onReveal: () => n++ });
  assert.equal(n, 0);
});

// ── La acción ──────────────────────────────────────────────────────────────

test('acción: marca, enfoca, avisa lo que no tiene casilla, y limpia al vaciar', async () => {
  const a = box('a');
  const form = h('form', {}, a);
  const unplaced = [];
  const act = invalidFields(form, { errors: null, onUnplaced: (u) => unplaced.push(u) });
  await settle();
  assert.equal(focused().length, 0);
  act.update({ errors: { a: '1', z: 'sin casilla' }, onUnplaced: (u) => unplaced.push(u) });
  await settle();
  assert.ok(a.hasAttribute('data-invalid'));
  assert.equal(focused().length, 1);
  assert.deepEqual(unplaced, [{ z: 'sin casilla' }]);
  act.update({ errors: {} });
  await settle();
  assert.ok(!a.hasAttribute('data-invalid'));
  assert.equal(a.querySelector('[data-field-error]'), null);
  act.destroy();
});

test('acción: el mismo mapa no vuelve a robar el foco; uno nuevo sí', async () => {
  const form = h('form', {}, box('a'));
  const errors = { a: '1' };
  const act = invalidFields(form, { errors });
  await settle();
  act.update({ errors, onReveal: () => {} });
  await settle();
  assert.equal(focused().length, 1);
  act.update({ errors: { a: '1' } });
  await settle();
  assert.equal(focused().length, 2, 'otro intento de guardar con el mismo fallo vuelve a llevar');
  act.destroy();
});

test('acción: el mismo objeto mutado (estado profundo) cuenta como cambio', async () => {
  const a = box('a'), b = box('b');
  const form = h('form', {}, a, b);
  const errors = { b: '2' };
  const act = invalidFields(form, { errors });
  await settle();
  errors.a = '1';
  delete errors.b;
  act.update({ errors });
  await settle();
  assert.ok(a.hasAttribute('data-invalid'));
  assert.ok(!b.hasAttribute('data-invalid'));
  assert.equal(focused().at(-1), a.querySelector('input'));
  act.destroy();
});

test('acción: al corregir, la marca de esa casilla se va y se avisa', async () => {
  const a = box('a'), b = box('b');
  const form = h('form', {}, a, b);
  const cleared = [];
  const act = invalidFields(form, { errors: { a: '1', b: '2' }, onClear: (n) => cleared.push(n) });
  await settle();
  a.querySelector('input').value = 'x';
  fire(a.querySelector('input'), 'input');
  assert.ok(!a.hasAttribute('data-invalid'));
  assert.ok(b.hasAttribute('data-invalid'));
  assert.deepEqual(cleared, ['a']);
  // Un cambio del DOM (una fila nueva) no la vuelve a marcar.
  form.appendChild(box('c'));
  await settle();
  assert.ok(!a.hasAttribute('data-invalid'));
  act.destroy();
});

test('acción: un control sin evento propio se da por corregido cuando cambia su estado', async () => {
  const card = h('button', { 'aria-checked': 'false' });
  const a = h('div', { 'data-field': 'a' }, card);
  const form = h('form', {}, a);
  const act = invalidFields(form, { errors: { a: 'Elegí una.' } });
  await settle();
  fire(card, 'click');
  await settle();
  assert.ok(a.hasAttribute('data-invalid'), 'un clic que no cambia nada no limpia');
  card.setAttribute('aria-checked', 'true');
  fire(card, 'click');
  await settle();
  assert.ok(!a.hasAttribute('data-invalid'));
  act.destroy();
});

test('acción: una casilla que se monta después (otra pestaña, otra fila) queda marcada sin mover el foco', async () => {
  const form = h('form', {}, box('a'));
  const unplaced = [];
  const act = invalidFields(form, { errors: { a: '1', b: '2' }, onUnplaced: (u) => unplaced.push(u) });
  await settle();
  const b = box('b');
  form.appendChild(b);
  await settle();
  assert.ok(b.hasAttribute('data-invalid'));
  assert.equal(focused().length, 1);
  assert.deepEqual(unplaced, [{ b: '2' }, {}]);
  act.destroy();
});

test('acción: focus: false sólo marca', async () => {
  const form = h('form', {}, box('a'));
  const act = invalidFields(form, { errors: { a: '1' }, focus: false });
  await settle();
  assert.ok(form.querySelector('[data-invalid]'));
  assert.equal(focused().length, 0);
  act.destroy();
});

test('acción: destroy quita marcas y deja de escuchar', async () => {
  const a = box('a');
  const form = h('form', {}, a);
  const act = invalidFields(form, { errors: { a: '1' } });
  await settle();
  act.destroy();
  assert.ok(!a.hasAttribute('data-invalid'));
  assert.equal(doc.observers.size, 0);
  assert.equal((form.listeners.input ?? []).length, 0);
});
