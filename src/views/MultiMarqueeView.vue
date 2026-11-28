<script setup>
/**
 * 多行跑馬燈：上面 N 條「感謝的話」、下面 N 條「恩典記號」（N 在 ⚙ 設定調整，預設 5）。
 * - 每條各自獨立：一則的尾巴進入畫面，就接著排下一則，不用等其他條
 * - 一開始錯開進場，不會 10 條同時出現
 * - 同一則不會同時出現在兩條上
 * - 每則換顏色，且不會和上下相鄰那條目前的顏色相同
 */
import { computed, ref, reactive, watch, onMounted, onBeforeUnmount } from 'vue'
import MarqueeLane from '../components/MarqueeLane.vue'
import { useData } from '../composables/useData'
import { useSettings } from '../composables/useSettings'

const START_STAGGER_MS = 900 // 開場時每條之間錯開的時間

// LED 顏色（相鄰的盡量挑對比大的排在一起）
const PALETTE = [
  '#ffb000', // 琥珀
  '#22d3ee', // 青
  '#ff3b30', // 紅
  '#3dff6e', // 綠
  '#ff4fd8', // 洋紅
  '#ffe14d', // 黃
  '#4d8bff', // 藍
  '#ff8a3d', // 橘
  '#b07cff', // 紫
  '#f2f2f2', // 白
]

const { records, loading, error, reload } = useData()
const settings = useSettings()

// 每組幾條看板（設定裡調，限制 1～8）
const lanesPerGroup = computed(() => {
  const n = Math.round(Number(settings.multiLanes))
  return Number.isFinite(n) ? Math.min(8, Math.max(1, n)) : 5
})

const speed = ref(160)
const paused = ref(false)
const rows = ref(32)

const GROUPS = ['thanks', 'grace']

// 每個 group 要輪播的內容
const sources = computed(() => ({
  thanks: records.value
    .filter((r) => r.message)
    .map((r) => ({
      rid: r.id,
      label: settings.showThankName && r.thankTo ? `To ${r.thankTo}` : '',
      text: r.message,
    })),
  grace: records.value.filter((r) => r.grace).map((r) => ({ rid: r.id, label: '', text: r.grace })),
}))

/* ---------- 看板狀態 ---------- */
const round = ref(0) // 重新開始時 +1，讓看板整個重建
const lanes = reactive(Object.fromEntries(GROUPS.map((g) => [g, []])))
const pointers = { thanks: 0, grace: 0 } // 下一則從哪裡開始找
const waiting = { thanks: new Set(), grace: new Set() } // 想要下一則但暫時沒有可用內容的看板
let seq = 0
let colorPtr = 0
let timers = []

// 全部 10 條由上到下的順序，用來找「上下相鄰」
const flatIndex = (g, i) => (g === 'thanks' ? i : lanesPerGroup.value + i)
const laneAt = (k) =>
  k < 0 || k >= lanesPerGroup.value * 2
    ? null
    : k < lanesPerGroup.value
      ? lanes.thanks[k]
      : lanes.grace[k - lanesPerGroup.value]

function pickColor(g, i) {
  const k = flatIndex(g, i)
  const avoid = new Set()
  for (const lane of [laneAt(k - 1), laneAt(k), laneAt(k + 1)]) {
    for (const it of lane?.items ?? []) avoid.add(it.color)
  }
  for (let n = 0; n < PALETTE.length; n++) {
    const c = PALETTE[(colorPtr + n) % PALETTE.length]
    if (!avoid.has(c)) {
      colorPtr = (colorPtr + n + 1) % PALETTE.length
      return c
    }
  }
  return PALETTE[colorPtr++ % PALETTE.length]
}

// 取下一則：跳過目前已經在任何一條上顯示中的
function takeNext(g) {
  const list = sources.value[g]
  if (!list.length) return null
  const showing = new Set(lanes[g].flatMap((l) => l.items.map((it) => it.rid)))
  for (let n = 0; n < list.length; n++) {
    const cand = list[(pointers[g] + n) % list.length]
    if (!showing.has(cand.rid)) {
      pointers[g] = (pointers[g] + n + 1) % list.length
      return cand
    }
  }
  return null
}

function feed(g, i) {
  const next = takeNext(g)
  if (!next) {
    waiting[g].add(i)
    return
  }
  waiting[g].delete(i)
  lanes[g][i].items.push({ ...next, id: `${g}-${seq++}`, color: pickColor(g, i) })
}

// 有內容離開畫面 → 先前沒拿到的看板可能可以拿了
function serveWaiting(g) {
  for (const i of [...waiting[g]]) feed(g, i)
}

