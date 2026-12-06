import { useEffect, useRef } from 'react';
import { CircleAlert, X } from 'lucide-react';

/**
 * Inline alert for form problems: a title, one message or a list of issues,
 * and a dismiss button. It scrolls into view when it appears so a long form
 * never hides it below the fold.
 */
export function FormAlert({ title, items = [], onDismiss, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    ref.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [title, items]);

  return (
    <div ref={ref} className={`form-alert ${className}`} role="alert">
      <span className="form-alert__icon"><CircleAlert size={18} aria-hidden="true" /></span>
      <div className="form-alert__body">
        <strong>{title}</strong>
        {items.length === 1 && <p>{items[0]}</p>}
        {items.length > 1 && <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>}
      </div>
      {onDismiss && (
        <button type="button" className="form-alert__close" aria-label="Dismiss message" onClick={onDismiss}>
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
