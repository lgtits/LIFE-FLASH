import { ref } from 'vue'

// 全域共用一份資料，切換頁面不重抓
const records = ref([])
const columns = ref([])
const loading = ref(false)
const error = ref(null)
let loaded = false

async function load(force = false) {
  if (loaded && !force) return
  loading.value = true
  error.value = null
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}data.json?t=${Date.now()}`)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const json = await res.json()
    records.value = json.records ?? []
    columns.value = json.columns ?? []
    loaded = true
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

export function useData() {
  load()
  return { records, columns, loading, error, reload: () => load(true) }
}
