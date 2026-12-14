<script context="module">
  let seq = 0;
</script>

<script>
  // RADIO — one of a few, where the few are worth seeing at once.
  //
  // The argument for a radio over a Select is not taste, it is arithmetic: a
  // select hides every option but one behind a click, so it costs a click to
  // COMPARE. Under about five options that somebody has to weigh — preventiva /
  // correctiva, kilómetros / horas / ciclos — the comparison is the decision, so
  // the options stay on the screen.
  //
  // IT IS A REAL `<input type="radio">`. That is what buys the arrow-key
  // behaviour, the single tab stop for the whole group, the announcement of
  // «2 de 4», and the form submit. Every hand-rolled version of this in the wild
  // is a worse version of what the browser already ships.
  //
  //   <Field group label="¿Cómo se mide el intervalo?" let:labelId let:describedBy>
  //     <div role="radiogroup" aria-labelledby={labelId} aria-describedby={describedBy}>
  //       <Radio bind:group={by} value="cal"  name="by" label="Por calendario" />
  //       <Radio bind:group={by} value="km"   name="by" label="Por kilómetros" />
  //       <Radio bind:group={by} value="both" name="by" label="Lo que ocurra primero"
  //              hint="Es lo normal en flota: el camión que no rueda igual envejece." />
  //     </div>
  //   </Field>
  //
  // `name` is not optional in practice. It is what makes the browser treat the
  // buttons as one group, and without it the arrow keys wander into the next
  // group on the page.
  //
  // WHEN NOT TO USE IT: over about six options — that is Select, or Combobox.
  // When each option needs a sentence of explanation and a badge to be chosen
  // honestly — that is ChoiceCards, which is this control with room to argue.
  // And never for an on/off: a group of one radio cannot be un-chosen.
  import { createEventDispatcher } from 'svelte';
  import InfoDot from '../shell/InfoDot.svelte';

  /** The group's current value. Two-way: `bind:group`. */
  export let group = undefined;
  export let value = undefined;
  /** Shared by every radio in the group. Without it they are not a group. */
  export let name = undefined;
  export let label = '';
  export let hint = '';
  /** Colapsa `hint` en un ⓘ junto a la etiqueta (tooltip) en vez de una línea
   *  bajo ella. Como en `Field`: sólo con una etiqueta a la vista. */
  export let hintDot = false;
  export let disabled = false;
  /**
   * Draws the ring. Deliberately NOT `aria-invalid` on the input: a single radio
   * cannot be invalid — the GROUP is, and the group's Field is what says so and
   * what carries the recovery.
   */
  export let invalid = false;
  export let id = '';

  const dispatch = createEventDispatcher();
  const n = ++seq;

  $: rid = id || `sxrd${n}`;
  $: hintId = `${rid}-h`;
  $: dot = !!(hint && hintDot && label);
  $: inlineHint = !!(hint && !dot);
  $: checked = group === value;

  function onChange() {
    group = value;
    dispatch('change', value);
  }
</script>

<!-- Con `hintDot` el ⓘ va FUERA del <label>, como en Field: adentro, tocarlo
     marcaría la opción. Sin punto el envoltorio no existe para el layout. -->
