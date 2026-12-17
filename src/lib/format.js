// Fechas e instantes como texto, en un solo lugar.
//
// Dos tipos de dato distintos viajan desde los servidores:
//   - una FECHA de calendario «YYYY-MM-DD» (un período, un nacimiento): no
//     tiene hora ni zona, y se muestra tal cual con `formatDate`;
//   - un INSTANTE RFC 3339 («2026-01-15T01:30:00Z»): es un momento, y su día
//     depende de dónde se mire. Cortarlo con `slice(0, 10)` da el día en UTC,
//     así que todo lo que pasa desde las 18:00 de Costa Rica salía con la fecha
//     de mañana. Los instantes pasan por `new Date()` y se muestran en la hora
//     local de quien mira, con `formatDateTime` o `formatInstantDate`.

const pad = (n) => String(n).padStart(2, '0');

function instant(ts) {
  if (ts === null || ts === undefined || ts === '') return null;
  const d = ts instanceof Date ? ts : new Date(ts);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Fecha de calendario «YYYY-MM-DD» → «dd/mm/aaaa». `''` si no hay fecha. */
export function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  if (!y || !m || !d) return String(iso);
  return `${d}/${m}/${y}`;
}

/** Instante RFC 3339 → «dd/mm/aaaa HH:MM» en hora local. `''` si no hay instante. */
export function formatDateTime(ts) {
  if (ts === null || ts === undefined || ts === '') return '';
  const d = instant(ts);
  if (!d) return String(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Instante RFC 3339 → el día local, «dd/mm/aaaa». `''` si no hay instante. */
export function formatInstantDate(ts) {
  if (ts === null || ts === undefined || ts === '') return '';
  const d = instant(ts);
  if (!d) return String(ts);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** Instante RFC 3339 → el día local como «YYYY-MM-DD», para comparar o agrupar. */
export function instantToLocalISODate(ts) {
  const d = instant(ts);
  if (!d) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
