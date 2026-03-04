<template>
  <div class="conn-page">
    <div class="conn-bg">
      <div class="bg-grid"></div>
    </div>

    <div class="conn-card fade-in">
      <!-- Brand -->
      <div class="conn-brand">
        <svg width="40" height="40" viewBox="0 0 64 64" fill="none">
          <rect width="64" height="64" rx="10" fill="#007acc"/>
          <path d="M14 18h36M32 18v28M14 46h36" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
          <circle cx="32" cy="32" r="6" fill="#4fc3f7"/>
        </svg>
        <div>
          <div class="brand-name">TDengine Studio</div>
          <div class="brand-sub">时序数据库管理工具</div>
        </div>
      </div>

      <!-- Divider -->
      <div class="conn-divider"></div>

      <!-- Connection form -->
      <form @submit.prevent="handleConnect" class="conn-form">
        <div class="conn-section-title">新建连接</div>

        <div class="form-grid">
          <div class="form-group" style="grid-column:1/-1;">
            <label class="form-label">连接名称</label>
            <input v-model="form.name" class="input" placeholder="我的 TDengine" />
          </div>
          <div class="form-group">
            <label class="form-label">主机 *</label>
            <input v-model="form.host" class="input" placeholder="localhost" required />
          </div>
          <div class="form-group" style="flex:0 0 100px;">
            <label class="form-label">端口 *</label>
            <input v-model="form.port" class="input" placeholder="6041" type="number" required />
          </div>
          <div class="form-group">
            <label class="form-label">用户名 *</label>
            <input v-model="form.username" class="input" placeholder="root" required autocomplete="username" />
          </div>
          <div class="form-group">
            <label class="form-label">密码</label>
            <input v-model="form.password" class="input" type="password" placeholder="taosdata" autocomplete="current-password" />
          </div>
        </div>

        <!-- Error -->
        <div v-if="store.error" class="conn-error">
          <span>⚠</span> {{ store.error }}
        </div>

        <div class="conn-actions">
          <button type="button" class="btn btn-default" @click="testConn" :disabled="store.connecting">
            <span v-if="testing" class="spinner"></span>
            测试连接
          </button>
          <button type="submit" class="btn btn-primary" :disabled="store.connecting">
            <span v-if="store.connecting && !testing" class="spinner"></span>
            连接
          </button>
        </div>

        <!-- Test result -->
        <div v-if="testResult" class="test-result" :class="testResult.ok ? 'test-ok' : 'test-err'">
          {{ testResult.ok ? '✅ 连接成功' : '❌ ' + testResult.msg }}
        </div>
      </form>

      <!-- Recent connections -->
      <div class="conn-divider" style="margin-top:16px;"></div>
      <div class="conn-section-title">默认配置</div>
      <div class="recent-tip">
        <code>localhost:6041 / root / taosdata</code>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const router  = useRouter()
const store   = useConnectionStore()
const testing = ref(false)
const testResult = ref(null)

const form = reactive({ name: '', host: 'localhost', port: '6041', username: 'root', password: 'taosdata' })

onMounted(() => {
  store.loadSaved()
  if (store.conn) Object.assign(form, { host: store.conn.host, port: store.conn.port, username: store.conn.username, password: store.conn.password })
})

async function handleConnect() {
  testResult.value = null
  const ok = await store.connect({ host: form.host, port: form.port, username: form.username, password: form.password })
  if (ok) router.push('/dashboard')
}

async function testConn() {
  testing.value = true
  testResult.value = null
  try {
    const token = btoa(`${form.username}:${form.password}`)
    const res = await api.execute({ host: form.host, port: form.port, token }, 'SELECT SERVER_VERSION()')
    testResult.value = res.success ? { ok: true } : { ok: false, msg: res.message }
  } catch (e) {
    testResult.value = { ok: false, msg: e.message }
  } finally {
    testing.value = false
  }
}
</script>

<style scoped>
.conn-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #141414;
  position: relative;
  overflow: hidden;
}

.conn-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
}
.bg-grid {
  width: 100%;
  height: 100%;
  background-image:
    linear-gradient(rgba(0,122,204,0.06) 1px, transparent 1px),
    linear-gradient(90deg, rgba(0,122,204,0.06) 1px, transparent 1px);
  background-size: 40px 40px;
}

.conn-card {
  position: relative;
  z-index: 1;
  background: #252526;
  border: 1px solid #3f3f46;
  border-radius: 6px;
  width: 440px;
  max-width: 95vw;
  box-shadow: 0 8px 40px rgba(0,0,0,0.7), 0 0 0 1px rgba(0,122,204,0.1);
  padding: 24px;
}

.conn-brand {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 4px;
}
.brand-name {
  font-size: 18px;
  font-weight: 700;
  color: #cccccc;
}
.brand-sub { font-size: 11px; color: #6d6d6d; margin-top: 2px; }

.conn-divider { height: 1px; background: #3f3f46; margin: 16px 0 12px; }
.conn-section-title { font-size: 11px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: #6d6d6d; margin-bottom: 10px; }

.conn-form { display: flex; flex-direction: column; gap: 10px; }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }

.conn-error {
  padding: 7px 10px;
  background: rgba(241,76,76,0.1);
  border: 1px solid rgba(241,76,76,0.3);
  border-radius: 3px;
  font-size: 12px;
  color: #f14c4c;
  display: flex;
  gap: 6px;
}

.conn-actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 4px; }

.test-result {
  padding: 6px 10px;
  border-radius: 3px;
  font-size: 12px;
}
.test-ok { background: rgba(78,201,148,0.1); color: #4ec994; border: 1px solid rgba(78,201,148,0.3); }
.test-err { background: rgba(241,76,76,0.1); color: #f14c4c; border: 1px solid rgba(241,76,76,0.3); }

.recent-tip { font-size: 11px; color: #6d6d6d; }
.recent-tip code { color: #9cdcfe; font-family: 'JetBrains Mono', monospace; }
</style>
