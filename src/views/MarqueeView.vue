<script setup>
import { computed, ref } from 'vue'
import MarqueeLane from '../components/MarqueeLane.vue'
import { useData } from '../composables/useData'
import { useSettings } from '../composables/useSettings'

const { records, loading, error, reload } = useData()
const settings = useSettings()

const speed = ref(120)
const paused = ref(false)
const rows = ref(32) // LED 垂直顆數：越多字越清晰、點越小

// 經典 LED 看板配色：紅 / 琥珀 / 綠
const THANKS_COLORS = { label: '#ff3b30', text: '#ffb000', sep: '#ff3b30' }
const GRACE_COLORS = { label: '#ffb000', text: '#3dff6e', sep: '#ffb000' }

const thanksItems = computed(() =>
  records.value
    .filter((r) => r.message)
    .map((r) => ({
      id: r.id,
      label: settings.showThankName && r.thankTo ? `To ${r.thankTo}` : '',
      text: r.message,
    })),
)

const graceItems = computed(() =>
  records.value.filter((r) => r.grace).map((r) => ({ id: r.id, label: '恩典記號', text: r.grace })),
)
</script>

<template>
  <section class="stage" @click="paused = !paused">
    <p v-if="loading" class="status">載入中…</p>
    <p v-else-if="error" class="status">讀取失敗：{{ error }}</p>
    <p v-else-if="!records.length" class="status">還沒有資料，請把 CSV 放在根目錄並執行 npm run convert</p>

    <template v-else>
      <div class="lane-wrap">
        <div class="lane-title">感謝的話</div>
        <MarqueeLane
          :items="thanksItems"
          :speed="speed"
          :paused="paused"
          :rows="rows"
          :colors="THANKS_COLORS"
        />
      </div>

      <div class="lane-wrap">
        <div class="lane-title">恩典記號 / 高光時刻</div>
        <MarqueeLane
          :items="graceItems"
          :speed="speed * 0.85"
          :paused="paused"
          :rows="rows"
          :colors="GRACE_COLORS"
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
    <button @click="reload">↻ 重新讀取</button>
  </aside>
</template>

<style scoped>
.stage {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 14vh;
  padding: 6vh 0;
  cursor: pointer;
  user-select: none;
}
.lane-wrap {
  display: flex;
  flex-direction: column;
  gap: 2vh;
}
.lane-title {
  padding: 0 4vw;
  color: var(--text-dim);
  font-size: clamp(0.9rem, 1.4vw, 1.2rem);
  letter-spacing: 0.1em;
}
.status {
  text-align: center;
  color: var(--text-dim);
  margin: 0;
}
.status {
  font-size: 1.2rem;
}
.controls {
  position: fixed;
  right: 16px;
  bottom: 16px;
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
