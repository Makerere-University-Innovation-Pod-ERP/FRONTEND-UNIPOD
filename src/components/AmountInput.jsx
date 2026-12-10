/**
 * Whole-number amount field that shows thousands separators while typing
 * (300000 -> 300,000). onChange receives an event-like object whose
 * target.value is the plain digit string, so existing handlers keep working.
 */
export function AmountInput({ value, onChange, ...props }) {
  const digits = String(value ?? '').replace(/\D/g, '');
  const display = digits ? Number(digits).toLocaleString('en-US') : '';

  return (
    <input
      {...props}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={display}
      onChange={(event) => {
        const next = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
        onChange?.({ target: { type: 'text', value: next } });
      }}
    />
  );
}
