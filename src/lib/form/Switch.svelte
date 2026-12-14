<script context="module">
  let seq = 0;
</script>

<script>
  // SWITCH — a setting that takes effect the moment it is pressed.
  //
  // THE ONE RULE THAT SEPARATES IT FROM CHECKBOX: a switch has no Guardar. If
  // pressing it does not change the world by itself, it is a checkbox wearing a
  // switch, and somebody will flip it, leave, and be wrong about what the system
  // is doing. So this control carries a `busy` state — because «takes effect
  // immediately» means there is a request in flight, and a toggle that snaps
  // back three seconds later with no explanation is worse than one that waits.
  //
  // THE STATE IS NOT A COLOUR. The knob moves, and when it is on it carries a
  // tick; when it is off, a bar. Two shapes, two positions, and the accent fill
  // as the third signal. Turn on `words` where the stakes are high enough that
  // «Sí / No» in text is worth the space.
  //
  //   <Switch bind:checked={auto} label="Leer los documentos automáticamente"
  //           hint="Cada salida y devolución que entre se procesa sola." />
  //
  //   <Switch checked={ai} busy={saving} words
  //           label="Asistencia de IA para campos dudosos"
  //           hint="Se envían números, nunca nombres. Se puede apagar cuando quiera."
  //           on:change={save} />
  //
  // WHEN NOT TO USE IT: inside a form with a Guardar at the bottom — Checkbox.
  // For a destructive or irreversible setting — «marcar como inventario a granel»
  // is forever, and forever deserves a button and a sentence, not a flick. For
  // filtering a list — that is a Pill in pressed state, which lives beside the
  // list it filters.
  import { createEventDispatcher } from 'svelte';
  import InfoDot from '../shell/InfoDot.svelte';
  import { backOut } from 'svelte/easing';

  export let checked = false;
  export let label = '';
  export let hint = '';
  /** Colapsa `hint` en un ⓘ junto a la etiqueta (tooltip) en vez de una línea
   *  bajo ella. Como en `Field`: sólo con una etiqueta a la vista. */
  export let hintDot = false;
  export let disabled = false;
  /** A request is in flight. The control waits instead of lying. */
  export let busy = false;
  /** Add «Sí / No» beside the track. Worth it when somebody has to be sure. */
  export let words = false;
  export let id = '';

  const dispatch = createEventDispatcher();
  const n = ++seq;

  $: sid = id || `sxsw${n}`;
  $: labelId = `${sid}-l`;
  $: hintId = `${sid}-h`;
  $: dot = !!(hint && hintDot && label);
  $: inlineHint = !!(hint && !dot);
  $: locked = disabled || busy;

  // Script transitions do not hear the stylesheet's reduced-motion block.
  const still = () =>
    typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The glyph that arrives turns in from a quarter-turn back and settles with a
  // small overshoot; the one leaving just fades. Both stack in the knob's one
  // grid cell, so the swap is a crossfade and never a jump. Local, as every
  // Svelte transition is: the first paint shows the glyph already there.
  function turnIn(node) {
    if (still()) return { duration: 0 };
    return {
      duration: 320,
      easing: backOut,
      css: (t, u) => `opacity: ${Math.min(1, t * 1.6)}; transform: rotate(${u * -90}deg) scale(${0.4 + 0.6 * t})`
    };
  }
  function fadeOut() {
    if (still()) return { duration: 0 };
    return { duration: 110, css: (t) => `opacity: ${t}` };
  }

  function toggle() {
    if (locked) return;
    checked = !checked;
    dispatch('change', checked);
  }
</script>

