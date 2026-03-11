import { createApp } from 'vue'
import './style.css'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'

import App from './App.vue'
import router from './router'
import { preloadFont } from './composables/useGcodeGenerator'

// Preload font for text to path conversion
preloadFont().catch(() => {
  // Font loading failed - will use placeholder
})

const app = createApp(App)

app.use(ElementPlus)
app.use(router)

app.mount('#app')
