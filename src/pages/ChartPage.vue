<template>
  <div class="page-wrap">
    <div class="page-header">
      <h1 class="page-title">📈 图表可视化</h1>
    </div>

    <!-- Config panel -->
    <div class="config-panel">
      <div class="config-row">
        <div class="form-group">
          <label class="form-label">数据库</label>
          <select class="select" v-model="selectedDb" @change="onDbChange">
            <option value="">选择数据库</option>
            <option v-for="db in databases" :key="db" :value="db">{{ db }}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">表</label>
          <select class="select" v-model="selectedTable" @change="onTableChange">
            <option value="">选择表</option>
            <option v-for="t in tables" :key="t" :value="t">{{ t }}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">时间列</label>
          <select class="select" v-model="tsColumn">
            <option v-for="c in tsColumns" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">值列（可多选）</label>
          <select class="select" v-model="valueColumns" multiple style="height:64px;">
            <option v-for="c in numericColumns" :key="c" :value="c">{{ c }}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">时间范围</label>
          <select class="select" v-model="timeRange" style="width:110px;">
            <option value="1h">最近 1小时</option>
            <option value="6h">最近 6小时</option>
            <option value="1d">最近 1天</option>
            <option value="7d">最近 7天</option>
            <option value="30d">最近 30天</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">图表类型</label>
          <select class="select" v-model="chartType" style="width:100px;">
            <option value="line">折线图</option>
            <option value="bar">柱状图</option>
            <option value="area">面积图</option>
          </select>
        </div>
        <button class="btn btn-primary" @click="loadChart" :disabled="!selectedTable || !valueColumns.length || loading">
          <span v-if="loading" class="spinner"></span>
          <span v-else>▶</span>
          查询
        </button>
      </div>
    </div>

    <!-- Chart area -->
    <div class="chart-area">
      <div v-if="error" class="alert alert-error fade-in" style="margin:16px;">⚠ {{ error }}</div>

      <div v-else-if="loading" class="chart-placeholder">
        <span class="spinner"></span>
        <span>加载数据中...</span>
      </div>

      <div v-else-if="!chartData.length" class="chart-placeholder">
        <div class="placeholder-icon">📊</div>
        <p>选择数据库、表和值列，点击查询</p>
      </div>

      <div v-else class="chart-container fade-in">
        <!-- Chart rendered via canvas -->
        <canvas ref="chartCanvas" class="chart-canvas"></canvas>
        <div class="chart-legend">
          <div v-for="(col, i) in valueColumns" :key="col" class="legend-item">
            <span class="legend-dot" :style="{ backgroundColor: COLORS[i % COLORS.length] }"></span>
            <span>{{ col }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch, nextTick, onMounted } from 'vue'
import { useConnectionStore } from '../stores/connectionStore'
import * as api from '../services/tdengineApi'

const store = useConnectionStore()

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316', '#84cc16']

const databases = ref([])
const selectedDb = ref('')
const tables = ref([])
const selectedTable = ref('')
const columns = ref([])
const tsColumns = ref([])
const tsColumn = ref('')
const numericColumns = ref([])
const valueColumns = ref([])
const timeRange = ref('1h')
const chartType = ref('line')
const loading = ref(false)
const error = ref('')
const chartData = ref([])
const chartCanvas = ref(null)
let chartInstance = null

const timeRangeMs = { '1h': 3600000, '6h': 21600000, '1d': 86400000, '7d': 604800000, '30d': 2592000000 }

onMounted(async () => {
  try {
    const dbs = await api.getDatabases(store.conn)
    databases.value = dbs.filter(d => !['information_schema', 'performance_schema'].includes(d.name)).map(d => d.name)
  } catch {}
})

async function onDbChange() {
  selectedTable.value = ''
  tables.value = []
  columns.value = []
  tsColumns.value = []
  numericColumns.value = []
  valueColumns.value = []
  if (!selectedDb.value) return
  try {
    const tbls = await api.getTables(store.conn, selectedDb.value)
    tables.value = tbls.map(t => t.name)
  } catch {}
}

async function onTableChange() {
  columns.value = []
  tsColumns.value = []
  numericColumns.value = []
  valueColumns.value = []
  if (!selectedTable.value || !selectedDb.value) return
  try {
    const cols = await api.getColumns(store.conn, selectedDb.value, selectedTable.value)
    columns.value = cols
    const NUMERIC_TYPES = ['INT', 'BIGINT', 'FLOAT', 'DOUBLE', 'SMALLINT', 'TINYINT', 'UINT', 'UBIGINT']
    const TS_TYPES = ['TIMESTAMP']
    tsColumns.value = cols.filter(c => TS_TYPES.includes(c.type?.toUpperCase())).map(c => c.field)
    numericColumns.value = cols.filter(c => NUMERIC_TYPES.some(t => c.type?.toUpperCase().startsWith(t))).map(c => c.field)
    if (tsColumns.value.length) tsColumn.value = tsColumns.value[0]
  } catch {}
}

