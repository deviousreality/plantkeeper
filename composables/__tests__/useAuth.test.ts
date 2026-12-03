import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useState } from '#app';
import type { User } from '../useAuth';

const client = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  logout: vi.fn(),
}));
vi.mock('better-auth/vue', () => ({
  createAuthClient: () => ({
    signIn: { username: client.login },
    signUp: { email: client.register },
    signOut: client.logout,
  }),
}));
vi.mock('~/utils/csrf-client', () => ({
  csrfHeaders: vi.fn().mockResolvedValue({ 'x-csrf-token': 'token' }),
}));

const fetchMock = vi.fn();
const navigateMock = vi.fn().mockResolvedValue(undefined);
vi.stubGlobal('$fetch', fetchMock);
vi.stubGlobal('navigateTo', navigateMock);

import { useAuth } from '../useAuth';

describe('useAuth', () => {
  const user = { id: 2, username: 'other', email: 'other@example.test', mustChangePassword: false };
  beforeEach(() => {
    vi.clearAllMocks();
    useState<User | null>('auth.user').value = null;
    useState<string | null>('auth.error').value = null;
  });

  it('signs in with Better Auth and loads the numeric creator identity', async () => {
    client.login.mockResolvedValueOnce({ data: {}, error: null });
    fetchMock.mockResolvedValueOnce(user);
    const auth = useAuth();
    expect(await auth.login('OTHER', 'secure passphrase')).toEqual({ success: true });
    expect(client.login).toHaveBeenCalledWith({ username: 'OTHER', password: 'secure passphrase' });
    expect(fetchMock).toHaveBeenCalledWith('/api/security/session', expect.objectContaining({ cache: 'no-store' }));
    expect(auth.user.value).toEqual(user);
  });

  it('preserves the server error on unsuccessful sign-in', async () => {
    client.login.mockResolvedValueOnce({ error: { status: 401, message: 'Invalid credentials' } });
    const auth = useAuth();
    expect(await auth.login('other', 'wrong')).toEqual({ success: false, error: 'Invalid credentials' });
    expect(auth.user.value).toBeNull();
  });

  it('sends registration to Better Auth and loads the mapped session', async () => {
    client.register.mockResolvedValueOnce({ data: {}, error: null });
    fetchMock.mockResolvedValueOnce(user);
    const auth = useAuth();
    expect(await auth.register('other', 'secure passphrase', 'other@example.test')).toEqual({ success: true });
    expect(client.register).toHaveBeenCalledWith({
      name: 'other', username: 'other', password: 'secure passphrase', email: 'other@example.test',
    });
  });

  it('does not pretend a failed logout succeeded', async () => {
    useState<User | null>('auth.user').value = user;
    client.logout.mockResolvedValueOnce({ error: { message: 'Failed' } });
    const auth = useAuth();
    await auth.logout();
    expect(auth.user.value).toEqual(user);
    expect(navigateMock).not.toHaveBeenCalled();
    expect(auth.error.value).toContain('Logout failed');
  });

  it('sends a CSRF token for password changes and refreshes the session', async () => {
    useState<User | null>('auth.user').value = { ...user, mustChangePassword: true };
    fetchMock.mockResolvedValueOnce({ success: true }).mockResolvedValueOnce(user);
    const auth = useAuth();
    expect(await auth.changePassword('temporary passphrase', 'replacement passphrase')).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith('/api/security/password', {
      method: 'POST',
      headers: { 'x-csrf-token': 'token' },
      body: { currentPassword: 'temporary passphrase', newPassword: 'replacement passphrase' },
    });
    expect(auth.user.value?.mustChangePassword).toBe(false);
  });
});
