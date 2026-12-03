import { mockNuxtImport } from '@nuxt/test-utils/runtime';
import { describe, expect, it, vi } from 'vitest';
import type { RouteLocationNormalized } from 'vue-router';

const state = vi.hoisted(() => ({
  user: { value: null as null | { role: string; mustChangePassword: boolean } },
  initAuth: vi.fn(),
  navigate: vi.fn((path: string) => path),
}));
mockNuxtImport('useAuth', () => () => ({
  user: state.user,
  isAuthenticated: { get value() { return !!state.user.value; } },
  initAuth: state.initAuth,
}));
mockNuxtImport('navigateTo', () => state.navigate);

import guard from '../auth';

const route = (path: string) => ({ path, fullPath: path }) as RouteLocationNormalized;

describe('authenticated route guard', () => {
  it('redirects ordinary users away from account recovery', async () => {
    state.user.value = { role: 'user', mustChangePassword: false };
    expect(await guard(route('/admin-reset'), route('/plants'))).toBe('/plants');
  });

  it('permits administrators to open account recovery', async () => {
    state.user.value = { role: 'admin', mustChangePassword: false };
    expect(await guard(route('/admin-reset'), route('/plants'))).toBeUndefined();
  });

  it('forces a password change before opening account recovery', async () => {
    state.user.value = { role: 'admin', mustChangePassword: true };
    expect(await guard(route('/admin-reset'), route('/plants'))).toBe('/change-password');
  });
});
