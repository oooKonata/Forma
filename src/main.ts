import { createApp } from 'vue'
import { createPinia } from 'pinia'
import '@fontsource-variable/instrument-sans'
import '@fontsource/instrument-serif/400-italic.css'
import '@/styles/main.css'
import App from '@/App.vue'
import { router } from '@/router'

createApp(App).use(createPinia()).use(router).mount('#app')
