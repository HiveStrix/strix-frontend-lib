<script context="module">
  // Ids have to be unique across every Field on the page and stable across a
  // re-render, and a Core module cannot assume it owns the document's id
  // namespace. A module-scoped counter with a private prefix is the smallest
  // thing that is true in both shapes.
  let seq = 0;
</script>

<script>
  // FIELD — the frame around every answer a person gives.
  //
  // WHY IT EXISTS: a control is the small part. What decides whether a form can
  // be filled at 6am in a yard is everything around it — what it is called, what
  // it will accept, what went wrong, how to fix it, and where the value came
  // from if the person did not type it. Written per control that is thirteen
  // slightly different answers; written once it is one.
  //
  // FOUR THINGS THIS OWNS, AND NOTHING ELSE OWNS:
  //
  //   1. THE WIRING. It mints the id, hands it to the control, and points the
  //      label, the hint and the messages at it. Nobody downstream writes an
  //      `aria-describedby` by hand, so nobody downstream gets it wrong.
  //
  //   2. THE BOX. Background, radius, elevation, hover, focus ring, invalid ring,
  //      disabled and readonly are drawn HERE, around the slot. A control only
  //      contributes its naked element and its affixes, which is why the colones
  //      sign, the units, the counter and the chevron all sit on the same line
  //      without any of them knowing about the others.
  //
  //   3. THE MESSAGE. An error names the PROBLEM and the RECOVERY — two props,
  //      not one string, because a single `error` prop is how «Fecha inválida»
  //      ships. It renders in a live region that already exists when the message
  //      appears, so a screen reader hears it instead of finding it later.
  //
  //   4. THE PROVENANCE. `origin` is the pattern Strix keeps rediscovering: a
  //      value that arrived from a plantilla, a familia, the last document, the
  //      tenant's defaults. It is not a hint and not an error; it is the answer
  //      to «¿por qué dice 180 días si yo no escribí eso?» and to «¿qué pierdo si
  //      lo cambio?». See the note above `origin` below.
  //
  //   <Field label="Código" required hint="Como aparece en la placa." let:id let:describedBy let:invalid>
  //     <input {id} aria-describedby={describedBy} aria-invalid={invalid} />
  //   </Field>
  //
  //   <Field group label="¿Cómo se le da seguimiento?" let:labelId let:describedBy>
  //     <div role="radiogroup" aria-labelledby={labelId} aria-describedby={describedBy}>…</div>
  //   </Field>
  //
  // WHEN NOT TO USE IT: for a control that is its own label — a Switch in a
  // settings row, a Checkbox with its text beside it. Those carry their own
  // label and a Field around them would name the same thing twice.
  //
  // POR QUÉ ESTE ARCHIVO IMPORTA DE `shell`. `Field` no importaba de otra
  // familia; `hintDot` agrega la primera arista, hacia `shell/InfoDot.svelte`.
  // Es deliberada y de la misma clase que las que `nav` ya documenta: InfoDot
  // (como Tooltip) es una «reparación» compartida, la pieza que premia una
  // etiqueta escueta guardando su explicación en un ⓘ en vez de un párrafo.
  // Un formulario es precisamente donde vive la prosa que este sistema quiere
  // achicar, así que la ayuda del campo pudiendo ser un punto es exactamente
  // lo que corresponde reusar acá, no reimplementar.
  import { createEventDispatcher } from 'svelte';
  import { cubicOut } from 'svelte/easing';
  import InfoDot from '../shell/InfoDot.svelte';

  /** The name of the answer. Sentence case, no colon — the box is the colon. */
  export let label = '';
  /** What the field will accept, said BEFORE it is filled. Never the error. */
  export let hint = '';
  /** Colapsa `hint` en un ⓘ junto a la etiqueta, en vez de un párrafo bajo
   *  ella — premia una etiqueta escueta sin perder la ayuda. Sólo aplica si
   *  hay `label`; sin etiqueta a la que pegarse, `hint` cae al párrafo de
   *  siempre y esta prop no hace nada. */
  export let hintDot = false;
  /** The problem, in the person's words. «El código ya lo tiene BAT004.» */
  export let error = '';
  /** The recovery, in the same breath. Without this an error is half the help. */
  export let fix = '';
  /** Advisory: worth reading, does not block. Loses to `error` when both exist. */
  export let warning = '';
  /** Mark the minority. If almost everything is required, mark `optional` instead. */
  export let required = false;
  export let optional = false;
  export let disabled = false;
  export let readonly = false;
  /** false ⇒ no box. For a control that draws its own surface: cards, a dropzone. */
  export let frame = true;
  /**
   * true ⇒ el PELDAÑO COMPACTO (~32px) de las dos alturas del sistema. La caja
   * cómoda (~40px) es para formularios de pocos campos; `dense` es para los de
   * alta frecuencia —una tabla de líneas, cargar comprobante tras comprobante—
   * donde el aire de la cómoda desperdicia pantalla. Encoge la caja, la etiqueta
   * y la fila del mensaje, pero NO el radio: sigue en `--sx-r-2` (12px), porque
   * la densidad no se paga con esquinas duras. Los consumidores (Input, Select,
   * NumberInput, Textarea, Combobox) reenvían este prop tal cual.
   */
  export let dense = false;
  /**
   * true ⇒ the label stops being a `<label for>` and becomes a NAME: a plain
   * span with an id. A radiogroup and a checkbox group are labelled by
   * `aria-labelledby`, never by `for`, because there is no single control to
   * point at. Wire it with the `labelId` slot prop.
   */
  export let group = false;
  /** Force an id when something outside has to point at the control. */
  export let id = '';
  /**
   * true ⇒ la etiqueta sigue siendo el `<label for>` del control —su nombre
   * accesible— pero no se dibuja. Para el campo cuyo rótulo ya está a la vista
   * en otro lado: la columna «Contado» de un conteo, una celda de una tabla de
   * líneas. Sin esto, esos campos quedaban sin nombre para un lector de
   * pantalla. El ⓘ de `hintDot` no se muestra: no tiene a qué pegarse.
   */
  export let labelHidden = false;
  /**
   * El nombre de la casilla para `invalidFields` (ver invalid.js): sale como
   * `data-field` en la raíz. Es el campo tal como lo nombra el payload
   * —`code`, `lines[2].quantity`—; los controles de la familia reenvían acá su
   * `name`. Sin nombre, la casilla no participa y nada cambia.
   */
  export let name = undefined;

  /**
   * Where the value came from, if the person did not type it: «la plantilla
   * "Batidoras eléctricas"», «la última salida». Shown as a quiet line under the
   * box. Set `changed` when the person overrides it and the line flips: it says
   * the value is now local, and offers the way back — naming what it would go
   * back TO, because «restablecer» without the old value is a dare, not an offer.
   */
  export let origin = '';
  export let originValue = '';
  export let changed = false;

  const dispatch = createEventDispatcher();
  const n = ++seq;

  $: fid = id || `sxf${n}`;
  $: labelId = `${fid}-l`;
  $: hintId = `${fid}-h`;
  $: msgId = `${fid}-m`;
  $: originId = `${fid}-o`;

  // LO QUE `invalidFields` EMPUJA. La acción vive en el <form> y no conoce
  // componentes: le habla a la casilla con un evento del DOM, `sxinvalid`, y
  // el Field lo pinta en su renglón de siempre. La prop `error` gana: quien ya
  // pasa su mensaje sigue viendo el suyo.
  let pushed = '';
  function onPushed(e) {
    pushed = e.detail?.message ?? '';
    if (e.detail) e.detail.handled = true;
  }
  $: problem = error || pushed;

  $: invalid = !!problem;
  $: message = problem || warning;
  // `hintDot` sólo se activa con una etiqueta a la que pegar el punto; sin
  // ella, la ayuda vuelve al párrafo inline (y a `aria-describedby`). Cuando el
  // punto SÍ se muestra, la explicación la carga el InfoDot —su propio tooltip
  // la pone como descripción de su botón—, así que el párrafo no se dibuja y no
  // hay `hintId` al que apuntar: el input queda escueto y la ayuda vive a un
  // gesto, en el ⓘ de al lado, que es el objetivo de la prop.
  $: showHintDot = !!(hint && hintDot && label && !labelHidden);
  $: showInlineHint = !!(hint && !showHintDot);
  // undefined, never '': an empty aria-describedby points at nothing and some
  // screen readers read the field name twice trying.
  $: describedBy =
    [showInlineHint && hintId, message && msgId, origin && originId].filter(Boolean).join(' ') || undefined;

  // A message ARRIVES: it drops the last few pixels out from under the box it
  // is about, instead of being stamped below it. Local, so a form that loads
  // already holding an error shows it in place. Script transitions do not hear
  // the stylesheet's reduced-motion block, so this one asks.
  function arrive() {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return { duration: 0 };
    }
    return {
      duration: 240,
      easing: cubicOut,
      css: (t, u) => `opacity: ${t}; transform: translateY(${u * -4}px)`
    };
  }
