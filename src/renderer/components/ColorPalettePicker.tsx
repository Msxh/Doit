import { type ReactNode, useId, useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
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
  customColors?: readonly string[]
  onAddCustomColor?: (color: string) => void
  onRemoveCustomColor?: (color: string) => void
  disabled?: boolean
  ariaLabel: string
  className?: string
  menuClassName?: string
  active?: boolean
  triggerContent?: ReactNode
}

export default function ColorPalettePicker({ color, onChange, customColors = [], onAddCustomColor, onRemoveCustomColor, disabled = false, ariaLabel, className = '', menuClassName = '', active, triggerContent }: Props) {
  const [open, setOpen] = useState(false)
  const [customEditorOpen, setCustomEditorOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const customTriggerRef = useRef<HTMLButtonElement>(null)
  const id = useId()
  const treeId = `full-color-picker-${id}`
  const closePalette = () => {
    setCustomEditorOpen(false)
    setOpen(false)
  }
  const select = (value: string) => {
    onChange(value.toUpperCase())
    closePalette()
  }
  const confirmCustomColor = (value: string) => {
    if (onAddCustomColor) onAddCustomColor(value)
    else onChange(value)
    setCustomEditorOpen(false)
  }

  return <>
    <button ref={triggerRef} type="button" className={`full-color-picker-trigger${open ? ' open' : ''}${active ? ' active' : ''}${className ? ` ${className}` : ''}`} style={{ '--full-color': color } as React.CSSProperties} aria-label={ariaLabel} aria-pressed={active} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={() => open ? closePalette() : setOpen(true)}>{triggerContent ?? <i aria-hidden="true" />}</button>
    {open && triggerRef.current && <FloatingMenu anchor={triggerRef.current} treeId={treeId} id={id} className={`full-color-picker-menu${menuClassName ? ` ${menuClassName}` : ''}`} role="dialog" autoFocus={false} label={`${ariaLabel}色系`} onClose={closePalette}>
      {PALETTES.map((palette) => <section key={palette.name}><h3>{palette.name}</h3><div>{palette.colors.map((value) => <button key={value} type="button" className={color.toLowerCase() === value.toLowerCase() ? 'selected' : ''} style={{ '--palette-color': value } as React.CSSProperties} aria-label={`选择颜色 ${value}`} aria-pressed={color.toLowerCase() === value.toLowerCase()} onClick={() => select(value)} />)}</div></section>)}
      <section className="full-color-custom"><h3>自定义颜色</h3><div>{customColors.map((value) => <span className="full-color-saved" key={value}><button type="button" className={`full-color-saved-swatch${color.toLowerCase() === value.toLowerCase() ? ' selected' : ''}`} style={{ '--palette-color': value } as React.CSSProperties} aria-label={`选择颜色 ${value}`} aria-pressed={color.toLowerCase() === value.toLowerCase()} onClick={() => select(value)} />{onRemoveCustomColor && <button type="button" className="full-color-saved-remove" aria-label={`删除自定义颜色 ${value}`} onClick={() => onRemoveCustomColor(value)}><X size={9} aria-hidden="true" /></button>}</span>)}<button ref={customTriggerRef} type="button" className="full-color-custom-add" aria-label={`添加${ariaLabel}颜色`} aria-expanded={customEditorOpen} onClick={() => setCustomEditorOpen((value) => !value)}><Plus size={16} aria-hidden="true" /></button></div></section>
    </FloatingMenu>}
    {open && customEditorOpen && customTriggerRef.current && <FloatingMenu anchor={customTriggerRef.current} treeId={`custom-color-editor-${id}`} parentTreeId={treeId} placement="bottom-start" className="custom-color-editor-menu" role="dialog" label="自定义颜色选择器" onClose={() => setCustomEditorOpen(false)}>
      <CustomColorEditor color={color} onConfirm={confirmCustomColor} onCancel={() => setCustomEditorOpen(false)} />
    </FloatingMenu>}
  </>
}

interface CustomColorEditorProps {
  color: string
  onConfirm: (color: string) => void
  onCancel: () => void
}

interface HsvColor { h: number; s: number; v: number }
interface RgbColor { r: number; g: number; b: number }

function CustomColorEditor({ color, onConfirm, onCancel }: CustomColorEditorProps) {
  const initialColor = normalizeHex(color) ?? '#3974F6'
  const [hsv, setHsv] = useState<HsvColor>(() => rgbToHsv(hexToRgb(initialColor)))
  const [hexDraft, setHexDraft] = useState(initialColor)
  const rgb = hsvToRgb(hsv)
  const resolvedColor = rgbToHex(rgb)
  const validColor = normalizeHex(hexDraft)
  const applyHsv = (value: HsvColor) => {
    setHsv(value)
    setHexDraft(rgbToHex(hsvToRgb(value)))
  }
  const updatePlane = (clientX: number, clientY: number, element: HTMLElement) => {
    const bounds = element.getBoundingClientRect()
    applyHsv({ ...hsv, s: clamp((clientX - bounds.left) / bounds.width), v: 1 - clamp((clientY - bounds.top) / bounds.height) })
  }

  return <div className="custom-color-editor">
    <div
      className="custom-color-plane"
      style={{ '--custom-hue': hsv.h } as React.CSSProperties}
      role="slider"
      aria-label="颜色饱和度与明度"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(hsv.s * 100)}
      aria-valuetext={`${Math.round(hsv.s * 100)}%, ${Math.round(hsv.v * 100)}%`}
      tabIndex={0}
      onPointerDown={(event) => { event.currentTarget.setPointerCapture?.(event.pointerId); updatePlane(event.clientX, event.clientY, event.currentTarget) }}
      onPointerMove={(event) => { if (event.currentTarget.hasPointerCapture?.(event.pointerId)) updatePlane(event.clientX, event.clientY, event.currentTarget) }}
      onKeyDown={(event) => {
        const step = event.shiftKey ? .1 : .02
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); applyHsv({ ...hsv, s: clamp(hsv.s + (event.key === 'ArrowRight' ? step : -step)) }) }
        if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); applyHsv({ ...hsv, v: clamp(hsv.v + (event.key === 'ArrowUp' ? step : -step)) }) }
      }}
    ><i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} aria-hidden="true" /></div>
    <div className="custom-color-hue"><i style={{ '--custom-color': resolvedColor } as React.CSSProperties} aria-hidden="true" /><input type="range" min="0" max="359" value={Math.round(hsv.h)} aria-label="色相" onChange={(event) => applyHsv({ ...hsv, h: Number(event.target.value) })} /></div>
    <div className="custom-color-values">
      <label><span>{rgb.r}</span><small>R</small></label>
      <label><span>{rgb.g}</span><small>G</small></label>
      <label><span>{rgb.b}</span><small>B</small></label>
      <label><input value={hexDraft} aria-label="自定义颜色 HEX" onChange={(event) => { const next = event.target.value.toUpperCase(); setHexDraft(next); const normalized = normalizeHex(next); if (normalized) setHsv(rgbToHsv(hexToRgb(normalized))) }} onBlur={() => { if (!validColor) setHexDraft(resolvedColor) }} /><small>Hex</small></label>
    </div>
    <div className="custom-color-editor-actions"><button type="button" className="confirm" disabled={!validColor} onClick={() => validColor && onConfirm(validColor)}>确定</button><button type="button" onClick={onCancel}>取消</button></div>
  </div>
}

