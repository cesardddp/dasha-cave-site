<script setup lang="ts">
withDefaults(defineProps<{
  /** `inline` alinha os títulos à esquerda, para ficar ao lado do avatar. */
  layout?: 'stacked' | 'inline'
  showSubtitle?: boolean
}>(), {
  showSubtitle: true,
})
</script>

<template>
  <div class="home-identity" :class="{ 'home-identity--inline': layout === 'inline' }">
    <h1 class="home-page__title">Dasha Cave</h1>
    <h2 v-if="showSubtitle" class="home-page__subtitle">
      Escritore de mundos sombrios e romances.<br>
      Entre o horror, o queer e o belo.
    </h2>
  </div>
</template>

<style scoped>
.home-identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
}

.home-identity--inline {
  align-items: flex-start;
  text-align: left;
}

.home-page__title {
  margin: 0;
  font-family: var(--font-display);
  font-size: clamp(2rem, 6vw, 3rem);
  text-shadow: 0 2px 4px rgb(0 0 0 / 60%);
}

.home-page__subtitle {
  margin: 0.25rem 0 0;
  font-family: "Courier Prime", monospace;
  font-size: clamp(1rem, 2.5vw, 1.25rem);
  font-weight: 700;
  line-height: 1.45;
  text-wrap: pretty;
}
</style>
