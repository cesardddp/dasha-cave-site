<script setup lang="ts">
import { computed, watch } from 'vue'
import { parseBadges } from '~~/shared/utils/badges'
import {
  POST_IMAGE_POSITIONS,
  POST_IMAGE_POSITION_LABELS,
  type PostStatus,
} from '~~/shared/utils/post-types'
import { useComposer } from '~/composables/useComposer'
import { useImageUpload } from '~/composables/useImageUpload'
import type { BlogOption } from '~/composables/useTypeOptions'

const props = defineProps<{
  composer: ReturnType<typeof useComposer>
  imageUpload: ReturnType<typeof useImageUpload>
  typeOptions: BlogOption[]
  bookOptions: BlogOption[]
}>()

const emit = defineEmits<{
  saved: []
}>()

const {
  draft,
  composerOpen,
  editingSlug,
  hasDraft,
  draftStorageError,
  composerError,
  submitting,
  showAdvanced,
  validateComposer,
  openComposer,
  closeComposer,
  discardEditingDraft,
  submitPost: savePost,
} = props.composer

const draftBadges = computed(() => parseBadges(draft.badge))
const imagePositionOptions = POST_IMAGE_POSITIONS.map(position => ({
  value: position,
  label: POST_IMAGE_POSITION_LABELS[position],
}))
const bookSelectItems = computed(() => [
  { value: 'none', label: 'Nenhum' },
  ...props.bookOptions,
])
const bookSelectValue = computed({
  get: () => draft.bookSlug || 'none',
  set: (value: string) => {
    draft.bookSlug = value === 'none' ? '' : value
  },
})

// Na edição o status vem do switch; no post novo os botões é que decidem.
const isPublished = computed({
  get: () => draft.status === 'published',
  set: (value: boolean) => {
    draft.status = value ? 'published' : 'draft'
  },
})

watch(composerOpen, (open) => {
  if (!open) props.imageUpload.resetDraft()
})

async function submitPost(status: PostStatus = draft.status) {
  if (await savePost(status)) emit('saved')
}
</script>

<template>
  <div class="blog-posts__toolbar">
    <UButton icon="i-lucide-plus" @click="openComposer">
      Novo post
    </UButton>
  </div>
  <p v-if="draftStorageError" class="composer__error" role="alert">
    {{ draftStorageError }}
  </p>

  <UModal
    v-model:open="composerOpen"
    :title="editingSlug ? 'Editar post' : 'Novo post'"
    :ui="{
      content: 'composer-modal',
      body: 'composer-modal__body',
    }"
  >
    <template #body>
      <UForm :state="draft" :validate="validateComposer" class="composer" @submit="submitPost()">
        <UFormField label="Título" name="title" required>
          <UInput v-model="draft.title" placeholder="Título do post" class="w-full" />
        </UFormField>

        <UFormField label="Conteúdo" name="content" required>
          <PostContentEditor v-model="draft.content" />
        </UFormField>

        <UFormField label="Descrição curta" name="description" hint="opcional">
          <UInput
            v-model="draft.description"
            placeholder="Resumo exibido no feed"
            class="w-full"
          />
        </UFormField>

        <UCollapsible v-model:open="showAdvanced">
          <UButton
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-sliders-horizontal"
            :trailing-icon="showAdvanced ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            class="justify-start"
          >
            {{ showAdvanced ? 'Menos opções' : 'Mais opções' }}
          </UButton>

          <template #content>
            <div class="composer__advanced">
              <UFormField label="Badges" name="badge" hint="opcional">
                <UInput
                  v-model="draft.badge"
                  placeholder="Badges separados por espaço"
                  class="w-full"
                />
              </UFormField>
              <p v-if="draftBadges.length" class="composer__badges">
                <span v-for="badge in draftBadges" :key="badge" class="composer__badge">{{ badge }}</span>
              </p>

              <div class="composer__meta">
                <UFormField label="Tipo" name="type">
                  <UInputMenu
                    v-model="draft.type"
                    mode="autocomplete"
                    :items="typeOptions"
                    value-key="value"
                    placeholder="post, conteudo-extra-de-livro…"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Posição da imagem" name="imagePosition">
                  <USelect
                    v-model="draft.imagePosition"
                    :items="imagePositionOptions"
                    class="w-full"
                  />
                </UFormField>

                <UFormField label="Livro" name="bookSlug" hint="opcional">
                  <USelect v-model="bookSelectValue" :items="bookSelectItems" class="w-full" />
                </UFormField>
              </div>

              <ImageUpload :image-upload="imageUpload" />
            </div>
          </template>
        </UCollapsible>

        <UCheckbox
          v-if="editingSlug"
          v-model="isPublished"
          label="Visível no feed"
          help="Desmarque para guardar o post como não publicado."
        />

        <p v-if="composerError" class="composer__error" role="alert">
          {{ composerError }}
        </p>

        <div class="composer__actions">
          <UButton
            v-if="editingSlug && hasDraft"
            color="error"
            variant="ghost"
            icon="i-lucide-trash-2"
            :disabled="submitting"
            @click="discardEditingDraft"
          >
            Descartar edições
          </UButton>
          <div class="composer__actions-primary">
            <UButton
              v-if="!editingSlug"
              type="button"
              color="neutral"
              variant="outline"
              :disabled="submitting"
              @click="submitPost('draft')"
            >
              Salvar sem publicar
            </UButton>
            <UButton type="submit" :loading="submitting">
              {{ editingSlug ? 'Salvar alterações' : 'Publicar' }}
            </UButton>
            <UButton color="neutral" variant="ghost" :disabled="submitting" @click="closeComposer">
              Cancelar
            </UButton>
          </div>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<style scoped>
.blog-posts__toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 1rem;
}

.composer {
  display: grid;
  gap: 0.75rem;
  width: 100%;
  min-width: 0;
}

.composer > * {
  min-width: 0;
}

.composer__advanced {
  display: grid;
  gap: 0.75rem;
  padding-top: 0.75rem;
}

.composer__badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin: 0;
}

.composer__badge {
  align-self: flex-start;
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  background: rgb(0 255 170 / 12%);
  color: #00ffaa;
  font-size: 0.6rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.composer__error {
  color: #ff6b6b;
  font-size: 0.85rem;
}

.composer__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.composer__actions-primary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
}

.composer__meta {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.65rem;
}

@media (max-width: 639px) {
  :global(.composer-modal[data-slot='content']) {
    inset: 0;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100dvh;
    max-width: none;
    max-height: 100dvh;
    border-radius: 0;
    transform: none;
    --tw-translate-x: 0px;
    --tw-translate-y: 0px;
  }

  :global(.composer-modal [data-slot='header']) {
    padding: max(0.75rem, env(safe-area-inset-top)) 0.75rem 0.75rem;
  }

  :global(.composer-modal [data-slot='close']) {
    top: max(0.75rem, env(safe-area-inset-top));
    inset-inline-end: 0.75rem;
  }

  :global(.composer-modal__body) {
    min-height: 0;
    min-width: 0;
    padding: 0.75rem;
    overscroll-behavior: contain;
  }

  .composer__actions {
    position: sticky;
    z-index: 2;
    bottom: -0.75rem;
    margin: 0 -0.75rem -0.75rem;
    border-top: 1px solid rgb(255 255 255 / 14%);
    background: var(--ui-bg, #05080a);
    padding: 0.75rem;
    padding-bottom: calc(0.75rem + env(safe-area-inset-bottom));
  }

  .composer__actions-primary {
    width: 100%;
    margin-left: 0;
  }

  .composer__actions-primary :deep(button) {
    flex: 1;
    justify-content: center;
  }
}
</style>