function normalizeHex(value: string): string | null {
  const hex = value.trim().replace(/^#/, '')
  return /^[0-9a-f]{6}$/i.test(hex) ? `#${hex.toUpperCase()}` : null
}

function hexToRgb(value: string): RgbColor {
  const hex = normalizeHex(value)?.slice(1) ?? '3974F6'
  return { r: Number.parseInt(hex.slice(0, 2), 16), g: Number.parseInt(hex.slice(2, 4), 16), b: Number.parseInt(hex.slice(4, 6), 16) }
}

function rgbToHex({ r, g, b }: RgbColor): string {
  return `#${[r, g, b].map((value) => Math.round(value).toString(16).padStart(2, '0')).join('').toUpperCase()}`
}

function rgbToHsv({ r, g, b }: RgbColor): HsvColor {
  const [red, green, blue] = [r, g, b].map((value) => value / 255)
  const max = Math.max(red, green, blue)
  const min = Math.min(red, green, blue)
  const delta = max - min
  let h = 0
  if (delta) {
    if (max === red) h = 60 * (((green - blue) / delta) % 6)
    else if (max === green) h = 60 * ((blue - red) / delta + 2)
    else h = 60 * ((red - green) / delta + 4)
  }
  return { h: h < 0 ? h + 360 : h, s: max ? delta / max : 0, v: max }
}

function hsvToRgb({ h, s, v }: HsvColor): RgbColor {
  const hue = ((h % 360) + 360) % 360
  const c = v * s
  const x = c * (1 - Math.abs((hue / 60) % 2 - 1))
  const m = v - c
  const [red, green, blue] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x]
  return { r: Math.round((red + m) * 255), g: Math.round((green + m) * 255), b: Math.round((blue + m) * 255) }
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value))
}
