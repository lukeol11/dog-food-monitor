<script setup lang="ts">
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { useAccountStore } from '@/stores/account'

const account = useAccountStore()
const firebaseUser = useCurrentUser()
const router = useRouter()
const route = useRoute()

const timezones = Intl.supportedValuesOf('timeZone')
const name = ref(firebaseUser.value?.displayName ?? '')
const timezone = ref(Intl.DateTimeFormat().resolvedOptions().timeZone)
const tractiveEmail = ref(firebaseUser.value?.email ?? '')
const tractivePassword = ref('')
const error = ref<string>()
const saving = ref(false)

async function save() {
  saving.value = true
  error.value = undefined
  try {
    if (!account.user) await account.register({ name: name.value, timezone: timezone.value })
    await account.connectTractive({ email: tractiveEmail.value, password: tractivePassword.value })
    await router.push(typeof route.query.redirect === 'string' ? route.query.redirect : '/')
  } catch (err) {
    error.value = err instanceof Error ? err.message : String(err)
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="setup">
    <h1>Set up your account</h1>
    <p>Welcome! Tell us a little about yourself and connect your Tractive account.</p>

    <form @submit.prevent="save">
      <fieldset v-if="!account.user">
        <legend>Your details</legend>
        <label>
          Name
          <input v-model="name" name="name" autocomplete="name" maxlength="100" required />
        </label>
        <label>
          Time zone
          <select v-model="timezone" name="timezone" required>
            <option v-for="zone in timezones" :key="zone" :value="zone">{{ zone }}</option>
          </select>
        </label>
      </fieldset>

      <fieldset>
        <legend>Tractive account</legend>
        <label>
          Tractive email
          <input v-model="tractiveEmail" name="tractive-email" type="email" required />
        </label>
        <label>
          Tractive password
          <input
            v-model="tractivePassword"
            name="tractive-password"
            type="password"
            autocomplete="off"
            required
          />
        </label>
      </fieldset>

      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="saving">{{ saving ? 'Saving…' : 'Finish setup' }}</button>
    </form>
  </section>
</template>

<style scoped>
form,
fieldset {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  max-width: 24rem;
}

label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
</style>