</script>

<div
  class="field" class:disabled class:no-frame={!frame} class:dense
  data-field-box
  data-field={name || undefined}
  data-field-control={name ? fid : undefined}
  on:sxinvalid={onPushed}
>
  {#if label}
    <!-- `data-field-skip`: el ⓘ y la acción de la cabecera no son el control;
         el foco de una casilla inválida no cae en ellos. -->
    <div class="head" class:sr={labelHidden} data-field-skip>
      <span class="lblwrap">
        <svelte:element
          this={group ? 'span' : 'label'}
          class="lbl sx-cap"
          class:tap={!group}
          id={labelId}
          for={group ? undefined : fid}
        >
          {label}
          {#if required}<span class="req" aria-hidden="true">*</span><span class="sr">, obligatorio</span>{/if}
          {#if optional && !required}<span class="opt">opcional</span>{/if}
        </svelte:element>
        <!-- El punto va FUERA del <label>, como hermano: un control interactivo
             dentro de un <label> hereda su clic (tocar el punto activaría el
             campo). Junto a la etiqueta, no adentro. -->
        {#if showHintDot}<InfoDot text={hint} label={`Más información: ${label}`} />{/if}
      </span>
      {#if $$slots.action}<span class="act"><slot name="action" /></span>{/if}
    </div>
  {/if}

  {#if showInlineHint}<p class="hint" id={hintId}>{hint}</p>{/if}

  <!-- `id` is the COMPUTED one, never the raw prop: a caller that passed nothing
       must still get a real id, and every consumer writes `let:id`. -->
  {#if frame}
    <div class="frame" class:invalid class:disabled class:readonly>
      <slot id={fid} {labelId} {describedBy} {invalid} />
    </div>
  {:else}
    <slot id={fid} {labelId} {describedBy} {invalid} />
  {/if}

  <div class="foot">
    <!-- Always in the DOM, empty most of the time: a live region that appears
         at the same moment as its text is a live region nobody hears. -->
    <div class="msgs" id={msgId} aria-live="polite">
      {#if problem}
        <p class="msg bad" in:arrive>
          <svg class="mk" viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="1.5" fill="currentColor" /></svg>
          <span class="txt"><b class="prob">{problem}</b>{#if fix}{' '}{fix}{/if}</span>
        </p>
      {:else if warning}
        <p class="msg warn" in:arrive>
          <svg class="mk" viewBox="0 0 12 12" aria-hidden="true"><path d="M6 .8 11.6 10.8H.4z" fill="currentColor" /></svg>
          <span class="txt"><b class="prob">{warning}</b>{#if fix}{' '}{fix}{/if}</span>
        </p>
      {/if}
    </div>
    <!-- The same props reach the meta slot: a counter and a date echo both need
         an id of their own to be pointed at, and a named slot only sees what is
         handed to IT. -->
    {#if $$slots.meta}<div class="meta"><slot name="meta" id={fid} {describedBy} {invalid} /></div>{/if}
  </div>

  {#if origin}
    <p class="origin" class:changed id={originId}>
      {#if changed}
        <svg class="mk" viewBox="0 0 12 12" aria-hidden="true"><path d="M8.6 1.2 10.8 3.4 4.4 9.8 1.4 10.6 2.2 7.6z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" /></svg>
        <span class="txt">Cambiado solo aquí.</span>
        <button type="button" class="revert" on:click={() => dispatch('revert')}>
          Volver a {originValue || 'lo heredado'}
        </button>
      {:else}
        <svg class="mk" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 2.2h3.2a2.6 2.6 0 0 1 2.6 2.6V10M5.4 7.6 7.8 10l2.4-2.4" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <span class="txt">Heredado de {origin}.</span>
      {/if}
    </p>
  {/if}
</div>

<style>
  /* No `gap` anywhere in here on purpose: an empty live region would still cost
     a row of space on every field on the screen. Each part carries its own
     margin, so the parts that are not there cost nothing. */
  .field { position: relative; display: block; min-width: 0; }

  .head {
    display: flex; align-items: baseline; justify-content: space-between;
    gap: var(--sx-s-3); margin-bottom: var(--sx-s-2);
  }

  /* The caption register, one shade darker than a caption. A label on a chart is
     read once; a label on a field is read while somebody is deciding what to
     type into it, and ink-3 at 11px is not enough contrast for that job. */
  /* Etiqueta + su punto de ayuda, agrupados a la izquierda del `.head` para
     que `justify-content: space-between` empuje sólo el slot de acción a la
     derecha. El punto se centra con la mayúscula de la etiqueta. */
  .lblwrap { display: inline-flex; align-items: center; gap: var(--sx-s-2); min-width: 0; }
  .lbl { display: inline-flex; align-items: baseline; gap: var(--sx-s-1); color: var(--sx-ink-2); min-width: 0; }
  .tap { cursor: pointer; }
  .field.disabled .lbl { color: var(--sx-ink-3); }

  /* A shape, not only a colour: the asterisk survives a monochrome screen. */
  .req { color: var(--sx-critical); font-weight: var(--sx-w-bold); }
  .opt {
    text-transform: none; letter-spacing: 0;
    font-weight: var(--sx-w-normal); color: var(--sx-ink-3);
  }
  .act { display: inline-flex; align-items: center; gap: var(--sx-s-2); flex: none; }

  .hint {
    margin: 0 0 var(--sx-s-2); font-size: var(--sx-t-xs);
    color: var(--sx-ink-3); line-height: 1.55; max-width: 64ch;
  }

  /* ── The box ─────────────────────────────────────────────────────────────
     TALLADO Y SUAVE (v0.12). La caja se lee por el tallado —el pozo
     (--sx-field) y su sombra interna (--sx-e-field)—, no por una raya. Hasta la
     v0.11 llevaba además el borde pleno de 3:1 (--sx-edge), y esa raya gris
     dura alrededor de una pieza blanda era lo «tosco» que reportó el producto.
     Ahora el filo en reposo es tenue (--sx-field-edge) y el límite a 3:1 llega
     cuando importa: bajo el puntero, con el foco y con el error.

     EL FOCO ES UN HALO DEL ACENTO, no el anillo de tinta de 2 px: el filo pasa a
     --sx-focus (el acento del módulo oscurecido con la tinta, medido a 3:1
     contra el campo y la tarjeta — ése es el indicador), se engrosa a 2 px con
     una sombra de 1 px pegada al borde, y alrededor se abre un resplandor de
     3 px (--sx-focus-halo), que es la parte blanda. Todo en `box-shadow`, que
     se interpola: el halo CRECE en vez de aparecer.

     Cada token nuevo trae su fallback a lo de la v0.11, por si un anfitrión
     trae tokens viejos. */
  .frame {
    /* Propio, no del anfitrión: un core cuyo reset `*` Svelte acota a sus
       propios elementos no llega acá, y la caja medía 58px en vez de 40. */
    box-sizing: border-box;
    position: relative;
    display: flex; align-items: stretch; gap: var(--sx-s-2);
    min-height: var(--sx-s-10);
    padding: var(--sx-s-2) var(--sx-s-3);
    /* El relleno y la elevación son perillas —--sx-field y --sx-e-field— para
       que la decisión viva en tokens.js y no repetida en cada control. */
    background: var(--sx-field);
    border: 1px solid var(--sx-field-edge, var(--sx-edge));
    border-radius: var(--sx-r-2);
    box-shadow: var(--sx-e-field), 0 0 0 0 transparent, 0 0 0 0 transparent;
    color: var(--sx-ink);
    outline: none;
    transition: border-color 200ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
                box-shadow 240ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1)),
                background 200ms var(--sx-ease-out, cubic-bezier(.16, 1, .3, 1));
  }
  .frame:hover:not(.disabled):not(.readonly) { border-color: var(--sx-edge); }

  /* focus-WITHIN, not focus-visible: a text box that was clicked into still has
     to show where the caret went. Drawn on the box rather than on the naked
     input inside it. Las tres capas de `box-shadow` son siempre tres —en
     reposo, dos transparentes de 0 px— para que el navegador interpole capa
     por capa y el halo se abra en vez de estamparse. */
  .frame:focus-within {
    border-color: var(--sx-focus, var(--sx-ink));
    box-shadow: var(--sx-e-field),
                0 0 0 1px var(--sx-focus, var(--sx-ink)),
                0 0 0 4px var(--sx-focus-halo, transparent);
  }

  /* The ring is the second signal; the word underneath is the first. Con el
     foco adentro el error conserva su color y suma su propio halo: un campo
     inválido con el cursor sigue diciendo las dos cosas. */
  .frame.invalid {
    border-color: var(--sx-critical);
    box-shadow: var(--sx-e-field), 0 0 0 1px var(--sx-critical), 0 0 0 0 transparent;
  }
  .frame.invalid:focus-within {
    box-shadow: var(--sx-e-field),
                0 0 0 1px var(--sx-critical),
                0 0 0 4px color-mix(in srgb, var(--sx-critical) 20%, transparent);
  }
  /* --sx-edge, y no el filo suave: un campo apagado ya perdió el tallado (sin
     sombra, sobre el pozo), así que el borde es lo único que le queda para
     seguir leyéndose como un control. Ver Radio.svelte para los números. */
  .frame.disabled { background: var(--sx-sunk); border-color: var(--sx-edge); box-shadow: none; color: var(--sx-ink-3); }
  .frame.readonly { background: var(--sx-sunk); box-shadow: none; }

  /* Colores forzados (Windows de alto contraste) no pinta `box-shadow`: sin
     esto el foco sería invisible. Ahí vuelve el contorno de siempre. */
  @media (forced-colors: active) {
    .frame:focus-within { outline: 2px solid Highlight; outline-offset: 2px; }
  }

  /* The native form controls the slot drops in here. Scoped to this component,
     so it works inside a shadow root where a global reset would not. */
  .frame :global(input),
  .frame :global(select),
  .frame :global(textarea) {
    flex: 1 1 auto; min-width: 0; width: 100%;
    margin: 0; padding: 0; border: 0; background: none; outline: none;
    font: inherit; font-size: var(--sx-t-md); line-height: 1.45; color: inherit;
  }
  .frame :global(input)::placeholder,
  .frame :global(textarea)::placeholder { color: var(--sx-ink-placeholder, var(--sx-ink-3)); opacity: 1; }
  /* iOS greys a disabled control on its own and ignores `color`; without the
     fill-color the text drops below any contrast the theme promised. */
  .frame :global(input):disabled,
  .frame :global(select):disabled,
  .frame :global(textarea):disabled {
    cursor: not-allowed; color: var(--sx-ink-3);
    -webkit-text-fill-color: var(--sx-ink-3); opacity: 1;
  }
  /* Chrome and Firefox draw the date picker, the select popup and the
     scrollbars from `color-scheme`, not from our tokens. Until the token set
     ships a `--sx-scheme`, this is the honest approximation — and it only
     reaches the document DOM, never a shadow root. */
  :global([data-sx-theme='dark']) .frame,
  :global(.sx-dark) .frame { color-scheme: dark; }

  /* ── El peldaño COMPACTO ─────────────────────────────────────────────────
     Encoge caja, etiqueta y fila del mensaje; conserva el radio r-2 y el mismo
     anillo de foco. La caja baja de --sx-s-10 (40px) a --sx-s-8 (32px). */
  .field.dense .head { margin-bottom: var(--sx-s-1); }
  .field.dense .hint { margin-bottom: var(--sx-s-1); font-size: var(--sx-t-2xs); }
  .field.dense .frame { min-height: var(--sx-s-8); padding: var(--sx-s-1) var(--sx-s-2); }
  .field.dense .frame :global(input),
  .field.dense .frame :global(select),
  .field.dense .frame :global(textarea) { font-size: var(--sx-t-sm); line-height: 1.35; }
  .field.dense .foot .msg { font-size: var(--sx-t-2xs); }

  /* ── What it says afterwards ────────────────────────────────────────────── */
  .foot { display: flex; align-items: baseline; justify-content: space-between; gap: var(--sx-s-3); flex-wrap: wrap; }
  .msgs { flex: 1 1 16ch; min-width: 0; }
  /* No margin of its own: a slot that is forwarded but empty must cost nothing,
     so whatever is dropped in here carries its own spacing.

     `flex: 0 1 auto` y NO `none`: con `none` la meta no podía encoger y se
     salía por la derecha del campo. Visto en el formulario de compra —la
     leyenda relativa del DateInput, «sábado, 12 de septiembre de 2026 · hoy»,
     238px en una columna de 204— cortada contra el borde. No crece (toma su
     ancho natural, que es lo que `none` quería) pero cede cuando no cabe, y
     `min-width: 0` le permite partir en la palabra. */
  .meta { flex: 0 1 auto; min-width: 0; }

  .msg {
    display: flex; align-items: flex-start; gap: var(--sx-s-2);
    margin: var(--sx-s-2) 0 0; font-size: var(--sx-t-xs);
    line-height: 1.5; max-width: 64ch;
  }
  .msg .mk { flex: none; width: 10px; height: 10px; margin-top: var(--sx-s-1); }
  .txt { color: var(--sx-ink-2); min-width: 0; }
  .prob { font-weight: var(--sx-w-semi); }
  .bad .mk, .bad .prob { color: var(--sx-critical); }
  .warn .mk, .warn .prob { color: var(--sx-attention); }

  /* ── Where the value came from ──────────────────────────────────────────── */
  .origin {
    display: flex; align-items: flex-start; flex-wrap: wrap;
    gap: var(--sx-s-1) var(--sx-s-2); margin: var(--sx-s-2) 0 0;
    font-size: var(--sx-t-xs); line-height: 1.5; color: var(--sx-ink-3);
  }
  .origin .mk { flex: none; width: 11px; height: 11px; margin-top: 3px; }
  .origin .txt { color: inherit; }
  /* Inheriting is the calm default, so it is neutral. Diverging from the
     plantilla is a real state somebody may have to explain later, so it is the
     one informational tone the system has — with its own glyph and its own word,
     never the colour alone. */
  .origin.changed { color: var(--sx-info); }

  .revert {
    position: relative;
    background: none; border: 0; padding: 0; margin: 0; cursor: pointer;
    font: inherit; font-size: var(--sx-t-xs); font-weight: var(--sx-w-semi);
    color: var(--sx-ink); text-decoration: underline; text-underline-offset: 3px;
  }
  .revert:hover { color: var(--sx-accent); }

  .sr {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0;
  }

  /* A tablet in landscape is 1024px wide and is still poked with a thumb, so
     this keys on the pointer and never on the width. 16px is not a design size —
     it is the threshold below which iOS zooms the whole page on focus, which in
     a Core module means zooming the Shell around it. */
  @media (pointer: coarse) {
    .frame { min-height: var(--sx-touch); }
    .frame :global(input),
    .frame :global(select),
    .frame :global(textarea) { font-size: 16px; }
    .revert::after { content: ''; position: absolute; inset: -12px -8px; }
  }

  /* The ring is simply there on focus. */
  @media (prefers-reduced-motion: reduce) {
    .frame { transition: none; }
  }
</style>
