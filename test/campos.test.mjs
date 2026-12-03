// Que cada control de la familia `form` se anuncie como casilla: `name` sale
// como `data-field` en su raíz, que es de donde `invalidFields` lo encuentra.
// Se renderiza en el servidor con el Vite del propio repo: sin navegador.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let vite;
let form;
let render;
before(async () => {
  vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'silent' });
  // El `render` del mismo grafo de módulos que los componentes: otra copia de
  // Svelte no comparte el contexto de render.
  ({ render } = await vite.ssrLoadModule('svelte/server'));
  form = await vite.ssrLoadModule('/src/lib/form/index.js');
});
after(() => vite?.close());

const html = (name, props) => render(form[name], { props }).body;

const CASES = {
  Field: { label: 'Código' },
  Input: { label: 'Código' },
  NumberInput: { label: 'Cantidad' },
  Textarea: { label: 'Notas' },
  Select: { label: 'Bodega', options: [{ value: 'a', label: 'A' }] },
  Combobox: { label: 'Artículo', options: [{ value: 'a', label: 'A' }] },
  DateInput: { label: 'Fecha' },
  DatePicker: { label: 'Fecha' },
  ChoiceCards: { label: 'Tipo', options: [{ value: 'a', label: 'A' }] },
  FileDrop: { label: 'Archivo' },
  Checkbox: { label: 'Activo' },
  Switch: { label: 'Activo' },
  DivisionPicker: { label: 'Sucursal', divisions: [{ id: 1, name: 'A' }, { id: 2, name: 'B', parentId: 1 }] }
};

for (const [name, props] of Object.entries(CASES)) {
  test(`${name}: name sale como data-field`, () => {
    const out = html(name, { ...props, name: 'lines[2].quantity' });
    assert.match(out, /data-field="lines\[2\]\.quantity"/);
  });
  test(`${name}: sin name no hay data-field`, () => {
    assert.doesNotMatch(html(name, props), /data-field="/);
  });
}

test('Field: dice cuál es su control y aparta la cabecera del foco', () => {
  const out = html('Input', { label: 'Código', name: 'code', id: 'cod', hint: 'Como en la placa.', hintDot: true });
  assert.match(out, /data-field-control="cod"/);
  assert.match(out, /class="head[^"]*"[^>]*data-field-skip/);
});

test('Field: siempre se reconoce como caja, aun sin nombre', () => {
  assert.match(html('Input', { label: 'Código' }), /class="field[^"]*"[^>]*data-field-box/);
});

test('Field: el error de la prop sigue saliendo donde siempre, con su aria', () => {
  const out = html('Input', { label: 'Código', name: 'code', id: 'cod', error: 'Ya está en uso.' });
  assert.match(out, /aria-invalid="true"/);
  assert.match(out, /aria-describedby="cod-m"/);
  assert.match(out, /id="cod-m"[^>]*aria-live="polite"/);
  assert.match(out, /Ya está en uso\./);
});

test('invalidFields y compañía salen por la familia y por la raíz', async () => {
  const root = await vite.ssrLoadModule('/src/lib/index.js');
  for (const k of ['invalidFields', 'focusInvalid', 'clearInvalid', 'fromViolations']) {
    assert.equal(typeof form[k], 'function', `form.${k}`);
    assert.equal(root[k], form[k], `raíz.${k}`);
  }
});
