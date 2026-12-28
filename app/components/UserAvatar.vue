<script setup lang="ts">
import { computed } from 'vue'

// Avatar simples: usa a imagem da conta quando existe; caso contrário mostra a
// inicial do nome num círculo com cor derivada do próprio nome (estável entre
// renders e sessões, sem precisar guardar nada no banco).
const props = withDefaults(defineProps<{
  name: string
  src?: string | null
  /** Diâmetro em pixels. */
  size?: number
}>(), {
  src: null,
  size: 40,
})

const PALETTE = [
  '#5b8cff',
  '#8a6cff',
  '#e0559b',
  '#e07a3a',
  '#3fae7a',
  '#3aa7c4',
  '#c9563f',
  '#7a8a3a',
] as const

const initial = computed(() => {
  const trimmed = props.name.trim()
  if (!trimmed) return '?'
  return trimmed[0]!.toLocaleUpperCase('pt-BR')
})

const background = computed(() => {
  let hash = 0
  for (const char of props.name.trim().toLocaleLowerCase('pt-BR')) {
    hash = (hash * 31 + char.codePointAt(0)!) % 100_000
  }
  return PALETTE[hash % PALETTE.length]!
})

const style = computed(() => ({
  '--avatar-size': `${props.size}px`,
  '--avatar-background': background.value,
}))
</script>

<template>
  <span
    class="user-avatar"
    :style="style"
    :aria-label="`Avatar de ${name}`"
    role="img"
  >
    <img v-if="src" class="user-avatar__image" :src="src" alt="" loading="lazy">
    <span v-else class="user-avatar__initial" aria-hidden="true">{{ initial }}</span>
  </span>
</template>

<style scoped>
.user-avatar {
  display: inline-flex;
  width: var(--avatar-size);
  height: var(--avatar-size);
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  border-radius: 50%;
  background: var(--avatar-background);
  color: #fff;
  font-weight: 600;
  line-height: 1;
  user-select: none;
}

.user-avatar__image {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.user-avatar__initial {
  font-size: calc(var(--avatar-size) * 0.44);
}
</style>
