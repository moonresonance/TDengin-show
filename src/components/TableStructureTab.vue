<template>
  <div class="ts-wrap">
    <div class="ts-toolbar">
      <span class="ts-label">{{ db }}.{{ table }} — 表结构</span>
      <button class="btn btn-default" style="height:24px;font-size:11px;margin-left:auto;" @click="load">↻ 刷新</button>
    </div>

    <div class="ts-tabs">
      <button v-for="t in ['字段','索引信息']" :key="t"
              class="ts-tab" :class="{ active: activeTab===t }" @click="activeTab=t">{{ t }}</button>
    </div>

    <!-- Columns tab -->
    <div class="grid-wrap" v-if="activeTab==='字段' && !loading && columns.length">
      <table class="data-grid">
        <thead>
          <tr>
            <th>#</th>
            <th>字段名</th>
            <th>类型</th>
            <th>长度</th>
            <th>备注/标识</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(col, i) in columns" :key="i"
              :class="{ selected: sel===i }" @click="sel=i">
            <td>{{ i+1 }}</td>
            <td>
              <span v-if="col.note === 'TAG'" class="tag-badge">TAG</span>
              <span v-else-if="i===0" class="ts-badge">TS</span>
              {{ col.field }}
            </td>
            <td><span class="type-pill">{{ col.type }}</span></td>
            <td>{{ col.length || '—' }}</td>
            <td>{{ col.note || '—' }}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Index info tab -->
    <div v-if="activeTab==='索引信息'" class="ts-info-panel">
      <div class="info-item">
        <span class="info-key">表名</span>
        <span class="info-val">{{ table }}</span>
      </div>
      <div class="info-item">
        <span class="info-key">数据库</span>
        <span class="info-val">{{ db }}</span>
      </div>
      <div class="info-item">
        <span class="info-key">字段数</span>
        <span class="info-val">{{ columns.length }}</span>
      </div>
      <div class="info-item">
        <span class="info-key">时间戳字段</span>
        <span class="info-val">{{ columns[0]?.field || '—' }}</span>
      </div>
      <div class="info-item">
        <span class="info-key">Tag 字段</span>
        <span class="info-val">{{ columns.filter(c=>c.note==='TAG').map(c=>c.field).join(', ') || '无' }}</span>
      </div>
    </div>

    <div v-if="loading" class="ts-center"><span class="spinner"></span> 加载中...</div>
    <div v-else-if="error" class="ts-center ts-err">⚠ {{ error }}</div>
    <div v-else-if="!columns.length && !loading" class="ts-center ts-muted">无字段信息</div>

    <div class="exec-status-bar">
      <span class="exec-ok" v-if="columns.length">{{ columns.length }} 个字段</span>
      <span class="exec-time" v-if="timing">{{ timing }}ms</span>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const props = defineProps({ db: String, table: String })
const store = useConnectionStore()

const columns  = ref([])
const loading  = ref(false)
const error    = ref('')
const timing   = ref(null)
const sel      = ref(-1)
const activeTab= ref('字段')

onMounted(() => load())

async function load() {
  loading.value = true; error.value = ''
  const res = await api.execute(store.conn, `DESCRIBE ${props.db}.${props.table}`)
  timing.value = res.timing
  if (res.success) {
    columns.value = (res.data || []).map(r => ({ field: r[0], type: r[1], length: r[2], note: r[3] }))
  } else {
    error.value = res.message
  }
  loading.value = false
}
</script>

<style scoped>
.ts-wrap { display: flex; flex-direction: column; height: 100%; overflow: hidden; background: var(--bg-app); }
.ts-toolbar {
  display: flex; align-items: center; gap: 8px; padding: 4px 10px;
  background: var(--bg-tabbar); border-bottom: 1px solid var(--border); flex-shrink: 0;
}
.ts-label { font-size: 12px; font-weight: 600; color: var(--text-accent); }

.ts-tabs {
  display: flex; border-bottom: 1px solid var(--border);
  background: var(--bg-sidebar); flex-shrink: 0;
}
.ts-tab {
  padding: 5px 16px; background: none; border: none; border-bottom: 2px solid transparent;
  color: var(--text-muted); font-size: 12px; cursor: pointer; font-family: inherit;
  transition: var(--transition);
}
.ts-tab:hover { color: var(--text-primary); }
.ts-tab.active { color: var(--accent-light); border-bottom-color: var(--accent); }

.ts-center { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; font-size: 13px; }
.ts-err { color: var(--danger); }
.ts-muted { color: var(--text-muted); font-style: italic; }

.tag-badge {
  display: inline-block; padding: 0 4px; border-radius: 2px; font-size: 9px; font-weight: 700;
  background: rgba(159,122,234,0.2); color: #a78bfa; border: 1px solid rgba(159,122,234,0.4); margin-right: 4px;
}
.ts-badge {
  display: inline-block; padding: 0 4px; border-radius: 2px; font-size: 9px; font-weight: 700;
  background: rgba(0,122,204,0.2); color: var(--accent-light); border: 1px solid rgba(0,122,204,0.4); margin-right: 4px;
}
.type-pill {
  display: inline-block; padding: 1px 6px; border-radius: 2px; font-size: 10px;
  background: var(--bg-tabbar); color: var(--text-accent); border: 1px solid var(--border);
  font-family: 'JetBrains Mono', monospace;
}

.ts-info-panel { flex: 1; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 0; }
.info-item { display: flex; padding: 9px 12px; border-bottom: 1px solid var(--border-panel); }
.info-item:last-child { border-bottom: none; }
.info-key { width: 120px; color: var(--text-secondary); font-size: 12px; flex-shrink: 0; }
.info-val { color: var(--text-primary); font-family: 'JetBrains Mono', monospace; font-size: 12px; }

.page-ctrl { display: flex; align-items: center; gap: 4px; margin-left: auto; }
</style>
