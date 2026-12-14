<script>
  // NUMBERINPUT — a figure, with the thing it is a figure OF.
  //
  // A number in operational software is never bare. It is 12 400 KILÓMETROS, or
  // 180 DÍAS, or ₡1 250 000. The unit is not decoration: «cambiar cada 250» is
  // the question that gets a machine serviced eight months late.
  //
  // WHAT IT IS CAREFUL ABOUT, IN ORDER OF HOW MUCH IT HAS COST SOMEBODY:
  //
  //   • MONEY IS A STRING. `value` is always canonical text — «1250000.5» — and
  //     that is what goes on the wire, because money is NUMERIC on the other end
  //     and a float is a rounding error waiting for an invoice. The grouped form
  //     is only ever what the box SHOWS.
  //   • A DOT IS NOT ALWAYS A DECIMAL. Costa Rica writes «1.500.000,50», and a
  //     field that takes that dot for the decimal files ₡50.000 as fifty. How
  //     a typed figure is read — and the one shape it will not guess — is in
  //     `number.js`. When it could have meant thousands the field says how it
  //     read it; when there is no safe reading it says so and emits no value.
  //   • THE BOX REFORMATS ON BLUR, NEVER WHILE TYPING. Regrouping under the
  //     caret jumps it, and a person entering ₡1 250 000 on a tablet has to
  //     start over. While the field has focus it holds exactly what was typed.
  //   • THE FIGURES ARE TABULAR. Two totals in a column that do not line up are
  //     two totals nobody compares.
  //   • THE BOX IS CLEAN: NO STEPPERS, NO ↑ ↓, NO WHEEL. A figure changes only
  //     because someone typed it. The ± buttons and the arrow keys moved it by a
  //     step without anyone reading it — a scroll or a stray key turned 250 into
  //     249 on its way to the next field. `stepper` is still accepted so no
  //     caller breaks, and it does nothing (v0.18.0).
  //
  //   <NumberInput label="Lectura del odómetro" bind:value={km} unit="km" min="0"
  //                hint="La que marca ahora mismo, no la del último servicio." hintDot />
  //
  //   <NumberInput label="Costo de repuestos" bind:value={rep} currency
  //                warning={over ? 'Supera el presupuesto del plan.' : ''}
  //                fix="Podés registrarlo igual; queda anotado en la orden." />
  //
  // WHEN NOT TO USE IT: for a folio, a cédula, a plate or a phone. Those are
  // identifiers that happen to be digits — they are never added up, they keep
  // leading zeros, and they belong in `<Input mono />`. For a percentage that is
  // really a choice of three (0 %, 13 %, exento), use Select.
  import Field from './Field.svelte';
  import { createEventDispatcher } from 'svelte';
  import { read, editable } from './number.js';

  /** Canonical text: «1250000.5». Not a number — see the note above. */
  export let value = '';
  /** What the figure is of: «km», «h», «días», «un». Shown, and announced. */
  export let unit = '';
  /** Colones: a ₡ in front, two decimals, es-CR grouping on blur. */
  export let currency = false;
  /** Fixed decimals in the displayed form. `null` ⇒ show what there is. */
  export let decimals = null;
  export let min = null;
  export let max = null;
  /** Retirado en v0.18.0: se acepta y no hace nada (el campo no suma ni resta). */
  export let step = 1;
  /** Retirado en v0.18.0: se acepta y no hace nada. Ver «THE BOX IS CLEAN». */
  export let stepper = false;
  /** Right-align when the field sits in a column of other figures. */
  export let align = 'left';

  export let label = '';

  /** Nombre accesible sin rótulo a la vista (ver Field). */

  export let labelHidden = false;
  export let hint = '';
  /** Colapsa `hint` en un ⓘ junto a la etiqueta (tooltip) en vez de un párrafo
   *  bajo el campo — así los campos de una misma fila quedan a igual altura y
   *  alinean. Se reenvía tal cual a `Field`. */
  export let hintDot = false;
  export let error = '';
  export let fix = '';
  export let warning = '';
  export let required = false;
  export let optional = false;
  export let disabled = false;
  export let dense = false;
  export let readonly = false;
  export let placeholder = '';
  export let name = undefined;
  export let id = '';
  export let origin = '';
  export let originValue = '';
  export let changed = false;

  const dispatch = createEventDispatcher();

  let el;
  let focused = false;
  let shown = '';
  // What the last keystroke left behind: the text as typed, how sure its
  // reading is, and the value it produced. A `value` that is not the one typed
  // here came from outside, and whatever was doubted about the old one is gone.
  let typed = '';
  let doubt = '';
  let own = value;
  $: if (value !== own) { own = value; doubt = ''; }
  export const focus = () => el?.focus();

  // `$:`, not `const`. A legacy reactive statement tracks only the names written
  // inside it, so a plain helper closing over `currency` and `decimals` would be
  // invisible to the statement below — the box would keep formatting with
  // whatever the first render happened to see.
  $: places = decimals !== null ? decimals : currency ? 2 : null;
  /* EL TECLADO TIENE QUE DECIR LA VERDAD SOBRE EL CAMPO.
   *
   * Esto decía `places ? 'decimal' : 'numeric'`, y con eso el caso POR DEFECTO
   * —sin `decimals` y sin `currency`— le pedía al teléfono un teclado de
   * enteros. Pero ese mismo caso formatea con `maximumFractionDigits: 20` (dos
   * líneas más abajo): el componente aceptaba decimales y al mismo tiempo le
   * decía al sistema que no los iba a haber. En un teclado numérico de iOS o
   * Android no hay separador decimal, así que una cantidad de receta como
   * 0,18 kg simplemente NO SE PUEDE ESCRIBIR desde una tablet.
   *
   * La regla correcta sale de la misma variable que ya manda en el formato:
   * sólo `places === 0` es de verdad un campo de enteros. `null` (precisión
   * libre) y cualquier número mayor que cero aceptan decimales, y el teclado
   * tiene que traerlos. */
  $: onlyIntegers = places === 0;
  // `value` is canonical already, so it is formatted as it stands. Running it
  // through `read` would be reading the server's «125.500» as thousands.
  const format = (v, min, max) => {
    const s = String(v ?? '');
    if (s === '' || s === '-' || s === '.') return s;
    const n = Number(s);
    if (!Number.isFinite(n)) return s;
    return new Intl.NumberFormat('es-CR', {
      minimumFractionDigits: min,
      maximumFractionDigits: max
    }).format(n);
  };
  $: grouped = (v) => format(v, places ?? 0, places ?? 20);

  // A text with no safe reading stays in the box as it was typed: the value is
  // empty, and blanking the box too would leave an error with nothing to fix.
  $: unreadable = doubt === 'invalid';

  // Only ever runs while the field is NOT being typed into, so it cannot fight
  // the caret. Blurring flips `focused` and that is what triggers the reformat.
  $: if (!focused) shown = unreadable ? typed : grouped(value);

  function onInput(e) {
    shown = typed = e.currentTarget.value;
    const reading = read(shown, { currency });
    doubt = reading.doubt;
    value = own = reading.value;
  }

  function onFocus(e) {
    focused = true;
    // Nobody can type the group space, and leaving it in means backspacing
    // through characters that do not exist. The decimal is shown as a comma:
    // a box that showed «1500000.50» would be teaching the dot as a decimal.
    shown = unreadable ? typed : editable(value);
    dispatch('focus', e);
  }

  function onBlur(e) {
    focused = false;
    shown = unreadable ? typed : grouped(value);
    dispatch('blur', e);
  }

  // The doubt is said while typing — it does not block, and it is gone with the
  // next digit. The error waits for the blur: «1.500.000» passes through
  // «1.500.0» on its way, and that is not a mistake yet.
  $: ownWarning = doubt === 'ambiguous'
    ? `Se lee como ${format(value, 0, 20)}. Si son ${format(value.replace('.', ''), 0, 0)}, escribilo sin el punto.`
    : '';
  $: ownError = unreadable && !focused ? 'No se puede leer esta cifra.' : '';
  $: shownError = error || ownError;
  $: shownWarning = [ownWarning, warning].filter(Boolean).join(' ');
  $: shownFix = !error && ownError ? 'Escribila con coma para los decimales, como 1500000,50.' : fix;

  // `stepper` and `step` are read here only so a legacy caller that still
  // passes them does not trip the unused-prop check: they change nothing.
  $: void stepper, void step;

  $: unitText = currency ? 'colones' : unit;
  $: fieldId = id || undefined;