<span class="wrap" class:has-dot={dot}>
<label class="rd" class:disabled class:invalid>
  <input
    type="radio"
    id={rid}
    {name}
    {value}
    {disabled}
    {checked}
    aria-describedby={inlineHint ? hintId : undefined}
    on:change={onChange}
    on:focus
    on:blur
  />

  <span class="dot" aria-hidden="true"></span>

  <span class="say">
    <span class="lb">{label}<slot /></span>
    {#if inlineHint}<span class="hint" id={hintId}>{hint}</span>{/if}
  </span>
</label>
{#if dot}<span class="dotcell"><InfoDot text={hint} label={`Más información: ${label}`} /></span>{/if}
</span>

<style>
  .rd {
    position: relative;
    display: flex; align-items: flex-start; gap: var(--sx-s-3);
    padding: var(--sx-s-1) 0; cursor: pointer; min-width: 0;
  }
  .rd.disabled { cursor: not-allowed; }

  input {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
  }

  /* Round, and the checkbox is square: the two shapes say «one of these» and
     «any of these» before a single label has been read. */
  .dot {
    position: relative; flex: none;
    width: 19px; height: 19px; margin-top: 1px;
    border: 1px solid var(--sx-edge);
    border-radius: var(--sx-r-pill);
    background: var(--sx-field);
    box-shadow: var(--sx-e-field);
    transition: border-color var(--sx-fast) var(--sx-ease), box-shadow var(--sx-fast) var(--sx-ease),
                scale 420ms var(--sx-ease-spring, cubic-bezier(.34, 1.56, .64, 1));
  }
  /* The dot leaves quickly and arrives on a spring — a small overshoot and
     settle, so the choice lands rather than appears. Each state names its own
     clock because a transition runs on the rule it is going TO. */
  .dot::after {
    content: ''; position: absolute; inset: 4px;
    border-radius: var(--sx-r-pill);
    background: var(--sx-accent);
    transform: scale(0);
    transition: transform 140ms var(--sx-ease-in, cubic-bezier(.5, 0, .75, 0));
  }
  .rd:hover .dot { border-color: var(--sx-ink-3); }
  input:checked + .dot { border-color: var(--sx-accent); }
  input:checked + .dot::after {
    transform: scale(1);
    transition: transform 360ms var(--sx-ease-spring, cubic-bezier(.34, 1.56, .64, 1));
  }
  /* Held, the ring gives a little; let go, it springs back as the dot lands. */
  .rd:not(.disabled):active .dot,
  .rd:not(.disabled) input:active + .dot {
    scale: .88;
    transition: border-color var(--sx-fast) var(--sx-ease), box-shadow var(--sx-fast) var(--sx-ease),
                scale 110ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }

  input:focus-visible + .dot { outline: 2px solid var(--sx-ink); outline-offset: 2px; }
  :global([data-sx-theme='dark']) input:focus-visible + .dot,
  :global(.sx-dark) input:focus-visible + .dot { outline-color: var(--sx-n-0); }

  .rd.invalid .dot { border-color: var(--sx-critical); box-shadow: var(--sx-e-field), 0 0 0 1px var(--sx-critical); }

  /* `--sx-line` — ambient, meant for a divider, not a limit — measured
     against `--sx-sunk` on the real catalogue: 1.25:1 in light, and only
     1.11:1 in dark, where the neutral ramp compresses; the ring all but
     disappeared into its own fill, «Mejora» in the dark, error-toned Radio
     group read as an unmarked smudge instead of a control. `--sx-edge` is
     the token this system already measures at a real floor for exactly this
     job (`CHECKS`, `scripts/contrast.mjs`, 3:1 against surface AND ground) —
     3.9–5.7:1 against `--sx-sunk` across every theme × chrome combination,
     so a disabled radio stays a circle, muted, never a blank. */
  .rd.disabled .dot { background: var(--sx-sunk); border-color: var(--sx-edge); box-shadow: none; }
  .rd.disabled input:checked + .dot::after { background: var(--sx-ink-3); }

  .say { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .lb { font-size: var(--sx-t-sm); color: var(--sx-ink); line-height: 1.45; }
  .rd.disabled .lb { color: var(--sx-ink-3); }
  .hint { font-size: var(--sx-t-xs); color: var(--sx-ink-3); line-height: 1.5; max-width: 60ch; }
  .wrap { display: contents; }
  .wrap.has-dot { display: flex; align-items: flex-start; gap: var(--sx-s-2); min-width: 0; }
  /* Centrado en la primera línea de la etiqueta: el mismo padding de arriba que
     .rd y el alto de una línea de .lb. */
  .dotcell { display: inline-flex; align-items: center; flex: none; margin-top: var(--sx-s-1); height: calc(var(--sx-t-sm) * 1.45); }

  @media (pointer: coarse) {
    .rd { min-height: var(--sx-touch); align-items: center; padding: var(--sx-s-2) 0; }
    .wrap.has-dot { align-items: center; }
    .dotcell { margin-top: 0; height: auto; }
    .dot { width: 22px; height: 22px; margin-top: 0; }
    .dot::after { inset: 5px; }
    .lb { font-size: var(--sx-t-md); }
  }

  @media (prefers-reduced-motion: reduce) {
    .dot, .dot::after, input:checked + .dot::after { transition: none; }
    .rd:not(.disabled):active .dot,
    .rd:not(.disabled) input:active + .dot { scale: none; transition: none; }
  }
</style>
