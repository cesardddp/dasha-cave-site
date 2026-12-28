<script setup lang="ts">
import { nextTick, shallowRef, useTemplateRef } from 'vue'
import type { EditorToolbarItem } from '@nuxt/ui'
import type { EditorHandler } from '@nuxt/ui/runtime/types/editor'
import type { Editor } from '@tiptap/vue-3'
import { getErrorMessage } from '~~/shared/utils/error-message'
import { uploadPostImage } from '~/utils/upload-post-image'
import {
  markdownEditorExtensions,
  markdownEditorStarterKit,
} from '~/utils/markdown-editor-extensions'

type EditorTab = 'visual' | 'markdown'

const content = defineModel<string>({ required: true })
const activeTab = shallowRef<EditorTab>('visual')
const markdownHelpOpen = shallowRef(false)
const linkDialogOpen = shallowRef(false)
const linkText = shallowRef('')
const linkUrl = shallowRef('')
const linkError = shallowRef('')
const linkEditor = shallowRef<Editor | null>(null)
const linkSelection = shallowRef<{ from: number, to: number } | null>(null)
const inlineImageEditor = shallowRef<Editor | null>(null)
const inlineImageSelection = shallowRef<{ from: number, to: number } | null>(null)
const inlineImageError = shallowRef('')
const uploadingInlineImage = shallowRef(false)
const visualTab = useTemplateRef<HTMLButtonElement>('visualTab')
const markdownTab = useTemplateRef<HTMLButtonElement>('markdownTab')
const inlineImageFileInput = useTemplateRef<HTMLInputElement>('inlineImageFileInput')

const linkHandler: EditorHandler = {
  canExecute: editor => Boolean(editor.schema.marks.link),
  execute: (editor) => {
    const { from, to } = editor.state.selection
    linkEditor.value = editor
    linkSelection.value = { from, to }
    linkText.value = editor.state.doc.textBetween(from, to, ' ')
    linkUrl.value = editor.getAttributes('link').href ?? ''
    linkError.value = ''
    linkDialogOpen.value = true
    return editor.chain()
  },
  isActive: editor => editor.isActive('link'),
  isDisabled: (editor) => {
    const { selection } = editor.state
    return !editor.isEditable
      || Boolean(selection.node && ['image', 'horizontalRule'].includes(selection.node.type.name))
      || editor.isActive('code')
  },
}

const inlineImageHandler: EditorHandler = {
  canExecute: editor => Boolean(editor.schema.nodes.image),
  execute: (editor) => {
    inlineImageEditor.value = editor
    inlineImageSelection.value = { ...editor.state.selection }
    inlineImageError.value = ''
    inlineImageFileInput.value?.click()
    return editor.chain()
  },
  isActive: editor => editor.isActive('image'),
  isDisabled: editor => !editor.isEditable || uploadingInlineImage.value,
}

const editorHandlers = { link: linkHandler, image: inlineImageHandler }

const toolbarItems: EditorToolbarItem[][] = [
  [
    {
      kind: 'paragraph',
      icon: 'i-lucide-type',
      'aria-label': 'Parágrafo',
      title: 'Parágrafo',
    },
    {
      icon: 'i-lucide-heading',
      'aria-label': 'Títulos',
      title: 'Títulos',
      items: [
        { kind: 'heading', level: 1, icon: 'i-lucide-heading-1', label: 'Título 1' },
        { kind: 'heading', level: 2, icon: 'i-lucide-heading-2', label: 'Título 2' },
        { kind: 'heading', level: 3, icon: 'i-lucide-heading-3', label: 'Título 3' },
        { kind: 'heading', level: 4, icon: 'i-lucide-heading-4', label: 'Título 4' },
        { kind: 'heading', level: 5, icon: 'i-lucide-heading-5', label: 'Título 5' },
        { kind: 'heading', level: 6, icon: 'i-lucide-heading-6', label: 'Título 6' },
      ],
    },
  ],
  [
    { kind: 'mark', mark: 'bold', icon: 'i-lucide-bold', 'aria-label': 'Negrito', title: 'Negrito' },
    { kind: 'mark', mark: 'italic', icon: 'i-lucide-italic', 'aria-label': 'Itálico', title: 'Itálico' },
    { kind: 'mark', mark: 'strike', icon: 'i-lucide-strikethrough', 'aria-label': 'Riscado', title: 'Riscado' },
    { kind: 'mark', mark: 'code', icon: 'i-lucide-code', 'aria-label': 'Código inline', title: 'Código inline' },
  ],
  [
    { kind: 'bulletList', icon: 'i-lucide-list', 'aria-label': 'Lista com marcadores', title: 'Lista com marcadores' },
    { kind: 'orderedList', icon: 'i-lucide-list-ordered', 'aria-label': 'Lista numerada', title: 'Lista numerada' },
    { kind: 'taskList', icon: 'i-lucide-list-checks', 'aria-label': 'Lista de tarefas', title: 'Lista de tarefas' },
    { kind: 'blockquote', icon: 'i-lucide-text-quote', 'aria-label': 'Citação', title: 'Citação' },
  ],
  [
    { kind: 'codeBlock', icon: 'i-lucide-square-code', 'aria-label': 'Bloco de código', title: 'Bloco de código' },
    { kind: 'horizontalRule', icon: 'i-lucide-minus', 'aria-label': 'Linha horizontal', title: 'Linha horizontal' },
  ],
  [
    { kind: 'link', icon: 'i-lucide-link', 'aria-label': 'Link', title: 'Link' },
    { kind: 'image', icon: 'i-lucide-image-plus', 'aria-label': 'Adicionar imagem ao texto', title: 'Adicionar imagem' },
  ],
]

