<script setup lang="ts">
import { computed } from 'vue'

const props = withDefaults(defineProps<{
  /** Esconde o avatar quando ele já aparece em outro ponto do layout. */
  showPortrait?: boolean
  /** Remove largura máxima e divisor, para uso dentro de um cabeçalho. */
  flush?: boolean
  /**
   * Destino do atalho de blog. Um valor iniciado por `#` rola até a âncora
   * na própria página; qualquer outro valor navega para a rota informada.
   */
  blogTo?: string
}>(), {
  showPortrait: true,
  flush: false,
  blogTo: '/blog',
})

const isBlogAnchor = computed(() => props.blogTo.startsWith('#'))
</script>

<template>
  <div class="home-profile-links" :class="{ 'home-profile-links--flush': flush }">
    <AuthorPortrait v-if="showPortrait" />

    <nav
      class="home-page__navigation"
      aria-label="Links da Dasha Cave"
    >
      <NuxtLink
        v-if="!isBlogAnchor"
        class="home-page__link"
        to="/blog"
      >
        <Icon name="lucide:book-open-text" class="home-page__link-icon" aria-hidden="true" />
        <span>Blog</span>
      </NuxtLink>
      <a
        v-else
        class="home-page__link"
        :href="blogTo"
      >
        <Icon name="lucide:book-open-text" class="home-page__link-icon" aria-hidden="true" />
        <span>Blog</span>
      </a>
      <NuxtLink
        class="home-page__link"
        to="https://www.amazon.com.br/stores/Dasha-Cave/author/B0G86SCW8B?utm_source=dashacave.com.br&utm_medium=link_divulgacao&utm_content=vitrine_autora"
        target="_blank"
      >
        <Icon name="simple-icons:amazon" class="home-page__link-icon" aria-hidden="true" />
        <span>Amazon</span>
      </NuxtLink>
      <NuxtLink
        class="home-page__link"
        to="https://www.instagram.com/autora_dashacave/"
        target="_blank"
      >
        <Icon name="simple-icons:instagram" class="home-page__link-icon" aria-hidden="true" />
        <span>Instagram</span>
      </NuxtLink>
      <NuxtLink
        class="home-page__link"
        to="https://www.tiktok.com/@autora_dashacave"
        target="_blank"
      >
        <Icon name="simple-icons:tiktok" class="home-page__link-icon" aria-hidden="true" />
        <span>TikTok</span>
      </NuxtLink>
    </nav>
  </div>
</template>

<style scoped>
.home-profile-links {
  width: min(100%, 520px);
  margin-inline: auto;
  padding-top: 1.5rem;
  /* border-top: 1px solid rgb(112 230 218 / 22%); */
  text-align: left;
}

.home-profile-links--flush {
  width: 100%;
  padding-top: 0;
  border-top: none;
}

.home-page__navigation {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  column-gap: 0.2rem;
  row-gap: 0.75rem;
  width: 100%;
  margin: 0;
}

.home-page__link {
  position: relative;
  box-sizing: border-box;
  display: flex;
  width: auto;
  min-height: 2rem;
  margin: 0;
  align-items: center;
  justify-content: center;
  flex-direction: row;
  gap: 0.25rem;
  padding: 0 0.35rem;
  border: 1px solid rgb(112 230 218 / 45%);
  border-radius: 1vmax;
  background: linear-gradient(135deg, #0f382a 0%, #1b2622 100%);
  box-shadow: 0 2px 8px rgb(0 0 0 / 30%);
  color: #00ffaa;
  font-size: 0.6875rem;
  font-weight: 600;
  line-height: 1.1;
  white-space: nowrap;
  text-align: center;
  text-decoration: none;
  transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
}

/* Estende o alvo de toque para 44 px de altura sem aumentar a pílula visível. */
.home-page__link::after {
  content: "";
  position: absolute;
  inset: -0.375rem 0;
}

.home-page__link:hover {
  transform: translateY(-2px);
  border-color: #00ffaa;
  background: linear-gradient(135deg, #154e3a 0%, #00ffaa 100%);
  box-shadow: 0 0 15px rgb(0 255 170 / 40%);
  color: #080a0c;
}

.home-page__link:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}

.home-page__link-icon {
  width: 0.75rem;
  height: 0.75rem;
  flex: 0 0 0.75rem;
  line-height: 1;
}
</style>
