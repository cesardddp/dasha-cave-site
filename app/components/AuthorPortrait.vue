<script setup lang="ts">
defineProps<{
  /** `inline` deixa o avatar menor, para ficar ao lado de um título. */
  layout?: 'stacked' | 'inline'
}>()
</script>

<template>
  <div class="home-page__portrait-wrap" :class="{ 'home-page__portrait-wrap--inline': layout === 'inline' }">
    <!-- Placeholder (LQIP) removido: o Google Images pode indexar a versão borrada
         como a imagem principal da busca. Em imagens above-the-fold prefira
         loading="eager" + fetchpriority="high" em vez de :placeholder. -->
    <NuxtImg
      class="home-page__portrait"
      src="/imagens/dasha_icon.webp"
      alt="Avatar ilustrado de Dasha Cave"
      width="300"
      height="300"
      loading="lazy"
    />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--left-top" aria-hidden="true" />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--left-middle" aria-hidden="true" />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--left-bottom" aria-hidden="true" />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--right-top" aria-hidden="true" />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--right-middle" aria-hidden="true" />
    <span class="home-page__portrait-bubble home-page__portrait-bubble--right-bottom" aria-hidden="true" />
  </div>
</template>

<style scoped>
.home-page__portrait-wrap {
  --portrait-bubble-size: 1.65rem;
  --portrait-bubble-icon: 72%;

  position: relative;
  width: min(60vw, 200px);
  margin: 0 auto 1.25rem;
}

.home-page__portrait-wrap--inline {
  --portrait-bubble-size: 1.2rem;
  --portrait-bubble-icon: 72%;

  width: min(26vw, 112px);
  margin: 0;
  flex: 0 0 auto;
}

.home-page__portrait {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 50%;
  object-fit: cover;
  box-shadow: 0 8px 24px rgb(0 0 0 / 35%);
}

.home-page__portrait-bubble {
  position: absolute;
  width: var(--portrait-bubble-size);
  height: var(--portrait-bubble-size);
  border: 2px solid #fff;
  border-radius: 50%;
  background-color: transparent;
  background-position: center;
  background-repeat: no-repeat;
  background-size: var(--portrait-bubble-icon);
  box-shadow: 0 4px 12px rgb(0 0 0 / 40%);
}

.home-page__portrait-bubble--left-top {
  top: 56%;
  left: -5%;
  background-image: url('/imagens/profile-emojis/bandeira-orgulho.svg');
}
.home-page__portrait-bubble--left-middle {
  top: 72%;
  left: -12%;
  background-image: url('/imagens/profile-emojis/bandeira-trans.svg');
}
.home-page__portrait-bubble--left-bottom {
  bottom: -2%;
  left: 8%;
  background-image: url('/imagens/profile-emojis/dark-heart.svg');
}
.home-page__portrait-bubble--right-top {
  top: 56%;
  right: -5%;
  background-image: url('/imagens/profile-emojis/escrita.svg');
}
.home-page__portrait-bubble--right-middle {
  top: 72%;
  right: -12%;
  background-image: url('/imagens/profile-emojis/livros.svg');
}
.home-page__portrait-bubble--right-bottom {
  right: 8%;
  bottom: -2%;
  background-image: url('/imagens/profile-emojis/chave.svg');
}
</style>
