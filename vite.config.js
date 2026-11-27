import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

// GitHub Pages 專案頁網址是 https://<帳號>.github.io/<repo>/，資源路徑要帶上 /<repo>/
// CI 會以 BASE_PATH=<repo> 打包；本機不設就是根目錄 /
// （Windows Git Bash 會把 '/xxx/' 轉成 Windows 路徑，本機請寫 BASE_PATH=xxx，不要加斜線）
const baseSegment = (process.env.BASE_PATH ?? '').replace(/^\/+|\/+$/g, '')

export default defineConfig({
  base: baseSegment ? `/${baseSegment}/` : '/',
  plugins: [vue()],
})