function selectTab(tab: EditorTab, focus = false) {
  activeTab.value = tab
  if (focus) {
    nextTick(() => {
      const target = tab === 'visual' ? visualTab.value : markdownTab.value
      target?.focus()
    })
  }
}

function handleTabKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowLeft' || event.key === 'Home') {
    event.preventDefault()
    selectTab('visual', true)
  }
  else if (event.key === 'ArrowRight' || event.key === 'End') {
    event.preventDefault()
    selectTab('markdown', true)
  }
}

function applyLink() {
  const editor = linkEditor.value
  const selection = linkSelection.value
  const text = linkText.value.trim()
  const href = linkUrl.value.trim()

  if (!text) {
    linkError.value = 'Informe o texto que será exibido como link.'
    return
  }
  if (!href) {
    linkError.value = 'Informe o endereço do link.'
    return
  }
  if (!editor || editor.isDestroyed || !selection) {
    linkError.value = 'Não foi possível atualizar o editor. Feche esta janela e tente novamente.'
    return
  }

  const chain = editor.chain().focus().setTextSelection(selection)
  if (selection.from < selection.to && editor.state.doc.textBetween(selection.from, selection.to, ' ') === text) {
    chain.setLink({ href }).run()
  }
  else {
    chain.insertContent({
      type: 'text',
      text,
      marks: [{ type: 'link', attrs: { href } }],
    }).run()
  }

  linkDialogOpen.value = false
}

async function uploadInlineImage(event: Event) {
  const input = event.target
  if (!(input instanceof HTMLInputElement) || !input.files?.length) return

  const file = input.files[0]!
  const editor = inlineImageEditor.value
  const selection = inlineImageSelection.value

  uploadingInlineImage.value = true
  inlineImageError.value = ''
  try {
    const src = await uploadPostImage(file)
    if (!editor || editor.isDestroyed || !selection) {
      throw new Error('O editor não está mais disponível para inserir a imagem.')
    }

    editor.chain()
      .focus()
      .setTextSelection(selection)
      .insertContent({ type: 'image', attrs: { src, alt: file.name } })
      .run()
  }
  catch (error) {
    inlineImageError.value = getErrorMessage(error, 'Não foi possível inserir a imagem no texto.')
  }
  finally {
    uploadingInlineImage.value = false
    input.value = ''
  }
}
</script>

