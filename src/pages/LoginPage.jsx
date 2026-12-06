import { useState } from 'react';
import { ArrowRight, LoaderCircle, LockKeyhole } from 'lucide-react';
import { backendApi } from '@/services/backend-api';
import { applyDepartmentRoles, createSession, saveSession } from '@/lib/auth';

const MOCK_MODE = import.meta.env.VITE_ENABLE_MOCKS === 'true';

async function withResolvedDepartments(rawSession) {
  try {
    const profile = await backendApi.me(rawSession.accessToken);
    return applyDepartmentRoles(rawSession, profile?.departments);
  } catch {
    return rawSession;
  }
}

export function LoginPage({ onLogin, onCreateAccount }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function performLogin(loginEmail, loginPassword) {
    setError('');
    setBusy(true);
    try {
      const rawSession = createSession(await backendApi.login(loginEmail.trim(), loginPassword));
      const session = await withResolvedDepartments(rawSession);
      saveSession(session);
      onLogin(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    void performLogin(email, password);
  }

  return (
    <main className="login-screen">
      <section className="login-panel">
        <div className="login-card">
          <div className="login-brand">
            <img src="/mak-crest.png" alt="Makerere University" className="brand-crest" />
            <div><b>TELECOMS ERP</b><small>Makerere University · UniPod</small></div>
          </div>
          <p className="eyebrow">TELECOMS OPERATIONS · DOMAIN 6</p>
          <h1>Welcome back.</h1>
          <p className="login-intro">Sign in with your MUTIC / UniPod credentials to manage RF &amp; IoT service requests, lab booking, equipment lending, bootcamps and parts inventory.</p>
          <form className="api-form" onSubmit={submit}>
            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              autoComplete="username"
              type="text"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder={MOCK_MODE ? 'telecoms@unipod.test' : 'name@unipod.org'}
            />
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              autoComplete="current-password"
              type="password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            {error && <div className="api-error" role="alert">{error}</div>}
            <button className="btn btn-primary login-submit" type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="spin" size={16} /> : <LockKeyhole size={15} />}
              {busy ? 'Signing in…' : 'Sign in'}
              {!busy && <ArrowRight size={15} />}
            </button>
          </form>
          {onCreateAccount ? (
            <p className="login-footnote">
              New here? <button type="button" className="btn btn-outline" onClick={onCreateAccount}>Create an account</button>
            </p>
          ) : (
            <p className="login-footnote">
              {MOCK_MODE
                ? <>Mock Telecoms account: <code>telecoms@unipod.test</code> / <code>password</code></>
                : 'Access is issued by the MUTIC / UniPod administrator.'}
            </p>
          )}
        </div>
      </section>
      <aside className="login-hero" aria-hidden="true">
        <img src="/login-hero.jpg" alt="" />
        <div className="login-hero-caption">
          <p className="eyebrow">MUTIC · UNIPOD TELECOMS</p>
          <p>RF spectrum analysis, antenna prototyping, IoT circuits and technical skilling.</p>
        </div>
      </aside>
    </main>
  );
}
