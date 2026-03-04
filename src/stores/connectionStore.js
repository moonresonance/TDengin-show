import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import * as api from '../services/tdengineApi'

export const useConnectionStore = defineStore('connection', () => {
    const conn = ref(null)   // { host, port, username, password, token }
    const isConnected = computed(() => !!conn.value?.token)
    const error = ref('')
    const connecting = ref(false)

    // Load saved connection from localStorage
    function loadSaved() {
        try {
            const saved = localStorage.getItem('tdengine_conn')
            if (saved) {
                const parsed = JSON.parse(saved)
                conn.value = { ...parsed, token: null }
            }
        } catch { }
    }

    async function connect(config) {
        connecting.value = true
        error.value = ''
        try {
            const token = await api.login(config)
            conn.value = { ...config, token }
            // Save to localStorage (without token)
            localStorage.setItem('tdengine_conn', JSON.stringify(config))
            return true
        } catch (e) {
            // Give user-friendly messages for common network errors
            if (e.code === 'ERR_NETWORK' || e.message?.includes('Network Error')) {
                error.value = `无法连接到 ${config.host}:${config.port}，请检查 TDengine taosAdapter 是否正在运行，以及 CORS 是否已启用`
            } else if (e.code === 'ECONNREFUSED' || e.message?.includes('ECONNREFUSED')) {
                error.value = `连接被拒绝（${config.host}:${config.port}），请确认 taosAdapter 正在运行`
            } else if (e.code === 'ETIMEDOUT' || e.message?.includes('timeout')) {
                error.value = `连接超时，请检查主机地址和端口`
            } else {
                error.value = e.message || '连接失败'
            }
            return false
        } finally {
            connecting.value = false
        }
    }

    function disconnect() {
        conn.value = null
        error.value = ''
    }

    return { conn, isConnected, error, connecting, loadSaved, connect, disconnect }
})