<template>
  <div class="post-content-editor">
    <div class="post-content-editor__tabs" role="tablist" aria-label="Modo de edição">
      <button
        id="post-content-visual-tab"
        ref="visualTab"
        type="button"
        role="tab"
        aria-controls="post-content-visual-panel"
        :aria-selected="activeTab === 'visual'"
        :tabindex="activeTab === 'visual' ? 0 : -1"
        class="post-content-editor__tab"
        :class="{ 'post-content-editor__tab--active': activeTab === 'visual' }"
        @click="selectTab('visual')"
        @keydown="handleTabKeydown"
      >
        Editor visual
      </button>
      <button
        id="post-content-markdown-tab"
        ref="markdownTab"
        type="button"
        role="tab"
        aria-controls="post-content-markdown-panel"
        :aria-selected="activeTab === 'markdown'"
        :tabindex="activeTab === 'markdown' ? 0 : -1"
        class="post-content-editor__tab"
        :class="{ 'post-content-editor__tab--active': activeTab === 'markdown' }"
        @click="selectTab('markdown')"
        @keydown="handleTabKeydown"
      >
        Markdown
      </button>
    </div>

    <div
      id="post-content-visual-panel"
      role="tabpanel"
      aria-labelledby="post-content-visual-tab"
      class="post-content-editor__panel"
      v-show="activeTab === 'visual'"
    >
      <UEditor
        v-model="content"
        content-type="markdown"
        :starter-kit="markdownEditorStarterKit"
        :extensions="markdownEditorExtensions"
        :handlers="editorHandlers"
        placeholder="Escreva o conteúdo do post…"
        aria-label="Conteúdo formatado do post"
        class="post-content-editor__visual"
      >
        <template #default="{ editor }">
          <UEditorToolbar
            :editor="editor"
            :items="toolbarItems"
            class="post-content-editor__toolbar"
          />
          <input
            ref="inlineImageFileInput"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            class="sr-only"
            aria-label="Selecionar imagem para inserir no texto"
            :disabled="uploadingInlineImage"
            @change="uploadInlineImage"
          >
          <p v-if="uploadingInlineImage" class="post-content-editor__image-status" role="status">
            Enviando imagem…
          </p>
          <p v-if="inlineImageError" class="post-content-editor__image-error" role="alert">
            {{ inlineImageError }}
          </p>
        </template>
      </UEditor>
    </div>

    <div
      id="post-content-markdown-panel"
      role="tabpanel"
      aria-labelledby="post-content-markdown-tab"
      class="post-content-editor__panel"
      v-show="activeTab === 'markdown'"
    >
      <div class="post-content-editor__markdown-help">
        <button
          type="button"
          aria-label="Ajuda de Markdown"
          aria-controls="post-content-markdown-help"
          :aria-expanded="markdownHelpOpen"
          class="post-content-editor__help-toggle"
          @click="markdownHelpOpen = !markdownHelpOpen"
        >
          <span aria-hidden="true">?</span>
          Ajuda do Markdown
        </button>
      </div>
      <section
        id="post-content-markdown-help"
        role="region"
        aria-label="Cola de Markdown"
        class="post-content-editor__help-panel"
        v-show="markdownHelpOpen"
      >
        <dl class="post-content-editor__syntax-list">
          <div>
            <dt>Títulos</dt>
            <dd><code># Título</code> · <code>## Subtítulo</code> · <code>### Seção</code> · níveis até <code>######</code></dd>
          </div>
          <div>
            <dt>Ênfase</dt>
            <dd><code>**negrito**</code> · <code>*itálico*</code> · <code>~~riscado~~</code></dd>
          </div>
          <div>
            <dt>Listas</dt>
            <dd><code>- Item</code> ou <code>1. Item</code></dd>
          </div>
          <div>
            <dt>Lista de tarefas</dt>
            <dd><code>- [ ] Pendente</code> · <code>- [x] Concluída</code></dd>
          </div>
          <div>
            <dt>Citação</dt>
            <dd><code>&gt; Texto citado</code></dd>
          </div>
          <div>
            <dt>Link e imagem</dt>
            <dd><code>[texto](url)</code> · <code>![descrição](url)</code></dd>
          </div>
          <div>
            <dt>Código</dt>
            <dd><code>`trecho`</code> · <code>```js ... ```</code> para um bloco de código</dd>
          </div>
          <div>
            <dt>Parágrafos</dt>
            <dd>Separe blocos com uma linha vazia.</dd>
          </div>
          <div>
            <dt>Linha horizontal</dt>
            <dd><code>---</code></dd>
          </div>
        </dl>
        <a
          href="https://www.markdownguide.org/basic-syntax/"
          target="_blank"
          rel="noopener noreferrer"
          class="post-content-editor__help-link"
        >
          Ver guia completo do Markdown
        </a>
      </section>
      <UTextarea
        v-model="content"
        :rows="10"
        aria-label="Fonte Markdown do post"
        placeholder="Edite o Markdown diretamente…"
        class="w-full"
      />
    </div>

    <UModal v-model:open="linkDialogOpen" title="Inserir link">
      <template #body>
        <form class="post-content-editor__link-form" @submit.prevent="applyLink">
          <UFormField label="Texto do link" name="linkText" required>
            <UInput
              v-model="linkText"
              autofocus
              placeholder="Texto que aparecerá no post"
              class="w-full"
            />
          </UFormField>
          <UFormField label="Endereço" name="linkUrl" required>
            <UInput
              v-model="linkUrl"
              type="text"
              inputmode="url"
              placeholder="https://exemplo.com"
              class="w-full"
            />
          </UFormField>
          <p v-if="linkError" class="post-content-editor__link-error" role="alert">
            {{ linkError }}
          </p>
          <div class="post-content-editor__link-actions">
            <UButton type="submit">
              Inserir link
            </UButton>
            <UButton color="neutral" variant="ghost" @click="linkDialogOpen = false">
              Cancelar
            </UButton>
          </div>
        </form>
      </template>
    </UModal>
  </div>
