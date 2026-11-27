import { reactive, watch } from 'vue'

const STORAGE_KEY = 'life-flash:settings'

const defaults = {
  showThankName: false, // 第一個跑馬燈是否顯示「To 某某」
  cardsMode: "separate", // 卡片牆 tab：together 一起顯示 | separate 分開顯示（只記住選擇，不放在設定彈窗）
  slideAuto: true, // 卡片輪播：true = 依字數自動決定每張停留秒數
  slideSeconds: 10, // 卡片輪播：關掉自動時，每張固定停留的秒數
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
