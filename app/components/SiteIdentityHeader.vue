<script setup lang="ts">
withDefaults(defineProps<{
  /** Destino do botão Blog: rota (`/blog`) ou âncora na própria página (`#postagens`). */
  blogTo?: string
}>(), {
  blogTo: '/blog',
})
</script>

<template>
  <header class="site-identity">
    <div class="site-identity__row">
      <AuthorPortrait layout="inline" />
      <HomeIdentity layout="inline" />
    </div>

    <HomeProfileLinks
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
