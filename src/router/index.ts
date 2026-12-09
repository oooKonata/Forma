import { createRouter, createWebHistory } from 'vue-router'

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path: '/',
      name: 'library',
      component: () => import('@/views/LibraryView.vue'),
      meta: { title: 'Forma — Line icons' },
    },
    {
      path: '/guide',
      name: 'guide',
      component: () => import('@/views/GuideView.vue'),
      meta: { title: 'Forma — Guide' },
    },
    {
      path: '/design',
      name: 'design',
      component: () => import('@/views/DesignView.vue'),
      meta: { title: 'Forma — Design system' },
    },
    {
      path: '/import',
      name: 'import',
      component: () => import('@/views/ImportView.vue'),
      meta: { title: 'Forma — Import an icon' },
    },
    {
      path: '/edit/:name',
      name: 'edit',
      component: () => import('@/views/EditView.vue'),
      meta: { title: 'Forma — Edit icon' },
    },
    {
      path: '/skill',
      name: 'skill',
      component: () => import('@/views/SkillView.vue'),
      meta: { title: 'Forma — Design skill' },
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
  scrollBehavior(_to, _from, savedPosition) {
    return savedPosition ?? { top: 0 }
  },
})

router.afterEach((to) => {
  document.title =
    typeof to.meta.title === 'string' ? to.meta.title : 'Forma'
})

