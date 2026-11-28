<script setup>
import { computed, onMounted, onBeforeUnmount } from 'vue'
import { useSettings } from '../composables/useSettings'

const emit = defineEmits(['close'])
const settings = useSettings()

// 開關 ↔ dataSource（sheet / csv）
const useSheet = computed({
  get: () => settings.dataSource === 'sheet',
  set: (on) => (settings.dataSource = on ? 'sheet' : 'csv'),
})

// 秒數限制在 2～120，亂填或清空就回到 10
function clampSeconds() {
  const n = Math.round(Number(settings.slideSeconds))
  settings.slideSeconds = Number.isFinite(n) && n > 0 ? Math.min(120, Math.max(2, n)) : 10
}

// 多行跑馬燈每組條數限制在 1～8，亂填或清空就回到 5
function clampLanes() {
  const n = Math.round(Number(settings.multiLanes))
  settings.multiLanes = Number.isFinite(n) && n > 0 ? Math.min(8, Math.max(1, n)) : 5
}

function onKey(e) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="backdrop" @click.self="emit('close')">
    <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <header>
        <h2 id="settings-title">⚙ 設定</h2>
        <button class="close" @click="emit('close')" aria-label="關閉">✕</button>
      </header>

      <section>
        <h3>資料來源</h3>
        <label class="row">
          <span class="text">
            <strong>使用 Google 試算表</strong>
            <small>{{ useSheet ? '每次進入頁面或按「重新讀取」都抓最新資料' : '目前使用打包時由 CSV 轉好的資料' }}</small>
          </span>
          <input v-model="useSheet" type="checkbox" class="switch" />
        </label>
        <div class="field" :class="{ disabled: !useSheet }">
          <span class="text">
            <strong>Google 試算表連結</strong>
            <small>共用需設成「知道連結的任何人都能檢視」</small>
          </span>
          <input
            v-model.lazy.trim="settings.sheetUrl"
            type="url"
            placeholder="https://docs.google.com/spreadsheets/d/…"
            spellcheck="false"
            :disabled="!useSheet"
          />
        </div>
      </section>

      <section>
        <h3>跑馬燈</h3>
        <label class="row">
          <span class="text">
            <strong>顯示感謝的人名</strong>
            <small>第一個跑馬燈每段前面顯示「To 某某」</small>
          </span>
          <input v-model="settings.showThankName" type="checkbox" class="switch" />
        </label>
        <label class="row">
          <span class="text">
            <strong>多行跑馬燈排數</strong>
            <small>「感謝的話」「恩典記號」各顯示幾排（1～8）</small>
          </span>
          <span class="seconds">
            每組
            <input
              v-model.number="settings.multiLanes"
              type="number"
              min="1"
              max="8"
              step="1"
              @change="clampLanes"
            />
            排
          </span>
        </label>
      </section>

      <section>
        <h3>卡片輪播</h3>
        <label class="row">
          <span class="text">
            <strong>依字數自動決定秒數</strong>
            <small>字越多停越久（6～30 秒）</small>
          </span>
          <input v-model="settings.slideAuto" type="checkbox" class="switch" />
        </label>
        <label class="row" :class="{ disabled: settings.slideAuto }">
          <span class="text">
            <strong>每張停留秒數</strong>
            <small>{{ settings.slideAuto ? '關閉上面的自動後可設定' : '每張卡片都停留相同秒數' }}</small>
          </span>
          <span class="seconds">
            <input
              v-model.number="settings.slideSeconds"
              type="number"
              min="2"
              max="120"
              step="1"
              :disabled="settings.slideAuto"
              @change="clampSeconds"
            />
            秒
          </span>
        </label>
        <label class="row">
          <span class="text">
            <strong>顯示進度條</strong>
            <small>卡片下方的倒數進度條，關掉也照樣自動切換</small>
          </span>
          <input v-model="settings.showProgress" type="checkbox" class="switch" />
        </label>
      </section>
    </div>
  </div>
</template>

<style scoped>
.backdrop {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(4px);
}
.dialog {
  width: min(420px, 100%);
  padding: 20px 22px 24px;
  border-radius: 16px;
  background: var(--card);
  border: 1px solid var(--border);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
h2 {
  margin: 0;
  font-size: 1.2rem;
  color: var(--gold);
}
h3 {
  margin: 0 0 8px;
  font-size: 0.8rem;
  font-weight: 500;
  letter-spacing: 0.1em;
  color: var(--text-dim);
}
section + section {
  margin-top: 18px;
}
.row + .row {
  margin-top: 8px;
}
.row.disabled {
  opacity: 0.5;
  cursor: default;
}
.seconds {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
  color: var(--text-dim);
}
.seconds input {
  width: 64px;
  padding: 6px 8px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font: inherit;
  text-align: center;
}
.seconds input:focus {
  outline: 2px solid var(--gold);
  outline-offset: 1px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border);
}
.field.disabled {
  opacity: 0.5;
}
.field input {
  width: 100%;
  box-sizing: border-box;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 0.85rem;
}
.field input:focus {
  outline: 2px solid var(--gold);
  outline-offset: 1px;
}
.close {
  background: transparent;
  border: none;
  color: var(--text-dim);
  font-size: 1.1rem;
  cursor: pointer;
}
.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 14px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border);
  cursor: pointer;
}
.text {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.text small {
  color: var(--text-dim);
  font-size: 0.8rem;
}

/* 開關樣式 */
.switch {
  appearance: none;
  flex-shrink: 0;
  position: relative;
  width: 44px;
  height: 24px;
  margin: 0;
  border-radius: 999px;
  background: #4a4034;
  cursor: pointer;
  transition: background 0.2s;
}
.switch::after {
  content: '';
  position: absolute;
  top: 3px;
  left: 3px;
  width: 18px;
  height: 18px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.2s;
}
.switch:checked {
  background: var(--gold);
}
.switch:checked::after {
  transform: translateX(20px);
}
.switch:focus-visible {
  outline: 2px solid var(--gold);
  outline-offset: 2px;
}
</style>
