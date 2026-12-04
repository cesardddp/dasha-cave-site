<script setup lang="ts">
/**
 * Card de compartilhamento (Open Graph).
 *
 * Reproduz o bloco de identidade da /blog: avatar redondo à esquerda e, à
 * direita, o título em UnifrakturMaguntia com o subtítulo em Courier Prime.
 * Renderizado pelo Takumi (ver `nuxt.config.ts` → `ogImage`).
 *
 * O fundo é o mesmo do site: `#05080a` coberto pela neblina. Em
 * `SiteAtmosphere.vue` a neblina é escolhida por proporção de tela; 1200x630
 * (1,9:1) cai na faixa de `neblina-wide.webp`, então é essa a variante aqui.
 * Esticada com `100% 100%` pelo mesmo motivo de lá: a imagem é assada numa
 * proporção e distorce se for recortada com `cover`.
 */
withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    avatar?: string
    site?: string
  }>(),
  {
    title: 'Dasha Cave',
    subtitle: 'Escritore de mundos sombrios e romances.',
    avatar: '/imagens/dasha_icon.webp',
    site: 'dashacave.com.br',
  },
)
</script>

<template>
  <div
    class="w-full h-full flex items-center relative overflow-hidden"
    :style="{
      padding: '64px 80px',
      color: '#ffffff',
      backgroundColor: '#05080a',
    }"
  >
    <!-- Mesmo fundo do site: a neblina por cima do preto sólido. -->
    <img
      src="/imagens/neblina-wide.webp"
      alt=""
      width="1200"
      height="630"
      :style="{
        position: 'absolute',
        top: '0px',
        left: '0px',
        width: '100%',
        height: '100%',
        objectFit: 'fill',
      }"
    >

    <div class="relative flex items-center" :style="{ gap: '52px', width: '100%' }">
      <img
        :src="avatar"
        alt=""
        width="280"
        height="280"
        :style="{
          width: '280px',
          height: '280px',
          flex: '0 0 auto',
          borderRadius: '50%',
          border: '6px solid rgba(255, 255, 255, 0.28)',
          objectFit: 'cover',
        }"
      >

      <div class="flex flex-col" :style="{ gap: '14px', minWidth: 0 }">
        <div
          :style="{
            fontFamily: 'UnifrakturMaguntia',
            fontSize: '104px',
            lineHeight: 1.05,
            textShadow: '0 2px 4px rgba(0, 0, 0, 0.6)',
          }"
        >
          {{ title }}
        </div>
        <div
          :style="{
            fontFamily: 'Courier Prime',
            fontWeight: 700,
            fontSize: '32px',
            lineHeight: 1.45,
            maxWidth: '660px',
          }"
        >
          {{ subtitle }}
        </div>
        <div
          :style="{
            fontFamily: 'Courier Prime',
            fontSize: '24px',
            lineHeight: 1.4,
            opacity: 0.75,
          }"
        >
          Entre o horror, o queer e o belo.
        </div>
        <div
          :style="{
            fontFamily: 'Courier Prime',
            fontSize: '22px',
            lineHeight: 1.4,
            marginTop: '10px',
            color: '#00ffaa',
            letterSpacing: '0.04em',
          }"
        >
          {{ site }}
        </div>
      </div>
    </div>
  </div>
</template>
