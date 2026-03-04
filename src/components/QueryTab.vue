<template>
  <div class="query-tab">
    <!-- Editor area -->
    <div class="qe-editor-area" :style="{ height: editorH + 'px' }">
      <!-- Toolbar -->
      <div class="qe-toolbar">
        <button class="btn btn-primary" style="height:24px;font-size:11px;" @click="runSql" :disabled="running">
          <span v-if="running" class="spinner"></span>
          <span v-else>▶</span> {{ running ? '执行中...' : '运行 (F5)' }}
        </button>
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="stopQuery" v-if="running">■ 停止</button>
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="clearAll">清空</button>
        <div class="qe-sep"></div>
        <select class="select" style="width:150px;height:24px;font-size:11px;" v-model="selectedDb">
          <option value="">数据库（可选）</option>
          <option v-for="db in databases" :key="db" :value="db">{{ db }}</option>
        </select>
        <div class="qe-sep"></div>
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="exportCsv" :disabled="!rows.length">⬇ CSV</button>

        <!-- Status pill -->
        <div v-if="lastResult" class="exec-pill" :class="lastResult.success ? 'pill-ok' : 'pill-err'">
          {{ lastResult.success ? '✅' : '❌' }}
          {{ lastResult.success ? '成功' : '失败' }}
          &nbsp;·&nbsp;{{ lastResult.timing }}ms
          <template v-if="lastResult.success && rows.length">&nbsp;·&nbsp;{{ rows.length }} 行</template>
        </div>
      </div>

      <!-- Line numbers + textarea -->
      <div class="qe-editor-wrap">
        <div class="qe-linenums" ref="lineNumEl">
          <div v-for="n in lineCount" :key="n">{{ n }}</div>
        </div>
        <textarea
          ref="editorEl"
          class="qe-textarea"
          v-model="sql"
          spellcheck="false"
          placeholder="-- 输入 SQL 语句（F5 或 Ctrl+Enter 执行）&#10;-- 支持 SELECT / CREATE / DROP / INSERT / ALTER / SHOW / DESCRIBE"
          @keydown.f5.prevent="runSql"
          @keydown.ctrl.enter.prevent="runSql"
          @scroll="syncScroll"
        ></textarea>
      </div>
    </div>

    <!-- Resize handle -->
    <div class="qe-resize-handle" @mousedown="startVResize"></div>

    <!-- Result area -->
    <div class="qe-result-area">
      <!-- Error message -->
      <div v-if="lastResult && !lastResult.success" class="qe-error-bar fade-in">
        <span class="err-icon">❌</span>
        <span class="err-msg">{{ lastResult.message }}</span>
        <span class="err-time">{{ lastResult.timing }}ms</span>
      </div>

      <!-- DDL success (no rows) -->
      <div v-else-if="lastResult?.success && !columns.length" class="qe-ok-bar fade-in">
        <span>✅ {{ lastResult.message || '执行成功' }}</span>
        <span class="err-time">{{ lastResult.timing }}ms{{ lastResult.rows ? ` · ${lastResult.rows} 行受影响` : '' }}</span>
      </div>

      <!-- Result grid -->
      <div v-if="columns.length" class="qe-grid-wrap fade-in">
        <div class="grid-wrap">
          <table class="data-grid">
            <thead>
              <tr>
                <th>#</th>
                <th v-for="col in columns" :key="col.name">
                  {{ col.name }}
                  <span class="col-type-tag">{{ col.type }}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, ri) in pagedRows" :key="ri"
                  :class="{ selected: selectedRow === (page-1)*pageSize+ri }"
                  @click="selectedRow = (page-1)*pageSize+ri">
                <td>{{ (page-1)*pageSize + ri + 1 }}</td>
                <td v-for="(val, ci) in row" :key="ci" :title="String(val ?? '')">
                  <span v-if="val === null || val === undefined" class="null-val">NULL</span>
                  <span v-else>{{ val }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Empty state -->
      <div v-else-if="!running && !lastResult" class="qe-empty">
        结果将在此处显示
      </div>

      <!-- Status bar -->
      <div class="exec-status-bar">
        <span v-if="lastResult?.success && columns.length" class="exec-ok">
          共 {{ rows.length }} 行
        </span>
        <span v-else-if="lastResult?.success" class="exec-ok">执行成功</span>
        <span v-else-if="lastResult" class="exec-err">执行失败</span>
        <span v-else class="exec-time">就绪</span>

        <span class="exec-time" v-if="lastResult">{{ lastResult.timing }}ms</span>

        <!-- Pagination -->
        <template v-if="totalPages > 1">
          <div class="page-ctrl">
            <button class="btn btn-ghost" style="padding:0 6px;font-size:11px;" @click="page--" :disabled="page<=1">‹</button>
            <span style="font-size:11px;">{{ page }}/{{ totalPages }}</span>
            <button class="btn btn-ghost" style="padding:0 6px;font-size:11px;" @click="page++" :disabled="page>=totalPages">›</button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const props = defineProps({ tabId: Number, initialSql: String })
const emit  = defineEmits(['titleChange'])
const store = useConnectionStore()

const sql        = ref(props.initialSql || '')
const running    = ref(false)
const lastResult = ref(null)
const columns    = ref([])
const rows       = ref([])
const page       = ref(1)
const pageSize   = 500
const selectedRow= ref(-1)
const databases  = ref([])
const selectedDb = ref('')
const editorEl   = ref(null)
const lineNumEl  = ref(null)
const editorH    = ref(260)

const lineCount  = computed(() => Math.max(1, sql.value.split('\n').length))
const totalPages = computed(() => Math.ceil(rows.value.length / pageSize))
const pagedRows  = computed(() => rows.value.slice((page.value-1)*pageSize, page.value*pageSize))

onMounted(async () => {
  try {
    const dbs = await api.getDatabases(store.conn)
    databases.value = dbs.filter(d => !['information_schema','performance_schema'].includes(d.name)).map(d => d.name)
  } catch {}
  if (props.initialSql) await nextTick(() => runSql())
})

watch(sql, (v) => {
  const first = v.trim().split('\n')[0].slice(0, 30)
  emit('titleChange', first || `查询 ${props.tabId}`)
})

function syncScroll() {
  if (lineNumEl.value && editorEl.value)
    lineNumEl.value.scrollTop = editorEl.value.scrollTop
}

async function runSql() {
  const s = sql.value.trim()
  if (!s) return
  running.value = true
  lastResult.value = null
  columns.value = []
  rows.value = []
  page.value = 1
  selectedRow.value = -1

  const res = await api.execute(store.conn, s)
  lastResult.value = res
  if (res.success) {
    if (res.column_meta?.length) {
      columns.value = res.column_meta.map(m => ({ name: m[0], type: m[1] }))
      rows.value    = res.data || []
    }
  }
  running.value = false
}

function stopQuery() { running.value = false }

function clearAll() {
  sql.value = ''; columns.value = []; rows.value = []
  lastResult.value = null; page.value = 1
}

function exportCsv() {
  const hdr  = columns.value.map(c => c.name).join(',')
  const body = rows.value.map(r => r.map(v => `"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n')
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([hdr+'\n'+body], { type:'text/csv;charset=utf-8;' })),
    download: 'result.csv'
  })
  a.click()
}

// Vertical resize
function startVResize(e) {
  const startY = e.clientY
  const startH = editorH.value
  const onMove = ev => editorH.value = Math.max(100, Math.min(800, startH + ev.clientY - startY))
  const onUp   = () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}
</script>

<style scoped>
.query-tab { display: flex; flex-direction: column; height: 100%; overflow: hidden; background: var(--bg-app); }

.qe-editor-area { display: flex; flex-direction: column; overflow: hidden; flex-shrink: 0; }

.qe-toolbar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px;
  background: var(--bg-tabbar);
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
  flex-shrink: 0;
}
.qe-sep { width:1px; height:18px; background: var(--border-light); margin: 0 2px; }

.exec-pill {
  margin-left: auto;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 600;
}
.pill-ok  { background: rgba(78,201,148,0.15); color: #4ec994; border: 1px solid rgba(78,201,148,0.3); }
.pill-err { background: rgba(241,76,76,0.15);  color: #f14c4c; border: 1px solid rgba(241,76,76,0.3); }

.qe-editor-wrap { display: flex; flex: 1; overflow: hidden; }
.qe-linenums {
  background: #1a1a1a;
  padding: 10px 6px 10px 0;
  text-align: right;
  color: #4d4d4d;
  font-size: 12px;
  font-family: 'JetBrains Mono', monospace;
  line-height: 1.6;
  overflow: hidden;
  min-width: 42px;
  border-right: 1px solid var(--border);
  user-select: none;
  flex-shrink: 0;
}
.qe-linenums > div { padding: 0 8px; }
.qe-textarea {
  flex: 1;
  background: var(--bg-editor);
  border: none;
  color: #d4d4d4;
  font-family: 'JetBrains Mono', 'Consolas', monospace;
  font-size: 13px;
  line-height: 1.6;
  padding: 10px 14px;
  resize: none;
  outline: none;
  tab-size: 4;
}
.qe-textarea::placeholder { color: #454545; }

/* Resize handle between editor and results */
.qe-resize-handle {
  height: 4px;
  background: var(--border);
  cursor: ns-resize;
  flex-shrink: 0;
  transition: background 0.1s;
}
.qe-resize-handle:hover { background: var(--accent); }

.qe-result-area { flex: 1; display: flex; flex-direction: column; overflow: hidden; }

.qe-error-bar {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(241,76,76,0.1);
  border-bottom: 1px solid rgba(241,76,76,0.3);
  font-size: 12px;
  color: #f14c4c;
}
.err-icon { flex-shrink: 0; }
.err-msg  { flex: 1; font-family: 'JetBrains Mono', monospace; word-break: break-all; }
.err-time { flex-shrink: 0; color: var(--text-muted); font-size: 11px; }

.qe-ok-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 12px;
  background: rgba(78,201,148,0.07);
  border-bottom: 1px solid rgba(78,201,148,0.2);
  font-size: 12px;
  color: #4ec994;
}

.qe-grid-wrap { flex: 1; overflow: hidden; }

.qe-empty {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--text-muted);
  font-size: 13px;
  font-style: italic;
}

.col-type-tag {
  font-size: 9px;
  color: var(--text-muted);
  font-weight: 400;
  margin-left: 3px;
}

.page-ctrl { display: flex; align-items: center; gap: 4px; margin-left: auto; }
</style>
