import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, canonical, editable } from '../src/lib/form/number.js';

const colones = { currency: true };

test('la coma es el decimal y los puntos son miles', () => {
  assert.equal(canonical('1.500.000,50'), '1500000.50');
  assert.equal(canonical('1.500.000,50', colones), '1500000.50');
  assert.equal(canonical('0,055'), '0.055');
  assert.equal(canonical('12,'), '12.');
  assert.equal(canonical(',5'), '.5');
});

test('el espacio de grupo de es-CR se descarta', () => {
  assert.equal(canonical('1 500 000,50'), '1500000.50');
  assert.equal(canonical('1 500 000,50'), '1500000.50');
  assert.equal(canonical('1 500 000'), '1500000');
  assert.equal(canonical('₡ 350.000', colones), '350000');
});

test('dos o más puntos en grupos de tres son miles, con o sin currency', () => {
  assert.deepEqual(read('1.500.000'), { value: '1500000', doubt: '' });
  assert.deepEqual(read('1.500.000', colones), { value: '1500000', doubt: '' });
});

test('un punto y tres dígitos: miles en colones, decimal con aviso en lo demás', () => {
  assert.deepEqual(read('50.000', colones), { value: '50000', doubt: '' });
  assert.deepEqual(read('450.000', colones), { value: '450000', doubt: '' });
  assert.deepEqual(read('1.055'), { value: '1.055', doubt: 'ambiguous' });
  assert.deepEqual(read('50.000'), { value: '50.000', doubt: 'ambiguous' });
});

test('el punto del teclado numérico sigue siendo decimal', () => {
  assert.deepEqual(read('450000.00', colones), { value: '450000.00', doubt: '' });
  assert.deepEqual(read('0.055'), { value: '0.055', doubt: '' });
  assert.deepEqual(read('0.500', colones), { value: '0.500', doubt: '' });
  assert.deepEqual(read('12.5', colones), { value: '12.5', doubt: '' });
  assert.deepEqual(read('1234.567', colones), { value: '1234.567', doubt: '' });
  assert.deepEqual(read('1.0555'), { value: '1.0555', doubt: '' });
  assert.equal(canonical('12.'), '12.');
});

test('lo que no tiene lectura segura no produce valor', () => {
  for (const text of ['350,000.00', '1,5,3', '1.2.3', '1.500.0', '1.5,3', '1.500.000.5']) {
    assert.deepEqual(read(text, colones), { value: '', doubt: 'invalid' }, text);
    assert.deepEqual(read(text), { value: '', doubt: 'invalid' }, text);
  }
});

test('el signo va adelante, una sola vez', () => {
  assert.equal(canonical('-50.000', colones), '-50000');
  assert.equal(canonical('-1.500,25'), '-1500.25');
  assert.equal(canonical('-'), '-');
  assert.equal(canonical('--5'), '-5');
});

test('vacío y texto sin dígitos', () => {
  assert.equal(canonical(''), '');
  assert.equal(canonical(null), '');
  assert.equal(canonical('abc'), '');
  assert.equal(canonical('.'), '');
});

test('lo que la caja muestra al enfocar se lee de vuelta igual', () => {
  for (const value of ['1500000.50', '125.500', '50000', '0.055', '-12.5', '1.055']) {
    assert.equal(editable(value).includes('.'), false, value);
    assert.deepEqual(read(editable(value)), { value, doubt: '' }, value);
    assert.deepEqual(read(editable(value), colones), { value, doubt: '' }, value);
  }
});
