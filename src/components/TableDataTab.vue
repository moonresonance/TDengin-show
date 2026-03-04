<template>
  <div class="tdt-wrap">
    <!-- Toolbar -->
    <div class="tdt-toolbar">
      <span class="tdt-label">{{ db }}.{{ table }}</span>
      <div style="display:flex;gap:6px;margin-left:auto;align-items:center;">
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="refresh">↻ 刷新</button>
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="$emit('openStructure')">🔍 设计表</button>
        <button class="btn btn-default" style="height:24px;font-size:11px;" @click="exportCsv" :disabled="!rows.length">⬇ CSV</button>
        <select class="select" style="width:90px;height:24px;font-size:11px;" v-model="limitVal" @change="refresh">
          <option value="100">100 行</option>
          <option value="500">500 行</option>
          <option value="1000">1000 行</option>
          <option value="5000">5000 行</option>
        </select>
      </div>
    </div>

    <!-- Filter row (quick WHERE) -->
    <div class="tdt-filter">
      <span class="filter-label">WHERE</span>
      <input class="input" style="flex:1;height:24px;font-size:11px;" v-model="filterWhere"
             placeholder="e.g. ts > '2024-01-01'" @keydown.enter="refresh" />
      <button class="btn btn-primary" style="height:24px;font-size:11px;" @click="refresh">应用</button>
      <button class="btn btn-ghost" style="height:24px;font-size:11px;" @click="filterWhere='';refresh()">清除</button>
    </div>

    <!-- Grid -->
    <div class="grid-wrap" v-if="!loading && rows.length">
      <table class="data-grid">
        <thead>
          <tr>
            <th>#</th>
            <th v-for="col in columns" :key="col.name" @click="sortBy(col.name)"
                :class="{ 'sort-asc': sort.col===col.name&&sort.dir==='asc', 'sort-desc': sort.col===col.name&&sort.dir==='desc' }"
                style="cursor:pointer;">
              {{ col.name }}
              <span class="col-type-tag">{{ col.type }}</span>
              <span v-if="sort.col===col.name" class="sort-icon">{{ sort.dir==='asc' ? '↑' : '↓' }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, ri) in pagedRows" :key="ri"
              :class="{ selected: selectedRow === ri }"
              @click="selectedRow = ri">
            <td>{{ (page-1)*pageSize + ri + 1 }}</td>
            <td v-for="(val, ci) in row" :key="ci" :title="String(val ?? '')">
              <span v-if="val === null || val === undefined" class="null-val">NULL</span>
              <span v-else>{{ val }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Loading / empty -->
    <div v-if="loading" class="tdt-center">
      <span class="spinner"></span> 加载中...
    </div>
    <div v-else-if="error" class="tdt-center tdt-err">⚠ {{ error }}</div>
    <div v-else-if="!rows.length" class="tdt-center tdt-muted">无数据</div>

    <!-- Status bar -->
    <div class="exec-status-bar">
      <span class="exec-ok" v-if="rows.length">共 {{ rows.length }} 行</span>
      <span class="exec-time" v-if="timing">{{ timing }}ms</span>
      <div class="page-ctrl" v-if="totalPages > 1">
        <button class="btn btn-ghost" style="padding:0 6px;font-size:11px;" @click="page--" :disabled="page<=1">‹</button>
        <span style="font-size:11px;">{{ page }}/{{ totalPages }}</span>
        <button class="btn btn-ghost" style="padding:0 6px;font-size:11px;" @click="page++" :disabled="page>=totalPages">›</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const props = defineProps({ db: String, table: String })
defineEmits(['openStructure'])
const store = useConnectionStore()

const columns    = ref([])
const rows       = ref([])
const loading    = ref(false)
const error      = ref('')
const timing     = ref(null)
const page       = ref(1)
const pageSize   = 200
const selectedRow= ref(-1)
const filterWhere= ref('')
const limitVal   = ref('500')
const sort       = ref({ col: '', dir: 'asc' })

const totalPages = computed(() => Math.ceil(rows.value.length / pageSize))
const sortedRows = computed(() => {
  if (!sort.value.col || !columns.value.length) return rows.value
  const ci = columns.value.findIndex(c => c.name === sort.value.col)
  if (ci < 0) return rows.value
  const dir = sort.value.dir === 'asc' ? 1 : -1
  return [...rows.value].sort((a,b) => {
    if (a[ci] == null) return 1; if (b[ci] == null) return -1
    return a[ci] > b[ci] ? dir : a[ci] < b[ci] ? -dir : 0
  })
})
const pagedRows = computed(() => sortedRows.value.slice((page.value-1)*pageSize, page.value*pageSize))

onMounted(() => refresh())

async function refresh() {
  loading.value = true; error.value = ''; page.value = 1
  let sql = `SELECT * FROM ${props.db}.${props.table}`
  if (filterWhere.value.trim()) sql += ` WHERE ${filterWhere.value}`
  sql += ` LIMIT ${limitVal.value}`
  const res = await api.execute(store.conn, sql)
  timing.value = res.timing
  if (res.success) {
    columns.value = (res.column_meta || []).map(m => ({ name: m[0], type: m[1] }))
    rows.value    = res.data || []
  } else {
    error.value = res.message
  }
  loading.value = false
}

function sortBy(col) {
  if (sort.value.col === col) sort.value.dir = sort.value.dir === 'asc' ? 'desc' : 'asc'
  else { sort.value.col = col; sort.value.dir = 'asc' }
}

function exportCsv() {
  const hdr  = columns.value.map(c => c.name).join(',')
  const body = rows.value.map(r => r.map(v => `"${String(v??'').replace(/"/g,'""')}"`).join(',')).join('\n')
  const a = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(new Blob([hdr+'\n'+body], { type:'text/csv;charset=utf-8;' })),
    download: `${props.table}.csv`
  })
  a.click()
}
</script>

<style scoped>
.tdt-wrap { display: flex; flex-direction: column; height: 100%; overflow: hidden; background: var(--bg-app); }
.tdt-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 10px;
  background: var(--bg-tabbar);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.tdt-label { font-size: 12px; font-weight: 600; color: var(--text-accent); }
.tdt-filter {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: var(--bg-sidebar);
  border-bottom: 1px solid var(--border);
  flex-shrink: 0;
}
.filter-label { font-size: 11px; color: var(--text-secondary); font-family: 'JetBrains Mono', monospace; white-space: nowrap; }
.tdt-center { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; color: var(--text-muted); }
.tdt-err { color: var(--danger); }
.tdt-muted { color: var(--text-muted); font-style: italic; }
.col-type-tag { font-size: 9px; color: var(--text-muted); font-weight: 400; margin-left: 3px; }
.sort-icon { font-size: 10px; margin-left: 2px; }
.page-ctrl { display: flex; align-items: center; gap: 4px; margin-left: auto; }
th.sort-asc, th.sort-desc { color: var(--accent-light); }
</style>
