<script setup lang="ts">
import { signInWithEmailAndPassword } from 'firebase/auth'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { auth } from '@/firebase'

const email = ref('')
const password = ref('')
const error = ref<string>()
const loading = ref(false)
const router = useRouter()
const route = useRoute()

async function signIn() {
  loading.value = true
  error.value = undefined
  try {
    await signInWithEmailAndPassword(auth, email.value, password.value)
    await router.push(typeof route.query.redirect === 'string' ? route.query.redirect : '/')
  } catch {
    error.value = 'Incorrect email or password'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section>
    <h1>Sign in</h1>
    <form @submit.prevent="signIn">
      <label>
        Email
        <input v-model="email" type="email" autocomplete="email" required />
      </label>
      <label>
        Password
        <input v-model="password" type="password" autocomplete="current-password" required />
      </label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button type="submit" :disabled="loading">{{ loading ? 'Signing in…' : 'Sign in' }}</button>
    </form>
  </section>
</template>
