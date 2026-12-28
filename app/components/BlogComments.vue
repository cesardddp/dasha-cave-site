<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import {
  CommentsQuery,
  CreateCommentMutation,
  DeleteCommentMutation,
  UpdateCommentMutation,
  gqlFetch,
  type CommentsResult,
  type CreateCommentResult,
  type DeleteCommentResult,
  type GqlComment,
  type UpdateCommentResult,
} from '~/graphql/graphql-env'

const props = defineProps<{
  postSlug: string
}>()

const { loggedIn, user } = useUserSession()

const isAdmin = computed(() => user.value?.role === 'admin')

const COMMENT_MAX_LENGTH = 2000

const { data: comments, refresh, pending } = await useAsyncData(
  () => `blog-comments-${props.postSlug}`,
  async () => {
    const { comments: list } = await gqlFetch<CommentsResult>(CommentsQuery, {
      postSlug: props.postSlug,
    })
    return list
  },
  { watch: [() => props.postSlug] },
)

const draft = ref('')
const submitting = ref(false)
const errorMessage = ref('')

const replyTargetId = ref<number | null>(null)
const replyDraft = ref('')

const editingId = ref<number | null>(null)
const editDraft = ref('')

const total = computed(() => (comments.value ?? []).reduce(
  (count, comment) => count + 1 + comment.replies.length,
  0,
))

const remaining = computed(() => COMMENT_MAX_LENGTH - draft.value.length)
const canSubmit = computed(() => draft.value.trim().length > 0 && remaining.value >= 0 && !submitting.value)

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function reload() {
  await refresh()
}

