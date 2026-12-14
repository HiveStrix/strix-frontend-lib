// HOW A TYPED FIGURE IS READ.
//
// Costa Rica writes «1.500.000,50»: a dot between thousands, a comma before the
// decimals. `Intl` es-CR groups with a no-break space instead, and this used to
// take its separators from there — so the dot was never a thousands separator,
// it was the decimal, and «50.000» went on the wire as fifty. The formatter is
// still what the box SHOWS; what a person TYPES is read by the rules below.
//
// The numeric keypad only has a dot, so «450000.00» has to keep meaning what it
// says. That leaves one shape with two honest readings — one dot followed by
// exactly three digits — and the rule for it is: in colones it is thousands
// (nobody types three decimals of a colón); anywhere else it stays a decimal
// and the field says how it read it. Whatever has no safe reading at all is not
// guessed: it yields no value, and the field says so.

const THOUSANDS = /^\d{1,3}(\.\d{3})+$/;
const ONE_GROUP = /^[1-9]\d{0,2}\.\d{3}$/;

const UNREADABLE = { value: '', doubt: 'invalid' };

/**
 * Reads what was typed. `value` is what goes on the wire — plain digits, a dot,
 * an optional sign, never grouped. `doubt` is '' when there is one reading,
 * 'ambiguous' when the dot was kept as a decimal but could have meant
 * thousands, and 'invalid' when there is no safe reading (then `value` is '').
 */
export function read(text, { currency = false } = {}) {
  let s = String(text ?? '')
    .replace(/\s/g, '')              // the group space, and anything pasted with it
    .replace(/[^0-9.,\-]/g, '');
  const sign = s.startsWith('-') ? '-' : '';
  s = s.replace(/-/g, '');
  if (!/\d/.test(s)) return { value: sign, doubt: '' };

  const comma = s.indexOf(',');
  if (comma !== -1) {
    const whole = s.slice(0, comma);
    const fraction = s.slice(comma + 1);
    // A dot after the comma is «350,000.00» — the other convention. Reading it
    // our way gives 350, so it is not read.
    if (/[.,]/.test(fraction)) return UNREADABLE;
    if (whole.includes('.') && !THOUSANDS.test(whole)) return UNREADABLE;
    return { value: sign + whole.replace(/\./g, '') + '.' + fraction, doubt: '' };
  }

  const dots = s.split('.').length - 1;
  if (dots === 0) return { value: sign + s, doubt: '' };
  if (dots > 1) {
    return THOUSANDS.test(s) ? { value: sign + s.replace(/\./g, ''), doubt: '' } : UNREADABLE;
  }
  if (ONE_GROUP.test(s)) {
    return currency
      ? { value: sign + s.replace('.', ''), doubt: '' }
      : { value: sign + s, doubt: 'ambiguous' };
  }
  return { value: sign + s, doubt: '' };
}

/** What goes on the wire for a typed text. */
export const canonical = (text, options) => read(text, options).value;

/**
 * The canonical value as a person edits it: no grouping, a comma before the
 * decimals. Reading it back gives the same value, whatever its decimals.
 */
export const editable = (value) => String(value ?? '').replace('.', ',');
