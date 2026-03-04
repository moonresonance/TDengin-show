<template>
  <div class="nv-app">
    <!-- ===== TOOLBAR ===== -->
    <div class="nv-toolbar">
      <button class="btn-toolbar" @click="addQueryTab()" title="新建查询">
        <span class="tool-ico">📝</span>
        <span>新建查询</span>
      </button>
      <div class="toolbar-sep"></div>
      <button class="btn-toolbar" @click="openModal('createDb')" title="新建数据库">
        <span class="tool-ico">🗄</span>
        <span>新建数据库</span>
      </button>
      <button class="btn-toolbar" @click="openModal('createTable')" title="新建数据表">
        <span class="tool-ico">📋</span>
        <span>新建数据表</span>
      </button>
      <div class="toolbar-sep"></div>
      <button class="btn-toolbar" @click="refreshTree()" title="刷新">
        <span class="tool-ico">↻</span>
        <span>刷新</span>
      </button>
      <div class="toolbar-sep"></div>
      <button class="btn-toolbar" @click="confirmDisconnect()" title="断开连接">
        <span class="tool-ico">🔌</span>
        <span>断开</span>
      </button>
    </div>

    <div class="nv-body">
      <!-- ===== OBJECT BROWSER (left) ===== -->
      <div class="nv-sidebar" :style="{ width: sidebarW + 'px' }">
        <div class="sb-header">
          <span class="sb-title">📡 {{ store.conn?.host }}:{{ store.conn?.port }}</span>
          <button class="btn-ghost" style="padding:2px 4px;font-size:11px;" @click="refreshTree()">↻</button>
        </div>

        <div class="sb-search">
          <input class="sb-search-input" v-model="searchQ" placeholder="搜索对象..." />
        </div>

        <div class="sb-tree">
          <!-- Loading -->
          <div v-if="treeLoading" class="tree-msg">
            <span class="spinner"></span> 加载中...
          </div>
          <div v-else-if="treeError" class="tree-msg err">⚠ {{ treeError }}</div>

          <!-- Databases -->
          <div v-for="db in filteredDbs" :key="db.name" class="tree-db">
            <div class="tree-row tree-db-row"
                 :class="{ selected: selDb === db.name }"
                 @click="selDb = db.name; toggleDb(db)"
                 @contextmenu.prevent="showDbCtx($event, db)">
              <span class="tree-arrow">{{ db.open ? '▾' : '▸' }}</span>
              <span class="tree-icon db-icon">🗄</span>
              <span class="tree-label">{{ db.name }}</span>
              <span class="tree-tag">{{ db.tableCount != null ? db.tableCount : '' }}</span>
            </div>

            <!-- Tables under DB -->
            <template v-if="db.open">
              <div class="tree-section-row">
                <span class="tree-icon">📋</span>
                <span class="tree-section-label" @click="toggleSection(db, 'tables')">
                  {{ db.tablesOpen ? '▾' : '▸' }} 数据表 ({{ db.tables?.length || 0 }})
                </span>
              </div>
              <template v-if="db.tablesOpen">
                <div v-if="db.loadingTables" class="tree-msg">
                  <span class="spinner"></span>
                </div>
                <div v-for="tbl in filteredTables(db)" :key="tbl.name"
                     class="tree-row tree-table-row"
                     :class="{ selected: selTable === db.name+'.'+tbl.name }"
                     @click="selTable = db.name+'.'+tbl.name"
                     @dblclick="openTableData(db.name, tbl.name)"
                     @contextmenu.prevent="showTableCtx($event, db.name, tbl.name)">
                  <span class="tree-icon tbl-icon">📄</span>
                  <span class="tree-label">{{ tbl.name }}</span>
                </div>
                <div v-if="!db.loadingTables && db.tables && !db.tables.length" class="tree-empty">（无表）</div>
              </template>
            </template>
          </div>
        </div>

        <!-- Resize handle -->
        <div class="sb-resize-handle" @mousedown="startResize"></div>
      </div>

      <!-- ===== MAIN AREA ===== -->
      <div class="nv-main">
        <!-- Tab bar -->
        <div class="nv-tabbar">
          <div class="tab-list">
            <div v-for="tab in tabs" :key="tab.id"
                 class="nv-tab"
                 :class="{ active: tab.id === activeTabId }"
                 @click="activeTabId = tab.id"
                 @contextmenu.prevent="closeTab(tab.id)">
              <span class="tab-icon">{{ tabIcon(tab.type) }}</span>
              <span class="tab-title">{{ tab.title }}</span>
              <button class="tab-close" @click.stop="closeTab(tab.id)" title="关闭">×</button>
            </div>
          </div>
          <button class="tab-new-btn" @click="addQueryTab()" title="新建查询">＋</button>
        </div>

        <!-- Tab content -->
        <div class="nv-content">
          <!-- Welcome screen when no tabs -->
          <div v-if="!tabs.length" class="welcome-screen">
            <div class="welcome-logo">
              <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
                <rect width="64" height="64" rx="12" fill="#007acc"/>
                <path d="M14 18h36M32 18v28M14 46h36" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
                <circle cx="32" cy="32" r="5" fill="#4fc3f7"/>
              </svg>
            </div>
            <h2 class="welcome-title">TDengine Studio</h2>
            <p class="welcome-sub">已连接到 {{ store.conn?.host }}:{{ store.conn?.port }}</p>
            <div class="welcome-actions">
              <button class="btn btn-primary" @click="addQueryTab()">📝 新建查询</button>
              <button class="btn btn-default" @click="openModal('createDb')">🗄 新建数据库</button>
            </div>
            <p class="welcome-tip">双击左侧数据表可打开数据视图</p>
          </div>

          <!-- Active tab content -->
          <template v-for="tab in tabs" :key="tab.id">
            <div v-show="tab.id === activeTabId" class="tab-pane">

              <!-- QUERY TAB -->
              <QueryTab v-if="tab.type === 'query'"
                :tabId="tab.id"
                :initialSql="tab.initialSql || ''"
                @titleChange="val => tab.title = val" />

              <!-- TABLE DATA TAB -->
              <TableDataTab v-else-if="tab.type === 'tableData'"
                :db="tab.db"
                :table="tab.table"
                @openStructure="openTableStructure(tab.db, tab.table)" />

              <!-- TABLE STRUCTURE TAB -->
              <TableStructureTab v-else-if="tab.type === 'structure'"
                :db="tab.db"
                :table="tab.table" />
            </div>
          </template>
        </div>
      </div>
    </div>

    <!-- ===== STATUS BAR ===== -->
    <div class="nv-statusbar">
      <span class="status-conn">
        <span class="status-dot"></span>
        {{ store.conn?.username }}@{{ store.conn?.host }}:{{ store.conn?.port }}
      </span>
      <span class="status-sep">|</span>
      <span class="status-info">{{ statusMsg }}</span>
      <div class="status-right">
        <span>TDengine Studio v1.0</span>
      </div>
    </div>

    <!-- ===== CONTEXT MENUS ===== -->
    <div v-if="ctxMenu.show" class="ctx-menu"
         :style="{ top: ctxMenu.y+'px', left: ctxMenu.x+'px' }"
         @mouseleave="ctxMenu.show = false">
      <template v-if="ctxMenu.type === 'db'">
        <div class="ctx-item" @click="openModal('createTable', ctxMenu.db)">📋 新建数据表</div>
        <div class="ctx-item" @click="addQueryTab(`-- ${ctxMenu.db}\n`)">📝 新建查询</div>
        <div class="ctx-divider"></div>
        <div class="ctx-item" @click="refreshDbTables(ctxMenu.db)">↻ 刷新</div>
        <div class="ctx-divider"></div>
        <div class="ctx-item danger" @click="openModal('dropDb', ctxMenu.db)">🗑 删除数据库</div>
      </template>
      <template v-if="ctxMenu.type === 'table'">
        <div class="ctx-item" @click="openTableData(ctxMenu.db, ctxMenu.table)">📂 打开表</div>
        <div class="ctx-item" @click="openTableStructure(ctxMenu.db, ctxMenu.table)">🔍 设计表</div>
        <div class="ctx-item" @click="addQueryTab(`SELECT * FROM ${ctxMenu.db}.${ctxMenu.table} LIMIT 200`)">📝 新建查询</div>
        <div class="ctx-divider"></div>
        <div class="ctx-item danger" @click="openModal('dropTable', ctxMenu.db, ctxMenu.table)">🗑 删除表</div>
      </template>
    </div>

    <!-- ===== MODALS ===== -->
    <div v-if="modal.show" class="modal-overlay" @click.self="modal.show = false">
      <div class="modal">
        <div class="modal-header">
          <span class="modal-title">{{ modal.title }}</span>
          <button class="btn-ghost" style="padding:2px 8px;" @click="modal.show = false">×</button>
        </div>
        <div class="modal-body">

          <!-- CREATE DATABASE -->
          <template v-if="modal.type === 'createDb'">
            <div class="modal-form">
              <div class="form-group">
                <label class="form-label">数据库名称 *</label>
                <input v-model="modal.f.dbName" class="input" placeholder="my_database" autofocus />
              </div>
              <div class="form-row-2">
                <div class="form-group">
                  <label class="form-label">时间精度</label>
                  <select v-model="modal.f.precision" class="select">
                    <option value="ms">ms（毫秒）</option>
                    <option value="us">us（微秒）</option>
                    <option value="ns">ns（纳秒）</option>
                  </select>
                </div>
                <div class="form-group">
                  <label class="form-label">保留天数 KEEP</label>
                  <input v-model="modal.f.keep" class="input" type="number" placeholder="3650" />
                </div>
              </div>
              <div class="sql-prev">
                <span class="sql-prev-label">SQL预览</span>
                <code>{{ modalSql }}</code>
              </div>
            </div>
          </template>

          <!-- DROP DATABASE -->
          <template v-else-if="modal.type === 'dropDb'">
            <p style="color:#cca700;margin-bottom:12px;">⚠ 此操作不可恢复，数据将永久丢失！</p>
            <div class="form-group">
              <label class="form-label">确认删除数据库</label>
              <input v-model="modal.f.dbName" class="input" disabled />
            </div>
            <div class="sql-prev"><span class="sql-prev-label">SQL预览</span><code>{{ modalSql }}</code></div>
          </template>

          <!-- CREATE TABLE -->
          <template v-else-if="modal.type === 'createTable'">
            <div class="form-row-2" style="margin-bottom:12px;">
              <div class="form-group">
                <label class="form-label">数据库 *</label>
                <select v-model="modal.f.dbName" class="select">
                  <option value="">-- 请选择 --</option>
                  <option v-for="d in dbNames" :key="d" :value="d">{{ d }}</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">表名 *</label>
                <input v-model="modal.f.tableName" class="input" placeholder="my_table" />
              </div>
            </div>
            <!-- Columns -->
            <div class="cols-table">
              <div class="cols-hdr">
                <span>字段名</span><span>类型</span><span>长度</span><span></span>
              </div>
              <div v-for="(col, i) in modal.f.columns" :key="i" class="cols-row">
                <input v-model="col.name" class="input" placeholder="col_name" :disabled="i===0" />
                <select v-model="col.type" class="select" :disabled="i===0" translate="no">
                  <option v-for="t in colTypes" :key="t" :value="t" translate="no">{{ t }}</option>
                </select>
                <input v-model="col.len" class="input" placeholder="64"
                       :disabled="!needsLen(col.type)" type="number" />
                <button class="btn-ghost" style="padding:2px 6px;" @click="modal.f.columns.splice(i,1)"
                        :disabled="i===0">✕</button>
              </div>
              <button class="btn btn-ghost" style="margin-top:6px;font-size:11px;"
                      @click="modal.f.columns.push({name:'',type:'FLOAT',len:''})">＋ 添加字段</button>
            </div>
            <div class="sql-prev"><span class="sql-prev-label">SQL预览</span><code>{{ modalSql }}</code></div>
          </template>

          <!-- DROP TABLE -->
          <template v-else-if="modal.type === 'dropTable'">
            <p style="color:#cca700;margin-bottom:12px;">⚠ 将永久删除此表及全部数据！</p>
            <div class="form-group">
              <label class="form-label">确认删除</label>
              <input :value="modal.f.dbName + '.' + modal.f.tableName" class="input" disabled />
            </div>
            <div class="sql-prev"><span class="sql-prev-label">SQL预览</span><code>{{ modalSql }}</code></div>
          </template>

        </div>
        <div class="modal-footer">
          <div v-if="modal.result" class="modal-result" :class="modal.result.success ? 'modal-ok' : 'modal-err'">
            {{ modal.result.success ? '✅' : '❌' }} {{ modal.result.message }}
          </div>
          <button class="btn btn-default" @click="modal.show = false">取消</button>
          <button class="btn btn-primary" @click="runModal" :disabled="modal.running">
            <span v-if="modal.running" class="spinner"></span>
            执行
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'
import QueryTab from '../components/QueryTab.vue'
import TableDataTab from '../components/TableDataTab.vue'
import TableStructureTab from '../components/TableStructureTab.vue'

