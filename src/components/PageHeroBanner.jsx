import { Sparkles } from 'lucide-react';
import '../pages/notifications.css';
import './PageHeroBanner.css';

/**
 * Shared dark-green editorial hero banner (matching User Management & Notifications)
 * used across Reception and Coordinator screens.
 */
export function PageHeroBanner({
  id,
  className = '',
  eyebrow,
  title,
  description,
  metaPrimary,
  metaSecondary,
  actions = null,
  icon: Icon,
  statValue,
  statLabel,
  statIcon: StatIcon = Sparkles,
}) {
  const classes = ['inbox-hero', 'page-hero-banner', className].filter(Boolean).join(' ');

  return (
    <section className={classes} aria-labelledby={id}>
      <div className="inbox-hero-copy">
        <p className="inbox-eyebrow">
          <Sparkles size={13} aria-hidden="true" /> {eyebrow}
        </p>
        <h1 id={id}>{title}</h1>
        {description && <p className="inbox-hero-description">{description}</p>}
        {(metaPrimary || metaSecondary) && (
          <div className="inbox-hero-meta">
            {metaPrimary && <span><i aria-hidden="true" /> {metaPrimary}</span>}
            {metaSecondary && <span>{metaSecondary}</span>}
          </div>
        )}
        {actions && <div className="inbox-hero-actions">{actions}</div>}
      </div>
      <div className="inbox-hero-art" aria-hidden="true">
        <div className="inbox-orbit inbox-orbit-one" />
        <div className="inbox-orbit inbox-orbit-two" />
        {Icon && (
          <div className="inbox-hero-bell">
            <Icon size={30} strokeWidth={1.5} />
          </div>
        )}
        {(statValue !== undefined || statLabel) && (
          <div className="inbox-float-card">
            <span className="inbox-float-icon"><StatIcon size={14} /></span>
            <span>
              <b>{statValue}</b>
              {statLabel && <small>{statLabel}</small>}
            </span>
          </div>
        )}
        <span className="inbox-spark inbox-spark-one">✦</span>
        <span className="inbox-spark inbox-spark-two">✧</span>
      </div>
    </section>
  );
}