</script>

<Field
  {label} {labelHidden} {hint} {hintDot} error={shownError} fix={shownFix} warning={shownWarning} {required} {optional} {disabled} {readonly} {dense}
  id={fieldId} {origin} {originValue} {changed}
  on:revert
  let:id={fid}
  let:describedBy
  let:invalid
>
  {#if currency}
    <span class="affix cur" aria-hidden="true">₡</span>
  {/if}

  <input
    bind:this={el}
    type="text"
    inputmode={onlyIntegers ? 'numeric' : 'decimal'}
    id={fid}
    {name}
    {placeholder}
    {disabled}
    {readonly}
    value={shown}
    class="num sx-num"
    class:right={align === 'right'}
    autocomplete="off"
    required={required || undefined}
    aria-describedby={[describedBy, unitText ? `${fid}-u` : ''].filter(Boolean).join(' ') || undefined}
    aria-invalid={invalid || undefined}
    on:input={onInput}
    on:input
    on:focus={onFocus}
    on:blur={onBlur}
    on:keydown
  />

  {#if unit && !currency}<span class="affix unit" aria-hidden="true">{unit}</span>{/if}
  {#if unitText}<span class="sr" id={`${fid}-u`}>{unitText}</span>{/if}

  <slot name="trail" />
  <slot name="action" slot="action" />
</Field>

<style>
  .num { font-variant-numeric: tabular-nums lining-nums slashed-zero; }
  .num.right { text-align: right; }

  .affix {
    display: inline-flex; align-items: center; flex: none; align-self: center;
    color: var(--sx-ink-3); white-space: nowrap;
  }
  /* The sign is part of the figure, so it keeps the figure's size and its
     tabular metrics — ₡ hanging one size smaller reads as a footnote. */
  .cur { font-size: var(--sx-t-md); font-variant-numeric: tabular-nums; }
  .unit { font-size: var(--sx-t-xs); }

  .sr {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
  }

  @media (pointer: coarse) {
    .cur { font-size: 16px; }
  }
</style>
