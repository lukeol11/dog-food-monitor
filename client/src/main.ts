import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { client } from './client/client.gen'
import { auth } from './firebase'

client.setConfig({ auth: () => auth.currentUser?.getIdToken() })

await auth.authStateReady()

const app = createApp(App)

app.use(createPinia())
app.use(router)

app.mount('#app')
