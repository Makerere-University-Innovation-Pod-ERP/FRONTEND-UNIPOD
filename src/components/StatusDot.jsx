/**
 * Shared status pill. Each domain had its own byte-identical copy
 * the one definition every domain's shared.jsx now re-exports.
 */
export function StatusDot({ tone, children }) {
  return (
    <span className={`tx-status tx-${tone}`}>
      <i aria-hidden="true" />
      {children}
    </span>
  );
}