const router  = useRouter()
const store   = useConnectionStore()

// ===== Sidebar state =====
const sidebarW     = ref(240)
const searchQ      = ref('')
const databases    = ref([])
const treeLoading  = ref(false)
const treeError    = ref('')
const selDb        = ref('')
const selTable     = ref('')
const statusMsg    = ref('就绪')

// ===== Tab state =====
let tabCounter = 0
const tabs       = ref([])
const activeTabId = ref(null)

// ===== Context menu =====
const ctxMenu = reactive({ show: false, x: 0, y: 0, type: '', db: '', table: '' })

// ===== Modal =====
const modal = reactive({
  show: false, type: '', title: '', running: false, result: null,
  f: { dbName: '', tableName: '', precision: 'ms', keep: 3650,
       columns: [{ name: 'ts', type: 'TIMESTAMP', len: '' }, { name: 'value', type: 'FLOAT', len: '' }] }
})

const colTypes = ['TIMESTAMP','BIGINT','INT','SMALLINT','TINYINT','FLOAT','DOUBLE','BOOL','BINARY','NCHAR','VARCHAR']
const dbNames  = computed(() => databases.value.map(d => d.name))

const filteredDbs = computed(() => {
  if (!searchQ.value) return databases.value
  const q = searchQ.value.toLowerCase()
  return databases.value.filter(d => d.name.toLowerCase().includes(q))
})
function filteredTables(db) {
  if (!searchQ.value) return db.tables || []
  const q = searchQ.value.toLowerCase()
  return (db.tables || []).filter(t => t.name.toLowerCase().includes(q))
}

