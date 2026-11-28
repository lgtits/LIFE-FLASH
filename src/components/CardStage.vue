<script setup>
/**
 * 放大檢視（參考 ECHO 講台模式 StageView / StageCard）
 * - 淺灰底、置中的白色 16:10 卡片，標題在卡片外左上方
 * - 卡片：編號 → 大字內文（依字數自動縮字）→ 細分隔線 → 頁尾
 * - 底部：← 上一則 · n / N · 下一則 → · 輪播／暫停
 * - 鍵盤 ← / →、滑鼠滾輪切換；空白鍵輪播／暫停；Esc 關閉
 * - 輪播：每則停留時間依字數決定，卡片底部有進度條；手動切換會重新計時
 *
 * slides: [{ key, to, title, blocks: [{ label, text }], footLeft?, footRight }]
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useSettings } from '../composables/useSettings'

const props = defineProps({
  slides: { type: Array, required: true },
  label: { type: String, default: '' },
})
const index = defineModel('index', { type: Number, required: true })
const autoplay = defineModel('autoplay', { type: Boolean, default: false })
const emit = defineEmits(['close'])

const slide = computed(() => props.slides[index.value] ?? null)

/* ---------- 輪播 ---------- */
// 每則停留時間（設定彈窗可調）：
//   自動 → 基本 5 秒 + 每字 0.11 秒，介於 6～30 秒
//   固定 → 每張都停 settings.slideSeconds 秒
const settings = useSettings()
const duration = computed(() => {
  if (!settings.slideAuto) return Math.min(120, Math.max(2, Number(settings.slideSeconds) || 10)) * 1000
  const n = slide.value?.blocks.reduce((sum, b) => sum + b.text.length, 0) ?? 0
  return Math.min(30000, Math.max(6000, 5000 + n * 110))
})
const canPlay = computed(() => props.slides.length > 1)
const playRound = ref(0) // 重新開始計時時 +1，讓進度條從頭跑
let playTimer

function schedule() {
  clearTimeout(playTimer)
  playRound.value++
  if (autoplay.value && canPlay.value) playTimer = setTimeout(() => go(1), duration.value)
}
watch([index, autoplay, () => props.slides.length, duration], schedule, { immediate: true })

function togglePlay() {
  if (canPlay.value) autoplay.value = !autoplay.value
}

// 字數越多字越小（同 ECHO：>140 xl、>70 l）。
// 兩段內容時，段落標題和分隔線也佔空間，每多一段算多 50 字
const size = computed(() => {
  const blocks = slide.value?.blocks ?? []
  const n = blocks.reduce((sum, b) => sum + b.text.length, 0) + Math.max(blocks.length - 1, 0) * 50
  return n > 300 ? 'xxxl' : n > 200 ? 'xxl' : n > 140 ? 'xl' : n > 70 ? 'l' : 'm'
})

function go(delta) {
  const n = props.slides.length
  if (n) index.value = (index.value + delta + n) % n
}

function onKey(e) {
  if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return
  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(1)
  else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(-1)
  else if (e.key === ' ') {
    e.preventDefault()
    togglePlay()
  }
  // 全螢幕時第一次 Esc 由瀏覽器拿去離開全螢幕，再按一次才關閉
  else if (e.key === 'Escape' && !document.fullscreenElement) emit('close')
}

// 滑鼠滾輪／觸控板：往下是下一則。觸控板一次滑動會送出很多事件（含慣性），
// 所以一次手勢只切一則，要等滾輪停下 WHEEL_IDLE_MS 才能再切（同 ECHO）
const WHEEL_THRESHOLD = 40
const WHEEL_IDLE_MS = 220
let wheelAcc = 0
let wheelLocked = false
let wheelTimer

function onWheel(e) {
  if (e.ctrlKey) return // Ctrl + 滾輪是縮放畫面
  e.preventDefault()
  clearTimeout(wheelTimer)
  wheelTimer = setTimeout(() => {
    wheelLocked = false
    wheelAcc = 0
  }, WHEEL_IDLE_MS)
  if (wheelLocked) return
  const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
  wheelAcc += e.deltaMode === 1 ? d * 16 : d
  if (Math.abs(wheelAcc) >= WHEEL_THRESHOLD) {
    go(wheelAcc > 0 ? 1 : -1)
    wheelLocked = true
    wheelAcc = 0
  }
}

