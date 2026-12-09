/**
 * MASONRY — una grilla de tarjetas que no deja huecos.
 *
 * EL PROBLEMA
 *
 * CSS Grid acomoda por FILAS: la segunda fila empieza debajo de la tarjeta más
 * alta de la primera. Con dos columnas, una tarjeta de 300 px al lado de una de
 * 500 deja 200 px de lienzo vacío debajo de la corta, y la tarjeta siguiente no
 * sube a ocuparlos. `align-items: start` no lo arregla: sólo evita que la corta
 * se estire, el hueco sigue ahí. En una pantalla de paneles independientes
 * (Ajustes, la ficha de una familia, un resumen) eso se lee como roto.
 *
 * LA SOLUCIÓN, Y POR QUÉ ES UNA ACCIÓN Y NO UN COMPONENTE
 *
 * Se aplica sobre la grilla que el core YA tiene:
 *
 *   <div class="two" use:masonry>…</div>
 *
 * Las columnas, su ancho, el gap horizontal, los breakpoints y el estilo de
 * cada tarjeta siguen siendo del core, exactamente como estaban. Lo único que
 * cambia es en qué fila arranca cada tarjeta. Un componente nuevo habría
 * obligado a reescribir cada grilla con otro vocabulario y a arriesgar la
 * fidelidad visual de cada pantalla; esto es un atributo.
 *
 * LA MECÁNICA: filas diminutas (¼ px). La grilla pasa a tener `grid-auto-rows` de ¼ px y
 * `row-gap: 0`, y cada hijo ocupa tantas filas como su alto más el gap vertical
 * que la grilla tenía. El colocado automático de Grid (no `dense`) pone cada
 * hijo en el hueco libre más alto, de izquierda a derecha y en el orden del
 * DOM: la columna más corta, sin reordenar nada para el teclado ni para un
 * lector de pantalla. El gap entre tarjetas sale igual al que había.
 *
 * El último hijo de cada columna se lleva el gap de abajo; para que la grilla
 * no empuje lo que sigue un gap de más, su margen inferior se descuenta en lo
 * mismo. (La caja de la grilla sí mide un gap más; como las grillas de
 * tarjetas son transparentes, no se ve.) Cada tarjeta redondea su alto hacia
 * arriba a un cuarto de píxel: el gap puede salir hasta 0.25 px más ancho,
 * nunca más angosto.
 *
 * Un panel puede cambiar de columna, no sólo subir: va a la columna con más
 * lugar arriba, que es lo que cierra el hueco. El orden de lectura de arriba
 * abajo se conserva.
 *
 * Los hijos se miden con `align-self: start` (si no, cada uno se estiraría al
 * alto de las filas que ocupa y la medida se volvería circular). Un
 * ResizeObserver vuelve a medir cuando una tarjeta cambia de alto (llegan
 * datos, carga una fuente, se abre un detalle) y un MutationObserver cuando
 * entran o salen tarjetas. Todo se agrupa en un solo cuadro.
 *
 * No hay animación: una tarjeta que se desliza cada vez que su vecina carga es
 * ruido. Con una sola columna (el teléfono) el resultado es idéntico a la
 * grilla original.
 *
 *   <div class="grid" use:masonry>…</div>
 *   <div class="grid" use:masonry={{ disabled: soloUna }}>…</div>
 */

