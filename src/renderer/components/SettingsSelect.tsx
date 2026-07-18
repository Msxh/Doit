import { useEffect, useId, useRef, useState } from 'react'
import { Check, ChevronDown } from 'lucide-react'

export interface SettingsSelectOption {
  value: string
  label: string
  disabled?: boolean
  group?: string
  icon?: React.ReactNode
}

interface SettingsSelectProps {
  ariaLabel: string
  value: string
  options: SettingsSelectOption[]
  onChange: (value: string) => void
  disabled?: boolean
  className?: string
}

export default function SettingsSelect({ ariaLabel, value, options, onChange, disabled = false, className = '' }: SettingsSelectProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxId = useId()
  const selected = options.find((option) => option.value === value) ?? options[0]

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setOpen(false); triggerRef.current?.focus() }
    }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKeyDown) }
  }, [open])

  const choose = (option: SettingsSelectOption) => {
    if (option.disabled) return
    setOpen(false)
    if (option.value !== value) onChange(option.value)
    requestAnimationFrame(() => triggerRef.current?.focus())
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const enabled = options.filter((option) => !option.disabled)
      const current = Math.max(0, enabled.findIndex((option) => option.value === value))
      const next = enabled[(current + (event.key === 'ArrowDown' ? 1 : -1) + enabled.length) % enabled.length]
      if (open) choose(next)
      else setOpen(true)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setOpen((current) => !current)
    }
  }

  let lastGroup: string | undefined
  return <div ref={rootRef} className={`settings-select${open ? ' open' : ''}${className ? ` ${className}` : ''}`}>
    <button ref={triggerRef} type="button" role="combobox" aria-label={ariaLabel} aria-controls={listboxId} aria-expanded={open} disabled={disabled} onClick={() => setOpen((current) => !current)} onKeyDown={handleKeyDown}>
      <span>{selected?.label ?? '未选择'}</span><ChevronDown size={15} aria-hidden="true" />
    </button>
    {open && <div id={listboxId} className="settings-select-menu" role="listbox" aria-label={`${ariaLabel}选项`}>
      {options.map((option) => {
        const group = option.group && option.group !== lastGroup ? option.group : null
        lastGroup = option.group
        return <div key={option.value}>
          {group && <p className="settings-select-group">{group}</p>}
          <button type="button" role="option" aria-selected={option.value === value} disabled={option.disabled} onClick={() => choose(option)}>{option.icon && <i aria-hidden="true">{option.icon}</i>}<span>{option.label}</span>{option.value === value && <Check size={16} aria-hidden="true" />}</button>
        </div>
      })}
    </div>}
  </div>
}

interface SettingsMultiSelectProps {
  ariaLabel: string
  values: string[]
  options: SettingsSelectOption[]
  onChange: (values: string[]) => void
  disabled?: boolean
}

export function SettingsMultiSelect({ ariaLabel, values, options, onChange, disabled = false }: SettingsMultiSelectProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listboxId = useId()
  const label = values.length ? options.filter((option) => values.includes(option.value)).map((option) => option.label).join('、') : '无'

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false) }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { event.preventDefault(); setOpen(false); triggerRef.current?.focus() } }
    document.addEventListener('pointerdown', close)
    window.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', close); window.removeEventListener('keydown', onKeyDown) }
  }, [open])

  return <div ref={rootRef} className={`settings-select settings-select-multi${open ? ' open' : ''}`}>
    <button ref={triggerRef} type="button" role="combobox" aria-label={ariaLabel} aria-controls={listboxId} aria-expanded={open} disabled={disabled} onClick={() => setOpen((current) => !current)}><span>{label}</span><ChevronDown size={15} aria-hidden="true" /></button>
    {open && <div id={listboxId} className="settings-select-menu" role="listbox" aria-label={`${ariaLabel}选项`} aria-multiselectable="true">{options.map((option) => {
      const selected = values.includes(option.value)
      return <button key={option.value} type="button" role="option" aria-selected={selected} disabled={option.disabled} onClick={() => onChange(selected ? values.filter((value) => value !== option.value) : [...values, option.value])}>{option.icon && <i aria-hidden="true">{option.icon}</i>}<span>{option.label}</span>{selected && <Check size={16} aria-hidden="true" />}</button>
    })}</div>}
  </div>
}