onMounted(() => {
  window.addEventListener('keydown', onKey)
  document.body.style.overflow = 'hidden' // 背後的卡片牆不要跟著捲
})
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey)
  clearTimeout(wheelTimer)
  clearTimeout(playTimer)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="stage" role="dialog" aria-modal="true" @wheel="onWheel">
    <div class="stage__top">
      <span class="stage__label">{{ label }}</span>
      <button type="button" class="btn btn--text stage__close" @click="emit('close')">
        關閉<span class="stage__esc">（Esc）</span>
      </button>
    </div>

    <div class="stage__center">
      <div class="stage__card">
        <!-- 標題在卡片外左上方 -->
        <p class="stage__title">
          {{ slide?.title }}<span v-if="slide?.sub" class="stage__sub"> · {{ slide.sub }}</span>
        </p>

        <div
          class="card"
          :class="`card--${size}`"
          role="region"
          aria-roledescription="卡片"
          :aria-label="slide?.to || slide?.title"
        >
          <!-- 手寫感的收件人，像卡片開頭的「To 某某」 -->
          <div class="card__head">
            <span v-if="slide?.to" class="card__to">{{ slide.to }}</span>
          </div>
          <div class="card__body" aria-live="polite">
            <div v-if="slide" class="card__blocks">
              <section v-for="b in slide.blocks" :key="b.label" class="card__block">
                <!-- 只有一段時標籤放頁尾就好，不重複 -->
                <h3 v-if="slide.blocks.length > 1" class="card__block-label">{{ b.label }}</h3>
                <p>{{ b.text }}</p>
              </section>
            </div>
            <span v-else class="card__empty">沒有內容</span>
          </div>
          <div v-if="slide" class="card__foot">
            <span v-if="slide.footLeft" class="card__who">{{ slide.footLeft }}</span>
            <span class="card__meta">{{ slide.footRight }}</span>
          </div>
          <!-- 輪播進度條：跑完就換下一則 -->
          <div
            v-if="autoplay && canPlay && settings.showProgress"
            :key="playRound"
            class="card__progress"
            :style="{ animationDuration: `${duration}ms` }"
            aria-hidden="true"
          />
        </div>
      </div>
    </div>

    <div class="stage__nav">
      <button type="button" class="btn btn--text stage__btn" :disabled="slides.length < 2" @click="go(-1)">
        ← 上一則
      </button>
      <span class="stage__pos">{{ slides.length ? index + 1 : 0 }} / {{ slides.length }}</span>
      <button type="button" class="btn btn--text stage__btn" :disabled="slides.length < 2" @click="go(1)">
        下一則 →
      </button>
      <span class="stage__divider" aria-hidden="true" />
      <button
        type="button"
        class="btn stage__btn stage__play"
        :class="{ 'stage__play--on': autoplay }"
        :disabled="!canPlay"
        :aria-pressed="autoplay"
        @click="togglePlay"
      >
        {{ autoplay ? '❚❚ 暫停輪播' : '▶ 輪播' }}
      </button>
    </div>
  </div>
</template>

<style scoped>
/* ── 外框（ECHO StageView） */
.stage {
  position: fixed;
  inset: 0;
  z-index: 2000;
  display: flex;
  flex-direction: column;
  background: var(--echo-stage);
  color: var(--echo-text);
  padding: 12px 16px calc(12px + env(safe-area-inset-bottom));
  overflow-y: auto;
}
.stage__top {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
  color: var(--echo-muted);
}
.stage__label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stage__close {
  margin-left: auto;
  font-size: 15px;
}
.stage__esc {
  display: none;
}
.stage__center {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px 0;
}
.stage__card {
  width: 100%;
}
.stage__title {
  margin: 0 0 10px 4px;
  font-size: 16px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stage__sub {
  font-weight: 400;
  color: var(--echo-muted);
}
.stage__nav {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 4px 8px;
}
.stage__btn {
  min-height: 56px;
  font-size: 17px;
}
.stage__divider {
  width: 1px;
  height: 24px;
  margin: 0 8px;
  background: var(--echo-border);
}
.btn.stage__play {
  min-width: 132px;
  border-color: var(--echo-border);
  background: #fff;
}
.btn.stage__play--on {
  border-color: var(--echo-primary);
  background: var(--echo-primary);
  color: #fff;
}
.btn.stage__play--on:hover:not(:disabled) {
  background: var(--echo-primary);
  opacity: 0.9;
}
.card__progress {
  position: absolute;
  left: 0;
  bottom: 0;
  height: 4px;
  width: 100%;
  background: var(--echo-primary);
  transform-origin: left;
  animation: progress linear forwards;
}
@keyframes progress {
  from {
    transform: scaleX(0);
  }
  to {
    transform: scaleX(1);
  }
}
.stage__pos {
  min-width: 64px;
  text-align: center;
  font-size: 15px;
  color: var(--echo-muted);
  font-variant-numeric: tabular-nums;
}

/* ── 按鈕（ECHO .btn--text） */
.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 44px;
  padding: 0 12px;
  border-radius: var(--echo-radius);
  border: 1px solid transparent;
  background: transparent;
  color: var(--echo-text);
  font-size: 15px;
  line-height: 1.2;
  cursor: pointer;
  white-space: nowrap;
}
.btn:hover:not(:disabled) {
  background: var(--echo-subtle);
}
.btn:disabled {
  cursor: default;
  opacity: 0.45;
}
.btn:focus-visible {
  outline: 2px solid var(--echo-primary);
  outline-offset: 2px;
}

