<script setup>
/**
 * 卡片牆（配色、卡片樣式參考 ECHO：白底、細框、深抹茶強調色）
 * 點卡片進入放大檢視（CardStage，參考 ECHO 講台模式）
 */
import { computed, ref } from 'vue'
import CardStage from '../components/CardStage.vue'
import { useData } from '../composables/useData'
import { useSettings } from '../composables/useSettings'

const { records, loading, error, reload } = useData()
const settings = useSettings()

const TABS = [
  { value: 'together', label: '一起顯示' },
  { value: 'separate', label: '分開顯示' },
]

const keyword = ref('')

const filtered = computed(() => {
  const k = keyword.value.trim()
  if (!k) return records.value
  return records.value.filter((r) => [r.thankTo, r.message, r.grace].some((v) => v?.includes(k)))
})

// 分開顯示時各自一疊卡片
const thanksList = computed(() => filtered.value.filter((r) => r.message))
const graceList = computed(() => filtered.value.filter((r) => r.grace))

/* ---------- 放大檢視 ---------- */
// list：從哪一疊打開，上一則／下一則、輪播就在那一疊裡切換
//   all    一起顯示的全部卡片
//   thanks 分開顯示的「感謝的話」
//   grace  分開顯示的「恩典記號」
//   mixed  分開顯示的全部：感謝的話接著恩典記號
const stage = ref(null) // { list, index, autoplay }

const toName = (r) => `To ${r.thankTo || '—'}`
// 「2026/11/23 下午 9:00:30」→「2026/11/23」
const dateOnly = (ts = '') => ts.split(' ')[0]

const thanksSlides = computed(() =>
  thanksList.value.map((r) => ({
    key: `t${r.id}`,
    to: toName(r),
    title: '感謝的話',
    blocks: [{ label: '感謝的話', text: r.message }],
    footRight: dateOnly(r.timestamp),
  })),
)
const graceSlides = computed(() =>
  graceList.value.map((r) => ({
    key: `g${r.id}`,
    to: '', // 恩典記號沒有對象
    title: '恩典記號 / 高光時刻',
    blocks: [{ label: '恩典記號', text: r.grace }],
    footRight: dateOnly(r.timestamp),
  })),
)
const togetherSlides = computed(() =>
  filtered.value.map((r) => ({
    key: r.id,
    to: toName(r),
    title: '感謝的話',
    blocks: [
      r.message && { label: '感謝的話', text: r.message },
      r.grace && { label: '恩典記號', text: r.grace },
    ].filter(Boolean),
    footRight: dateOnly(r.timestamp),
  })),
)

const slides = computed(() => {
  switch (stage.value?.list) {
    case 'thanks':
      return thanksSlides.value
    case 'grace':
      return graceSlides.value
    case 'mixed':
      return [...thanksSlides.value, ...graceSlides.value]
    case 'all':
      return togetherSlides.value
    default:
      return []
  }
})

const stageLabel = computed(() => {
  if (!stage.value) return ''
  return {
    all: '卡片牆 · 一起顯示',
    mixed: '卡片牆 · 分開顯示 · 全部',
    thanks: '卡片牆 · 分開顯示 · 感謝的話',
    grace: '卡片牆 · 分開顯示 · 恩典記號',
  }[stage.value.list]
})

const open = (list, index) => (stage.value = { list, index, autoplay: false })
// 輪播：從第一則開始自動播放
const play = (list) => (stage.value = { list, index: 0, autoplay: true })
// 標題旁的「輪播全部」：依目前顯示方式決定播哪一疊
const playAll = () => play(settings.cardsMode === 'separate' ? 'mixed' : 'all')
</script>

<template>
  <section class="page">
    <header class="page__head">
      <h1>卡片牆</h1>
      <button
        v-if="filtered.length"
        type="button"
        class="play-btn"
        title="從第一張開始自動輪播全部卡片"
        @click="playAll"
      >
        ▶ 輪播全部
      </button>
      <span class="page__count">{{ filtered.length }} / {{ records.length }} 份回覆</span>
    </header>

    <!-- 篩選列（ECHO FilterTabs 樣式：底線 tab） -->
    <div class="toolbar">
      <nav class="tabs" aria-label="顯示方式">
        <button
          v-for="t in TABS"
          :key="t.value"
          type="button"
          class="tabs__tab"
          :class="{ 'tabs__tab--on': settings.cardsMode === t.value }"
          :aria-pressed="settings.cardsMode === t.value"
          @click="settings.cardsMode = t.value"
        >
          {{ t.label }}
        </button>
      </nav>
      <input v-model="keyword" class="input" type="search" placeholder="搜尋名字或內容…" />
      <button type="button" class="btn btn--text" title="重新讀取" @click="reload">↻ 重新讀取</button>
    </div>

    <p v-if="loading" class="status">載入中…</p>
    <p v-else-if="error" class="status">讀取失敗：{{ error }}</p>
    <p v-else-if="!filtered.length" class="status">沒有符合的資料</p>

    <!-- 分開顯示：感謝的話、恩典記號各自成卡 -->
    <template v-else-if="settings.cardsMode === 'separate'">
      <h2 class="section-label">
        感謝的話 · {{ thanksList.length }}
        <button v-if="thanksList.length" type="button" class="play-btn" @click="play('thanks')">
          ▶ 輪播
        </button>
      </h2>
      <div class="grid">
        <article
          v-for="(r, i) in thanksList"
          :key="`t${r.id}`"
          class="post"
          tabindex="0"
          @click="open('thanks', i)"
          @keydown.enter="open('thanks', i)"
        >
          <span class="post__meta">{{ toName(r) }} · {{ r.timestamp }}</span>
          <p class="post__body clamp">{{ r.message }}</p>
        </article>
      </div>

      <h2 class="section-label">
        恩典記號 / 高光時刻 · {{ graceList.length }}
        <button v-if="graceList.length" type="button" class="play-btn" @click="play('grace')">
          ▶ 輪播
        </button>
      </h2>
      <div class="grid">
        <article
          v-for="(r, i) in graceList"
          :key="`g${r.id}`"
          class="post"
          tabindex="0"
          @click="open('grace', i)"
          @keydown.enter="open('grace', i)"
        >
          <span class="post__meta">恩典記號 · {{ r.timestamp }}</span>
          <p class="post__body clamp">{{ r.grace }}</p>
        </article>
      </div>
    </template>

    <!-- 一起顯示：一份回覆一張卡，恩典記號放在下方的淺灰區塊（ECHO 回覆區塊樣式） -->
    <div v-else class="grid grid--together">
      <article
        v-for="(r, i) in filtered"
        :key="r.id"
        class="post"
        tabindex="0"
        @click="open('all', i)"
        @keydown.enter="open('all', i)"
      >
        <span class="post__meta">{{ toName(r) }} · {{ r.timestamp }}</span>
        <p v-if="r.message" class="post__body clamp">{{ r.message }}</p>
        <div v-if="r.grace" class="reply">
          <div class="reply__head">恩典記號</div>
          <p class="reply__body clamp">{{ r.grace }}</p>
        </div>
      </article>
    </div>
  </section>

  <Transition name="fade">
    <CardStage
      v-if="stage"
      v-model:index="stage.index"
      v-model:autoplay="stage.autoplay"
      :slides="slides"
      :label="stageLabel"
      @close="stage = null"
    />
  </Transition>
