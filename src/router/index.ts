import { createRouter, createWebHistory } from 'vue-router'
import ConfigurationView from '@/views/ConfigurationView.vue'
import SlicerView from '@/views/SlicerView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      redirect: '/configuration'
    },
    {
      path: '/configuration',
      name: 'configuration',
      component: ConfigurationView
    },
    {
      path: '/slicer',
      name: 'slicer',
      component: SlicerView
    }
  ]
})

export default router
