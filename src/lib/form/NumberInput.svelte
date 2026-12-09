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
  //   • THE STEPPERS ARE NOT IN THE TAB ORDER. They are `aria-hidden` pointer
  //     targets; the keyboard path is ↑ ↓ (and Re Pág / Av Pág for ten) on the
  //     field itself, which is what a spinbutton is supposed to answer to.
  //
  //   <NumberInput label="Lectura del odómetro" bind:value={km} unit="km"
  //                stepper step={100} min="0"
  //                hint="La que marca ahora mismo, no la del último servicio." />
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
  export let step = 1;
  /** Pointer targets for ± step. The keyboard already has ↑ ↓ without them. */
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

  $: numeric = (() => {
    const n = Number(value);
    return value === '' || !Number.isFinite(n) ? null : n;
  })();

  function bump(dir, mult = 1) {
    if (disabled || readonly) return;
    const s = Number(step) || 1;
    let n = (numeric ?? 0) + dir * s * mult;
    if (min !== null && min !== '' && n < Number(min)) n = Number(min);
    if (max !== null && max !== '' && n > Number(max)) n = Number(max);
    // Kill the float tail that 0.1 + 0.2 leaves behind.
    const dp = places ?? (String(s).split('.')[1]?.length ?? 0);
    value = dp ? n.toFixed(dp) : String(n);
    shown = focused ? editable(value) : grouped(value);
    dispatch('change', value);
  }

  function onKey(e) {
    if (!stepper || disabled || readonly) return;
    if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); }
    else if (e.key === 'PageUp') { e.preventDefault(); bump(1, 10); }
    else if (e.key === 'PageDown') { e.preventDefault(); bump(-1, 10); }
  }

  $: unitText = currency ? 'colones' : unit;
  $: fieldId = id || undefined;
  $: atMin = min !== null && min !== '' && numeric !== null && numeric <= Number(min);
  $: atMax = max !== null && max !== '' && numeric !== null && numeric >= Number(max);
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
    role={stepper ? 'spinbutton' : undefined}
    aria-valuenow={stepper && numeric !== null ? numeric : undefined}
    aria-valuemin={stepper && min !== null && min !== '' ? Number(min) : undefined}
    aria-valuemax={stepper && max !== null && max !== '' ? Number(max) : undefined}
    aria-valuetext={stepper && numeric !== null && unitText ? `${grouped(value)} ${unitText}` : undefined}
    aria-describedby={[describedBy, unitText ? `${fid}-u` : ''].filter(Boolean).join(' ') || undefined}
    aria-invalid={invalid || undefined}
    on:input={onInput}
    on:input
    on:focus={onFocus}
    on:blur={onBlur}
    on:keydown={onKey}
    on:keydown
  />

  {#if unit && !currency}<span class="affix unit" aria-hidden="true">{unit}</span>{/if}
  {#if unitText}<span class="sr" id={`${fid}-u`}>{unitText}</span>{/if}

  {#if stepper}
    <!-- Pointer-only on purpose: ↑ ↓ already do this from the field, so adding
         the buttons to the tab order would put two extra stops between every
         pair of fields in a form that is mostly numbers. -->
    <span class="steps" aria-hidden="true">
      <button type="button" tabindex="-1" title={`Sumar ${step}${unit ? ` ${unit}` : ''}`}
        disabled={disabled || readonly || atMax} on:click={() => bump(1)}>
        <svg viewBox="0 0 12 12"><path d="M2.5 7.5 6 4l3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
      <button type="button" tabindex="-1" title={`Restar ${step}${unit ? ` ${unit}` : ''}`}
        disabled={disabled || readonly || atMin} on:click={() => bump(-1)}>
        <svg viewBox="0 0 12 12"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    </span>
  {/if}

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

  .steps {
    display: flex; flex-direction: column; flex: none; align-self: center;
    margin: calc(var(--sx-s-1) * -1) calc(var(--sx-s-2) * -1) calc(var(--sx-s-1) * -1) 0;
  }
  .steps button {
    display: flex; align-items: center; justify-content: center;
    width: var(--sx-s-6); height: var(--sx-s-4);
    padding: 0; border: 0; background: none; cursor: pointer;
    color: var(--sx-ink-3); border-radius: var(--sx-r-1);
    transition: background var(--sx-fast) var(--sx-ease), color var(--sx-fast) var(--sx-ease),
                opacity 180ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }
  .steps button:hover:not(:disabled) { background: var(--sx-accent-soft); color: var(--sx-ink); }
  .steps button:disabled { opacity: .35; cursor: not-allowed; }
  .steps svg {
    width: 12px; height: 12px;
    transition: translate 200ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
                scale 380ms var(--sx-ease-spring, cubic-bezier(.34, 1.56, .64, 1));
  }
  /* Each arrow leans the way it counts — up for «sumar», down for «restar» —
     and a press nudges it one step further before it springs back, so a run of
     clicks reads as the figure being pushed, not a button being hit. */
  @media (hover: hover) {
    .steps button:first-child:hover:not(:disabled) svg { translate: 0 -1px; }
    .steps button:last-child:hover:not(:disabled) svg { translate: 0 1px; }
  }
  .steps button:active:not(:disabled) svg {
    scale: .8;
    transition: translate 90ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
                scale 90ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }
  .steps button:first-child:active:not(:disabled) svg { translate: 0 -2px; }
  .steps button:last-child:active:not(:disabled) svg { translate: 0 2px; }

  .sr {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
  }

  @media (pointer: coarse) {
    .cur { font-size: 16px; }
    /* Two 22px halves of a 44px control: the pair is the touch target, and a
       thumb that misses up still lands on down rather than on nothing. */
    .steps button { width: var(--sx-touch); height: calc(var(--sx-touch) / 2); }
    .steps { margin-right: calc(var(--sx-s-3) * -1); }
  }

  @media (prefers-reduced-motion: reduce) {
    .steps button, .steps svg, .steps button:active:not(:disabled) svg { transition: none; }
    .steps button:first-child:hover:not(:disabled) svg,
    .steps button:last-child:hover:not(:disabled) svg,
    .steps button:first-child:active:not(:disabled) svg,
    .steps button:last-child:active:not(:disabled) svg { translate: none; scale: none; }
  }
</style>
