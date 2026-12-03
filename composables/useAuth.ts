import { createAuthClient } from 'better-auth/vue';
import { usernameClient } from 'better-auth/client/plugins';
import { computed, ref } from 'vue';
import { csrfHeaders } from '~/utils/csrf-client';

const authClient = createAuthClient({ plugins: [usernameClient()] });

export interface User {
  id: number;
  username: string;
  email: string | null;
  role?: string | null;
  mustChangePassword: boolean;
}

export const useAuth = () => {
  const user = useState<User | null>('auth.user', () => null);
  const error = useState<string | null>('auth.error', () => null);
  const isAuthenticated = computed(() => !!user.value);
  const isLoading = ref(false);

  const initAuth = async () => {
    if (!import.meta.client) return;
    try {
      user.value = await $fetch<User>('/api/security/session', { credentials: 'same-origin', cache: 'no-store' });
      error.value = null;
    } catch (cause) {
      user.value = null;
      if (typeof cause === 'object' && cause !== null && 'statusCode' in cause && cause.statusCode === 401) {
        error.value = null;
        return;
      }
      error.value = 'Unable to verify your session. Please try again.';
      console.error('Unable to verify session', cause);
    }
  };

  const login = async (username: string, password: string) => {
    error.value = null;
    isLoading.value = true;
    try {
      const result = await authClient.signIn.username({ username, password });
      if (result.error) {
        error.value = result.error.status === 429
          ? 'Too many sign-in requests. Please wait before trying again.'
          : result.error.message || 'Login failed';
        return { success: false, error: error.value };
      }
      await initAuth();
      if (!user.value) return { success: false, error: error.value || 'Unable to verify your session.' };
      return { success: true };
    } catch {
      console.error('Login request failed');
      error.value = 'Login failed';
      return { success: false, error: error.value };
    } finally {
      isLoading.value = false;
    }
  };

  const register = async (username: string, password: string, email: string) => {
    error.value = null;
    isLoading.value = true;
    try {
      const result = await authClient.signUp.email({ name: username, username, password, email });
      if (result.error) {
        error.value = result.error.message || 'Registration failed';
        return { success: false, error: error.value };
      }
      await initAuth();
      if (!user.value) return { success: false, error: error.value || 'Unable to verify your session.' };
      return { success: true };
    } catch {
      console.error('Registration request failed');
      error.value = 'Registration failed';
      return { success: false, error: error.value };
    } finally {
      isLoading.value = false;
    }
  };

  const changePassword = async (currentPassword: string, newPassword: string) => {
    error.value = null;
    isLoading.value = true;
    try {
      await $fetch('/api/security/password', {
        method: 'POST',
        headers: await csrfHeaders(),
        body: { currentPassword, newPassword },
      });
      await initAuth();
      if (!user.value || user.value.mustChangePassword) throw new Error('Unable to verify password change');
      return true;
    } catch (cause) {
      error.value = cause && typeof cause === 'object' && 'data' in cause &&
        typeof cause.data === 'object' && cause.data !== null && 'message' in cause.data &&
        typeof cause.data.message === 'string' ? cause.data.message : 'Password change failed';
      return false;
    } finally {
      isLoading.value = false;
    }
  };

  const logout = async () => {
    error.value = null;
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error(result.error.message || 'Logout failed');
      user.value = null;
      await navigateTo('/login');
    } catch (cause) {
      console.error('Logout failed', cause);
      error.value = 'Logout failed. Please try again.';
    }
  };

  return { user: readonly(user), isAuthenticated, isLoading, error, login, register, logout, initAuth, changePassword };
};
