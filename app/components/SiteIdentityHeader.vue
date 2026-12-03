<script setup lang="ts">
withDefaults(defineProps<{
  /** Destino do botão Blog: rota (`/blog`) ou âncora na própria página (`#postagens`). */
  blogTo?: string
  showSubtitle?: boolean
  showProfileLinks?: boolean
}>(), {
  blogTo: '/blog',
  showSubtitle: true,
  showProfileLinks: true,
})
</script>

<template>
  <header class="site-identity">
    <div class="site-identity__row">
      <AuthorPortrait layout="inline" />
      <HomeIdentity layout="inline" :show-subtitle="showSubtitle" />
    </div>

    <HomeProfileLinks
      v-if="showProfileLinks"
      flush
      :show-portrait="false"
      :blog-to="blogTo"
    />
  </header>
</template>

<style scoped>
.site-identity {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.site-identity__row {
  display: flex;
  align-items: center;
  gap: 1.25rem;
}
</style>
