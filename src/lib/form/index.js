// The INPUT family: everything a person answers with.
//
// One import point, so a component can move, be renamed or be rewritten without
// touching every app in the ecosystem. Import from here — never from a file path
// inside this folder.
//
//   import { Field, Input, NumberInput, ChoiceCards } from '@strix/frontend-lib/form';
//
// HOW THEY FIT TOGETHER: Field is the wrapper. It mints the id, draws the box,
// wires label/hint/error/aria, and renders the provenance line. Every control
// below except Checkbox, Radio and Switch is that Field plus one element — which
// is why an Input, a Select and a DateInput in the same column line up without
// anybody arranging them, and why fixing the focus ring is one edit.
//
// Checkbox, Radio and Switch carry their own label beside them, so they are NOT
// wrapped in a Field. Group them with `<Field group>` and give the container
// `role="group"` (or `radiogroup`) plus `aria-labelledby={labelId}`.
export { default as Field } from './Field.svelte';
export { default as Input } from './Input.svelte';
export { default as NumberInput } from './NumberInput.svelte';
export { default as Textarea } from './Textarea.svelte';
export { default as Select } from './Select.svelte';
export { default as Combobox } from './Combobox.svelte';
// Buscar un registro relacionado cuando hay que COMPARAR antes de elegir
// (código, precio, existencia): una tabla con búsqueda, en un Dialog. Para
// elegir de una lista dentro del formulario, Combobox.
export { default as SearchPicker } from './SearchPicker.svelte';
export { default as Checkbox } from './Checkbox.svelte';
export { default as Radio } from './Radio.svelte';
export { default as Switch } from './Switch.svelte';
// `today()` travels with DateInput because the obvious way to write it —
// `new Date().toISOString().slice(0, 10)` — is the UTC day, and every hour
// after 6pm in Costa Rica that is tomorrow. `parseLocalDate` is the other half
// of that fix — the read, not the write — and Calendar and DateRange both
// import it rather than re-solving the same timezone bug.
export { default as DateInput, today, parseLocalDate } from './DateInput.svelte';
export { default as FileDrop } from './FileDrop.svelte';
// ImportPreview es la UI de `ingest.v1`: el contrato de importación de archivos
// la pide UNA vez para todo el estate («una UI de importación, no cuatro»).
// Vive al lado de FileDrop porque lo envuelve.
export { default as ImportPreview } from './ImportPreview.svelte';
export { default as ChoiceCards } from './ChoiceCards.svelte';
// A month grid, keyboard-navigable on its own (see the file for the ARIA grid
// pattern this follows), and the two-date span built on top of it plus DateInput.
export { default as Calendar } from './Calendar.svelte';
export { default as DateRange } from './DateRange.svelte';
// Field + Calendar + the top-layer popover Combobox already uses, composed
// into a writable text field with the system's own calendar as its picker —
// see the file for when this is the right call over DateInput.
export { default as DatePicker } from './DatePicker.svelte';
// El árbol organizacional del tenant, en un control. Presentacional: recibe
// los nodos, no los busca — esta librería no tiene capa de datos. El helper va
// al lado porque una pantalla que arme su propia lista tiene que poder obtener
// las mismas etiquetas.
export { default as DivisionPicker } from './DivisionPicker.svelte';
export { divisionOptions } from './divisionOptions.js';
// Señalar la casilla que falló y llevar a la persona hasta ella, igual en todo
// el sistema: `use:invalidFields={{ errors }}` en el <form>, `name` en cada
// control. `fromViolations` arma el mapa con lo que dijo el servidor. El
// argumento entero está en la cabecera de invalid.js.
export { invalidFields, focusInvalid, clearInvalid, fromViolations } from './invalid.js';
