import { ref, watch } from 'vue'
import { csvToJson } from '../utils/csv'
import { useSettings } from './useSettings'

// 全域共用一份資料，切換頁面不重抓
const records = ref([])
const columns = ref([])
const loading = ref(false)
const error = ref(null)
let loaded = false

/**
 * 把使用者貼上的 Google 試算表網址轉成可直接下載 CSV 的網址。
 * 支援：
 *   - 一般分享連結  https://docs.google.com/spreadsheets/d/<id>/edit#gid=<gid>
 *   - 發佈到網路    https://docs.google.com/spreadsheets/d/e/<pubId>/pubhtml（或 pub?output=csv）
 * 其他網址（例如自己架的 CSV）原樣使用。
 */
export function toSheetCsvUrl(input) {
  const raw = input.trim()
  let url
  try {
    url = new URL(raw)
  } catch {
    throw new Error('Google 試算表連結格式不正確')
  }
  if (url.hostname !== 'docs.google.com') return raw

  const gid = url.searchParams.get('gid') ?? url.hash.match(/gid=(\d+)/)?.[1]

  // 「發佈到網路」的連結：/spreadsheets/d/e/<pubId>/...
  const pub = url.pathname.match(/\/spreadsheets\/d\/e\/([\w-]+)/)
  if (pub) {
    const out = new URL(`https://docs.google.com/spreadsheets/d/e/${pub[1]}/pub`)
    out.searchParams.set('output', 'csv')
    if (gid) out.searchParams.set('gid', gid)
    return out.toString()
  }

  // 一般分享連結：/spreadsheets/d/<id>/...（需設成「知道連結的任何人都能檢視」）
  const doc = url.pathname.match(/\/spreadsheets\/d\/([\w-]+)/)
  if (!doc) throw new Error('看不出這是哪一份 Google 試算表')
  const out = new URL(`https://docs.google.com/spreadsheets/d/${doc[1]}/gviz/tq`)
  out.searchParams.set('tqx', 'out:csv')
  out.searchParams.set('headers', '1')
  if (gid) out.searchParams.set('gid', gid)
  return out.toString()
}

async function fetchFromSheet(sheetUrl) {
  const csvUrl = toSheetCsvUrl(sheetUrl)
  let res
  try {
    res = await fetch(csvUrl, { cache: 'no-store' })
  } catch {
    throw new Error('連不到 Google 試算表，請確認已開啟「知道連結的任何人都能檢視」')
  }
  if (!res.ok) throw new Error(`Google 試算表回應 HTTP ${res.status}，請確認共用權限`)
  const text = await res.text()
  // 權限不足時 Google 會回登入頁 HTML 而不是 CSV
  if (/^\s*<(!doctype|html)/i.test(text)) {
    throw new Error('讀不到試算表內容，請把共用設成「知道連結的任何人都能檢視」')
  }
  const { columns, records } = csvToJson(text)
  return { columns, records: records.map((r) => ({ ...r, source: 'Google 試算表' })) }
}

async function fetchFromJson() {
  const res = await fetch(`${import.meta.env.BASE_URL}data.json?t=${Date.now()}`)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

let requestId = 0 // 連續觸發時只採用最後一次的結果

async function load(force = false) {
  if (loaded && !force) return
  const id = ++requestId
  loading.value = true
  error.value = null
  try {
    const settings = useSettings()
    let json
    if (settings.dataSource === 'sheet') {
      const sheetUrl = settings.sheetUrl?.trim()
      if (!sheetUrl) throw new Error('請在 ⚙ 設定填入 Google 試算表連結')
      json = await fetchFromSheet(sheetUrl)
    } else {
      json = await fetchFromJson()
    }
    if (id !== requestId) return
    records.value = json.records ?? []
    columns.value = json.columns ?? []
    loaded = true
  } catch (e) {
    if (id !== requestId) return
    records.value = []
    columns.value = []
    error.value = e.message
  } finally {
    if (id === requestId) loading.value = false
  }
}

// 切換資料來源或換了試算表連結就重抓
watch(
  () => [useSettings().dataSource, useSettings().sheetUrl],
  () => load(true),
)

export function useData() {
  // 試算表模式：每次進入頁面都重抓最新資料；CSV 模式：抓過一次就沿用
  load(useSettings().dataSource === 'sheet')
  return { records, columns, loading, error, reload: () => load(true) }
}
