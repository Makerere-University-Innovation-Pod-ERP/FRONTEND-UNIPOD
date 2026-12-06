import { ArrowLeft, LayoutDashboard, LockKeyhole, ShieldAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import './AccessRestricted.css';

/**
 * Shown in place of a route the signed-in account's roles do not allow.
 * Purely presentational: the route guard decides when to render it.
 */
export function AccessRestricted({ label }) {
  const navigate = useNavigate();

  return (
    <div className="access-restricted" role="region" aria-labelledby="access-restricted-title">
      <div className="access-restricted-card">
        <span className="access-restricted-glow" aria-hidden="true" />

        <div className="access-restricted-emblem" aria-hidden="true">
          <span className="access-restricted-ripple" />
          <span className="access-restricted-ripple" />
          <span className="access-restricted-ripple" />
          <span className="access-restricted-ring" />
          <span className="access-restricted-lock">
            <LockKeyhole size={34} strokeWidth={2.1} />
          </span>
          <span className="access-restricted-spark" />
          <span className="access-restricted-spark" />
          <span className="access-restricted-spark" />
        </div>

        <p className="eyebrow access-restricted-eyebrow">
          <ShieldAlert size={13} aria-hidden="true" />
          ACCESS RESTRICTED
        </p>
        <h1 id="access-restricted-title">{label}</h1>
        <p className="access-restricted-hint">
          This area is limited to specific roles. If you think you should have access,
          contact your administrator.
        </p>

        <div className="access-restricted-actions">
          <button type="button" className="btn btn-outline" onClick={() => navigate(-1)}>
            <ArrowLeft size={15} aria-hidden="true" />
            Go back
          </button>
          <Link className="btn btn-primary" to="/">
            <LayoutDashboard size={15} aria-hidden="true" />
            Back to dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