// Modal SQL preview
const modalSql = computed(() => {
  const f = modal.f
  switch (modal.type) {
    case 'createDb': {
      const opts = [`PRECISION '${f.precision}'`, f.keep ? `KEEP ${f.keep}` : ''].filter(Boolean).join(' ')
      return `CREATE DATABASE IF NOT EXISTS ${f.dbName || '<name>'} ${opts}`
    }
    case 'dropDb':
      return `DROP DATABASE IF EXISTS ${f.dbName || '<name>'}`
    case 'createTable': {
      const cols = (f.columns || []).map(c => {
        let def = `  ${c.name || '<col>'} ${c.type}`
        if (needsLen(c.type) && c.len) def += `(${c.len})`
        return def
      }).join(',\n')
      return `CREATE TABLE IF NOT EXISTS ${f.dbName || '<db>'}.${f.tableName || '<table>'} (\n${cols}\n)`
    }
    case 'dropTable':
      return `DROP TABLE IF EXISTS ${f.dbName || '<db>'}.${f.tableName || '<table>'}`
    default: return ''
  }
})

function needsLen(t) { return ['BINARY','NCHAR','VARCHAR'].includes(t?.toUpperCase()) }

function tabIcon(type) {
  return { query: '📝', tableData: '📋', structure: '🔍' }[type] || '📄'
}

