import { Heading } from '@tiptap/extension-heading'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { Paragraph } from '@tiptap/extension-paragraph'
import { TextAlign } from '@tiptap/extension-text-align'
import { marked } from 'marked'

type TextAlignment = 'left' | 'center' | 'right' | 'justify'

function getTextAlignment(value: unknown): TextAlignment | null {
  return value === 'left' || value === 'center' || value === 'right' || value === 'justify'
    ? value
    : null
}

function renderAlignedInlineContent(content: Parameters<typeof marked.parseInline>[0]): string {
  return marked.parseInline(content, { async: false }) as string
}

const MarkdownTextAlign = TextAlign.extend({
  addGlobalAttributes() {
    return [{
      types: this.options.types,
      attributes: {
        textAlign: {
          default: this.options.defaultAlignment,
          parseHTML: (element) => {
            const alignment = element.style.textAlign || element.getAttribute('align')
            return this.options.alignments.includes(alignment)
              ? alignment
              : this.options.defaultAlignment
          },
          renderHTML: (attributes) => {
            const alignment = getTextAlignment(attributes.textAlign)
            return alignment ? { style: `text-align: ${alignment}` } : {}
          },
        },
      },
    }]
  },
})

const MarkdownParagraph = Paragraph.extend({
  parseHTML() {
    return [
      ...(this.parent?.() ?? []),
      {
        tag: 'div[align], div[style*="text-align"]',
      },
      {
        tag: 'center',
        attrs: { textAlign: 'center' },
      },
    ]
  },
  renderMarkdown(node, helpers, context) {
    const markdown = this.parent?.(node, helpers, context) ?? ''
    const alignment = getTextAlignment(node.attrs?.textAlign)
    if (!alignment) return markdown

    const content = helpers.renderChildren(node.content ?? [])
    const htmlContent = renderAlignedInlineContent(content)
    return `<p style="text-align: ${alignment};">${htmlContent}</p>`
  },
})

const MarkdownHeading = Heading.extend({
  renderMarkdown(node, helpers, context) {
    const markdown = this.parent?.(node, helpers, context) ?? ''
    const alignment = getTextAlignment(node.attrs?.textAlign)
    if (!alignment) return markdown

    const level = Number(node.attrs?.level) || 1
    const content = helpers.renderChildren(node.content ?? [])
    const htmlContent = renderAlignedInlineContent(content)
    return `<h${level} style="text-align: ${alignment};">${htmlContent}</h${level}>`
  },
})

export const markdownEditorStarterKit = {
  heading: false,
  paragraph: false,
}

export const markdownEditorExtensions = [
  MarkdownTextAlign.configure({ types: ['paragraph', 'heading'] }),
  MarkdownParagraph,
  MarkdownHeading.configure({ levels: [1, 2, 3, 4, 5, 6] }),
  TaskList,
  TaskItem,
]