<div class="sw" class:disabled={locked}>
  <!-- El texto togglea igual que el control, como lo haría un <label for> —
       que acá no aplica porque el control es un <button role="switch">, no un
       input. El click es cortesía de puntero; el foco y el teclado siguen
       viviendo solo en el botón, así que no hay segundo tab stop. -->
  <!-- svelte-ignore a11y-no-static-element-interactions a11y-click-events-have-key-events -->
  <div class="say" on:click={toggle}>
    <span class="lbrow">
      <span class="lb" id={labelId}>{label}<slot /></span>
      {#if dot}
        <!-- El ⓘ no prende el interruptor: el clic se queda en él. -->
        <!-- svelte-ignore a11y-no-static-element-interactions a11y-click-events-have-key-events -->
        <span class="dotcell" on:click|stopPropagation><InfoDot text={hint} label={`Más información: ${label}`} /></span>
      {/if}
    </span>
    {#if inlineHint}<span class="hint" id={hintId}>{hint}</span>{/if}
  </div>

  <div class="ctl">
    {#if words}
      <span class="word" class:on={checked} aria-hidden="true">{checked ? 'Sí' : 'No'}</span>
    {/if}
    <button
      type="button"
      id={sid}
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={inlineHint ? hintId : undefined}
      aria-busy={busy || undefined}
      disabled={locked}
      class="track"
      class:on={checked}
      on:click={toggle}
      on:focus
      on:blur
    >
      <span class="knob">
        {#if busy}
          <svg class="spin" viewBox="0 0 12 12" aria-hidden="true" out:fadeOut><circle cx="6" cy="6" r="4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="18" stroke-dashoffset="6" /></svg>
        {:else if checked}
          <svg viewBox="0 0 12 12" aria-hidden="true" in:turnIn out:fadeOut><path d="M2 6.2 4.8 9 10 3.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        {:else}
          <svg viewBox="0 0 12 12" aria-hidden="true" in:turnIn out:fadeOut><rect x="3" y="5.2" width="6" height="1.6" rx=".8" fill="currentColor" /></svg>
        {/if}
      </span>
    </button>
  </div>
</div>

<style>
  .sw {
    display: flex; align-items: center; justify-content: space-between;
    gap: var(--sx-s-5); min-width: 0; padding: var(--sx-s-1) 0;
  }
  .say { display: flex; flex-direction: column; gap: 2px; min-width: 0; cursor: pointer; }
  .sw.disabled .say { cursor: not-allowed; }
  .lb { font-size: var(--sx-t-sm); color: var(--sx-ink); line-height: 1.45; }
  .lbrow { display: flex; align-items: center; gap: var(--sx-s-2); min-width: 0; }
  .dotcell { display: inline-flex; flex: none; cursor: auto; }
  .hint { font-size: var(--sx-t-xs); color: var(--sx-ink-3); line-height: 1.5; max-width: 60ch; }
  .sw.disabled .lb { color: var(--sx-ink-3); }

  .ctl { display: flex; align-items: center; gap: var(--sx-s-2); flex: none; }
  .word {
    font-size: var(--sx-t-2xs); font-weight: var(--sx-w-semi);
    letter-spacing: .07em; text-transform: uppercase;
    color: var(--sx-ink-3); min-width: 2ch; text-align: right;
  }
  .word.on { color: var(--sx-ink); }
  .word { transition: color 240ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)); }

  .track {
    position: relative; flex: none;
    width: 40px; height: 23px; padding: 2px;
    border: 1px solid var(--sx-edge);
    border-radius: var(--sx-r-pill);
    background: var(--sx-sunk);
    box-shadow: var(--sx-e-sunk);
    cursor: pointer;
    /* The fill floods in on the same clock as the knob's glide, so colour and
       position arrive together instead of the colour snapping ahead. */
    transition:
      background-color 260ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
      border-color 260ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }
  .track:hover:not(:disabled) { border-color: var(--sx-ink-3); }
  .track.on { background: var(--sx-accent); border-color: var(--sx-accent); }
  .track:disabled { cursor: not-allowed; opacity: .55; }

  .knob {
    display: grid; place-items: center;
    width: 17px; height: 17px; border-radius: var(--sx-r-pill);
    /* Ink against sunk in the off state, accent-ink against accent in the on
       state: both pairs invert with the theme on their own, so the knob is
       high-contrast on a cheap monitor in both, and neither state is «the pale
       one». */
    background: var(--sx-ink-3);
    color: var(--sx-surface);
    box-shadow: var(--sx-e-1);
    /* The travel IS the message, so it is the one thing here that moves. Under
       `prefers-reduced-motion` the transition stops and the knob simply IS in
       the other place — which still reads, because the position and the glyph
       are both doing the work. */
    transform: translateX(0);
    /* Travel and stretch ride a spring on the way home; while the track is
       held they switch to a quick ease-out (see the press below). */
    --sw-travel: 440ms var(--sx-ease-spring, cubic-bezier(.34, 1.56, .64, 1));
    --sw-stretch: 380ms var(--sx-ease-spring, cubic-bezier(.34, 1.56, .64, 1));
    transition:
      transform var(--sw-travel),
      width var(--sw-stretch),
      background-color 240ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
      color 160ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
      box-shadow 200ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }
  .track.on .knob { transform: translateX(17px); background: var(--sx-accent-ink); color: var(--sx-accent); }
  /* The squish. Held down, the knob stretches toward where it is about to go —
     rightwards when off, leftwards when on (it slides back by the same 4px it
     grows, so it never leaves the track). Width on a 17px knob inside a
     fixed-width track moves nothing else on the page. */
  .track:active:not(:disabled) .knob {
    --sw-travel: 180ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
    --sw-stretch: 160ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
    width: 21px;
  }
  .track.on:active:not(:disabled) .knob { transform: translateX(13px); }
  /* The outgoing and the incoming glyph share one cell, so they crossfade. */
  .knob svg { width: 11px; height: 11px; grid-area: 1 / 1; }
  .spin { animation: spin 800ms linear infinite; }
  @keyframes spin { to { transform: rotate(360deg); } }

  @media (hover: hover) {
    .track:hover:not(:disabled) .knob { box-shadow: var(--sx-e-2); }
  }

  @media (pointer: coarse) {
    .sw { min-height: var(--sx-touch); }
    .track { width: 52px; height: 30px; }
    .knob { width: 24px; height: 24px; }
    .knob svg { width: 14px; height: 14px; }
    .track.on .knob { transform: translateX(22px); }
    .track:active:not(:disabled) .knob { width: 29px; }
    .track.on:active:not(:disabled) .knob { transform: translateX(17px); }
    .lb { font-size: var(--sx-t-md); }
  }

  /* The travel stops and the knob simply IS in the other place; the glyph and
     the position still carry the state. No squish either — a knob that jumps
     wider under the finger is motion too. */
  @media (prefers-reduced-motion: reduce) {
    .track, .knob, .word { transition: none; }
    .spin { animation: none; }
    .track:active:not(:disabled) .knob { width: 17px; }
    .track.on:active:not(:disabled) .knob { transform: translateX(17px); }
  }
  @media (prefers-reduced-motion: reduce) and (pointer: coarse) {
    .track:active:not(:disabled) .knob { width: 24px; }
    .track.on:active:not(:disabled) .knob { transform: translateX(22px); }
  }
</style>
