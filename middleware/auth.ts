// middleware/auth.ts
export default defineNuxtRouteMiddleware(async (to) => {
  const auth = useAuth();

  // Session state is initialized once by plugins/auth.ts and refreshed on login/register

  // If user is authenticated, allow access
  if (auth.isAuthenticated.value) {
    if (auth.user.value?.mustChangePassword && to.path !== '/change-password') {
      return navigateTo('/change-password');
    }
    if (to.path === '/admin-reset' && auth.user.value?.role !== 'admin') {
      return navigateTo('/plants');
    }
    return;
  }

  // If not authenticated, redirect to login but preserve the intended destination
  return navigateTo(`/login?redirect=${encodeURIComponent(to.fullPath)}`);
});
