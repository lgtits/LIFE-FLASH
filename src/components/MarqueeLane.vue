<script setup>
/**
 * LED 點陣跑馬燈
 *
 * 1. 把文字畫到高度 = rows 像素的離屏 canvas，再依透明度門檻轉成點陣 bitmap
 *    （每格存「顏色編號」：0 熄滅，其餘對應 palette 裡的顏色）
 * 2. 主 canvas 每一格畫成一顆圓形 LED：熄滅的畫暗點、點亮的貼上預先畫好的發光 sprite
 * 3. 以「一整欄」為單位位移，呈現真實 LED 看板的跳格捲動感
 *
 * 兩種模式：
 * - loop（預設）：items 首尾相接無限循環
 * - 串流（loop=false）：items 由父層陸續 append；
 *     need   — 最後一則的尾巴已進入畫面，請父層補下一則
 *     passed — 某一則已完全離開畫面（父層可把它從 items 移除）
 *     end    — 全部跑完、畫面淨空
 */
import { ref, onMounted, onBeforeUnmount, watch } from 'vue'

const props = defineProps({
  // [{ id, label, text, color?, labelColor? }]；id 在同一條跑馬燈內必須唯一
  items: { type: Array, required: true },
  speed: { type: Number, default: 80 }, // 螢幕上每秒移動的 px
  reverse: { type: Boolean, default: false }, // 只在 loop 模式有效
  paused: { type: Boolean, default: false },
  rows: { type: Number, default: 24 }, // LED 垂直顆數（中文建議 ≥ 20）
  // item 沒指定 color 時用的預設色
  colors: {
    type: Object,
    default: () => ({ label: '#ff3b30', text: '#ffb000', sep: '#ff3b30' }),
  },
  offColor: { type: String, default: 'rgba(255, 255, 255, 0.06)' },
  loop: { type: Boolean, default: true },
})

const emit = defineEmits(['need', 'passed', 'end'])

const FONT_FAMILY = '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif'
const THRESHOLD = 110 // alpha 門檻，越低字越粗

const wrap = ref(null)
const canvas = ref(null)

let ctx
let bitmap = new Uint8Array(0) // column-major：bitmap[col * rows + row] = 顏色編號
let palette = [] // palette[編號 - 1] = 顏色 hex
let spans = new Map() // 串流模式：item id → { start, end }（end 含後面的間距）
let contentCols = 0
let totalCols = 0
let visCols = 0
let pitch = 8 // 每顆 LED 的間距（CSS px）
let cssW = 0
let cssH = 0
let offset = 0 // 目前最左欄對應到 bitmap 的欄位（可為小數）
let sprites = []
let offLayer = null
let raf = 0
let lastTs = 0
let fresh = true // 需要（在量到尺寸後）重設起始位置
let ended = false
let needFiredAt = -1 // 已經針對哪個 contentCols 發過 need，避免重複
const passedIds = new Set()