/* ── 白色卡片（ECHO StageCard） */
.card {
  --q: 24px;
  position: relative; /* 輪播進度條貼齊卡片底部 */
  overflow: hidden;
  width: 100%;
  min-height: 260px;
  display: flex;
  flex-direction: column;
  padding: 24px 22px 18px;
  background: #fff;
  border-radius: var(--echo-radius-lg);
  box-shadow: var(--echo-card-shadow);
  color: var(--echo-text);
  /* 手寫字型（index.html 載入霞鶩文楷 TC；失敗時退回系統楷書） */
  --hand-font: 'LXGW WenKai TC', 'Kaiti TC', 'BiauKai', 'DFKai-SB', '標楷體', cursive;
}
.card__head {
  display: flex;
  min-height: 1.4em;
  font-size: 13px;
  letter-spacing: 1px;
  color: var(--echo-muted);
}
/* 手寫卡片感：楷書手寫字型、略傾斜、筆跡色 */
.card__to {
  display: inline-block;
  font-family: var(--hand-font);
  font-size: calc(var(--q) * 0.95);
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: 0.04em;
  color: var(--echo-primary);
  transform: rotate(-2deg);
  transform-origin: left bottom;
}
.card__body {
  flex: 1;
  min-height: 0;
  display: flex; /* 內容用 margin:auto 垂直置中；超出時從頂端開始捲，不會被切掉 */
  padding: 20px 0;
  font-size: var(--q);
  font-weight: 500;
  line-height: 1.6;
  overflow-y: auto;
}
.card__blocks {
  display: flex;
  flex-direction: column;
  gap: 0.9em;
  width: 100%;
  margin: auto 0;
}
/* 內文也用手寫字型 */
.card__block p {
  margin: 0;
  font-family: var(--hand-font);
  font-weight: 700;
  letter-spacing: 0.02em;
  line-height: 1.5; /* 手寫字型字身較高，行距收一點 */
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.card__block + .card__block {
  padding-top: 0.9em;
  border-top: 1px solid var(--echo-line);
}
.card__block-label {
  margin: 0 0 0.3em;
  font-size: max(13px, 0.42em);
  font-weight: 400;
  letter-spacing: 1px;
  color: var(--echo-muted);
}
.card--l .card__body {
  font-size: calc(var(--q) * 0.82);
}
.card--xl .card__body {
  font-size: calc(var(--q) * 0.66);
}
.card--xxl .card__body {
  font-size: calc(var(--q) * 0.56);
}
.card--xxxl .card__body {
  font-size: calc(var(--q) * 0.48);
}
.card__empty {
  color: var(--echo-muted);
  font-size: 0.7em;
}
.card__foot {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 4px 16px;
  padding-top: 14px;
  border-top: 1px solid var(--echo-line);
  font-size: 14px;
  color: var(--echo-muted);
}
.card__who {
  min-width: 0;
  overflow-wrap: anywhere;
}
.card__meta {
  margin-left: auto; /* 日期靠右，像信末落款 */
  color: var(--echo-text);
  font-variant-numeric: tabular-nums;
}

/* 16:10 橫式：平板以上，或手機橫拿（ECHO ux.md §2.1） */
@media (min-width: 600px) {
  .stage {
    padding: 24px 40px 28px;
  }
  .stage__card {
    /* 16:10，高度也不能超出畫面 */
    width: min(960px, 100%, (100vh - 236px) * 1.6);
    /* 字級跟著卡片實際寬度走（寬螢幕但不高時，卡片會被高度限制變小） */
    container-type: inline-size;
  }
  .stage__esc {
    display: inline;
  }
  .card {
    /* 卡片 960px 寬時 = 42px，與 ECHO 大螢幕相同 */
    --q: clamp(22px, 4.4cqi, 42px);
    aspect-ratio: 16 / 10;
    min-height: 0;
    padding: clamp(24px, 5.4cqi, 52px) clamp(28px, 6.6cqi, 64px) clamp(18px, 4.2cqi, 40px);
  }
  .card__head {
    font-size: 14px;
  }
  .card__foot {
    font-size: 15px;
  }
}
@media (min-width: 1280px) {
  .card__head {
    font-size: 15px;
  }
  .card__foot {
    font-size: 16px;
  }
}
@media (max-width: 599px) and (orientation: landscape) {
  .stage__card {
    width: min(100%, (100vh - 150px) * 1.6);
  }
  .stage__title {
    margin-bottom: 4px;
    font-size: 14px;
  }
  .stage__center {
    padding: 4px 0;
  }
  .stage__btn {
    min-height: 44px;
  }
  .card {
    --q: 22px;
    aspect-ratio: 16 / 10;
    min-height: 0;
    padding: 18px 24px 14px;
  }
}
</style>