// ===== Load databases =====
onMounted(() => {
  loadDatabases()
  document.addEventListener('click', closeCtx)
})
onBeforeUnmount(() => {
  document.removeEventListener('click', closeCtx)
})

async function loadDatabases() {
  treeLoading.value = true
  treeError.value = ''
  try {
    const dbs = await api.getDatabases(store.conn)
    databases.value = dbs
      .filter(d => !['information_schema', 'performance_schema'].includes(d.name))
      .map(d => ({ ...d, open: false, tablesOpen: true, tables: [], loadingTables: false, tableCount: null }))
  } catch (e) {
    treeError.value = e.message
  } finally {
    treeLoading.value = false
  }
}

async function toggleDb(db) {
  db.open = !db.open
  if (db.open && !db.tables.length) await loadDbTables(db)
}

async function toggleSection(db, section) {
  if (section === 'tables') db.tablesOpen = !db.tablesOpen
}

async function loadDbTables(db) {
  db.loadingTables = true
  try {
    const t = await api.getTables(store.conn, db.name)
    db.tables = t
    db.tableCount = t.length
  } catch { db.tables = [] }
  finally { db.loadingTables = false }
}

async function refreshDbTables(dbName) {
  const db = databases.value.find(d => d.name === dbName)
  if (db) { db.tables = []; await loadDbTables(db) }
}

