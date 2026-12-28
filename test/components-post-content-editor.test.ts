import { nextTick } from 'vue'
import { mockNuxtImport, mountSuspended } from '@nuxt/test-utils/runtime'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { UEditor } from '#components'
import PostContentEditor from '~/components/PostContentEditor.vue'

const fetchMock = vi.hoisted(() => vi.fn())

mockNuxtImport('$fetch', () => fetchMock)

afterEach(() => {
  fetchMock.mockReset()
})

describe('editor de conteúdo do post', () => {
  it('edita o mesmo conteúdo nas abas visual e Markdown', async () => {
    const content = '# Título\n\n**Texto em negrito**\n\n> Uma citação'
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: content,
      },
    })

    expect(wrapper.get('.tiptap h1').text()).toBe('Título')
    expect(wrapper.get('.tiptap strong').text()).toBe('Texto em negrito')
    expect(wrapper.get('.tiptap blockquote').text()).toBe('Uma citação')
    expect(wrapper.get('.tiptap').text()).not.toContain('# Título')

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    const source = wrapper.get<HTMLTextAreaElement>('textarea')
    expect(source.element.value).toBe(content)

    await source.setValue('## Novo subtítulo\n\nTexto atualizado')
    await wrapper.get('[role="tab"][aria-controls="post-content-visual-panel"]').trigger('click')
    await nextTick()

    expect(wrapper.get('.tiptap h2').text()).toBe('Novo subtítulo')
    expect(wrapper.get('.tiptap').text()).toContain('Texto atualizado')
    expect(wrapper.get('.tiptap').text()).not.toContain('## Novo subtítulo')
  })

  it('mostra uma cola de Markdown e um link para a documentação completa', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: '',
      },
    })

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    const helpButton = wrapper.get('[aria-label="Ajuda de Markdown"]')
    const helpPanel = wrapper.get('[aria-label="Cola de Markdown"]')

    expect(helpButton.attributes('aria-expanded')).toBe('false')
    expect(helpPanel.element.style.display).toBe('none')

    await helpButton.trigger('click')

    expect(helpButton.attributes('aria-expanded')).toBe('true')
    expect(helpPanel.element.style.display).not.toBe('none')
    expect(helpPanel.text()).toContain('# Título')
    expect(helpPanel.text()).toContain('**negrito**')
    expect(helpPanel.text()).toContain('Separe blocos com uma linha vazia.')

    const referenceLink = helpPanel.get('a')
    expect(referenceLink.attributes('href')).toBe('https://www.markdownguide.org/basic-syntax/')
    expect(referenceLink.attributes('target')).toBe('_blank')
    expect(referenceLink.attributes('rel')).toContain('noopener')

    await helpButton.trigger('click')
    expect(helpButton.attributes('aria-expanded')).toBe('false')
    expect(helpPanel.element.style.display).toBe('none')
  })

  it('aplica a formatação da barra e grava a sintaxe Markdown correspondente', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Texto simples',
      },
    })

    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 1, to: 6 })
    await wrapper.get('[aria-label="Negrito"]').trigger('click')

    expect(wrapper.get('.tiptap strong').text()).toBe('Texto')

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    const markdown = wrapper.get<HTMLTextAreaElement>('textarea').element.value
    expect(markdown).toContain('**Texto**')
  })

  it('permite inserir um link no cursor quando não há texto selecionado', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Olá mundo',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection(5)

    const linkButton = wrapper.get('[aria-label="Link"]')
    expect(linkButton.attributes('disabled')).toBeUndefined()
    await linkButton.trigger('click')
    await nextTick()

    const textInput = document.querySelector<HTMLInputElement>('input[placeholder="Texto que aparecerá no post"]')
    const urlInput = document.querySelector<HTMLInputElement>('input[placeholder="https://exemplo.com"]')
    if (!textInput || !urlInput) throw new Error('Os campos do diálogo de link não foram exibidos.')

    textInput.value = 'Dasha Cave'
    textInput.dispatchEvent(new Event('input', { bubbles: true }))
    urlInput.value = 'https://dashacave.com.br'
    urlInput.dispatchEvent(new Event('input', { bubbles: true }))
    await nextTick()

    const insertButton = Array.from(document.querySelectorAll<HTMLButtonElement>('button'))
      .find(button => button.textContent?.trim() === 'Inserir link')
    if (!insertButton) throw new Error('O botão para inserir link não foi exibido.')
    insertButton.click()
    await nextTick()

    const link = wrapper.get('.tiptap a')
    expect(link.text()).toBe('Dasha Cave')
    expect(link.attributes('href')).toBe('https://dashacave.com.br')

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value)
      .toContain('[Dasha Cave](https://dashacave.com.br)')
  })

  it('envia e insere no texto a imagem escolhida pela barra', async () => {
    fetchMock.mockResolvedValue({ image: '/api/posts/images/inline.webp' })

    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Texto do post',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection(1)

    const fileInput = wrapper.get<HTMLInputElement>('input[type="file"]')
    const openPicker = vi.spyOn(fileInput.element, 'click')
    await wrapper.get('[aria-label="Adicionar imagem ao texto"]').trigger('click')
    expect(openPicker).toHaveBeenCalledOnce()

    Object.defineProperty(fileInput.element, 'files', {
      configurable: true,
      value: [new File(['imagem'], 'inline.webp', { type: 'image/webp' })],
    })
    await fileInput.trigger('change')

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/posts/image')
    expect(wrapper.get('.tiptap img').attributes('src')).toBe('/api/posts/images/inline.webp')
    expect(wrapper.get('.tiptap img').attributes('alt')).toBe('inline.webp')

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value)
      .toContain('![inline.webp](/api/posts/images/inline.webp)')
  })

  it('pré-preenche o texto selecionado ao abrir o diálogo de link', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Visite meu site',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 12, to: 16 })

    await wrapper.get('[aria-label="Link"]').trigger('click')
    await nextTick()

    expect(document.querySelector<HTMLInputElement>('input[placeholder="Texto que aparecerá no post"]')?.value)
      .toBe('site')
  })

  it('aplica títulos e citações pela barra de ferramentas', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Texto do post',
      },
    })

    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 1, to: 14 })
    await wrapper.get('[aria-label="Títulos"]').trigger('click')
    await nextTick()

    const headingOption = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      .find(item => item.textContent?.trim() === 'Título 2')
    if (!headingOption) throw new Error('A opção Título 2 não foi exibida.')
    headingOption.click()

    expect(wrapper.get('.tiptap h2').text()).toBe('Texto do post')
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('## Texto do post')
    await wrapper.get('[role="tab"][aria-controls="post-content-visual-panel"]').trigger('click')

    editor.commands.setTextSelection({ from: 1, to: 14 })
    await wrapper.get('[aria-label="Citação"]').trigger('click')

    expect(wrapper.get('.tiptap blockquote').text()).toBe('Texto do post')
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('> ## Texto do post')
  })

  it('oferece os níveis restantes de título', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Seção secundária',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 1, to: 18 })
    await wrapper.get('[aria-label="Títulos"]').trigger('click')
    await nextTick()

    const headingOption = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]'))
      .find(item => item.textContent?.trim() === 'Título 4')
    if (!headingOption) throw new Error('A opção Título 4 não foi exibida.')
    headingOption.click()

    expect(wrapper.get('.tiptap h4').text()).toBe('Seção secundária')
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('#### Seção secundária')
  })

  it('cria código inline e bloco de código serializados em Markdown', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'const valor = 1',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 1, to: 6 })
    await wrapper.get('[aria-label="Código inline"]').trigger('click')

    expect(wrapper.get('.tiptap code').text()).toBe('const')
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('`const`')
    await wrapper.get('[role="tab"][aria-controls="post-content-visual-panel"]').trigger('click')

    editor.commands.setTextSelection({ from: 1, to: 17 })
    await wrapper.get('[aria-label="Bloco de código"]').trigger('click')
    expect(wrapper.get('.tiptap pre code').text()).toBe('const valor = 1')
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('```')
  })

  it('cria checklist e linha horizontal com sintaxe Markdown', async () => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: 'Comprar café',
      },
    })
    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.setTextSelection({ from: 1, to: 13 })
    await wrapper.get('[aria-label="Lista de tarefas"]').trigger('click')

    expect(wrapper.get('.tiptap ul[data-type="taskList"] li').text()).toContain('Comprar café')
    await wrapper.get('.tiptap input[type="checkbox"]').setValue(true)
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('- [x] Comprar café')
    await wrapper.get('[role="tab"][aria-controls="post-content-visual-panel"]').trigger('click')

    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    await wrapper.get('[aria-label="Linha horizontal"]').trigger('click')
    expect(wrapper.get('.tiptap hr').exists()).toBe(true)
    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    expect(wrapper.get<HTMLTextAreaElement>('textarea').element.value).toContain('---')
  })

  it.each([
    '<p align="center">Texto alinhado</p>',
    '<p style="text-align: center;">Texto alinhado</p>',
    '<div align="center">Texto alinhado</div>',
    '<center>Texto alinhado</center>',
  ])('preserva alinhamento HTML ao editar o texto no modo visual: %s', async (content) => {
    const wrapper = await mountSuspended(PostContentEditor, {
      props: {
        modelValue: content,
      },
    })

    expect(wrapper.get('.tiptap p').attributes('style')).toContain('text-align: center')

    const editor = wrapper.getComponent(UEditor).vm.editor
    editor.commands.insertContentAt(1, 'Editado ')
    await nextTick()

    await wrapper.get('[role="tab"][aria-controls="post-content-markdown-panel"]').trigger('click')
    const markdown = wrapper.get<HTMLTextAreaElement>('textarea').element.value
    expect(markdown).toContain('text-align: center')
    expect(markdown).toContain('Editado Texto alinhado')
  })
})
