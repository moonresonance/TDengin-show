<template>
  <div class="page-wrap">
    <div class="page-header">
      <h1 class="page-title">🗄 数据库管理</h1>
    </div>

    <div class="manage-body">
      <!-- Left: operation selector -->
      <div class="op-sidebar">
        <div class="op-group">
          <div class="op-group-title">数据库操作</div>
          <button v-for="op in dbOps" :key="op.key"
            class="op-btn" :class="{ active: currentOp === op.key }"
            @click="selectOp(op.key)">
            <span class="op-icon">{{ op.icon }}</span>
            {{ op.label }}
          </button>
        </div>
        <div class="op-group">
          <div class="op-group-title">数据表操作</div>
          <button v-for="op in tableOps" :key="op.key"
            class="op-btn" :class="{ active: currentOp === op.key }"
            @click="selectOp(op.key)">
            <span class="op-icon">{{ op.icon }}</span>
            {{ op.label }}
          </button>
        </div>
        <div class="op-group">
          <div class="op-group-title">数据操作</div>
          <button v-for="op in dataOps" :key="op.key"
            class="op-btn" :class="{ active: currentOp === op.key }"
            @click="selectOp(op.key)">
            <span class="op-icon">{{ op.icon }}</span>
            {{ op.label }}
          </button>
        </div>
      </div>

      <!-- Right: form -->
      <div class="op-content">
        <!-- ===== CREATE DATABASE ===== -->
        <template v-if="currentOp === 'createDb'">
          <div class="op-title">➕ 新建数据库</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库名称 *</label>
                <input v-model="f.dbName" class="input" placeholder="my_database" />
              </div>
              <div class="form-group">
                <label class="form-label">时间精度</label>
                <select v-model="f.precision" class="select">
                  <option value="ms">ms（毫秒）</option>
                  <option value="us">us（微秒）</option>
                  <option value="ns">ns（纳秒）</option>
                </select>
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">副本数 REPLICA</label>
                <input v-model="f.replica" class="input" type="number" min="1" max="3" placeholder="1" />
              </div>
              <div class="form-group">
                <label class="form-label">KEEP (天)</label>
                <input v-model="f.keep" class="input" type="number" placeholder="3650" />
              </div>
            </div>
            <div class="sql-preview">
              <span class="sql-label">预览 SQL</span>
              <code>{{ previewSql }}</code>
            </div>
            <button class="btn btn-primary exec-btn" @click="runOp" :disabled="running || !f.dbName">
              <span v-if="running" class="spinner"></span>
              ▶ 执行创建
            </button>
          </div>
        </template>

        <!-- ===== DROP DATABASE ===== -->
        <template v-else-if="currentOp === 'dropDb'">
          <div class="op-title">🗑 删除数据库</div>
          <div class="form-card">
            <div class="form-group">
              <label class="form-label">选择数据库 *</label>
              <select v-model="f.dbName" class="select" @change="refreshDbs">
                <option value="">-- 请选择 --</option>
                <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
              </select>
            </div>
            <div class="alert alert-error" v-if="f.dbName" style="margin-top:12px;">
              ⚠ 此操作将永久删除数据库 <strong>{{ f.dbName }}</strong> 及其全部数据，不可恢复！
            </div>
            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-danger exec-btn" @click="runOp" :disabled="running || !f.dbName">
              <span v-if="running" class="spinner"></span>
              🗑 确认删除
            </button>
          </div>
        </template>

        <!-- ===== CREATE TABLE ===== -->
        <template v-else-if="currentOp === 'createTable'">
          <div class="op-title">➕ 新建数据表</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="f.dbName" class="select" @change="loadTables">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <input v-model="f.tableName" class="input" placeholder="my_table" />
              </div>
            </div>

            <!-- Columns editor -->
            <div class="cols-editor">
              <div class="cols-header">
                <span class="form-label">字段定义</span>
                <button class="btn btn-secondary btn-sm" @click="addColumn">+ 添加字段</button>
              </div>
              <div class="col-row col-header-row">
                <span>字段名</span><span>类型</span><span>长度/精度</span><span>备注</span><span></span>
              </div>
              <div v-for="(col, i) in f.columns" :key="i" class="col-row">
                <input v-model="col.name" class="input input-sm" placeholder="列名" :disabled="i === 0" />
                <select v-model="col.type" class="select input-sm" :disabled="i === 0" translate="no">
                  <option translate="no">TIMESTAMP</option>
                  <option translate="no">BIGINT</option>
                  <option translate="no">INT</option>
                  <option translate="no">SMALLINT</option>
                  <option translate="no">TINYINT</option>
                  <option translate="no">FLOAT</option>
                  <option translate="no">DOUBLE</option>
                  <option translate="no">BOOL</option>
                  <option translate="no">BINARY</option>
                  <option translate="no">NCHAR</option>
                  <option translate="no">VARCHAR</option>
                </select>
                <input v-model="col.length" class="input input-sm" placeholder="如 64" :disabled="!needsLength(col.type)" />
                <input v-model="col.comment" class="input input-sm" placeholder="注释" />
                <button class="btn btn-icon" @click="removeColumn(i)" :disabled="i === 0" title="删除">✕</button>
              </div>
            </div>

            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-primary exec-btn" @click="runOp" :disabled="running || !f.dbName || !f.tableName">
              <span v-if="running" class="spinner"></span>
              ▶ 执行创建
            </button>
          </div>
        </template>

        <!-- ===== DROP TABLE ===== -->
        <template v-else-if="currentOp === 'dropTable'">
          <div class="op-title">🗑 删除数据表</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="f.dbName" class="select" @change="loadTables">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <select v-model="f.tableName" class="select">
                  <option value="">-- 请选择 --</option>
                  <option v-for="t in tables" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
            </div>
            <div class="alert alert-error" v-if="f.tableName" style="margin-top:12px;">
              ⚠ 将永久删除表 <strong>{{ f.dbName }}.{{ f.tableName }}</strong> 及全部数据，不可恢复！
            </div>
            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-danger exec-btn" @click="runOp" :disabled="running || !f.tableName">
              <span v-if="running" class="spinner"></span>
              🗑 确认删除
            </button>
          </div>
        </template>

        <!-- ===== DESCRIBE TABLE ===== -->
        <template v-else-if="currentOp === 'descTable'">
          <div class="op-title">🔍 查看表结构</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="f.dbName" class="select" @change="loadTables">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <select v-model="f.tableName" class="select">
                  <option value="">-- 请选择 --</option>
                  <option v-for="t in tables" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
            </div>
            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-primary exec-btn" @click="runOp" :disabled="running || !f.tableName">
              <span v-if="running" class="spinner"></span>
              ▶ 查询结构
            </button>
          </div>
        </template>

        <!-- ===== ADD COLUMN ===== -->
        <template v-else-if="currentOp === 'addCol'">
          <div class="op-title">📝 添加字段</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="f.dbName" class="select" @change="loadTables">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <select v-model="f.tableName" class="select">
                  <option value="">-- 请选择 --</option>
                  <option v-for="t in tables" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
            </div>
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">新字段名 *</label>
                <input v-model="f.colName" class="input" placeholder="new_col" />
              </div>
              <div class="form-group">
                <label class="form-label">类型 *</label>
                <select v-model="f.colType" class="select" translate="no">
                  <option translate="no">BIGINT</option><option translate="no">INT</option><option translate="no">FLOAT</option>
                  <option translate="no">DOUBLE</option><option translate="no">BOOL</option><option translate="no">BINARY</option>
                  <option translate="no">NCHAR</option><option translate="no">VARCHAR</option><option translate="no">TIMESTAMP</option>
                </select>
              </div>
              <div class="form-group" v-if="needsLength(f.colType)">
                <label class="form-label">长度 *</label>
                <input v-model="f.colLength" class="input" type="number" placeholder="64" />
              </div>
            </div>
            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-primary exec-btn" @click="runOp" :disabled="running || !f.tableName || !f.colName">
              <span v-if="running" class="spinner"></span>▶ 执行
            </button>
          </div>
        </template>

        <!-- ===== INSERT DATA ===== -->
        <template v-else-if="currentOp === 'insert'">
          <div class="op-title">📥 插入数据</div>
          <div class="form-card">
            <div class="form-row-2">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="f.dbName" class="select" @change="loadTables">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in databases" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <select v-model="f.tableName" class="select">
                  <option value="">-- 请选择 --</option>
                  <option v-for="t in tables" :key="t" :value="t">{{ t }}</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">VALUES（示例：NOW, 36.5, 'room1'）</label>
              <input v-model="f.values" class="input" placeholder="NOW, 100, 'value'" />
            </div>
            <div class="sql-preview"><span class="sql-label">预览 SQL</span><code>{{ previewSql }}</code></div>
            <button class="btn btn-primary exec-btn" @click="runOp" :disabled="running || !f.tableName || !f.values">
              <span v-if="running" class="spinner"></span>▶ 插入
            </button>
          </div>
        </template>

        <!-- Default empty state -->
        <template v-else>
          <div class="op-empty">
            <div class="op-empty-icon">⚙</div>
            <p>从左侧选择要执行的操作</p>
          </div>
        </template>

        <!-- ===== Execution Result ===== -->
        <div v-if="result" class="result-box fade-in" :class="result.success ? 'result-success' : 'result-error'">
          <div class="result-header">
            <span class="result-status-icon">{{ result.success ? '✅' : '❌' }}</span>
            <span class="result-status-text">{{ result.success ? '执行成功' : '执行失败' }}</span>
            <span class="result-timing">{{ result.timing }}ms</span>
          </div>
          <div class="result-message">{{ result.message }}</div>
          <div v-if="result.success && result.rows > 0" class="result-rows">影响行数：{{ result.rows }}</div>

          <!-- Describe result table -->
          <div v-if="result.success && result.column_meta?.length && result.data?.length" class="result-table-wrap">
            <div class="data-table-wrap">
              <table class="data-table">
                <thead>
                  <tr>
                    <th v-for="col in result.column_meta" :key="col[0]">{{ col[0] }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(row, i) in result.data" :key="i">
                    <td v-for="(val, j) in row" :key="j">{{ val ?? 'NULL' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const store = useConnectionStore()

const currentOp = ref('')
const running = ref(false)
const result = ref(null)
const databases = ref([])
const tables = ref([])

const f = reactive({
  dbName: '', precision: 'ms', replica: 1, keep: 3650,
  tableName: '', columns: [
    { name: 'ts', type: 'TIMESTAMP', length: '', comment: '' },
    { name: 'value', type: 'FLOAT', length: '', comment: '' },
  ],
  colName: '', colType: 'FLOAT', colLength: '',
  values: '',
})

const dbOps = [
  { key: 'createDb', icon: '➕', label: '新建数据库' },
  { key: 'dropDb',   icon: '🗑', label: '删除数据库' },
]
const tableOps = [
  { key: 'createTable', icon: '➕', label: '新建数据表' },
  { key: 'dropTable',   icon: '🗑', label: '删除数据表' },
  { key: 'descTable',   icon: '🔍', label: '查看表结构' },
  { key: 'addCol',      icon: '📝', label: '添加字段' },
]
const dataOps = [
  { key: 'insert', icon: '📥', label: '插入数据' },
]

function needsLength(type) {
  return ['BINARY', 'NCHAR', 'VARCHAR'].includes(type?.toUpperCase())
}

const previewSql = computed(() => {
  switch (currentOp.value) {
    case 'createDb': {
      const opts = []
      if (f.precision) opts.push(`PRECISION '${f.precision}'`)
      if (f.replica)   opts.push(`REPLICA ${f.replica}`)
      if (f.keep)      opts.push(`KEEP ${f.keep}`)
      return `CREATE DATABASE IF NOT EXISTS ${f.dbName || '<name>'} ${opts.join(' ')}`
    }
    case 'dropDb':
      return `DROP DATABASE IF EXISTS ${f.dbName || '<name>'}`
    case 'createTable': {
      if (!f.columns.length) return ''
      const cols = f.columns.map(c => {
        let def = `  ${c.name} ${c.type}`
        if (needsLength(c.type) && c.length) def += `(${c.length})`
        if (c.comment) def += ` COMMENT '${c.comment}'`
        return def
      }).join(',\n')
      return `CREATE TABLE IF NOT EXISTS ${f.dbName || '<db>'}.${f.tableName || '<table>'} (\n${cols}\n)`
    }
    case 'dropTable':
      return `DROP TABLE IF EXISTS ${f.dbName || '<db>'}.${f.tableName || '<table>'}`
    case 'descTable':
      return `DESCRIBE ${f.dbName || '<db>'}.${f.tableName || '<table>'}`
    case 'addCol': {
      const lenStr = needsLength(f.colType) && f.colLength ? `(${f.colLength})` : ''
      return `ALTER TABLE ${f.dbName || '<db>'}.${f.tableName || '<table>'} ADD COLUMN ${f.colName || '<col>'} ${f.colType}${lenStr}`
    }
    case 'insert':
      return `INSERT INTO ${f.dbName || '<db>'}.${f.tableName || '<table>'} VALUES (${f.values || '...'})`
    default:
      return ''
  }
})

onMounted(() => refreshDbs())

async function refreshDbs() {
  try {
    const dbs = await api.getDatabases(store.conn)
    databases.value = dbs
      .filter(d => !['information_schema', 'performance_schema'].includes(d.name))
      .map(d => d.name)
  } catch {}
}

async function loadTables() {
  tables.value = []
  f.tableName = ''
  if (!f.dbName) return
  try {
    const tbls = await api.getTables(store.conn, f.dbName)
    tables.value = tbls.map(t => t.name)
  } catch {}
}

function selectOp(key) {
  currentOp.value = key
  result.value = null
  f.tableName = ''
  tables.value = []
}

function addColumn() {
  f.columns.push({ name: '', type: 'FLOAT', length: '', comment: '' })
}
function removeColumn(i) {
  if (i === 0) return
  f.columns.splice(i, 1)
}

async function runOp() {
  const sql = previewSql.value
  if (!sql || sql.includes('<')) return
  running.value = true
  result.value = null
  const res = await api.execute(store.conn, sql)
  result.value = res
  running.value = false
  // Refresh DB list after create/drop
  if (res.success && ['createDb', 'dropDb'].includes(currentOp.value)) {
    await refreshDbs()
  }
  if (res.success && ['createTable', 'dropTable'].includes(currentOp.value)) {
    await loadTables()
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
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--border);
  background: var(--bg-surface);
}
.page-title { font-size: 16px; font-weight: 700; }

.manage-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* Op sidebar */
.op-sidebar {
  width: 180px;
  min-width: 180px;
  background: var(--bg-surface);
  border-right: 1px solid var(--border);
  overflow-y: auto;
  padding: 12px 8px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.op-group { display: flex; flex-direction: column; gap: 2px; }
.op-group-title {
  font-size: 10px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  padding: 0 8px 6px;
}
.op-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: none;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--text-secondary);
  font-family: inherit;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  text-align: left;
  transition: var(--transition);
}
.op-btn:hover { background: var(--bg-elevated); color: var(--text-primary); }
.op-btn.active { background: rgba(59,130,246,0.15); color: var(--accent-light); }
.op-icon { font-size: 14px; }

/* Op content */
.op-content {
  flex: 1;
  overflow-y: auto;
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.op-title { font-size: 17px; font-weight: 700; color: var(--text-primary); }
.op-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-muted);
}
.op-empty-icon { font-size: 48px; opacity: 0.4; }

/* Form card */
.form-card {
  background: var(--bg-surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 720px;
}
.form-row-2 { display: flex; gap: 12px; flex-wrap: wrap; }
.form-row-2 .form-group { flex: 1; min-width: 160px; }

/* Column editor */
.cols-editor { display: flex; flex-direction: column; gap: 6px; }
.cols-header { display: flex; align-items: center; justify-content: space-between; }
.col-header-row { font-size: 11px; color: var(--text-muted); font-weight: 600; }
.col-row {
  display: grid;
  grid-template-columns: 1.5fr 1.5fr 1fr 1.5fr 32px;
  gap: 6px;
  align-items: center;
}
.input-sm { padding: 6px 8px; font-size: 12px; }

/* SQL preview */
.sql-preview {
  background: #0d1117;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.sql-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-muted); }
.sql-preview code {
  font-family: 'JetBrains Mono', monospace;
  font-size: 12px;
  color: #60a5fa;
  white-space: pre-wrap;
  word-break: break-all;
}

.exec-btn { align-self: flex-start; padding: 10px 24px; }

/* Result box */
.result-box {
  max-width: 720px;
  border-radius: var(--radius-md);
  overflow: hidden;
}
.result-success { border: 1px solid rgba(16,185,129,0.4); background: rgba(16,185,129,0.07); }
.result-error   { border: 1px solid rgba(239,68,68,0.4);  background: rgba(239,68,68,0.07); }
.result-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid rgba(255,255,255,0.06);
}
.result-status-icon { font-size: 18px; }
.result-status-text { font-size: 14px; font-weight: 700; flex: 1; }
.result-timing { font-size: 12px; color: var(--text-muted); font-family: 'JetBrains Mono', monospace; }
.result-message { padding: 10px 16px; font-size: 13px; color: var(--text-secondary); font-family: 'JetBrains Mono', monospace; }
.result-rows { padding: 0 16px 10px; font-size: 12px; color: var(--text-muted); }
.result-table-wrap { padding: 0 16px 16px; }
</style>