function refreshTree() { databases.value = []; loadDatabases() }

// ===== Tab management =====
function addQueryTab(initialSql = '') {
  tabCounter++
  const id = tabCounter
  tabs.value.push({ id, type: 'query', title: `查询 ${id}`, initialSql })
  activeTabId.value = id
}

function openTableData(db, table) {
  const existing = tabs.value.find(t => t.type === 'tableData' && t.db === db && t.table === table)
  if (existing) { activeTabId.value = existing.id; return }
  tabCounter++
  const id = tabCounter
  tabs.value.push({ id, type: 'tableData', title: table, db, table })
  activeTabId.value = id
  selTable.value = `${db}.${table}`
  statusMsg.value = `${db}.${table}`
}

function openTableStructure(db, table) {
  const existing = tabs.value.find(t => t.type === 'structure' && t.db === db && t.table === table)
  if (existing) { activeTabId.value = existing.id; return }
  tabCounter++
  const id = tabCounter
  tabs.value.push({ id, type: 'structure', title: `[结构] ${table}`, db, table })
  activeTabId.value = id
}

function closeTab(id) {
  const idx = tabs.value.findIndex(t => t.id === id)
  if (idx === -1) return
  tabs.value.splice(idx, 1)
  if (activeTabId.value === id) {
    activeTabId.value = tabs.value[Math.max(0, idx - 1)]?.id ?? null
  }
}

// ===== Context menus =====
function showDbCtx(e, db) {
  ctxMenu.show = true; ctxMenu.x = e.clientX; ctxMenu.y = e.clientY
  ctxMenu.type = 'db'; ctxMenu.db = db.name; ctxMenu.table = ''
}
function showTableCtx(e, db, table) {
  ctxMenu.show = true; ctxMenu.x = e.clientX; ctxMenu.y = e.clientY
  ctxMenu.type = 'table'; ctxMenu.db = db; ctxMenu.table = table
}
function closeCtx() { ctxMenu.show = false }

// ===== Modals =====
function openModal(type, db = '', table = '') {
  modal.type = type
  modal.result = null
  modal.running = false
  modal.f.dbName = db
  modal.f.tableName = table
  modal.f.precision = 'ms'
  modal.f.keep = 3650
  modal.f.columns = [{ name: 'ts', type: 'TIMESTAMP', len: '' }, { name: 'value', type: 'FLOAT', len: '' }]
  modal.title = { createDb: '新建数据库', dropDb: '删除数据库', createTable: '新建数据表', dropTable: '删除数据表' }[type]
  modal.show = true
}

