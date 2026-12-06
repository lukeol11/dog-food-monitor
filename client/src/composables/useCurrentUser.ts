import { onAuthStateChanged, type User } from 'firebase/auth'
import { ref } from 'vue'
import { auth } from '@/firebase'

const currentUser = ref<User | null>(auth.currentUser)

onAuthStateChanged(auth, (user) => {
  currentUser.value = user
})

export function useCurrentUser() {
  return currentUser
}
