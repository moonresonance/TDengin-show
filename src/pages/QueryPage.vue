<template>
  <div class="page-wrap">
    <div class="page-header">
      <h1 class="page-title">✏️ SQL 查询 / 执行</h1>
      <div class="header-right">
        <span v-if="activeTable" class="badge badge-info">{{ activeTable }}</span>
      </div>
    </div>

    <div class="editor-area">
      <!-- Toolbar -->
      <div class="editor-toolbar">
        <button class="btn btn-primary btn-sm" @click="runSql" :disabled="running">
          <span v-if="running" class="spinner"></span>
          <span v-else>▶</span>
          {{ running ? '执行中...' : '运行 (F5)' }}
        </button>
        <button class="btn btn-secondary btn-sm" @click="clearSql">清空</button>
        <select class="select" style="width:160px;" v-model="selectedDb">
          <option value="">选择数据库（可选）</option>
          <option v-for="db in databases" :key="db" :value="db">{{ db }}</option>
        </select>
        <div class="toolbar-timing" v-if="lastTiming !== null">
          <span :class="lastSuccess ? 'timing-ok' : 'timing-err'">
            {{ lastSuccess ? '✅ 成功' : '❌ 失败' }}
          </span>
          <span class="timing-ms">{{ lastTiming }}ms</span>
          <span class="timing-rows" v-if="lastSuccess && rows.length">| {{ rows.length }} 行</span>
        </div>
      </div>

      <!-- SQL editor -->
      <div class="sql-editor-box">
        <div class="line-nums" ref="lineNumRef">
          <div v-for="n in lineCount" :key="n">{{ n }}</div>
        </div>
        <textarea
          ref="editorRef"
          class="sql-textarea"
          v-model="sql"
          spellcheck="false"
          placeholder="输入 SQL 语句，支持 SELECT / CREATE / DROP / INSERT / ALTER 等&#10;按 F5 或 Ctrl+Enter 执行"
          @keydown.f5.prevent="runSql"
          @keydown.ctrl.enter.prevent="runSql"
          @scroll="syncScroll"
        ></textarea>
      </div>
    </div>

    <!-- Result area -->
    <div class="results-area">
      <!-- Execution status banner -->
      <div v-if="execResult" class="exec-banner fade-in"
           :class="execResult.success ? 'exec-success' : 'exec-error'">
        <div class="exec-banner-left">
          <span class="exec-icon">{{ execResult.success ? '✅' : '❌' }}</span>
          <div class="exec-text">
            <div class="exec-status">{{ execResult.success ? '执行成功' : '执行失败' }}</div>
            <div class="exec-msg">{{ execResult.message }}</div>
          </div>
        </div>
        <div class="exec-banner-right">
          <span class="exec-timing">{{ execResult.timing }}ms</span>
          <span v-if="execResult.success && execResult.rows" class="exec-rows">
            影响行数 {{ execResult.rows }}
          </span>
          <button class="btn btn-icon" @click="execResult = null" title="关闭">✕</button>
        </div>
      </div>

      <!-- Results table header -->
      <div class="results-header" v-if="columns.length || execResult?.success">
        <span class="results-label">
          {{ columns.length ? `查询结果（${rows.length} 行）` : '执行完成' }}
        </span>
        <div class="results-actions" v-if="columns.length">
          <button class="btn btn-secondary btn-sm" @click="exportCsv">⬇ 导出 CSV</button>
        </div>
      </div>

      <div v-if="columns.length" class="results-table-wrap fade-in">
        <div class="data-table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th v-for="col in columns" :key="col.name">
                  {{ col.name }}<span class="col-type">{{ col.type }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, i) in pagedRows" :key="i">
                <td v-for="(val, j) in row" :key="j" :title="String(val ?? '')">{{ val ?? 'NULL' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="pagination" v-if="totalPages > 1">
          <button class="btn btn-secondary btn-sm" @click="page--" :disabled="page <= 1">‹ 上一页</button>
          <span class="page-info">{{ page }} / {{ totalPages }}（共 {{ rows.length }} 行）</span>
          <button class="btn btn-secondary btn-sm" @click="page++" :disabled="page >= totalPages">下一页 ›</button>
        </div>
      </div>

      <div v-else-if="!running && !execResult" class="results-empty">
        <span>结果将在此处显示</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, inject, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const store = useConnectionStore()
const activeTable = inject('activeTable', ref(''))

const sql = ref('')
const running = ref(false)
const execResult = ref(null)
const columns = ref([])
const rows = ref([])
const lastTiming = ref(null)
const lastSuccess = ref(true)
const page = ref(1)
const pageSize = 100
const databases = ref([])
const selectedDb = ref('')
const editorRef = ref(null)
const lineNumRef = ref(null)

const lineCount = computed(() => sql.value.split('\n').length || 1)
const totalPages = computed(() => Math.ceil(rows.value.length / pageSize))
const pagedRows = computed(() => {
  const start = (page.value - 1) * pageSize
  return rows.value.slice(start, start + pageSize)
})

watch(activeTable, (val) => {
  if (val) {
    sql.value = `SELECT * FROM ${val} LIMIT 200`
    runSql()
  }
})

onMounted(async () => {
  try {
    const dbs = await api.getDatabases(store.conn)
    databases.value = dbs
      .filter(d => !['information_schema', 'performance_schema'].includes(d.name))
      .map(d => d.name)
  } catch {}
})

function syncScroll() {
  if (lineNumRef.value && editorRef.value) {
    lineNumRef.value.scrollTop = editorRef.value.scrollTop
  }
}

// Determine if a SQL statement is a SELECT/SHOW/DESCRIBE (returns rows)
function isQuerySql(s) {
  const upper = s.trimStart().toUpperCase()
  return (
    upper.startsWith('SELECT') ||
    upper.startsWith('SHOW') ||
    upper.startsWith('DESCRIBE') ||
    upper.startsWith('EXPLAIN')
  )
}

async function runSql() {
  const sqlText = sql.value.trim()
  if (!sqlText) return

  running.value = true
  execResult.value = null
  columns.value = []
  rows.value = []
  page.value = 1

  // Use execute() which never throws and always returns structured result
  const res = await api.execute(store.conn, sqlText)
  lastTiming.value = res.timing
  lastSuccess.value = res.success
  execResult.value = res

  if (res.success) {
    // If result has column_meta + data, display as table
    if (res.column_meta?.length && Array.isArray(res.data)) {
      columns.value = res.column_meta.map(m => ({ name: m[0], type: m[1] }))
      rows.value = res.data
      // If it's just a SELECT result, don't show the banner — table is enough
      if (isQuerySql(sqlText) && res.data.length > 0) {
        execResult.value = null
      }
    }
  }

  running.value = false
}

function clearSql() {
  sql.value = ''
  columns.value = []
  rows.value = []
  execResult.value = null
  lastTiming.value = null
}

function exportCsv() {
  const header = columns.value.map(c => c.name).join(',')
  const body = rows.value.map(r =>
    r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')
  ).join('\n')
  const blob = new Blob([header + '\n' + body], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'query_result.csv'
  a.click()
  URL.revokeObjectURL(url)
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
.page-title { font-size: 16px; font-weight: 700; color: var(--text-primary); }
.header-right { display: flex; align-items: center; gap: 8px; }

/* Editor */
.editor-area {
  flex: 0 0 220px;
  display: flex;
  flex-direction: column;
  border-bottom: 1px solid var(--border);
}
.editor-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: var(--bg-elevated);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}
.toolbar-timing {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
  font-size: 12px;
}
.timing-ok  { color: var(--success); font-weight: 600; }
.timing-err { color: var(--danger);  font-weight: 600; }
.timing-ms  { font-family: 'JetBrains Mono', monospace; color: var(--text-muted); }
.timing-rows { color: var(--text-muted); }

.sql-editor-box {
  flex: 1;
  display: flex;
  overflow: hidden;
  background: #0d1117;
}
.line-nums {
  padding: 12px 8px 12px 0;
  background: #0d1117;
  text-align: right;
  color: var(--text-muted);
  font-size: 12px;
  font-family: 'JetBrains Mono', monospace;
  line-height: 1.7;
  overflow: hidden;
  min-width: 44px;
  border-right: 1px solid var(--border);
  user-select: none;
}
.line-nums > div { padding: 0 8px; }
.sql-textarea {
  flex: 1;
  background: transparent;
  border: none;
  color: #e2e8f0;
  font-family: 'JetBrains Mono', monospace;
  font-size: 13px;
  line-height: 1.7;
  padding: 12px 16px;
  resize: none;
  outline: none;
  tab-size: 2;
}
.sql-textarea::placeholder { color: var(--text-muted); }

/* Results */
.results-area {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Execution status banner */
.exec-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  gap: 12px;
  border-bottom: 1px solid rgba(255,255,255,0.05);
}
.exec-success { background: rgba(16,185,129,0.1); border-left: 3px solid var(--success); }
.exec-error   { background: rgba(239,68,68,0.1);  border-left: 3px solid var(--danger); }
.exec-banner-left { display: flex; align-items: flex-start; gap: 10px; }
.exec-icon { font-size: 18px; line-height: 1; margin-top: 1px; }
.exec-status { font-size: 13px; font-weight: 700; color: var(--text-primary); }
.exec-msg { font-size: 12px; color: var(--text-secondary); font-family: 'JetBrains Mono', monospace; margin-top: 2px; }
.exec-banner-right { display: flex; align-items: center; gap: 10px; flex-shrink: 0; }
.exec-timing { font-size: 12px; font-family: 'JetBrains Mono', monospace; color: var(--text-muted); }
.exec-rows { font-size: 12px; color: var(--text-muted); }

.results-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border);
}
.results-label { font-size: 13px; font-weight: 600; color: var(--text-secondary); }
.results-actions { display: flex; gap: 8px; }

.results-table-wrap {
  flex: 1;
  overflow: auto;
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.results-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  font-size: 14px;
  font-style: italic;
}
.col-type {
  font-size: 9px;
  color: var(--text-muted);
  margin-left: 4px;
  font-weight: 400;
  text-transform: lowercase;
}
.pagination {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 0;
  justify-content: center;
}
.page-info { font-size: 12px; color: var(--text-secondary); }
</style>