</template>

<style scoped>
.page {
  max-width: 1200px;
  margin: 0 auto;
  /* 頂端留出導覽列觸發區，避免點 tab / 搜尋時導覽列滑出把工具列擋住 */
  padding: var(--nav-safe) 20px 48px;
  color: var(--echo-text);
}
.page__head {
  display: flex;
  align-items: baseline;
  gap: 12px;
  margin-bottom: 8px;
}
.page__head h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}
.page__count {
  font-size: 14px;
  color: var(--echo-muted);
  font-variant-numeric: tabular-nums;
}

/* ── 篩選列（ECHO FilterTabs） */
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  border-bottom: 1px solid var(--echo-line);
  margin-bottom: 8px;
}
.tabs {
  display: flex;
  gap: 16px;
  flex: 1;
  min-width: 0;
}
.tabs__tab {
  min-height: 48px;
  margin-bottom: -1px;
  padding: 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  font-size: 15px;
  color: var(--echo-muted);
  white-space: nowrap;
  cursor: pointer;
}
.tabs__tab--on {
  color: var(--echo-text);
  font-weight: 600;
  border-bottom-color: var(--echo-text);
}
.input {
  width: min(260px, 100%);
  min-height: 40px;
  padding: 6px 14px;
  border: 1px solid var(--echo-border);
  border-radius: var(--echo-radius);
  background: #fff;
  color: var(--echo-text);
  font: inherit;
  font-size: 15px;
}
.input:focus {
  outline: none;
  border-color: var(--echo-primary);
}
.btn {
  display: inline-flex;
  align-items: center;
  min-height: 40px;
  padding: 0 12px;
  border: 1px solid transparent;
  border-radius: var(--echo-radius);
  background: transparent;
  color: var(--echo-text);
  font-size: 14px;
  cursor: pointer;
  white-space: nowrap;
}
.btn:hover {
  background: var(--echo-subtle);
}

.status {
  padding: 48px 0;
  text-align: center;
  color: var(--echo-muted);
}
/* 輪播按鈕：小膠囊、深抹茶字，滑過反白 */
.play-btn {
  display: inline-flex;
  align-items: center;
  min-height: 30px;
  padding: 0 12px;
  border: 1px solid var(--echo-border);
  border-radius: 999px;
  background: #fff;
  color: var(--echo-primary);
  font: inherit;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}
.play-btn:hover,
.play-btn:focus-visible {
  outline: none;
  border-color: var(--echo-primary);
  background: var(--echo-primary);
  color: #fff;
}
.page__head .play-btn {
  align-self: center;
}
.section-label {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 24px 0 8px;
  font-size: 14px;
  font-weight: 400;
  color: var(--echo-muted);
}

/* ── 卡片（ECHO PostCard：白色卡片，細框分隔） */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}
.grid--together {
  padding-top: 16px;
}
.post {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 16px;
  border: 1px solid var(--echo-line);
  border-radius: var(--echo-radius-lg);
  background: #fff;
  cursor: pointer;
  transition: border-color 0.15s, box-shadow 0.15s;
}
/* 滑過／選取：深抹茶框（ECHO post--selected） */
.post:hover,
.post:focus-visible {
  outline: none;
  border-color: var(--echo-primary);
  box-shadow: inset 0 0 0 1px var(--echo-primary);
}
.post__meta {
  font-size: 14px;
  color: var(--echo-muted);
}
.post__body {
  margin: 0;
  font-size: 17px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
/* 恩典記號區塊（ECHO .reply） */
.reply {
  margin-top: 6px;
  padding: 12px 14px;
  border-radius: var(--echo-radius);
  background: var(--echo-subtle);
}
.reply__head {
  margin-bottom: 4px;
  font-size: 14px;
  font-weight: 600;
}
.reply__body {
  margin: 0;
  font-size: 15px;
  line-height: 1.6;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.clamp {
  display: -webkit-box;
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

@media (max-width: 600px) {
  .page {
    padding-left: 16px;
    padding-right: 16px;
  }
  .toolbar .input {
    flex: 1;
  }
}
</style>