export function masonry(node, options = {}) {
  let disabled = !!options.disabled;
  let raf = 0;
  let active = false;
  const kids = new Set();

  // Lo que el consumidor tenía escrito en línea, para devolverlo intacto.
  const own = {
    gridAutoRows: node.style.gridAutoRows,
    rowGap: node.style.rowGap,
    marginBlockEnd: node.style.marginBlockEnd
  };
  const kidOwn = new WeakMap();

  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  const mo = typeof MutationObserver === 'function'
    ? new MutationObserver(() => { syncKids(); schedule(); })
    : null;

  function schedule() {
    if (!raf) raf = requestAnimationFrame(layout);
  }

  function syncKids() {
    const now = new Set(node.children);
    for (const k of kids) {
      if (!now.has(k)) { ro?.unobserve(k); kids.delete(k); }
    }
    for (const k of now) {
      if (kids.has(k)) continue;
      kids.add(k);
      kidOwn.set(k, { gridRowEnd: k.style.gridRowEnd, alignSelf: k.style.alignSelf });
      if (active) k.style.alignSelf = 'start';
      ro?.observe(k);
    }
  }

  function restore() {
    node.style.gridAutoRows = own.gridAutoRows;
    node.style.rowGap = own.rowGap;
    node.style.marginBlockEnd = own.marginBlockEnd;
    for (const k of kids) {
      const o = kidOwn.get(k);
      if (o) { k.style.gridRowEnd = o.gridRowEnd; k.style.alignSelf = o.alignSelf; }
    }
  }

  function layout() {
    raf = 0;
    if (disabled) { if (active) { active = false; restore(); } return; }

    // El gap y el margen del consumidor se leen SIN lo que esta acción escribe:
    // un breakpoint puede cambiarlos y hay que seguirlo.
    node.style.rowGap = own.rowGap;
    node.style.marginBlockEnd = own.marginBlockEnd;
    const cs = getComputedStyle(node);
    if (cs.display !== 'grid' && cs.display !== 'inline-grid') {
      if (active) { active = false; restore(); }
      return;
    }
    // Con una sola columna no hay huecos que cerrar: la grilla queda tal cual
    // la escribió el core, sin redondeos que la corran ni un cuarto de píxel.
    const cols = cs.gridTemplateColumns.split(' ').filter(Boolean).length;
    if (cols < 2) {
      if (active) { active = false; restore(); }
      return;
    }
    const gap = parseFloat(cs.rowGap) || 0;
    const mb = parseFloat(cs.marginBlockEnd) || 0;

    active = true;
    node.style.rowGap = '0px';
    node.style.marginBlockEnd = `${mb - gap}px`;

    const sizes = [];
    let total = 0;
    for (const k of kids) {
      k.style.alignSelf = 'start';
      const kcs = getComputedStyle(k);
      if (kcs.display === 'none' || kcs.position === 'absolute' || kcs.position === 'fixed') {
        sizes.push([k, null]);
        continue;
      }
      // `offsetHeight` es el alto de layout, sin transformaciones: una página
      // que entra con una escala animada mediría corto con el rect. El rect
      // sólo se usa para recuperar la fracción cuando coincide con el layout.
      const oh = k.offsetHeight;
      const rh = k.getBoundingClientRect().height;
      const h = (Math.abs(rh - oh) < 1 ? Math.max(rh, oh) : oh)
        + (parseFloat(kcs.marginBlockStart) || 0)
        + (parseFloat(kcs.marginBlockEnd) || 0)
        + gap;
      sizes.push([k, h]);
      total += h;
    }
    // Filas de un cuarto de píxel: cada panel redondea su alto hacia arriba a
    // ese paso, así que el gap sale a lo sumo 0.25 px más ancho. Firefox corta
    // la grilla en 10 000 filas: si la suma de alturas se acerca al tope, la
    // fila se agranda lo justo (y el redondeo crece con ella).
    const unit = Math.max(0.25, total / 9000);
    node.style.gridAutoRows = `${unit}px`;
    // Se escribe todo después de leer todo: una sola pasada de layout.
    for (const [k, h] of sizes) {
      k.style.gridRowEnd = h == null ? kidOwn.get(k)?.gridRowEnd ?? '' : `span ${Math.max(1, Math.ceil(h / unit))}`;
    }
  }

  syncKids();
  ro?.observe(node);
  mo?.observe(node, { childList: true });
  // Primera medida en el acto, para que el primer cuadro ya salga sin huecos.
  layout();

  return {
    update(next = {}) {
      disabled = !!next.disabled;
      schedule();
    },
    destroy() {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      mo?.disconnect();
      restore();
    }
  };
}
