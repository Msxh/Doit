import { useId, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import FloatingMenu from './FloatingMenu'

export const PRIMARY_COLORS = ['#FF6368', '#FFA62F', '#FFD12D', '#E6E93D', '#2FD071', '#4699F5', '#6C70E9', '#F28D94'] as const

const PALETTES = [
  { name: '马卡龙色系', colors: ['#F58B8A', '#F6B9A9', '#F9DCA7', '#BFDCCF', '#5FBED0', '#6BA2E8', '#B78BE4', '#EC73A7'] },
  { name: '莫兰迪色系', colors: ['#D27962', '#F2C17C', '#D9DC61', '#9DC3B1', '#75BFCA', '#7FA6D9', '#AF94D1', '#C77C9C'] },
  { name: '洛可可色系', colors: ['#BC7270', '#DE8623', '#E7CF76', '#72A48D', '#59AFA0', '#4582B2', '#818BAB', '#CA8F96'] },
  { name: '经典色系', colors: ['#F15F62', '#F5AF41', '#FFD869', '#D8E146', '#54C9A2', '#469DE4', '#C452E9', '#E85E9E'] },
  { name: '孟菲斯色系', colors: ['#F12820', '#FF735A', '#FFD160', '#08CBB5', '#38AEC0', '#8159F1', '#C875F0', '#F05CB5'] }
] as const

interface Props {
  color: string
  onChange: (color: string) => void
  disabled?: boolean
  ariaLabel: string
  className?: string
}

export default function ColorPalettePicker({ color, onChange, disabled = false, ariaLabel, className = '' }: Props) {
  const [open, setOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  const select = (value: string) => {
    onChange(value.toUpperCase())
    setOpen(false)
  }

  return <>
    <button ref={triggerRef} type="button" className={`full-color-picker-trigger${open ? ' open' : ''}${className ? ` ${className}` : ''}`} style={{ '--full-color': color } as React.CSSProperties} aria-label={ariaLabel} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => setOpen((value) => !value)}><i aria-hidden="true" /></button>
    {open && triggerRef.current && <FloatingMenu anchor={triggerRef.current} treeId={`full-color-picker-${id}`} id={id} className="full-color-picker-menu" role="dialog" autoFocus={false} label={`${ariaLabel}色系`} onClose={() => setOpen(false)}>
      {PALETTES.map((palette) => <section key={palette.name}><h3>{palette.name}</h3><div>{palette.colors.map((value) => <button key={value} type="button" className={color.toLowerCase() === value.toLowerCase() ? 'selected' : ''} style={{ '--palette-color': value } as React.CSSProperties} aria-label={`选择颜色 ${value}`} aria-pressed={color.toLowerCase() === value.toLowerCase()} onClick={() => select(value)} />)}</div></section>)}
      <section className="full-color-custom"><h3>自定义颜色</h3><label><input type="color" value={color} aria-label={`自定义${ariaLabel}`} onChange={(event) => onChange(event.target.value.toUpperCase())} /><Plus size={16} aria-hidden="true" /></label></section>
    </FloatingMenu>}
  </>
}
