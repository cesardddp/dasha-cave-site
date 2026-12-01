<script setup lang="ts">
/**
 * Card de compartilhamento (Open Graph).
 *
 * Reproduz o bloco de identidade da /blog: avatar redondo à esquerda e, à
 * direita, o título em UnifrakturMaguntia com o subtítulo em Courier Prime.
 * Renderizado pelo Takumi (ver `nuxt.config.ts` → `ogImage`).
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
      backgroundImage: 'linear-gradient(180deg, #0f9959 0%, #2b8a5d 32%, #1c4f35 55%, #0b1416 78%, #05080a 100%)',
    }"
  >
    <!-- Halo claro no alto, para o verde não ficar chapado. -->
    <div
      class="absolute top-0 left-0 right-0 bottom-0"
      :style="{ backgroundImage: 'radial-gradient(at 15% 0%, rgba(255, 255, 255, 0.22), transparent 60%)' }"
    />
    <!-- Escurece o rodapé, como o gradiente da página. -->
    <div
      class="absolute top-0 left-0 right-0 bottom-0"
      :style="{ backgroundImage: 'radial-gradient(at 85% 110%, rgba(5, 8, 10, 0.85), transparent 65%)' }"
    />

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