/* ---------- 文字 → 點陣 ---------- */
function rasterize() {
  const rows = props.rows
  const fontPx = Math.round(rows * 0.9)
  const font = `bold ${fontPx}px ${FONT_FAMILY}`
  const gap = Math.round(rows * 0.5)
  const streamGap = rows * 4 // 串流模式兩則之間的空白欄數

  // 串流模式：記住目前畫面最左邊是哪一則、在它裡面的位置，重排後對回去，畫面才不會跳
  let anchor = null
  if (!props.loop && !fresh) {
    for (const [id, s] of spans) {
      if (s.end > offset) {
        anchor = { id, delta: offset - s.start }
        break
      }
    }
  }

  const measureCtx = document.createElement('canvas').getContext('2d')
  measureCtx.font = font
  const w = (s) => Math.ceil(measureCtx.measureText(s).width)

  palette = []
  const code = (hex) => {
    let i = palette.indexOf(hex)
    if (i === -1) i = palette.push(hex) - 1
    return i + 1
  }

  // 組出每一段：{ kind, text, x, w, color }
  const segs = []
  const newSpans = new Map()
  let x = 0
  for (const item of props.items) {
    // 串流模式：新加入的一則若會排到畫面裡面（例如排隊等了一陣子才補進來），
    // 就往後推到畫面右緣外，讓它從右側滑進來，而不是整段突然冒出來
    if (anchor && !spans.has(item.id) && newSpans.has(anchor.id)) {
      const visibleEnd = newSpans.get(anchor.id).start + anchor.delta + visCols
      if (x < visibleEnd) x = Math.ceil(visibleEnd)
    }
    const start = x
    const textColor = item.color || props.colors.text
    if (item.label) {
      const lw = w(item.label) + gap * 2
      segs.push({ kind: 'label', text: item.label, x, w: lw, color: code(item.labelColor || item.color || props.colors.label) })
      x += lw + gap
    }
    const tw = w(item.text)
    segs.push({ kind: 'text', text: item.text, x, w: tw, color: code(textColor) })
    x += tw
    if (props.loop) {
      x += gap * 3
      const sw = w('◆')
      segs.push({ kind: 'text', text: '◆', x, w: sw, color: code(props.colors.sep) })
      x += sw + gap * 3
    } else {
      x += streamGap
    }
    newSpans.set(item.id, { start, end: x })
  }
  contentCols = x
  spans = newSpans
  bitmap = new Uint8Array(contentCols * rows)

  if (contentCols > 0) {
    const off = document.createElement('canvas')
    off.width = contentCols
    off.height = rows
    const o = off.getContext('2d', { willReadFrequently: true })
    o.font = font
    o.textBaseline = 'middle'
    o.fillStyle = '#fff'
    const midY = rows / 2 + 1

    for (const s of segs) {
      if (s.kind === 'label') {
        // 反白標籤：整塊點亮，字挖空
        o.globalCompositeOperation = 'source-over'
        o.fillRect(s.x, 1, s.w, rows - 2)
        o.globalCompositeOperation = 'destination-out'
        o.fillText(s.text, s.x + gap, midY)
        o.globalCompositeOperation = 'source-over'
      } else {
        o.fillText(s.text, s.x, midY)
      }
    }

    // 每一欄對應的顏色編號
    const colColor = new Uint8Array(contentCols)
    for (const s of segs) colColor.fill(s.color, s.x, Math.min(s.x + s.w + 1, contentCols))

    const data = o.getImageData(0, 0, contentCols, rows).data
    for (let c = 0; c < contentCols; c++) {
      for (let r = 0; r < rows; r++) {
        if (data[(r * contentCols + c) * 4 + 3] >= THRESHOLD) {
          bitmap[c * rows + r] = colColor[c] || 1
        }
      }
    }
  }

  updateTotalCols()

  if (props.loop) {
    fresh = true
  } else if (anchor && spans.has(anchor.id)) {
    offset = spans.get(anchor.id).start + anchor.delta
  } else {
    // 畫面上原本沒東西（剛開始或已跑完）：新內容從右側進場
    fresh = true
  }
  for (const id of passedIds) if (!spans.has(id)) passedIds.delete(id)
  ended = false
  if (fresh && visCols) {
    resetOffset()
    fresh = false
  }
  if (cssW) sprites = palette.map(makeSprite)
  clearTiles()
}

// 起始位置：文字從畫面右側外面進場
function resetOffset() {
  offset = props.loop ? contentCols : -visCols
  needFiredAt = -1
}

/* ---------- 尺寸 / sprite ---------- */
function makeSprite(color) {
  const pad = pitch // 光暈範圍
  const size = Math.ceil(pitch + pad * 2)
  const dpr = window.devicePixelRatio || 1
  const c = document.createElement('canvas')
  c.width = c.height = Math.ceil(size * dpr)
  const g = c.getContext('2d')
  g.scale(dpr, dpr)
  const cx = size / 2
  const rDot = pitch * 0.38

  const glow = g.createRadialGradient(cx, cx, 0, cx, cx, pitch * 1.1)
  glow.addColorStop(0, hexA(color, 0.55))
  glow.addColorStop(1, hexA(color, 0))
  g.fillStyle = glow
  g.fillRect(0, 0, size, size)

  const core = g.createRadialGradient(cx - rDot * 0.3, cx - rDot * 0.3, 0, cx, cx, rDot)
  core.addColorStop(0, '#fff')
  core.addColorStop(0.35, color)
  core.addColorStop(1, color)
  g.fillStyle = core
  g.beginPath()
  g.arc(cx, cx, rDot, 0, Math.PI * 2)
  g.fill()
  return { img: c, size, pad }
}

