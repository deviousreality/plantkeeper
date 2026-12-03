<script setup lang="ts">
import { csrfHeaders } from '~/utils/csrf-client';

definePageMeta({ middleware: 'auth' });
const username = ref('');
const password = ref('');
const loading = ref(false);
const message = ref('');
const failure = ref('');

async function submit() {
  if (!username.value || !password.value) return;
  loading.value = true;
  message.value = '';
  failure.value = '';
  try {
    await $fetch('/api/security/admin-reset', {
      method: 'POST',
      headers: await csrfHeaders(),
      body: { username: username.value, newPassword: password.value },
    });
    password.value = '';
    message.value = 'Password reset. Deliver the temporary password through a separate trusted channel.';
  } catch {
    console.error('Account recovery failed');
    failure.value = 'Account recovery failed. Check the username and password policy, then try again.';
  } finally {
    loading.value = false;
  }
}
</script>

<template>
  <v-card
    max-width="600"
    class="mx-auto">
    <v-card-title>Account recovery</v-card-title>
    <v-card-text>
      <p class="mb-4">Verify the user's identity out of band before resetting their password.</p>
      <v-form @submit.prevent="submit">
        <v-text-field
          v-model="username"
          label="Username"
          required />
        <v-text-field
          v-model="password"
          label="Temporary password"
          type="password"
          required />
        <v-alert
          v-if="message"
          type="success"
          variant="tonal"
          density="compact"
          >{{ message }}</v-alert
        >
        <v-alert
          v-if="failure"
          type="error"
          variant="tonal"
          density="compact"
          >{{ failure }}</v-alert
        >
        <v-btn
          type="submit"
          color="primary"
          :loading="loading"
          >Reset password</v-btn
        >
      </v-form>
    </v-card-text>
  </v-card>
</template>
