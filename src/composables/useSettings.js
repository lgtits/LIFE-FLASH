import { reactive, watch } from 'vue'

const STORAGE_KEY = 'life-flash:settings'

const defaults = {
  // 資料來源：sheet = Google 試算表（每次進頁面都重抓）| csv = 打包時由 CSV 轉好的 public/data.json
  dataSource: "sheet",
  // Google 試算表連結；可用 .env 的 VITE_SHEET_URL 覆蓋預設值
  sheetUrl:
    import.meta.env.VITE_SHEET_URL ||
    "https://docs.google.com/spreadsheets/d/11bqZ6qiCl7F29w3bhWP7HUejACvintwLMjB1_bm_cZU/edit?gid=921098277#gid=921098277",
  showThankName: false, // 第一個跑馬燈是否顯示「To 某某」
  multiLanes: 5, // 多行跑馬燈：「感謝的話」「恩典記號」每組各幾條（1～8）
  cardsMode: "separate", // 卡片牆 tab：together 一起顯示 | separate 分開顯示（只記住選擇，不放在設定彈窗）
  slideAuto: true, // 卡片輪播：true = 依字數自動決定每張停留秒數
  slideSeconds: 10, // 卡片輪播：關掉自動時，每張固定停留的秒數
  showProgress: true, // 卡片輪播：是否顯示卡片下方的進度條（只影響顯示，切換時間不變）
};

function loadSaved() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

// 全域共用一份設定，存在瀏覽器 localStorage，重新整理後保留
const settings = reactive({ ...defaults, ...loadSaved() })
// 連結被清空（或舊版存了空字串）就回到預設的試算表
if (!settings.sheetUrl) settings.sheetUrl = defaults.sheetUrl

watch(
  settings,
  (val) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(val))
    } catch {
      /* 無痕模式等情況存不了就算了 */
    }
  },
  { deep: true },
)

export function useSettings() {
  return settings
}
