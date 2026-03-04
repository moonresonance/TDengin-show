import { createRouter, createWebHashHistory } from 'vue-router'
import { useConnectionStore } from '../stores/connectionStore'
import ConnectionPage from '../pages/ConnectionPage.vue'
import DashboardLayout from '../pages/DashboardLayout.vue'

const routes = [
    { path: '/', component: ConnectionPage },
    { path: '/dashboard', component: DashboardLayout },
    { path: '/:pathMatch(.*)*', redirect: '/' },
]

const router = createRouter({
    history: createWebHashHistory(),
    routes,
})

router.beforeEach((to) => {
    const store = useConnectionStore()
    if (to.path.startsWith('/dashboard') && !store.isConnected) {
        return '/'
    }
})

export default router
