<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { BlogOption } from '~/composables/useTypeOptions'

const props = defineProps<{
  typeOptions: BlogOption[]
  bookOptions: BlogOption[]
}>()

const filterType = defineModel<string>('filterType', { required: true })
const filterBookSlug = defineModel<string>('filterBookSlug', { required: true })
const typesTrackRef = ref<HTMLElement | null>(null)
const typesScroll = ref({ overflow: false, canLeft: false, canRight: false })
let resizeObserver: ResizeObserver | null = null
let updateTimer: ReturnType<typeof setTimeout> | null = null

function updateTypesScroll() {
  const track = typesTrackRef.value
  if (!track) {
    typesScroll.value = { overflow: false, canLeft: false, canRight: false }
    return
  }

  const maxScroll = track.scrollWidth - track.clientWidth
  typesScroll.value = {
    overflow: maxScroll > 1,
    canLeft: track.scrollLeft > 1,
    canRight: track.scrollLeft < maxScroll - 1,
  }
}

function scheduleTypesScrollUpdate() {
  if (updateTimer !== null) clearTimeout(updateTimer)
  updateTimer = setTimeout(() => {
    updateTimer = null
    updateTypesScroll()
  }, 16)
}

function scrollTypes(direction: -1 | 1) {
  const track = typesTrackRef.value
  if (!track) return
  track.scrollBy({ left: direction * track.clientWidth * 0.6, behavior: 'smooth' })
}

function selectType(type: string) {
  filterType.value = filterType.value === type ? '' : type
}

function clearFilters() {
  filterType.value = ''
  filterBookSlug.value = ''
}

onMounted(() => {
  updateTypesScroll()
  window.addEventListener('resize', scheduleTypesScrollUpdate)

  if (typesTrackRef.value && typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(scheduleTypesScrollUpdate)
    resizeObserver.observe(typesTrackRef.value)
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', scheduleTypesScrollUpdate)
  if (updateTimer !== null) clearTimeout(updateTimer)
  resizeObserver?.disconnect()
})

watch(() => props.typeOptions.length, () => nextTick(updateTypesScroll))
</script>

<template>
  <nav class="blog-filters" aria-label="Filtrar posts">
    <label v-if="bookOptions.length" class="blog-filters__book">
      <span>Livro</span>
      <select v-model="filterBookSlug">
        <option value="">Todos os livros</option>
        <option v-for="book in bookOptions" :key="book.value" :value="book.value">
          {{ book.label }}
        </option>
      </select>
    </label>

    <div class="blog-filters__types">
      <button
        v-if="typesScroll.overflow"
        type="button"
        class="blog-filters__arrow blog-filters__arrow--prev"
        aria-label="Tipos anteriores"
        :disabled="!typesScroll.canLeft"
        @click="scrollTypes(-1)"
      >
        ‹
      </button>

      <div
        ref="typesTrackRef"
        class="blog-filters__track"
        @scroll.passive="updateTypesScroll"
      >
        <button
          type="button"
          class="blog-filters__chip"
          :class="{ 'blog-filters__chip--active': !filterType }"
          :aria-pressed="!filterType"
          @click="clearFilters"
        >
          Todos
        </button>
        <button
          v-for="option in typeOptions"
          :key="option.value"
          type="button"
          class="blog-filters__chip"
          :class="{ 'blog-filters__chip--active': filterType === option.value }"
          :aria-pressed="filterType === option.value"
          @click="selectType(option.value)"
        >
          {{ option.label }}
        </button>
      </div>

      <button
        v-if="typesScroll.overflow"
        type="button"
        class="blog-filters__arrow blog-filters__arrow--next"
        aria-label="Próximos tipos"
        :disabled="!typesScroll.canRight"
        @click="scrollTypes(1)"
      >
        ›
      </button>
    </div>
  </nav>
</template>

<style scoped>
.blog-filters {
  display: flex;
  flex-wrap: nowrap;
  align-items: end;
  gap: 0.6rem 1rem;
  margin-bottom: 1.75rem;
}

.blog-filters__types {
  display: flex;
  flex: 1 1 0;
  order: 1;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
}

.blog-filters__track {
  display: flex;
  flex: 1 1 auto;
  justify-content: safe center;
  gap: 0.35rem;
  min-width: 0;
  overflow-x: auto;
  padding: 0.15rem 0;
  scrollbar-width: none;
}

.blog-filters__track::-webkit-scrollbar {
  display: none;
}

.blog-filters__arrow {
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 50%;
  background: var(--ui-primary);
  color: rgb(255 255 255 / 75%);
  font-size: 0.9rem;
  line-height: 1;
  cursor: pointer;
  transition: border-color 160ms ease, color 160ms ease;
}

.blog-filters__arrow:hover:not(:disabled),
.blog-filters__arrow:focus-visible:not(:disabled) {
  border-color: #00ffaa;
  color: #00ffaa;
  outline: none;
}

.blog-filters__arrow:disabled {
  border-color: rgb(255 255 255 / 8%);
  color: rgb(255 255 255 / 20%);
  cursor: default;
}

.blog-filters__chip {
  flex: 0 0 auto;
  padding: 0.22rem 0.6rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 999px;
  background: rgb(255 255 255 / 4%);
  color: rgb(255 255 255 / 80%);
  font-size: 0.62rem;
  letter-spacing: 0.04em;
  white-space: nowrap;
  text-transform: uppercase;
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.blog-filters__chip:hover {
  border-color: rgb(0 255 170 / 45%);
  color: #fff;
}

.blog-filters__chip:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

.blog-filters__chip--active {
  border-color: #00ffaa;
  background: rgb(0 255 170 / 14%);
  color: #00ffaa;
}

.blog-filters__book {
  display: flex;
  order: 2;
  flex-direction: column;
  align-items: start;
  gap: 0.45rem;
  margin-left: auto;
  font-size: 0.7rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: rgb(255 255 255 / 60%);
}

.blog-filters__book select {
  padding: 0.4rem 0.6rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 10px;
  background: rgb(6 8 9 / 70%);
  color: #fff;
  font-size: 0.8rem;
  text-transform: none;
  letter-spacing: normal;
}

.blog-filters__book select:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

@media (max-width: 768px) {
  .blog-filters {
    flex-direction: column-reverse;
  }

  .blog-filters__book {
    flex-direction: row;
    align-items: center;
  }

  .blog-filters__types {
    width: 100%;
  }
}
</style>
