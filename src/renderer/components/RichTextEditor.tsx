import { useEffect } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Code2, Italic, List, ListOrdered, Quote } from 'lucide-react'
import type { RichTextDocument } from '../../shared/types'

interface Props {
  content: RichTextDocument
  label: string
  placeholder?: string
  readOnly?: boolean
  onChange: (document: RichTextDocument, text: string) => void
}

export default function RichTextEditor({ content, label, onChange, readOnly = false }: Props) {
  const editor = useEditor({
    extensions: [StarterKit],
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
    { label: '粗体', icon: Bold, active: editor.isActive('bold'), run: () => editor.chain().focus().toggleBold().run() },
    { label: '斜体', icon: Italic, active: editor.isActive('italic'), run: () => editor.chain().focus().toggleItalic().run() },
    { label: '无序列表', icon: List, active: editor.isActive('bulletList'), run: () => editor.chain().focus().toggleBulletList().run() },
    { label: '有序列表', icon: ListOrdered, active: editor.isActive('orderedList'), run: () => editor.chain().focus().toggleOrderedList().run() },
    { label: '引用', icon: Quote, active: editor.isActive('blockquote'), run: () => editor.chain().focus().toggleBlockquote().run() },
    { label: '代码块', icon: Code2, active: editor.isActive('codeBlock'), run: () => editor.chain().focus().toggleCodeBlock().run() }
  ]

  return (
    <div className="rich-editor">
      {!readOnly && <div className="editor-toolbar" role="toolbar" aria-label={`${label}格式`}>
        {controls.map(({ label: controlLabel, icon: Icon, active, run }) => (
          <button key={controlLabel} type="button" className={active ? 'active' : ''} onClick={run} aria-label={controlLabel} aria-pressed={active}><Icon size={16} /></button>
        ))}
      </div>}
      <EditorContent editor={editor} />
    </div>
  )
}
