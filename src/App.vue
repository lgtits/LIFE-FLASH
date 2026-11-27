<script setup>
import { ref, watchEffect, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import SettingsDialog from './components/SettingsDialog.vue'

const showSettings = ref(false)

// 依路由切換配色（卡片牆用 ECHO 白底配色，跑馬燈維持深色）
const route = useRoute()
watchEffect(() => {
  const theme = route.meta.theme
  if (theme) document.documentElement.dataset.theme = theme
  else delete document.documentElement.dataset.theme
})

// 導覽列預設隱藏：指標進入畫面頂端區域（整個寬度）就滑出，離開後自動收回
const TOP_ZONE = 80 // px，頂端觸發區高度；改這裡記得同步 style.css 的 --nav-safe（要比它大）
const showNav = ref(false)
const navEl = ref(null)

function onPointerMove(e) {
  const navBottom = navEl.value?.offsetHeight ?? 0
  if (e.clientY <= TOP_ZONE) showNav.value = true
  else if (e.clientY > Math.max(TOP_ZONE, navBottom) + 20) showNav.value = false
}

// 觸控裝置：點頂端區域顯示，點其他地方收回
function onTouch(e) {
  const y = e.touches[0]?.clientY ?? Infinity
  if (y <= TOP_ZONE) showNav.value = true
  else if (!navEl.value?.contains(e.target)) showNav.value = false
}

function onLeaveWindow(e) {
  // 滑鼠從上方離開視窗時保持顯示，其他方向離開就收回
  if (!e.relatedTarget && e.clientY > TOP_ZONE) showNav.value = false
}

onMounted(() => {
  window.addEventListener('mousemove', onPointerMove)
  window.addEventListener('touchstart', onTouch, { passive: true })
  document.addEventListener('mouseout', onLeaveWindow)
})
onBeforeUnmount(() => {
  window.removeEventListener('mousemove', onPointerMove)
  window.removeEventListener('touchstart', onTouch)
  document.removeEventListener('mouseout', onLeaveWindow)
})

function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen()
}
</script>

<template>
  <header ref="navEl" class="nav" :class="{ show: showNav }">
    <div class="brand">✨ 感恩見證牆</div>
    <nav>
      <RouterLink to="/">跑馬燈</RouterLink>
      <RouterLink to="/multi">多行跑馬燈</RouterLink>
      <RouterLink to="/cards">卡片牆</RouterLink>
    </nav>
    <div class="actions">
      <button @click="toggleFullscreen" title="全螢幕">⛶</button>
      <button @click="showSettings = true" title="設定">⚙</button>
    </div>
  </header>

  <main>
    <RouterView />
  </main>

  <Transition name="fade">
    <SettingsDialog v-if="showSettings" @close="showSettings = false" />
  </Transition>
</template>

<style scoped>
.nav {
  position: fixed;
  inset: 0 0 auto 0;
  z-index: 12;
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 12px 24px;
  background: var(--nav-bg);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid var(--border);
  transform: translateY(-100%);
  transition: transform 0.25s ease;
}
.nav.show {
  transform: translateY(0);
}
.brand {
  font-weight: 700;
  font-size: 1.1rem;
  color: var(--gold);
}
nav {
  display: flex;
  gap: 8px;
  flex: 1;
}
nav a {
  padding: 6px 14px;
  border-radius: 999px;
  color: var(--text-dim);
  text-decoration: none;
}
nav a.router-link-exact-active {
  background: var(--gold);
  color: var(--on-accent);
  font-weight: 600;
}
.actions {
  display: flex;
  gap: 6px;
}
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
.actions button {
  background: transparent;
  border: 1px solid var(--border);
  color: var(--text);
  border-radius: 8px;
  width: 34px;
  height: 34px;
  cursor: pointer;
}
@media (max-width: 600px) {
  .nav {
    padding: 10px 16px;
    gap: 12px;
  }
  .brand {
    display: none;
  }
}
</style>