async function submitComment() {
  if (!canSubmit.value) return

  submitting.value = true
  errorMessage.value = ''
  try {
    await gqlFetch<CreateCommentResult>(CreateCommentMutation, {
      postSlug: props.postSlug,
      content: draft.value,
      parentId: null,
    })
    draft.value = ''
    await reload()
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
  finally {
    submitting.value = false
  }
}

function startReply(comment: GqlComment) {
  replyTargetId.value = replyTargetId.value === comment.id ? null : comment.id
  replyDraft.value = ''
  errorMessage.value = ''
}

async function submitReply(parentId: number) {
  if (!replyDraft.value.trim() || submitting.value) return

  submitting.value = true
  errorMessage.value = ''
  try {
    await gqlFetch<CreateCommentResult>(CreateCommentMutation, {
      postSlug: props.postSlug,
      content: replyDraft.value,
      parentId,
    })
    replyDraft.value = ''
    replyTargetId.value = null
    await reload()
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
  finally {
    submitting.value = false
  }
}

async function startEdit(comment: GqlComment) {
  editingId.value = comment.id
  editDraft.value = comment.content ?? ''
  errorMessage.value = ''
  await nextTick()
}

function cancelEdit() {
  editingId.value = null
  editDraft.value = ''
}

async function submitEdit(id: number) {
  if (!editDraft.value.trim() || submitting.value) return

  submitting.value = true
  errorMessage.value = ''
  try {
    await gqlFetch<UpdateCommentResult>(UpdateCommentMutation, {
      id,
      content: editDraft.value,
    })
    cancelEdit()
    await reload()
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
  finally {
    submitting.value = false
  }
}

async function removeComment(id: number) {
  if (!confirm('Remover este comentário? A resposta não pode ser desfeita.')) return

  errorMessage.value = ''
  try {
    await gqlFetch<DeleteCommentResult>(DeleteCommentMutation, { id })
    await reload()
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
}
</script>

<template>
  <section class="comments" aria-labelledby="comments-title">
    <h2 id="comments-title" class="comments__title">
      Comentários
      <span v-if="total" class="comments__count">{{ total }}</span>
    </h2>

    <p v-if="errorMessage" class="comments__alert" role="alert">
      {{ errorMessage }}
    </p>

    <form v-if="loggedIn" class="comments__form" @submit.prevent="submitComment">
      <label class="comments__label" for="comment-draft">Escreva um comentário</label>
      <textarea
        id="comment-draft"
        v-model="draft"
        class="comments__textarea"
        :maxlength="COMMENT_MAX_LENGTH"
        rows="4"
        placeholder="Deixe um comentário!"
      />
      <div class="comments__form-foot">
        <span class="comments__hint" :class="{ 'comments__hint--over': remaining < 0 }">
          {{ remaining }} caracteres restantes
        </span>
        <button type="submit" class="comments__submit" :disabled="!canSubmit">
          {{ submitting ? 'Enviando…' : 'Comentar' }}
        </button>
      </div>
      <p class="comments__hint">
        <template v-if="isAdmin">
          Você é administrador: seus comentários são publicados imediatamente, sem aprovação.
        </template>
        <template v-else>
          Todo comentário passa por aprovação da equipe de Dasha antes de aparecer para os outros leitores.
        </template>
      </p>
    </form>

    <p v-else class="comments__signin">
      <NuxtLink to="/login" class="comments__signin-link">Entre na sua conta</NuxtLink>
      para comentar.
    </p>

    <p v-if="pending && !comments" class="comments__empty">
      Carregando comentários…
    </p>
    <p v-else-if="!comments?.length" class="comments__empty">
      Nenhum comentário ainda. Seja o primeiro.
    </p>

    <ul v-else class="comments__list">
      <li v-for="comment in comments" :key="comment.id" class="comments__item">
        <article class="comments__comment">
          <header class="comments__head">
            <UserAvatar :name="comment.author.name" :src="comment.author.avatar" :size="36" />
            <div class="comments__identity">
              <p class="comments__author">
                {{ comment.author.name }}
                <span v-if="comment.author.id === user?.id" class="comments__you">você</span>
              </p>
              <p class="comments__meta">
                {{ formatDate(comment.createdAt) }}
                <template v-if="comment.editedAt">
                  · editado
                </template>
              </p>
            </div>
            <span
              v-if="comment.status === 'pending' && !comment.deleted"
              class="comments__badge"
            >aguardando aprovação</span>
          </header>

          <form
            v-if="editingId === comment.id"
            class="comments__form comments__form--inline"
            @submit.prevent="submitEdit(comment.id)"
          >
            <textarea
              v-model="editDraft"
              class="comments__textarea"
              :maxlength="COMMENT_MAX_LENGTH"
              rows="3"
              aria-label="Editar comentário"
            />
            <div class="comments__form-foot">
              <button type="button" class="comments__link" @click="cancelEdit">
                Cancelar
              </button>
              <button type="submit" class="comments__submit" :disabled="submitting">
                Salvar
              </button>
            </div>
          </form>

          <p v-else-if="comment.deleted" class="comments__body comments__body--deleted">
            [comentário removido]
          </p>
          <p v-else class="comments__body">
            {{ comment.content }}
          </p>

          <footer v-if="!comment.deleted" class="comments__actions">
            <button
              v-if="loggedIn"
              type="button"
              class="comments__link"
              @click="startReply(comment)"
            >
              {{ replyTargetId === comment.id ? 'Cancelar' : 'Responder' }}
            </button>
            <button
              v-if="comment.canEdit"
              type="button"
              class="comments__link"
              @click="startEdit(comment)"
            >
              Editar
            </button>
            <button
              v-if="comment.canDelete"
              type="button"
              class="comments__link comments__link--danger"
              @click="removeComment(comment.id)"
            >
              Remover
            </button>
          </footer>

          <form
            v-if="replyTargetId === comment.id"
            class="comments__form comments__form--inline"
            @submit.prevent="submitReply(comment.id)"
          >
            <textarea
              v-model="replyDraft"
              class="comments__textarea"
              :maxlength="COMMENT_MAX_LENGTH"
              rows="3"
              :aria-label="`Responder ${comment.author.name}`"
              placeholder="Escreva uma resposta…"
            />
            <div class="comments__form-foot">
              <span class="comments__hint">{{ COMMENT_MAX_LENGTH - replyDraft.length }}</span>
              <button type="submit" class="comments__submit" :disabled="submitting || !replyDraft.trim()">
                Responder
              </button>
            </div>
          </form>

          <ul v-if="comment.replies.length" class="comments__replies">
            <li v-for="reply in comment.replies" :key="reply.id" class="comments__item">
              <article class="comments__comment comments__comment--reply">
                <header class="comments__head">
                  <UserAvatar :name="reply.author.name" :src="reply.author.avatar" :size="30" />
                  <div class="comments__identity">
                    <p class="comments__author">
                      {{ reply.author.name }}
                      <span v-if="reply.author.id === user?.id" class="comments__you">você</span>
                    </p>
                    <p class="comments__meta">
                      {{ formatDate(reply.createdAt) }}
                      <template v-if="reply.editedAt">
                        · editado
                      </template>
                    </p>
                  </div>
                  <span
                    v-if="reply.status === 'pending' && !reply.deleted"
                    class="comments__badge"
                  >aguardando aprovação</span>
                </header>

                <form
                  v-if="editingId === reply.id"
                  class="comments__form comments__form--inline"
                  @submit.prevent="submitEdit(reply.id)"
                >
                  <textarea
                    v-model="editDraft"
                    class="comments__textarea"
                    :maxlength="COMMENT_MAX_LENGTH"
                    rows="3"
                    aria-label="Editar resposta"
                  />
                  <div class="comments__form-foot">
                    <button type="button" class="comments__link" @click="cancelEdit">
                      Cancelar
                    </button>
                    <button type="submit" class="comments__submit" :disabled="submitting">
                      Salvar
                    </button>
                  </div>
                </form>

                <p v-else-if="reply.deleted" class="comments__body comments__body--deleted">
                  [comentário removido]
                </p>
                <p v-else class="comments__body">
                  {{ reply.content }}
                </p>

                <footer v-if="!reply.deleted" class="comments__actions">
                  <button
                    v-if="reply.canEdit"
                    type="button"
                    class="comments__link"
                    @click="startEdit(reply)"
                  >
                    Editar
                  </button>
                  <button
                    v-if="reply.canDelete"
                    type="button"
                    class="comments__link comments__link--danger"
                    @click="removeComment(reply.id)"
                  >
                    Remover
                  </button>
                </footer>
              </article>
            </li>
          </ul>
        </article>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.comments {
  margin-top: 2rem;
  padding: 1.5rem 1.25rem;
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 14px;
  background: rgb(6 9 8);
  color: #fff;
}

.comments__title {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin: 0 0 1rem;
  font-size: 1.15rem;
}

.comments__count {
  padding: 0.1rem 0.5rem;
  border-radius: 999px;
  background: rgb(0 255 170 / 15%);
  color: #00ffaa;
  font-size: 0.8rem;
  font-weight: 700;
}

.comments__alert {
  margin: 0 0 1rem;
  padding: 0.65rem 0.85rem;
  border: 1px solid rgb(255 90 90 / 45%);
  border-radius: 10px;
  background: rgb(255 90 90 / 12%);
  font-size: 0.9rem;
}

.comments__form {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 1.25rem;
}

.comments__form--inline {
  margin: 0.75rem 0 0;
}

.comments__label {
  font-size: 0.85rem;
  font-weight: 700;
  color: rgb(255 255 255 / 70%);
}

.comments__textarea {
  width: 100%;
  box-sizing: border-box;
  padding: 0.7rem 0.85rem;
  border: 1px solid rgb(255 255 255 / 15%);
  border-radius: 10px;
  background: rgb(255 255 255 / 4%);
  color: #fff;
  font: inherit;
  font-size: 0.95rem;
  line-height: 1.5;
  resize: vertical;
}

.comments__textarea:focus-visible {
  outline: 2px solid #00ffaa;
  outline-offset: 1px;
}

.comments__form-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.comments__hint {
  margin: 0;
  color: rgb(255 255 255 / 50%);
  font-size: 0.78rem;
}

.comments__hint--over {
  color: #ff8a8a;
}

.comments__submit {
  min-height: 40px;
  padding: 0 1.1rem;
  border: 0;
  border-radius: 999px;
  background: #00ffaa;
  color: #04120c;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}

.comments__submit:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.comments__signin {
  margin: 0 0 1.25rem;
  padding: 0.85rem 1rem;
  border: 1px dashed rgb(255 255 255 / 18%);
  border-radius: 10px;
  font-size: 0.92rem;
  color: rgb(255 255 255 / 75%);
}

.comments__signin-link {
  color: #00ffaa;
  font-weight: 700;
}

.comments__empty {
  margin: 0;
  color: rgb(255 255 255 / 60%);
  font-size: 0.92rem;
}

.comments__list,
.comments__replies {
  margin: 0;
  padding: 0;
  list-style: none;
}

.comments__list > .comments__item + .comments__item {
  margin-top: 1rem;
}

.comments__replies {
  margin-top: 0.75rem;
  padding-left: 1rem;
  border-left: 2px solid rgb(255 255 255 / 10%);
}

.comments__comment--reply {
  background: rgb(255 255 255 / 2%);
}

.comments__comment {
  padding: 0.85rem 0.95rem;
  border-radius: 12px;
  background: rgb(255 255 255 / 4%);
}

.comments__head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.comments__identity {
  min-width: 0;
  flex: 1;
}

.comments__author {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 700;
}

.comments__you {
  margin-left: 0.35rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: rgb(0 255 170 / 15%);
  color: #00ffaa;
  font-size: 0.7rem;
  font-weight: 700;
}

.comments__meta {
  margin: 0;
  color: rgb(255 255 255 / 45%);
  font-size: 0.76rem;
}

.comments__badge {
  padding: 0.15rem 0.5rem;
  border-radius: 999px;
  background: rgb(255 200 0 / 15%);
  color: #ffd166;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
}

.comments__body {
  margin: 0.6rem 0 0;
  font-size: 0.95rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.comments__body--deleted {
  color: rgb(255 255 255 / 40%);
  font-style: italic;
}

.comments__actions {
  display: flex;
  gap: 0.9rem;
  margin-top: 0.5rem;
}

.comments__link {
  padding: 0;
  border: 0;
  background: none;
  color: rgb(255 255 255 / 60%);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

.comments__link:hover {
  color: #00ffaa;
}

.comments__link--danger:hover {
  color: #ff8a8a;
}
</style>
