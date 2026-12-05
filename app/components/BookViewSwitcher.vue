<script setup lang="ts">
import { BOOK_CATALOG_VIEWS, type BookCatalogView } from '~/composables/useBookCatalogView'

defineProps<{ current: BookCatalogView }>()

const emit = defineEmits<{ select: [view: BookCatalogView] }>()
</script>

<template>
  <div class="book-view-switcher" role="group" aria-label="Visualização do catálogo">
    <button
      v-for="option in BOOK_CATALOG_VIEWS"
      :key="option.id"
      type="button"
      class="book-view-switcher__button"
      :class="{ 'book-view-switcher__button--active': option.id === current }"
      :aria-pressed="option.id === current"
      :title="option.label"
      @click="emit('select', option.id)"
    >
      <Icon :name="option.icon" class="book-view-switcher__icon" aria-hidden="true" />
      <span class="book-view-switcher__label">{{ option.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.book-view-switcher {
  position: fixed;
  z-index: 40;
  right: calc(1rem + env(safe-area-inset-right, 0px));
  bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
  display: flex;
  gap: 0.25rem;
  padding: 0.35rem;
  border: 1px solid rgb(255 255 255 / 18%);
  border-radius: 999px;
  background: rgb(8 8 8 / 82%);
  box-shadow: 0 6px 24px rgb(0 0 0 / 55%);
  backdrop-filter: blur(10px);
}

.book-view-switcher__button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  padding: 0.45rem 0.7rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: transparent;
  color: rgb(255 255 255 / 78%);
  font: inherit;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
}

.book-view-switcher__button:hover {
  background: rgb(255 255 255 / 10%);
  color: #fff;
}

.book-view-switcher__button--active {
  border-color: color-mix(in srgb, #00ffaa 55%, transparent);
  background: color-mix(in srgb, #00ffaa 20%, transparent);
  color: #fff;
}

.book-view-switcher__button:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 2px;
}

.book-view-switcher__icon {
  font-size: 1rem;
}

@media (max-width: 520px) {
  .book-view-switcher__label {
    position: absolute;
    overflow: hidden;
    width: 1px;
    height: 1px;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .book-view-switcher__button {
    padding: 0.5rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .book-view-switcher__button {
    transition: none;
  }
}
</style>
