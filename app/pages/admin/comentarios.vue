<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import {
  CommentRevisionsQuery,
  ModerateCommentMutation,
  ModeratedCommentsQuery,
  gqlFetch,
  type CommentRevisionsResult,
  type GqlCommentRevision,
  type GqlCommentStatus,
  type GqlModeratedComment,
  type ModerateCommentResult,
  type ModeratedCommentsResult,
} from '~/graphql/graphql-env'

definePageMeta({
  middleware: 'admin',
})

useSeoMeta({
  title: 'Comentários | Dasha Cave',
  robots: 'noindex, nofollow',
})

type FilterValue = 'pending' | 'approved' | 'all' | 'edited'

const filterOptions: { value: FilterValue, label: string }[] = [
  { value: 'pending', label: 'Aguardando aprovação' },
  { value: 'approved', label: 'Aprovados' },
  { value: 'edited', label: 'Editados' },
  { value: 'all', label: 'Todos' },
]

const filter = ref<FilterValue>('pending')
const comments = ref<GqlModeratedComment[]>([])
const loading = ref(false)
const busyId = ref<number | null>(null)
const errorMessage = ref('')
const notice = ref('')

const revisionsByComment = ref<Record<number, GqlCommentRevision[]>>({})
const revisionsOpen = ref<Record<number, boolean>>({})
const revisionsLoadingId = ref<number | null>(null)

const pendingCount = computed(() => comments.value.filter(comment => comment.status === 'pending').length)