</template>

<style scoped>
.post-content-editor {
  width: 100%;
  min-width: 0;
}

.post-content-editor__tabs {
  display: flex;
  gap: 0.25rem;
  border-bottom: 1px solid rgb(255 255 255 / 14%);
}

.post-content-editor__tab {
  padding: 0.55rem 0.8rem;
  border-bottom: 2px solid transparent;
  color: rgb(255 255 255 / 65%);
  font-size: 0.85rem;
}

.post-content-editor__tab--active {
  border-bottom-color: #00ffaa;
  color: #fff;
}

.post-content-editor__tab:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

.post-content-editor__panel {
  min-width: 0;
  padding-top: 0.65rem;
}

.post-content-editor__visual {
  overflow: clip;
  min-width: 0;
  width: 100%;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 0.5rem;
}

.post-content-editor__toolbar {
  position: sticky;
  top: 0;
  z-index: 3;
  overflow-x: auto;
  min-width: 0;
  width: 100%;
  border-bottom: 1px solid rgb(255 255 255 / 10%);
  background: var(--ui-bg, #05080a);
  padding: 0.35rem;
}

.post-content-editor__image-status,
.post-content-editor__image-error {
  margin: 0;
  padding: 0.35rem 0.75rem;
  font-size: 0.8rem;
}

.post-content-editor__image-status {
  color: rgb(255 255 255 / 70%);
}

.post-content-editor__image-error {
  color: #ff6b6b;
}

@media (max-width: 639px) {
  .post-content-editor__toolbar {
    overflow: visible;
    flex-wrap: wrap;
  }
}

.post-content-editor__visual :deep(.tiptap) {
  min-height: 14rem;
  padding: 0.9rem;
  outline: none;
  line-height: 1.7;
}

.post-content-editor__markdown-help {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 0.45rem;
}

.post-content-editor__help-toggle {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border-radius: 0.3rem;
  padding: 0.3rem 0.5rem;
  color: rgb(255 255 255 / 75%);
  font-size: 0.8rem;
}

.post-content-editor__help-toggle:hover,
.post-content-editor__help-toggle:focus-visible,
.post-content-editor__help-link:hover,
.post-content-editor__help-link:focus-visible {
  color: #00ffaa;
}

.post-content-editor__help-toggle:focus-visible,
.post-content-editor__help-link:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 2px;
}

.post-content-editor__help-toggle span {
  display: inline-grid;
  width: 1rem;
  height: 1rem;
  place-items: center;
  border: 1px solid currentColor;
  border-radius: 50%;
  font-size: 0.7rem;
  font-weight: 700;
}

.post-content-editor__help-panel {
  margin-bottom: 0.65rem;
  border: 1px solid rgb(255 255 255 / 14%);
  border-radius: 0.4rem;
  background: rgb(255 255 255 / 3%);
  padding: 0.75rem;
  color: rgb(255 255 255 / 82%);
  font-size: 0.8rem;
}

.post-content-editor__syntax-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
  gap: 0.65rem 1rem;
  margin: 0;
}

.post-content-editor__syntax-list dt {
  margin-bottom: 0.2rem;
  color: #fff;
  font-weight: 600;
}

.post-content-editor__syntax-list dd {
  margin: 0;
  line-height: 1.6;
}

.post-content-editor__syntax-list code {
  border-radius: 0.2rem;
  background: rgb(0 0 0 / 25%);
  padding: 0.08rem 0.25rem;
  color: #00ffaa;
}

.post-content-editor__help-link {
  display: inline-block;
  margin-top: 0.75rem;
  color: #fff;
  text-decoration: underline;
  text-underline-offset: 0.15em;
}

.post-content-editor__link-form {
  display: grid;
  gap: 0.85rem;
}

.post-content-editor__link-error {
  margin: 0;
  color: #ff6b6b;
  font-size: 0.85rem;
}

.post-content-editor__link-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}
</style>