async function runModal() {
  const sql = modalSql.value
  if (!sql || sql.includes('<')) return
  modal.running = true
  modal.result = null
  const res = await api.execute(store.conn, sql)
  modal.result = res
  modal.running = false
  if (res.success) {
    statusMsg.value = `执行成功: ${sql.split('\n')[0]}`
    if (['createDb','dropDb'].includes(modal.type)) refreshTree()
    if (['createTable','dropTable'].includes(modal.type)) refreshDbTables(modal.f.dbName)
  }
}

// ===== Sidebar resize =====
function startResize(e) {
  const startX = e.clientX
  const startW = sidebarW.value
  function onMove(ev) { sidebarW.value = Math.max(160, Math.min(500, startW + ev.clientX - startX)) }
  function onUp()   { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}

function confirmDisconnect() {
  if (confirm('确认断开连接？')) { store.disconnect(); router.push('/') }
}
</script>

<style scoped>
/* ===== App shell ===== */
.nv-app {
  display: flex;
  flex-direction: column;
  height: 100vh;
  width: 100vw;
  background: var(--bg-app);
  overflow: hidden;
}

/* ===== Toolbar ===== */
.nv-toolbar {
  height: var(--toolbar-h);
  background: var(--bg-toolbar);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  padding: 0 6px;
  gap: 2px;
  flex-shrink: 0;
}
.toolbar-sep {
  width: 1px; height: 20px;
  background: var(--border-light);
  margin: 0 4px;
}

/* ===== Body ===== */
.nv-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}

/* ===== Sidebar ===== */
.nv-sidebar {
  background: var(--bg-sidebar);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  position: relative;
  flex-shrink: 0;
}
.sb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  background: var(--bg-tabbar);
  border-bottom: 1px solid var(--border);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
}
.sb-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.sb-search { padding: 4px 6px; border-bottom: 1px solid var(--border); }
.sb-search-input {
  width: 100%;
  padding: 4px 8px;
  background: var(--bg-input);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  font-size: 11px;
  outline: none;
  font-family: inherit;
}
.sb-search-input:focus { border-color: var(--border-focus); }

.sb-tree { flex: 1; overflow-y: auto; overflow-x: hidden; padding: 4px 0; }

/* Tree rows */
.tree-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px 8px;
  cursor: pointer;
  font-size: 12px;
  color: var(--text-primary);
  transition: background 0.1s;
  user-select: none;
  white-space: nowrap;
  overflow: hidden;
}
.tree-row:hover { background: rgba(255,255,255,0.06); }
.tree-row.selected { background: var(--bg-selected); }