async function loadChart() {
  loading.value = true
  error.value = ''
  chartData.value = []
  destroyChart()

  try {
    const now = Date.now()
    const from = now - (timeRangeMs[timeRange.value] || 3600000)
    const fromTs = new Date(from).toISOString().replace('T', ' ').replace('Z', '').split('.')[0]
    const cols = [tsColumn.value, ...valueColumns.value].join(', ')
    const sql = `SELECT ${cols} FROM ${selectedDb.value}.${selectedTable.value} WHERE ${tsColumn.value} > '${fromTs}' ORDER BY ${tsColumn.value} ASC LIMIT 2000`
    const result = await api.query(store.conn, sql)
    chartData.value = result.data || []
    await nextTick()
    renderChart()
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

function destroyChart() {
  if (chartInstance) {
    chartInstance = null
  }
}

function renderChart() {
  if (!chartCanvas.value || !chartData.value.length) return
  const canvas = chartCanvas.value
  const ctx = canvas.getContext('2d')
  const dpr = window.devicePixelRatio || 1
  const rect = canvas.parentElement.getBoundingClientRect()
  canvas.width = rect.width * dpr
  canvas.height = (rect.height - 48) * dpr
  canvas.style.width = rect.width + 'px'
  canvas.style.height = (rect.height - 48) + 'px'
  ctx.scale(dpr, dpr)

  const W = rect.width
  const H = rect.height - 48
  const PAD = { top: 20, right: 20, bottom: 50, left: 60 }
  const chartW = W - PAD.left - PAD.right
  const chartH = H - PAD.top - PAD.bottom
  const data = chartData.value
  const n = data.length

  // Parse timestamps (index 0)
  const times = data.map(r => new Date(r[0]).getTime())

  // Parse each value column
  const series = valueColumns.value.map((_, ci) =>
    data.map(r => parseFloat(r[ci + 1]) || 0)
  )

  const allVals = series.flat()
  const minY = Math.min(...allVals)
  const maxY = Math.max(...allVals)
  const yRange = maxY - minY || 1
  const minX = times[0]
  const maxX = times[times.length - 1]
  const xRange = maxX - minX || 1

  const toX = (t) => PAD.left + ((t - minX) / xRange) * chartW
  const toY = (v) => PAD.top + chartH - ((v - minY) / yRange) * chartH

  // Background
  ctx.fillStyle = '#0a0e1a'
  ctx.fillRect(0, 0, W, H)

  // Grid lines
  ctx.strokeStyle = 'rgba(30,58,95,0.6)'
  ctx.lineWidth = 1
  for (let i = 0; i <= 5; i++) {
    const y = PAD.top + (chartH / 5) * i
    ctx.beginPath(); ctx.moveTo(PAD.left, y); ctx.lineTo(PAD.left + chartW, y); ctx.stroke()
    const val = maxY - (yRange / 5) * i
    ctx.fillStyle = '#475569'
    ctx.font = '10px Inter'
    ctx.textAlign = 'right'
    ctx.fillText(val.toFixed(2), PAD.left - 6, y + 4)
  }

  // Vertical grid & X labels (5 marks)
  for (let i = 0; i <= 4; i++) {
    const t = minX + (xRange / 4) * i
    const x = toX(t)
    ctx.strokeStyle = 'rgba(30,58,95,0.4)'
    ctx.beginPath(); ctx.moveTo(x, PAD.top); ctx.lineTo(x, PAD.top + chartH); ctx.stroke()
    const dt = new Date(t)
    const label = `${dt.getHours().toString().padStart(2,'0')}:${dt.getMinutes().toString().padStart(2,'0')}`
    ctx.fillStyle = '#475569'
    ctx.font = '10px Inter'
    ctx.textAlign = 'center'
    ctx.fillText(label, x, PAD.top + chartH + 18)
    // date below
    ctx.fillText(`${dt.getMonth()+1}/${dt.getDate()}`, x, PAD.top + chartH + 32)
  }

  // Draw series
  series.forEach((vals, si) => {
    const color = COLORS[si % COLORS.length]
    ctx.strokeStyle = color
    ctx.lineWidth = 2
    ctx.lineJoin = 'round'

    if (chartType.value === 'area') {
      // Gradient fill
      const grad = ctx.createLinearGradient(0, PAD.top, 0, PAD.top + chartH)
      grad.addColorStop(0, color + '55')
      grad.addColorStop(1, color + '00')
      ctx.fillStyle = grad
      ctx.beginPath()
      ctx.moveTo(toX(times[0]), PAD.top + chartH)
      vals.forEach((v, i) => ctx.lineTo(toX(times[i]), toY(v)))
      ctx.lineTo(toX(times[n - 1]), PAD.top + chartH)
      ctx.closePath()
      ctx.fill()
    }

    if (chartType.value !== 'bar') {
      ctx.beginPath()
      vals.forEach((v, i) => {
        i === 0 ? ctx.moveTo(toX(times[i]), toY(v)) : ctx.lineTo(toX(times[i]), toY(v))
      })
      ctx.stroke()
    } else {
      // Bar chart
      const barW = Math.max(1, (chartW / n) * 0.6)
      ctx.fillStyle = color + 'bb'
      vals.forEach((v, i) => {
        const x = toX(times[i]) - barW / 2
        const y = toY(v)
        ctx.fillRect(x, y, barW, PAD.top + chartH - y)
      })
    }
  })

  // Axes
  ctx.strokeStyle = '#1e3a5f'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD.left, PAD.top); ctx.lineTo(PAD.left, PAD.top + chartH)
  ctx.lineTo(PAD.left + chartW, PAD.top + chartH)
  ctx.stroke()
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

.config-panel {
  padding: 12px 16px;
  background: var(--bg-surface);
  border-bottom: 1px solid var(--border);
}
.config-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
}
.config-row .form-group { min-width: 120px; }

.chart-area {
  flex: 1;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.chart-placeholder {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--text-muted);
  font-size: 14px;
}
.placeholder-icon { font-size: 48px; opacity: 0.5; }

.chart-container {
  flex: 1;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  padding: 0;
}
.chart-canvas { display: block; }
.chart-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  padding: 8px 24px;
  border-top: 1px solid var(--border);
  background: var(--bg-surface);
}
.legend-item { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--text-secondary); }
.legend-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
</style>