function hexA(hex, a) {
  const n = parseInt(hex.replace('#', ''), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

// 熄滅 LED 的底圖：同尺寸的看板共用一張（多行頁 10 條一樣大）
const offLayerCache = new Map()

function makeOffLayer() {
  const dpr = window.devicePixelRatio || 1
  const key = `${cssW}x${cssH}x${props.rows}x${props.offColor}x${dpr}`
  if (offLayerCache.has(key)) return offLayerCache.get(key)

  // 先畫一排點，再整排複製到每一列，比逐顆畫快很多
  const rowCanvas = document.createElement('canvas')
  rowCanvas.width = Math.ceil(cssW * dpr)
  rowCanvas.height = Math.ceil(pitch * dpr)
  const rg = rowCanvas.getContext('2d')
  rg.scale(dpr, dpr)
  rg.fillStyle = props.offColor
  const r = pitch * 0.36
  rg.beginPath()
  for (let col = 0; col < visCols; col++) {
    const cx = col * pitch + pitch / 2
    rg.moveTo(cx + r, pitch / 2)
    rg.arc(cx, pitch / 2, r, 0, Math.PI * 2)
  }
  rg.fill()

  const c = document.createElement('canvas')
  c.width = Math.ceil(cssW * dpr)
  c.height = Math.ceil(cssH * dpr)
  const g = c.getContext('2d')
  for (let row = 0; row < props.rows; row++) {
    g.drawImage(rowCanvas, 0, row * pitch * dpr)
  }

  if (offLayerCache.size > 8) offLayerCache.clear()
  offLayerCache.set(key, c)
  return c
}

function updateTotalCols() {
  // 內容比畫面短時補空白，避免同一段字在畫面上擠著重複
  totalCols = Math.max(contentCols, visCols + 1)
}

function resize() {
  const el = wrap.value
  if (!el) return
  cssW = el.clientWidth
  cssH = el.clientHeight
  if (!cssW || !cssH) return
  pitch = cssH / props.rows
  visCols = Math.ceil(cssW / pitch)

  const dpr = window.devicePixelRatio || 1
  canvas.value.width = Math.ceil(cssW * dpr)
  canvas.value.height = Math.ceil(cssH * dpr)
  ctx = canvas.value.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  sprites = palette.map(makeSprite)
  clearTiles()
  offLayer = makeOffLayer()
  updateTotalCols()
  if (fresh) {
    resetOffset()
    fresh = false
  }
  draw()
}

/* ---------- 繪製 / 動畫 ---------- */
/*
 * 效能：點亮的 LED 不在每一幀逐顆畫，而是把內容切成每 TILE_COLS 欄一塊「磚」，
 * 第一次用到時畫好快取起來，之後每幀只要貼幾塊磚。
 * 每塊磚左右多畫 1 欄邊界，讓光暈跨磚時不會被切斷。
 */
const TILE_COLS = 256
let tiles = new Map() // tile index → canvas

function clearTiles() {
  tiles = new Map()
}

function getTile(t) {
  let tile = tiles.get(t)
  if (tile) return tile
  const rows = props.rows
  const dpr = window.devicePixelRatio || 1
  const from = t * TILE_COLS - 1
  const to = Math.min((t + 1) * TILE_COLS + 1, contentCols)
  tile = document.createElement('canvas')
  tile.width = Math.ceil((TILE_COLS + 2) * pitch * dpr)
  tile.height = Math.ceil(cssH * dpr)
  const g = tile.getContext('2d')
  g.scale(dpr, dpr)
  for (let src = Math.max(from, 0); src < to; src++) {
    const x = (src - from) * pitch
    const base = src * rows
    for (let r = 0; r < rows; r++) {
      const v = bitmap[base + r]
      if (!v) continue
      const s = sprites[v - 1]
      if (s) g.drawImage(s.img, x - s.pad, r * pitch - s.pad, s.size, s.size)
    }
  }
  tiles.set(t, tile)
  return tile
}

function draw() {
  if (!ctx || !offLayer) return
  ctx.clearRect(0, 0, cssW, cssH)
  ctx.drawImage(offLayer, 0, 0, cssW, cssH)
  if (!contentCols) return

  const dpr = window.devicePixelRatio || 1
  const start = Math.floor(offset)
  const used = new Set()
  let c = 0
  while (c < visCols) {
    let src = start + c
    if (props.loop) {
      src %= totalCols
      if (src < 0) src += totalCols
    }
    if (src < 0) {
      c += -src // 串流模式：內容還沒進場的空白區
      continue
    }
    if (src >= contentCols) {
      if (!props.loop) break // 串流模式：後面沒內容了
      c += totalCols - src // loop 模式的補白區
      continue
    }
    const t = Math.floor(src / TILE_COLS)
    const inTile = src - t * TILE_COLS
    const n = Math.min(Math.min((t + 1) * TILE_COLS, contentCols) - src, visCols - c)
    const tile = getTile(t)
    used.add(t)
    // 磚的第 0 欄是左邊界，所以內容欄要 +1
    const sx = (inTile + 1) * pitch * dpr
    const sw = n * pitch * dpr
    ctx.drawImage(tile, sx, 0, sw, tile.height, c * pitch, 0, n * pitch, cssH)
    c += n
  }
  // 只保留畫面附近的磚，避免記憶體一直長
  if (tiles.size > used.size + 4) {
    for (const t of tiles.keys()) if (!used.has(t) && !used.has(t - 1)) tiles.delete(t)
  }
}

function tick(ts) {
  raf = requestAnimationFrame(tick)
  const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.25) : 0
  lastTs = ts
  if (props.paused || !contentCols || fresh || ended) return
  const prevCol = Math.floor(offset)
  const step = (props.speed / pitch) * dt

  if (props.loop) {
    offset += step * (props.reverse ? -1 : 1)
    offset = ((offset % totalCols) + totalCols) % totalCols
  } else {
    offset += step
    // 已完全離開畫面的項目
    for (const [id, s] of spans) {
      if (s.end > offset) break
      if (!passedIds.has(id)) {
        passedIds.add(id)
        emit('passed', id)
      }
    }
    // 最後一則（含後面的間距）已全部進入畫面 → 要下一則
    if (offset + visCols >= contentCols && needFiredAt !== contentCols) {
      needFiredAt = contentCols
      emit('need')
    }
    if (offset >= contentCols) {
      ended = true
      draw()
      emit('end')
      return
    }
  }
  if (Math.floor(offset) !== prevCol) draw() // 只在跳欄時重畫
}

let ro
let unmounted = false
onMounted(async () => {
  await document.fonts?.ready
  if (unmounted) return
  rasterize()
  ro = new ResizeObserver(resize)
  ro.observe(wrap.value)
  resize()
  raf = requestAnimationFrame(tick)
})
onBeforeUnmount(() => {
  unmounted = true
  cancelAnimationFrame(raf)
  ro?.disconnect()
})

// 內容變動（串流模式的 append / 移除也走這裡）
watch(
  () => props.items,
  () => {
    rasterize()
    draw()
  },
  { deep: true },
)
// 解析度變了：整個重來
watch(
  () => props.rows,
  () => {
    fresh = true
    rasterize()
    resize()
  },
)
watch(() => [props.colors, props.offColor], () => {
  rasterize()
  resize()
}, { deep: true })
</script>

<template>
  <div class="led-frame">
    <div ref="wrap" class="led-screen">
      <canvas ref="canvas" />
    </div>
    <!-- 給螢幕閱讀器的純文字 -->
    <p class="sr-only">
      <span v-for="item in items" :key="item.id">{{ item.label }} {{ item.text }}。</span>
    </p>
  </div>
</template>

<style scoped>
.led-frame {
  padding: var(--led-frame-pad, 10px);
  background: linear-gradient(180deg, #2a2a2a, #111);
  border-top: 1px solid #3a3a3a;
  border-bottom: 1px solid #000;
  box-shadow:
    0 10px 30px rgba(0, 0, 0, 0.6),
    inset 0 1px 0 rgba(255, 255, 255, 0.08);
}
.led-screen {
  position: relative;
  height: var(--led-height, clamp(96px, 20vh, 240px));
  background: #050505;
  box-shadow: inset 0 0 18px rgba(0, 0, 0, 0.9);
  overflow: hidden;
}
.led-screen canvas {
  display: block;
  width: 100%;
  height: 100%;
}
/* 玻璃反光 */
.led-screen::after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.05), transparent 40%);
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
