/**
 * Shared live-page heading. Telecoms and Textile each had their own
 * byte-identical copy (telecoms/shared.jsx, textile/shared.jsx) — this is
 * the one definition both now re-export. CNC keeps its own variant (a fixed
 * eyebrow instead of a prop) rather than being forced onto this shape.
 */
export function PageHeading({ eyebrow, title, intro, children }) {
  return (
    <div className="live-page-heading">
      <div>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        {intro && <p>{intro}</p>}
      </div>
      {children && <div className="heading-actions">{children}</div>}
    </div>
  );
}
