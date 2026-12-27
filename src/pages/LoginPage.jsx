import { useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Eye, EyeOff, Fingerprint, LoaderCircle, LockKeyhole, Mail } from 'lucide-react';
import { backendApi } from '@/services/backend-api';
import { applyDepartmentRoles, createSession, saveSession } from '@/lib/auth';
import { getPasskeyAssertion } from '@/lib/passkeys';

// A real DEPARTMENT_COORDINATOR's token carries no department of its own — GET /me resolves
// their sector membership into department codes server-side. Mock accounts never carry
// ROLE_DEPARTMENT_COORDINATOR, so this never fires against mocked logins. A failure here (the
// lookup itself, not login) is not worth blocking sign-in over: the session still works, just
// without the extra per-domain role literal applyDepartmentRoles would have added.
async function withResolvedDepartments(session) {
  if (!session.roles.includes('ROLE_DEPARTMENT_COORDINATOR')) return session;
  try {
    const me = await backendApi.me(session.accessToken);
    return applyDepartmentRoles(session, me.departments);
  } catch {
    return session;
  }
}

export function LoginPage({ onLogin, onCreateAccount }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [resetCode, setResetCode] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetDone, setResetDone] = useState(false);
  const passwordInput = useRef(null);

  function handleEmailKeyDown(event) {
    if (event.key !== 'Enter' || password.trim() || !event.currentTarget.checkValidity()) return;
    event.preventDefault();
    passwordInput.current?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const session = await withResolvedDepartments(
        createSession(await backendApi.login(email.trim(), password), email.trim()),
      );
      saveSession(session);
      onLogin(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in.');
    } finally {
      setBusy(false);
    }
  }

  async function signInWithPasskey() {
    setError('');
    setBusy(true);
    try {
      const challenge = await backendApi.passkeyAuthenticationOptions();
      const credential = await getPasskeyAssertion(challenge.options);
      const response = await backendApi.finishPasskeyAuthentication({
        challengeId: challenge.challengeId,
        credential,
      });
      const session = await withResolvedDepartments(createSession(response, email.trim()));
      saveSession(session);
      onLogin(session);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in with a passkey.');
    } finally {
      setBusy(false);
    }
  }

  async function requestPasswordReset(event) {
    event.preventDefault();
    setResetError('');
    setResetBusy(true);
    try {
      await backendApi.forgotPassword(email.trim());
      setResetSent(true);
    } catch (reason) {
      setResetError(reason instanceof Error ? reason.message : 'Could not request a password reset.');
    } finally {
      setResetBusy(false);
    }
  }

  async function finishPasswordReset(event) {
    event.preventDefault();
    setResetError('');
    setResetBusy(true);
    try {
      await backendApi.resetPassword({ email: email.trim(), code: resetCode.trim(), newPassword: resetPassword });
      setResetDone(true);
      setResetCode('');
      setResetPassword('');
      setPassword('');
    } catch (reason) {
      setResetError(reason instanceof Error ? reason.message : 'Could not reset the password.');
    } finally {
      setResetBusy(false);
    }
  }

  function returnToSignIn() {
    setShowForgotPassword(false);
    setResetSent(false);
    setResetDone(false);
    setResetCode('');
    setResetPassword('');
    setResetError('');
  }

  return (
    <main className={`login-screen login-screen--framed${showForgotPassword ? ' login-screen--forgot-password' : ''}`}>
      <div className="login-window">
        <section className="login-panel">
          <div className="login-card">
            <div className="login-brand">
              <img className="brand-logo" src="/unipod-logo.png" alt="Makerere University and UniPod logo" />
              <div><b>MUTIC ERP</b></div>
            </div>
            {showForgotPassword ? (
              <>
                <p className="eyebrow">ACCOUNT RECOVERY</p>
                <h1>Forgot password?</h1>
                <p className="login-intro">Enter your email address and we’ll email you a 6-digit code if an account exists.</p>
                {resetDone ? (
                  <div className="login-reset-notice" role="status">
                    <b>Password changed</b>
                    <p>Sign in with your new password.</p>
                  </div>
                ) : resetSent ? (
                  <form className="api-form" onSubmit={finishPasswordReset}>
                    <div className="login-reset-notice" role="status">
                      <b>Check your inbox</b>
                      <p>If an account exists for that email, a 6-digit code is on its way. It works once and expires in 10 minutes.</p>
                    </div>
                    <label htmlFor="reset-code">6-digit code</label>
                    <input
                      id="reset-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      required
                      pattern="\d{6}"
                      maxLength={6}
                      value={resetCode}
                      autoFocus
                      onChange={(event) => setResetCode(event.target.value.replace(/\D/g, ''))}
                    />
                    <label htmlFor="reset-new-password">New password</label>
                    <input
                      id="reset-new-password"
                      type="password"
                      autoComplete="new-password"
                      required
                      minLength={12}
                      maxLength={72}
                      value={resetPassword}
                      onChange={(event) => setResetPassword(event.target.value)}
                    />
                    <small className="login-hint">At least 12 characters.</small>
                    {resetError && <div className="api-error" role="alert">{resetError}</div>}
                    <button className="btn btn-primary login-submit" type="submit" disabled={resetBusy}>
                      {resetBusy ? <LoaderCircle className="spin" size={16} /> : <LockKeyhole size={15} />}
                      {resetBusy ? 'Saving…' : 'Set new password'}
                      {!resetBusy && <ArrowRight size={15} />}
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => { setResetSent(false); setResetError(''); }}>
                      Send a new code
                    </button>
                  </form>
                ) : (
                  <form className="api-form" onSubmit={requestPasswordReset}>
                    <label htmlFor="reset-email">Email address</label>
                    <input
                      id="reset-email"
                      autoComplete="username"
                      type="email"
                      required
                      maxLength={254}
                      value={email}
                      autoFocus
                      onChange={(event) => setEmail(event.target.value)}
                    />
                    {resetError && <div className="api-error" role="alert">{resetError}</div>}
                    <button className="btn btn-primary login-submit" type="submit" disabled={resetBusy}>
                      {resetBusy ? <LoaderCircle className="spin" size={16} /> : <Mail size={15} />}
                      {resetBusy ? 'Sending code…' : 'Email me a code'}
                      {!resetBusy && <ArrowRight size={15} />}
                    </button>
                  </form>
                )}
                <button type="button" className="btn btn-outline login-back-button" onClick={returnToSignIn}>
                  <ArrowLeft size={15} />Back to sign in
                </button>
              </>
            ) : (
              <>
                <h1>Welcome back.</h1>
                <p className="login-intro">Sign in with your account to manage submissions and case workflows.</p>
                <form className="api-form login-form" onSubmit={submit}>
                  <label htmlFor="login-email">Email address</label>
                  <input
                    id="login-email"
                    autoComplete="username"
                    type="email"
                    required
                    placeholder="Enter your email address"
                    value={email}
                    onKeyDown={handleEmailKeyDown}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                  <label htmlFor="login-password">Password</label>
                  <div className="password-input-wrap">
                    <input
                      id="login-password"
                      ref={passwordInput}
                      autoComplete="current-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter your password"
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                    />
                    <button
                      className="password-visibility-toggle"
                      type="button"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      aria-pressed={showPassword}
                      onClick={() => setShowPassword((visible) => !visible)}
                    >
                      {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                    </button>
                  </div>
                  <div className="login-forgot-row">
                    <button
                      type="button"
                      className="login-text-button"
                      onClick={() => {
                        setError('');
                        setResetSent(false);
                        setResetError('');
                        setShowForgotPassword(true);
                      }}
                    >
                      Forgot password?
                    </button>
                  </div>
                  {error && <div className="api-error" role="alert">{error}</div>}
                  <button className="btn btn-primary login-submit" type="submit" disabled={busy}>
                    {busy ? <LoaderCircle className="spin" size={16} /> : <LockKeyhole size={15} />}
                    {busy ? 'Signing in…' : 'Sign in'}
                    {!busy && <ArrowRight size={15} />}
                  </button>
                </form>
                <button
                  className="btn btn-outline login-passkey"
                  type="button"
                  onClick={() => void signInWithPasskey()}
                  disabled={busy}
                >
                  {busy ? <LoaderCircle className="spin" size={16} /> : <Fingerprint size={16} />}
                  Sign in with a passkey
                </button>
                {onCreateAccount ? (
                  <p className="login-footnote">
                    New here? <button type="button" className="btn btn-outline" onClick={onCreateAccount}>Create an account</button>
                  </p>
                ) : (
                  <p className="login-footnote">Public sign up is available for submitter accounts.</p>
                )}
              </>
            )}
          </div>
        </section>
        <aside className="login-hero" aria-hidden="true">
          <img src="/login-hero.jpg" alt="" />
          <div className="login-hero-shade" />
          <div className="login-hero-caption">
            <p className="eyebrow">MUTIC · UNIPOD</p>
            <p>Where Makerere innovators turn ideas into working prototypes.</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