.tree-db-row { font-weight: 500; color: var(--text-accent); padding-left: 6px; }
.tree-section-row {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px 2px 20px;
  font-size: 11px;
  color: var(--text-secondary);
  cursor: pointer;
  user-select: none;
}
.tree-section-label:hover { color: var(--text-primary); }
.tree-table-row { padding-left: 36px; font-size: 12px; }
.tree-arrow { font-size: 9px; width: 10px; flex-shrink: 0; color: var(--text-muted); }
.tree-icon { font-size: 13px; flex-shrink: 0; }
.tree-label { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.tree-tag { font-size: 10px; color: var(--text-muted); margin-left: auto; }
.tree-msg { display: flex; align-items: center; gap: 6px; padding: 6px 12px; font-size: 11px; color: var(--text-muted); }
.tree-msg.err { color: var(--danger); }
.tree-empty { padding: 2px 36px; font-size: 11px; color: var(--text-muted); font-style: italic; }

/* Sidebar resize handle */
.sb-resize-handle {
  position: absolute;
  right: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  cursor: col-resize;
  z-index: 10;
}
.sb-resize-handle:hover { background: var(--accent); }

/* ===== Main area ===== */
.nv-main { flex: 1; display: flex; flex-direction: column; overflow: hidden; }

/* Tab bar */
.nv-tabbar {
  height: var(--tabbar-h);
  background: var(--bg-tabbar);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: flex-end;
  overflow-x: auto;
  overflow-y: hidden;
  flex-shrink: 0;
}
.nv-tabbar::-webkit-scrollbar { height: 3px; }
.tab-list { display: flex; align-items: flex-end; height: 100%; }
.nv-tab {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 12px 0 10px;
  height: calc(100% - 2px);
  background: var(--bg-tabbar);
  border-right: 1px solid var(--border);
  color: var(--text-muted);
  font-size: 12px;
  cursor: pointer;
  transition: var(--transition);
  white-space: nowrap;
  max-width: 180px;
  position: relative;
}
.nv-tab:hover { background: var(--bg-app); color: var(--text-primary); }
.nv-tab.active {
  background: var(--bg-app);
  color: var(--text-primary);
  border-top: 2px solid var(--accent);
  margin-top: 2px;
}
.tab-icon  { font-size: 12px; }
.tab-title { flex: 1; overflow: hidden; text-overflow: ellipsis; }
.tab-close {
  width: 16px; height: 16px;
  display: flex; align-items: center; justify-content: center;
  border: none;
  border-radius: 2px;
  background: transparent;
  color: var(--text-muted);
  font-size: 14px;
  cursor: pointer;
  transition: var(--transition);
  flex-shrink: 0;
}
.tab-close:hover { background: rgba(255,255,255,0.15); color: var(--text-primary); }

.tab-new-btn {
  padding: 0 10px;
  height: 100%;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 18px;
  cursor: pointer;
  transition: var(--transition);
  flex-shrink: 0;
}
.tab-new-btn:hover { color: var(--text-primary); background: rgba(255,255,255,0.05); }

/* Tab pane */
.nv-content { flex: 1; overflow: hidden; position: relative; }
.tab-pane { position: absolute; inset: 0; display: flex; flex-direction: column; overflow: hidden; }

/* Welcome screen */
.welcome-screen {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: 12px;
  color: var(--text-secondary);
}
.welcome-logo { margin-bottom: 8px; }
.welcome-title { font-size: 20px; font-weight: 700; color: var(--text-primary); }
.welcome-sub { font-size: 13px; color: var(--text-muted); }
.welcome-actions { display: flex; gap: 10px; margin-top: 8px; }
.welcome-tip { font-size: 11px; color: var(--text-muted); margin-top: 8px; }

/* ===== Status bar ===== */
.nv-statusbar {
  height: var(--status-h);
  background: var(--bg-status);
  display: flex;
  align-items: center;
  padding: 0 10px;
  gap: 8px;
  font-size: 11px;
  color: rgba(255,255,255,0.9);
  flex-shrink: 0;
}
.status-dot {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: #4ec994;
  flex-shrink: 0;
}
.status-sep { opacity: 0.4; }
.status-info { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: rgba(255,255,255,0.7); }
.status-right { margin-left: auto; opacity: 0.7; white-space: nowrap; }

/* ===== Modal form stuff ===== */
.modal-form { display: flex; flex-direction: column; gap: 12px; }
.form-row-2 { display: flex; gap: 10px; }
.form-row-2 .form-group { flex: 1; }
.sql-prev {
  background: #0d1117;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.sql-prev-label { font-size: 10px; color: var(--text-muted); text-transform: uppercase; letter-spacing: 0.06em; }
.sql-prev code { font-family: 'JetBrains Mono', monospace; font-size: 11px; color: #60a5fa; white-space: pre-wrap; }

.cols-table { display: flex; flex-direction: column; gap: 4px; }
.cols-hdr {
  display: grid;
  grid-template-columns: 2fr 1.5fr 1fr 28px;
  gap: 6px;
  font-size: 10px;
  font-weight: 600;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0 2px;
}
.cols-row {
  display: grid;
  grid-template-columns: 2fr 1.5fr 1fr 28px;
  gap: 6px;
  align-items: center;
}

.modal-result {
  font-size: 11px;
  padding: 3px 8px;
  border-radius: var(--radius-sm);
  margin-right: auto;
}
.modal-ok  { background: rgba(78,201,148,0.15); color: #4ec994; border: 1px solid rgba(78,201,148,0.3); }
.modal-err { background: rgba(241,76,76,0.15); color: #f14c4c; border: 1px solid rgba(241,76,76,0.3); }
</style>
