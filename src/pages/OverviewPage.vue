<template>
  <div class="page-wrap">
    <div class="page-header">
      <h1 class="page-title">📊 系统概览</h1>
      <button class="btn btn-secondary btn-sm" @click="loadAll" :disabled="loading">
        <span :class="{ pulse: loading }">↻</span> 刷新
      </button>
    </div>

    <div class="overview-body">
      <!-- Server info cards -->
      <div class="stats-grid">
        <div class="stat-card" v-for="stat in stats" :key="stat.label">
          <div class="stat-icon">{{ stat.icon }}</div>
          <div class="stat-info">
            <div class="stat-value">{{ stat.value }}</div>
            <div class="stat-label">{{ stat.label }}</div>
          </div>
        </div>
      </div>

      <!-- Connection info -->
      <div class="section">
        <div class="section-title">连接信息</div>
        <div class="info-table">
          <div class="info-row" v-for="row in connInfo" :key="row.key">
            <span class="info-key">{{ row.key }}</span>
            <span class="info-val">{{ row.val }}</span>
          </div>
        </div>
      </div>

      <!-- Database list -->
      <div class="section">
        <div class="section-title">数据库列表</div>
        <div v-if="loadingDbs" class="loading-row"><span class="spinner"></span> 加载中</div>
        <div v-else-if="dbError" class="alert alert-error">{{ dbError }}</div>
        <div v-else class="db-grid">
          <div class="db-card" v-for="db in dbList" :key="db.name">
            <div class="db-card-icon">🗄</div>
            <div class="db-card-name">{{ db.name }}</div>
          </div>
          <div v-if="!dbList.length" class="no-data">暂无数据库</div>
        </div>
      </div>

      <!-- Quick start guide -->
      <div class="section">
        <div class="section-title">快速入门</div>
        <div class="guide-steps">
          <div class="guide-step" v-for="(step, i) in guideSteps" :key="i">
            <div class="step-num">{{ i + 1 }}</div>
            <div>
              <div class="step-title">{{ step.title }}</div>
              <div class="step-desc">{{ step.desc }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const store = useConnectionStore()
const loading = ref(false)
const loadingDbs = ref(false)
const dbError = ref('')
const dbList = ref([])
const serverVersion = ref('...')

const stats = ref([
  { icon: '🖥', label: '服务器版本', value: '...' },
  { icon: '🟢', label: '连接状态', value: '已连接' },
  { icon: '🗄', label: '数据库数量', value: '...' },
  { icon: '🔗', label: '连接地址', value: `${store.conn?.host}:${store.conn?.port}` },
])

const connInfo = ref([
  { key: '主机', val: store.conn?.host },
  { key: '端口', val: store.conn?.port },
  { key: '用户名', val: store.conn?.username },
  { key: '协议', val: 'REST API (taosAdapter)' },
  { key: '认证', val: 'Token' },
])

const guideSteps = [
  { title: '浏览数据库', desc: '在左侧树形面板中展开数据库查看表结构' },
  { title: '执行 SQL', desc: '切换到"SQL 查询"页面，输入查询语句并按 F5 或 Ctrl+Enter 执行' },
  { title: '可视化图表', desc: '切换到"图表"页面，选择表和字段，生成时序折线/柱状/面积图' },
  { title: '导出数据', desc: '在查询结果页面点击"导出 CSV"按钮下载数据' },
]

onMounted(() => loadAll())

async function loadAll() {
  loading.value = true
  await Promise.all([loadServerInfo(), loadDatabases()])
  loading.value = false
}

async function loadServerInfo() {
  try {
    const info = await api.getServerInfo(store.conn)
    serverVersion.value = info.version
    stats.value[0].value = info.version
  } catch {}
}

async function loadDatabases() {
  loadingDbs.value = true
  dbError.value = ''
  try {
    const dbs = await api.getDatabases(store.conn)
    dbList.value = dbs.filter(d => !['information_schema', 'performance_schema'].includes(d.name))
    stats.value[2].value = dbList.value.length + ' 个'
  } catch (e) {
    dbError.value = e.message
  } finally {
    loadingDbs.value = false
  }
}
</script>

<style scoped>
.page-wrap {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: hidden;
  background: var(--bg-base);
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-surface);
}
.page-title { font-size: 16px; font-weight: 700; }

.overview-body {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Stats grid */
.stats-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 14px;
}
.stat-card {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 16px 18px;
  display: flex;
  align-items: center;
  gap: 14px;
  transition: var(--transition);
}
.stat-card:hover { border-color: var(--accent); box-shadow: var(--shadow-glow); }
.stat-icon { font-size: 28px; }
.stat-value { font-size: 18px; font-weight: 700; color: var(--text-primary); }
.stat-label { font-size: 11px; color: var(--text-muted); margin-top: 2px; }

/* Section */
.section { margin-bottom: 0; }
.section-title {
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 12px;
}

/* Info table */
.info-table {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
}
.info-row {
  display: flex;
  align-items: center;
  padding: 10px 16px;
  border-bottom: 1px solid rgba(30,58,95,0.4);
  font-size: 13px;
}
.info-row:last-child { border-bottom: none; }
.info-key { width: 120px; color: var(--text-muted); flex-shrink: 0; }
.info-val { font-family: 'JetBrains Mono', monospace; color: var(--text-primary); font-size: 12px; }

/* DB grid */
.db-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.db-card {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  cursor: pointer;
  transition: var(--transition);
}
.db-card:hover { border-color: var(--accent); background: var(--bg-elevated); }
.db-card-name { font-size: 13px; font-weight: 500; }
.no-data { color: var(--text-muted); font-size: 13px; font-style: italic; }

/* Guide steps */
.guide-steps { display: flex; flex-direction: column; gap: 10px; }
.guide-step {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 14px 16px;
}
.step-num {
  width: 24px; height: 24px;
  background: var(--accent);
  color: #fff;
  border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 12px; font-weight: 700;
  flex-shrink: 0;
}
.step-title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
.step-desc { font-size: 12px; color: var(--text-secondary); margin-top: 3px; }
.loading-row { display: flex; align-items: center; gap: 8px; color: var(--text-muted); font-size: 13px; }
</style>
