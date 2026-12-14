import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readJson, UnexpectedResponseError } from '../src/lib/http.js';
import { formatDate, formatDateTime, formatInstantDate, instantToLocalISODate } from '../src/lib/format.js';

const res = (body, { status = 200, type = 'application/json' } = {}) =>
  new Response(body, { status, headers: type ? { 'content-type': type } : {} });

test('un 2xx con JSON se devuelve parseado', async () => {
  assert.deepEqual(await readJson(res('{"periods":[]}')), { periods: [] });
  assert.deepEqual(await readJson(res('{}', { type: 'application/json; charset=utf-8' })), {});
});

test('204 o un cuerpo vacío es null', async () => {
  assert.equal(await readJson(new Response(null, { status: 204 })), null);
  assert.equal(await readJson(res('', { type: '' })), null);
});

test('HTML con 200 (login, mantenimiento, fallback de SPA) es un error, no un vacío', async () => {
  await assert.rejects(readJson(res('<!doctype html><title>Login</title>', { type: 'text/html' })), (e) => {
    assert.ok(e instanceof UnexpectedResponseError);
    assert.equal(e.status, 200);
    return true;
  });
});

test('JSON roto o texto suelto es un error', async () => {
  await assert.rejects(readJson(res('{"a":')), UnexpectedResponseError);
  await assert.rejects(readJson(res('OK', { type: 'text/plain' })), UnexpectedResponseError);
});

test('formatDate no toca la zona: una fecha de calendario es la que es', () => {
  assert.equal(formatDate('2026-03-01'), '01/03/2026');
  assert.equal(formatDate(''), '');
});

test('un instante se muestra en hora local, no cortado en UTC', () => {
  // Construido en hora local, así el test vale en cualquier zona.
  const local = new Date(2026, 0, 15, 19, 5); // 15/01/2026 19:05 local
  const ts = local.toISOString();
  assert.equal(formatInstantDate(ts), '15/01/2026');
  assert.equal(formatDateTime(ts), '15/01/2026 19:05');
  assert.equal(instantToLocalISODate(ts), '2026-01-15');
});

test('un instante vacío o inválido no inventa nada', () => {
  assert.equal(formatDateTime(''), '');
  assert.equal(formatInstantDate(null), '');
  assert.equal(formatDateTime('no-es-fecha'), 'no-es-fecha');
});
