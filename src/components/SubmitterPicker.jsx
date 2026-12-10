import { useId, useState } from 'react';
import { Search, UserRound, X } from 'lucide-react';
import { useSubmitterSearch } from '@/hooks/useSubmitters';
import { submitterLabel } from '@/services/submitters';
import './SubmitterPicker.css';

function detail(submitter) {
  return [submitter.studentNumber, submitter.email].filter(Boolean).join(' · ');
}

/**
 * Picks a real submitter account. `value` is the chosen submitter summary (or null);
 * `onChange` receives the summary, or null when cleared. Pass `exclude` ids to hide ones already chosen.
 */
export function SubmitterPicker({ token, value, onChange, id, label, placeholder = 'Search by name, email or student number', invalid, exclude = [] }) {
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const search = useSubmitterSearch(token, text, open);
  const results = (search.data ?? []).filter((submitter) => !exclude.includes(submitter.id));

  if (value) {
    return (
      <div className="submitter-picker is-selected" data-testid="submitter-picked">
        <span className="submitter-picker__avatar" aria-hidden="true"><UserRound size={16} /></span>
        <span className="submitter-picker__chosen">
          <b>{submitterLabel(value)}</b>
          <small>{detail(value)}</small>
        </span>
        <button type="button" className="submitter-picker__clear" aria-label={`Remove ${submitterLabel(value)}`} onClick={() => onChange(null)}>
          <X size={14} aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="submitter-picker">
      <div className="submitter-picker__field">
        <Search size={15} aria-hidden="true" />
        <input
          id={id}
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={open}
          aria-controls={listId}
          aria-invalid={invalid || undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onChange={(event) => { setText(event.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
      </div>
      {open && (
        <ul className="submitter-picker__list" id={listId} role="listbox">
          {search.isPending && <li className="submitter-picker__note">Searching…</li>}
          {search.isError && <li className="submitter-picker__note">Could not search submitters.</li>}
          {search.isSuccess && results.length === 0 && (
            <li className="submitter-picker__note">No matching submitter accounts. They need to sign up first.</li>
          )}
          {results.map((submitter) => (
            <li key={submitter.id} role="option" aria-selected="false">
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => { onChange(submitter); setText(''); setOpen(false); }}
              >
                <b>{submitterLabel(submitter)}</b>
                <small>{detail(submitter)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