function formatDate(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '—'
  return date.toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function load() {
  loading.value = true
  errorMessage.value = ''
  try {
    const { commentsForModeration } = await gqlFetch<ModeratedCommentsResult>(ModeratedCommentsQuery, {
      status: filter.value === 'all' || filter.value === 'edited' ? null : filter.value,
      editedOnly: filter.value === 'edited',
    })
    comments.value = commentsForModeration
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
  finally {
    loading.value = false
  }
}

async function toggleRevisions(comment: GqlModeratedComment) {
  if (revisionsOpen.value[comment.id]) {
    revisionsOpen.value = { ...revisionsOpen.value, [comment.id]: false }
    return
  }

  revisionsOpen.value = { ...revisionsOpen.value, [comment.id]: true }
  if (revisionsByComment.value[comment.id]) return

  revisionsLoadingId.value = comment.id
  errorMessage.value = ''
  try {
    const { commentRevisions } = await gqlFetch<CommentRevisionsResult>(CommentRevisionsQuery, {
      commentId: comment.id,
    })
    revisionsByComment.value = { ...revisionsByComment.value, [comment.id]: commentRevisions }
  }
  catch (error) {
    errorMessage.value = (error as Error).message
    revisionsOpen.value = { ...revisionsOpen.value, [comment.id]: false }
  }
  finally {
    revisionsLoadingId.value = null
  }
}

async function setStatus(comment: GqlModeratedComment, status: GqlCommentStatus) {
  busyId.value = comment.id
  errorMessage.value = ''
  notice.value = ''
  try {
    await gqlFetch<ModerateCommentResult>(ModerateCommentMutation, { id: comment.id, status })
    notice.value = status === 'approved' ? 'Comentário aprovado.' : 'Comentário enviado para aprovação.'
    await load()
  }
  catch (error) {
    errorMessage.value = (error as Error).message
  }
  finally {
    busyId.value = null
  }
}

onMounted(load)
</script>

<template>
  <main class="comment-admin">
    <NuxtLink class="comment-admin__back" to="/livros/admin">
      ← Voltar ao editor de livros
    </NuxtLink>

    <header class="comment-admin__header">
      <div>
        <p class="comment-admin__eyebrow">
          Área de administração
        </p>
        <h1>Comentários</h1>
        <p>{{ comments.length }} comentários · {{ pendingCount }} aguardando aprovação</p>
      </div>
    </header>

    <p v-if="errorMessage" class="comment-admin__message comment-admin__message--error" role="alert">
      {{ errorMessage }}
    </p>
    <p v-if="notice" class="comment-admin__message comment-admin__message--notice" role="status">
      {{ notice }}
    </p>

    <section class="comment-admin__panel" aria-labelledby="moderation-list-title">
      <div class="comment-admin__list-heading">
        <h2 id="moderation-list-title">
          Fila de moderação
        </h2>
        <div class="comment-admin__filters">
          <USelect v-model="filter" :items="filterOptions" class="comment-admin__select" @update:model-value="load" />
          <UButton type="button" color="neutral" variant="soft" :loading="loading" @click="load">
            Atualizar
          </UButton>
        </div>
      </div>

      <p v-if="loading && !comments.length" class="comment-admin__empty">
        Carregando comentários…
      </p>
      <p v-else-if="!comments.length" class="comment-admin__empty">
        Nenhum comentário nesta seleção.
      </p>

      <ul v-else class="comment-admin__list">
        <li v-for="comment in comments" :key="comment.id" class="comment-admin__row">
          <div class="comment-admin__identity">
            <UserAvatar :name="comment.author.name" :src="comment.author.avatar" :size="36" />
            <div>
              <p class="comment-admin__name">
                {{ comment.author.name }}
              </p>
              <p class="comment-admin__meta">
                {{ formatDate(comment.createdAt) }}
                <template v-if="comment.editedAt">
                  · editado em {{ formatDate(comment.editedAt) }}
                </template>
                <template v-if="comment.deleted">
                  · removido pelo autor
                </template>
              </p>
              <p class="comment-admin__post">
                Post:
                <NuxtLink :to="`/blog/${comment.postSlug}`">
                  {{ comment.postTitle }}
                </NuxtLink>
              </p>
            </div>
          </div>

          <p class="comment-admin__body" :class="{ 'comment-admin__body--deleted': comment.deleted }">
            {{ comment.deleted ? '[comentário removido]' : comment.content }}
          </p>

          <div class="comment-admin__row-actions">
            <span
              class="comment-admin__badge"
              :class="{ 'comment-admin__badge--approved': comment.status === 'approved' }"
            >
              {{ comment.status === 'approved' ? 'Aprovado' : 'Pendente' }}
            </span>

            <UButton
              v-if="comment.revisionCount > 0"
              type="button"
              size="sm"
              color="neutral"
              variant="ghost"
              :loading="revisionsLoadingId === comment.id"
              :aria-expanded="revisionsOpen[comment.id] === true"
              @click="toggleRevisions(comment)"
            >
              {{ revisionsOpen[comment.id] ? 'Ocultar histórico' : `Histórico (${comment.revisionCount})` }}
            </UButton>

            <UButton
              v-if="comment.status === 'pending'"
              type="button"
              size="sm"
              :loading="busyId === comment.id"
              :disabled="busyId === comment.id || comment.deleted"
              @click="setStatus(comment, 'approved')"
            >
              Aprovar
            </UButton>
            <UButton
              v-else
              type="button"
              size="sm"
              color="neutral"
              variant="soft"
              :loading="busyId === comment.id"
              :disabled="busyId === comment.id || comment.deleted"
              @click="setStatus(comment, 'pending')"
            >
              Rejeitar
            </UButton>
          </div>

          <div v-if="revisionsOpen[comment.id]" class="comment-admin__revisions">
            <p v-if="revisionsLoadingId === comment.id" class="comment-admin__empty">
              Carregando histórico…
            </p>
            <p v-else-if="!(revisionsByComment[comment.id]?.length)" class="comment-admin__empty">
              Este comentário ainda não foi editado.
            </p>
            <ol v-else class="comment-admin__revision-list">
              <li
                v-for="revision in revisionsByComment[comment.id]"
                :key="revision.id"
                class="comment-admin__revision"
              >
                <p class="comment-admin__revision-meta">
                  Versão anterior · {{ formatDate(revision.createdAt) }} · por {{ revision.author.name }}
                  <span
                    class="comment-admin__badge"
                    :class="{ 'comment-admin__badge--approved': revision.status === 'approved' }"
                  >
                    {{ revision.status === 'approved' ? 'Aprovado' : 'Pendente' }}
                  </span>
                </p>
                <p class="comment-admin__revision-body">
                  {{ revision.content }}
                </p>
              </li>
            </ol>
          </div>
        </li>
      </ul>
    </section>
  </main>
</template>

<style scoped>
.comment-admin {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 2rem 1rem 4rem;
  color: #fff;
}

.comment-admin__back {
  display: inline-flex;
  min-height: 44px;
  align-items: center;
  margin-bottom: 1.5rem;
  color: #fff;
  font-weight: 700;
  text-decoration: none;
}

.comment-admin__back:hover {
  color: #00ffaa;
}

.comment-admin__header {
  display: flex;
  width: min(100%, 1100px);
  align-items: center;
  justify-content: space-between;
  margin: 0 auto 1.5rem;
  gap: 1rem;
}

.comment-admin__header h1 {
  margin: 0;
  font-size: clamp(1.7rem, 5vw, 2.4rem);
}

.comment-admin__eyebrow {
  margin: 0 0 0.4rem;
  color: #00ffaa;
  font-size: 0.75rem;
  font-weight: 800;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.comment-admin__header p:not(.comment-admin__eyebrow) {
  margin: 0.35rem 0 0;
  color: rgb(255 255 255 / 70%);
}

.comment-admin__panel,
.comment-admin__message {
  width: min(100%, 1100px);
  margin: 0 auto 1rem;
}

.comment-admin__panel {
  padding: clamp(1rem, 3vw, 1.5rem);
  border: 1px solid rgb(112 230 218 / 30%);
  border-radius: 1rem;
  background: rgb(9 18 16 / 72%);
  box-shadow: 0 12px 32px rgb(0 0 0 / 30%);
}

.comment-admin__panel h2 {
  margin: 0;
  font-size: 1.2rem;
}

.comment-admin__message {
  padding: 0.75rem 1rem;
  border-radius: 0.75rem;
  font-size: 0.9rem;
}

.comment-admin__message--error {
  border: 1px solid rgb(255 90 90 / 45%);
  background: rgb(255 90 90 / 12%);
}

.comment-admin__message--notice {
  border: 1px solid rgb(0 255 170 / 35%);
  background: rgb(0 255 170 / 10%);
}

.comment-admin__list-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 1rem;
  gap: 0.75rem;
}

.comment-admin__filters {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.comment-admin__select {
  min-width: 200px;
}

.comment-admin__empty {
  margin: 0;
  color: rgb(255 255 255 / 60%);
  font-size: 0.92rem;
}

.comment-admin__list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  gap: 0.75rem;
}

.comment-admin__row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  padding: 0.85rem 1rem;
  border: 1px solid rgb(255 255 255 / 10%);
  border-radius: 0.85rem;
  background: rgb(255 255 255 / 4%);
  gap: 0.75rem;
}

.comment-admin__identity {
  display: flex;
  min-width: 220px;
  flex: 1;
  align-items: center;
  gap: 0.6rem;
}

.comment-admin__name {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 700;
}

.comment-admin__meta {
  margin: 0;
  color: rgb(255 255 255 / 45%);
  font-size: 0.76rem;
}

.comment-admin__post {
  margin: 0.3rem 0 0;
  color: rgb(255 255 255 / 70%);
  font-size: 0.82rem;
  font-weight: 600;
}

.comment-admin__post a {
  color: #00ffaa;
  font-weight: 700;
  text-decoration: underline;
}

.comment-admin__body {
  flex: 2 1 320px;
  margin: 0;
  font-size: 0.9rem;
  line-height: 1.55;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}

.comment-admin__body--deleted {
  color: rgb(255 255 255 / 40%);
  font-style: italic;
}

.comment-admin__row-actions {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.comment-admin__badge {
  padding: 0.15rem 0.55rem;
  border-radius: 999px;
  background: rgb(255 200 0 / 15%);
  color: #ffd166;
  font-size: 0.72rem;
  font-weight: 700;
  white-space: nowrap;
}

.comment-admin__badge--approved {
  background: rgb(0 255 170 / 15%);
  color: #00ffaa;
}

.comment-admin__revisions {
  flex: 1 1 100%;
  padding: 0.75rem 0.85rem;
  border-radius: 0.75rem;
  background: rgb(0 0 0 / 30%);
}

.comment-admin__revision-list {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
  gap: 0.6rem;
}

.comment-admin__revision {
  padding-left: 0.7rem;
  border-left: 2px solid rgb(112 230 218 / 40%);
}

.comment-admin__revision-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin: 0 0 0.25rem;
  color: rgb(255 255 255 / 55%);
  font-size: 0.76rem;
  font-weight: 600;
  gap: 0.4rem;
}

.comment-admin__revision-body {
  margin: 0;
  color: rgb(255 255 255 / 80%);
  font-size: 0.88rem;
  line-height: 1.5;
  overflow-wrap: anywhere;
  white-space: pre-wrap;
}
</style>
