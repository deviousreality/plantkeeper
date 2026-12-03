export async function csrfHeaders(): Promise<{ 'x-csrf-token': string }> {
  const { token } = await $fetch<{ token: string }>('/api/security/csrf', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  return { 'x-csrf-token': token };
}
