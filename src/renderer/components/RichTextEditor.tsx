import { useEffect, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Color from '@tiptap/extension-color'
import { TextStyle } from '@tiptap/extension-text-style'
import { Bold, Code2, Heading1, Italic, List, ListOrdered, Minus, Palette, Quote, Redo2, Strikethrough, Underline as UnderlineIcon, Undo2 } from 'lucide-react'
import type { RichTextDocument } from '../../shared/types'

interface Props {
  content: RichTextDocument
  label: string
  placeholder?: string
  readOnly?: boolean
  compact?: boolean
  formatToolbarOpen?: boolean
  onChange: (document: RichTextDocument, text: string) => void
}

export default function RichTextEditor({ content, label, onChange, readOnly = false, compact = false, formatToolbarOpen = false }: Props) {
  const [focused, setFocused] = useState(false)
  const editor = useEditor({
    extensions: [StarterKit, TextStyle, Color.configure({ types: ['textStyle'] })],
    content,
    editorProps: { attributes: { class: 'rich-editor-content', 'aria-label': label } },
    onUpdate: ({ editor: current }) => onChange(current.getJSON() as RichTextDocument, current.getText())
  })

  useEffect(() => {
    if (editor && JSON.stringify(editor.getJSON()) !== JSON.stringify(content)) editor.commands.setContent(content, { emitUpdate: false })
  }, [content, editor])

  useEffect(() => { editor?.setEditable(!readOnly) }, [editor, readOnly])

  if (!editor) return <div className="editor-skeleton" aria-label="正在加载编辑器" />

  const controls = [
    { label: '标题', icon: Heading1, active: editor.isActive('heading', { level: 1 }), run: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { label: '粗体', icon: Bold, active: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    { label: '下划线', icon: UnderlineIcon, active: editor.isActive('underline'), run: () => editor.chain().focus().toggleUnderline().run() },
    { separator: true },
    { label: '斜体', icon: Italic, active: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
    { label: '删除线', icon: Strikethrough, active: editor.isActive('strike'), run: () => editor.chain().focus().toggleStrike().run() },
    { label: '无序列表', icon: List, active: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: '有序列表', icon: ListOrdered, active: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
    { separator: true },
    { label: '插入横线', icon: Minus, active: false, run: () => editor.chain().focus().setHorizontalRule().run() },
    { label: '撤销', icon: Undo2, active: false, run: () => editor.chain().focus().undo().run() },
    { label: '重做', icon: Redo2, active: false, run: () => editor.chain().focus().redo().run() },
    { separator: true },
    { label: '引用', icon: Quote, active: editor.isActive('blockquote'), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: '代码块', icon: Code2, active: editor.isActive('codeBlock'), run: () => editor.chain().focus().toggleCodeBlock().run() }
  ]
  const selectedColor = editor.getAttributes('textStyle').color as string | undefined
  const colorControl = (
    <label className={`editor-color-control${selectedColor ? ' active' : ''}`} aria-label="文字颜色" title="文字颜色">
      <Palette size={16} aria-hidden="true" />
      <span className="editor-color-swatch" style={{ backgroundColor: selectedColor ?? '#3974f6' }} aria-hidden="true" />
      <input type="color" value={selectedColor ?? '#3974f6'} onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} />
    </label>
  )

  const renderControl = (control: typeof controls[number], index: number) => {
    if ('separator' in control) return <span className="editor-toolbar-separator" key={`separator-${index}`} aria-hidden="true" />
    const Icon = control.icon
    return <button key={control.label} type="button" className={control.active ? 'active' : ''} onClick={control.run} aria-label={control.label} aria-pressed={control.active}><Icon size={16} /></button>
  }

  return (
    <div className={`rich-editor${compact ? ' rich-editor--compact' : ''}`} onFocusCapture={() => setFocused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false) }}>
      {!readOnly && (!compact || formatToolbarOpen) && <div className={`editor-toolbar${formatToolbarOpen ? ' editor-toolbar--floating' : ''}`} role="toolbar" aria-label={`${label}格式`}>
        {controls.slice(0, 1).map(renderControl)}
        {colorControl}
        {controls.slice(1).map((control, index) => renderControl(control, index + 1))}
      </div>}
      <EditorContent editor={editor} />
    </div>
  )
}
