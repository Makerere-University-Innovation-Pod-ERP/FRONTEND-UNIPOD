import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { backendApi } from '@/services/backend-api';
import * as passkeys from '@/lib/passkeys';
import { makeMockToken } from '@/mocks/jwt';
import { LoginPage } from './LoginPage';

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('LoginPage password visibility', () => {
  it('shows hint placeholders in both sign-in fields', () => {
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);

    expect(screen.getByLabelText('Email address')).toHaveAttribute('placeholder', 'Enter your email address');
    expect(screen.getByLabelText('Password')).toHaveAttribute('placeholder', 'Enter your password');
  });

  it('toggles the password between hidden and visible', async () => {
    const user = userEvent.setup();
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);
    const password = screen.getByLabelText('Password');

    expect(password).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(password).toHaveAttribute('type', 'password');
  });

  it('moves from email to password on Enter and submits when both are filled', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    const login = vi.spyOn(backendApi, 'login').mockResolvedValue({
      tokenType: 'Bearer',
      accessToken: 'mock-token',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      mustChangePassword: false,
    });
    render(<LoginPage onLogin={onLogin} onCreateAccount={vi.fn()} />);
    const email = screen.getByLabelText('Email address');
    const password = screen.getByLabelText('Password');

    await user.type(email, 'person@example.test{Enter}');
    expect(password).toHaveFocus();
    await user.type(password, 'valid-password{Enter}');

    await waitFor(() => expect(login).toHaveBeenCalledWith('person@example.test', 'valid-password'));
    expect(onLogin).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'mock-token' }));
  });

  it('signs in with a passkey and creates the regular authenticated session', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    const challenge = vi.spyOn(backendApi, 'passkeyAuthenticationOptions').mockResolvedValue({
      challengeId: 'challenge-id',
      options: { publicKey: {} },
    });
    const assertion = vi.spyOn(passkeys, 'getPasskeyAssertion').mockResolvedValue({ id: 'credential-id' });
    const verify = vi.spyOn(backendApi, 'finishPasskeyAuthentication').mockResolvedValue({
      tokenType: 'Bearer',
      accessToken: 'passkey-token',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      mustChangePassword: false,
    });
    render(<LoginPage onLogin={onLogin} onCreateAccount={vi.fn()} />);

    await user.click(screen.getByRole('button', { name: 'Sign in with a passkey' }));

    await waitFor(() => expect(verify).toHaveBeenCalledWith({
      challengeId: 'challenge-id',
      credential: { id: 'credential-id' },
    }));
    expect(challenge).toHaveBeenCalledOnce();
    expect(assertion).toHaveBeenCalledWith({ publicKey: {} });
    expect(onLogin).toHaveBeenCalledWith(expect.objectContaining({ accessToken: 'passkey-token' }));
  });

  it('resolves a real DEPARTMENT_COORDINATOR\'s department via /me and folds in the matching domain-owner role', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    vi.spyOn(backendApi, 'login').mockResolvedValue({
      tokenType: 'Bearer',
      accessToken: makeMockToken(['ROLE_DEPARTMENT_COORDINATOR'], 'Grace Namuli', 'grace@example.test'),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      mustChangePassword: false,
    });
    const me = vi.spyOn(backendApi, 'me').mockResolvedValue({ departments: ['TEXTILE'] });
    render(<LoginPage onLogin={onLogin} onCreateAccount={vi.fn()} />);

    await user.type(screen.getByLabelText('Email address'), 'grace@example.test');
    await user.type(screen.getByLabelText('Password'), 'valid-password{Enter}');

    await waitFor(() => expect(onLogin).toHaveBeenCalled());
    expect(me).toHaveBeenCalledOnce();
    const session = onLogin.mock.calls[0][0];
    expect(session.roles).toEqual(expect.arrayContaining([
      'ROLE_DEPARTMENT_COORDINATOR',
      'ROLE_TEXTILE_DOMAIN_OWNER',
    ]));
    expect(session.departments).toEqual(['TEXTILE']);
  });

  it('does not look up /me for roles other than DEPARTMENT_COORDINATOR', async () => {
    const user = userEvent.setup();
    vi.spyOn(backendApi, 'login').mockResolvedValue({
      tokenType: 'Bearer',
      accessToken: makeMockToken(['ROLE_REVIEWER'], 'Dr. Miriam Nsubuga', 'miriam@example.test'),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      mustChangePassword: false,
    });
    const me = vi.spyOn(backendApi, 'me');
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);

    await user.type(screen.getByLabelText('Email address'), 'miriam@example.test');
    await user.type(screen.getByLabelText('Password'), 'valid-password{Enter}');

    await waitFor(() => expect(backendApi.login).toHaveBeenCalled());
    expect(me).not.toHaveBeenCalled();
  });

  it('signs in anyway when the /me department lookup fails', async () => {
    const user = userEvent.setup();
    const onLogin = vi.fn();
    vi.spyOn(backendApi, 'login').mockResolvedValue({
      tokenType: 'Bearer',
      accessToken: makeMockToken(['ROLE_DEPARTMENT_COORDINATOR'], 'Grace Namuli', 'grace@example.test'),
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      mustChangePassword: false,
    });
    vi.spyOn(backendApi, 'me').mockRejectedValue(new Error('network error'));
    render(<LoginPage onLogin={onLogin} onCreateAccount={vi.fn()} />);

    await user.type(screen.getByLabelText('Email address'), 'grace@example.test');
    await user.type(screen.getByLabelText('Password'), 'valid-password{Enter}');

    await waitFor(() => expect(onLogin).toHaveBeenCalled());
    expect(onLogin.mock.calls[0][0].roles).toEqual(['ROLE_DEPARTMENT_COORDINATOR']);
  });

  it('emails a code, then sets a new password with it', async () => {
    const user = userEvent.setup();
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);
    await user.type(screen.getByLabelText('Email address'), 'reset@example.test');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));

    await user.type(await screen.findByLabelText('6-digit code'), '999999');
    await user.type(screen.getByLabelText('New password'), 'A-brand-new-password-2');
    await user.click(screen.getByRole('button', { name: 'Set new password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The code is invalid or has expired.');

    await user.clear(screen.getByLabelText('6-digit code'));
    await user.type(screen.getByLabelText('6-digit code'), '123456');
    await user.click(screen.getByRole('button', { name: 'Set new password' }));
    expect(await screen.findByText('Password changed')).toBeInTheDocument();
  });

  it('says so when no account uses the email', async () => {
    const user = userEvent.setup();
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);
    await user.type(screen.getByLabelText('Email address'), 'nobody@example.test');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No account uses that email address.');
    expect(screen.queryByLabelText('6-digit code')).not.toBeInTheDocument();
  });

  it('requests a password reset and shows the same confirmation message', async () => {
    const user = userEvent.setup();
    render(<LoginPage onLogin={vi.fn()} onCreateAccount={vi.fn()} />);
    await user.type(screen.getByLabelText('Email address'), 'reset@example.test');
    await user.click(screen.getByRole('button', { name: 'Forgot password?' }));

    expect(screen.getByLabelText('Email address')).toHaveValue('reset@example.test');
    await user.click(screen.getByRole('button', { name: 'Email me a code' }));
    expect(await screen.findByText(/If an account exists for that email, a 6-digit code is on its way/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Back to sign in' }));
    expect(screen.getByLabelText('Email address')).toHaveValue('reset@example.test');
  });
});
