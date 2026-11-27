import { createRouter, createWebHashHistory } from 'vue-router'
import MarqueeView from './views/MarqueeView.vue'
import MultiMarqueeView from './views/MultiMarqueeView.vue'
import CardsView from './views/CardsView.vue'

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'marquee', component: MarqueeView, meta: { title: '跑馬燈' } },
    { path: '/multi', name: 'multi', component: MultiMarqueeView, meta: { title: '多行跑馬燈' } },
    { path: '/cards', name: 'cards', component: CardsView, meta: { title: '卡片牆', theme: 'echo' } },
  ],
})
