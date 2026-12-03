<script setup lang="ts">
definePageMeta({ layout: 'auth', middleware: 'auth' });

const auth = useAuth();
const currentPassword = ref('');
const newPassword = ref('');
const confirmation = ref('');
const minimum = ref<number | null>(null);
const policyError = ref('');

onMounted(async () => {
  try {
    minimum.value = (await $fetch<{ minimumPasswordLength: number }>('/api/security/policy')).minimumPasswordLength;
  } catch (error) {
    console.error('Unable to load password policy', error);
    policyError.value = 'Unable to load the password policy. Please reload this page.';
  }
});

async function submit() {
  if (!currentPassword.value || minimum.value === null || newPassword.value.length < minimum.value ||
      newPassword.value !== confirmation.value) return;
  if (await auth.changePassword(currentPassword.value, newPassword.value)) {
    currentPassword.value = '';
    newPassword.value = '';
    confirmation.value = '';
    await navigateTo('/plants');
  }
}
</script>

<template>
  <v-card-title>Change password</v-card-title>
  <v-card-text>
    <p class="mb-4">Change your temporary password before continuing.</p>
    <v-form @submit.prevent="submit">
      <v-text-field v-model="currentPassword" label="Current password" type="password" required />
      <v-text-field
        v-model="newPassword"
        label="New password"
        type="password"
        :hint="minimum ? `At least ${minimum} characters; avoid common passwords.` : 'Loading password policy...'"
        persistent-hint
        required />
      <v-text-field v-model="confirmation" label="Confirm new password" type="password" required />
      <v-alert v-if="auth.error.value || policyError" type="error" variant="tonal" density="compact">
        {{ auth.error.value || policyError }}
      </v-alert>
      <v-card-actions>
        <v-btn variant="text" @click="auth.logout">Log out</v-btn>
        <v-spacer />
        <v-btn type="submit" color="primary" :loading="auth.isLoading.value">Change password</v-btn>
      </v-card-actions>
    </v-form>
  </v-card-text>
</template>