function onNeed(g, i) {
  feed(g, i)
}

function onPassed(g, i, id) {
  const items = lanes[g][i].items
  const idx = items.findIndex((it) => it.id === id)
  if (idx !== -1) items.splice(idx, 1)
  serveWaiting(g)
}

function onEnd(g, i) {
  // 這條跑完又沒下一則（內容太少時）→ 排隊等
  if (!lanes[g][i].items.length) waiting[g].add(i)
  serveWaiting(g)
}

/* ---------- 開始 / 重新開始 ---------- */
function start() {
  timers.forEach(clearTimeout)
  timers = []
  const n = lanesPerGroup.value
  for (const g of GROUPS) {
    lanes[g] = Array.from({ length: n }, () => ({ items: [] }))
    pointers[g] = 0
    waiting[g].clear()
  }
  seq = 0
  colorPtr = 0
  round.value++

  // 錯開進場：0,7,4,1,8,5,2,9,6,3 的順序，上下兩組交錯出現
  // 總條數和 7 互質時是打散的順序，否則就照順序依序進場
  const total = n * 2
  const stride = total % 7 === 0 ? 1 : 7
  for (let k = 0; k < total; k++) {
    const order = (k * stride) % total
    const g = k < n ? 'thanks' : 'grace'
    const i = k % n
    timers.push(setTimeout(() => feed(g, i), order * START_STAGGER_MS))
  }
}

onMounted(() => records.value.length && start())
watch(records, start)
watch([rows, () => settings.showThankName, lanesPerGroup], start)
onBeforeUnmount(() => timers.forEach(clearTimeout))
</script>

<template>
  <section class="stage" :style="{ '--lanes': lanesPerGroup }" @click="paused = !paused">
    <p v-if="loading" class="status">載入中…</p>
    <p v-else-if="error" class="status">讀取失敗：{{ error }}</p>
    <p v-else-if="!records.length" class="status">還沒有資料</p>

    <template v-else>
      <div v-for="g in GROUPS" :key="g" class="group">
        <div class="group-title">{{ g === 'thanks' ? '感謝的話' : '恩典記號 / 高光時刻' }}</div>
        <MarqueeLane
          v-for="(lane, i) in lanes[g]"
          :key="`${round}-${g}-${i}`"
          :items="lane.items"
          :loop="false"
          :speed="speed"
          :paused="paused"
          :rows="rows"
          @need="onNeed(g, i)"
          @passed="(id) => onPassed(g, i, id)"
          @end="onEnd(g, i)"
        />
      </div>
    </template>
  </section>

  <aside class="controls" @click.stop>
    <label>
      速度
      <input v-model.number="speed" type="range" min="30" max="400" step="10" />
    </label>
    <label>
      解析度
      <select v-model.number="rows">
        <option :value="16">16</option>
        <option :value="20">20</option>
        <option :value="24">24</option>
        <option :value="32">32</option>
      </select>
    </label>
    <button @click="paused = !paused">{{ paused ? '▶ 播放' : '⏸ 暫停' }}</button>
    <button @click="start">⟲ 重頭開始</button>
    <button @click="reload">↻ 重新讀取</button>
  </aside>
</template>

<style scoped>
.stage {
  /* 所有看板平均分配畫面高度（--lanes = 每組條數，由 script 設定） */
  --led-frame-pad: 4px;
  /* 扣掉：上下 padding 4vh、兩組間距 3vh、每個外框(邊框+內距)約 10px、兩個標題與間距約 100px */
  --led-height: calc((93vh - 100px - var(--lanes, 5) * 20px) / (var(--lanes, 5) * 2));

  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 3vh;
  padding: 2vh 0;
  cursor: pointer;
  user-select: none;
}
.group {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.group-title {
  padding: 0 4vw 4px;
  color: var(--text-dim);
  font-size: clamp(0.85rem, 1.2vw, 1.05rem);
  letter-spacing: 0.1em;
}
.status {
  text-align: center;
  color: var(--text-dim);
  margin: 0;
  font-size: 1.2rem;
}
.controls {
  position: fixed;
  right: 16px;
  bottom: 16px;
  z-index: 5;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  border-radius: 12px;
  background: var(--nav-bg);
  border: 1px solid var(--border);
  opacity: 0.25;
  transition: opacity 0.2s;
  font-size: 0.85rem;
}
.controls:hover {
  opacity: 1;
}
.controls label {
  display: flex;
  align-items: center;
  gap: 6px;
  color: var(--text-dim);
}
.controls select,
.controls button {
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 4px 10px;
  cursor: pointer;
}
</style>
