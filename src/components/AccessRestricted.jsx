export function AccessRestricted({ label }) {
  return (
    <div className="live-panel not-found-live" role="alert">
      <p className="eyebrow">ACCESS RESTRICTED</p>
      <h1>{label}</h1>
    </div>
  );
}
