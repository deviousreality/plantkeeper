// middleware/guest.ts
export default defineNuxtRouteMiddleware(async () => {
  const auth = useAuth();

  // If user is authenticated, redirect to plants page
  if (auth.isAuthenticated.value) {
    return navigateTo(auth.user.value?.mustChangePassword ? '/change-password' : '/plants');
  }
});
