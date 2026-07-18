import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/renderer/styles.css'), 'utf8')

describe('desktop layer and semantic color contracts', () => {
  it('uses the measured 50px activity rail and 244px TickTick collection sidebar', () => {
    const rootPaletteRules = [...css.matchAll(/:root\s*\{([^}]*)\}/gs)]
    const rootPalette = [...rootPaletteRules].reverse().find((rule) => /--activity-width:/.test(rule[1]))?.[1] ?? ''

    expect(rootPalette).toMatch(/--activity-width:\s*50px/)
    expect(rootPalette).toMatch(/--sidebar-width:\s*244px/)
  })

  it('makes calendar navigation inherit the global TickTick collection-sidebar width', () => {
    const calendarPanels = [...css.matchAll(/\.calendar-side-panel\s*\{([^}]*)\}/gs)]
    const calendarPanel = [...calendarPanels].reverse().find((rule) => /min-width:/.test(rule[1]))?.[1] ?? ''

    expect(calendarPanel).toMatch(/width:\s*var\(--sidebar-width\)/)
    expect(calendarPanel).toMatch(/min-width:\s*var\(--sidebar-width\)/)
  })

  it('keeps the immersive title bar controls above the detail drawer', () => {
    const immersiveTitlebars = [...css.matchAll(/\.quadrant-mode \.titlebar-immersive\s*\{([^}]*)\}/gs)]
    expect(immersiveTitlebars.at(-1)?.[1]).toMatch(/z-index:\s*var\(--z-window-controls\)/)
    expect(css).toMatch(/\.detail-panel\s*\{[^}]*z-index:\s*var\(--z-drawer\)/s)
  })

  it('keeps the quadrant rail in the unified appearance palette and task priorities independent', () => {
    const railRules = [...css.matchAll(/\.quadrant-mode \.activity-rail\s*\{([^}]*)\}/gs)]
    expect(railRules.some((rule) => /background:\s*var\(--activity-rail-background\)/.test(rule[1]))).toBe(true)
    expect(css).toMatch(/--activity-rail-background:\s*var\(--primary\)/)
    expect(css).toMatch(/\.quadrant-task-check\.priority-high\s*\{[^}]*var\(--priority-high\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-medium\s*\{[^}]*var\(--priority-medium\)/s)
    expect(css).toMatch(/\.quadrant-task-check\.priority-low\s*\{[^}]*var\(--priority-low\)/s)
  })

  it('uses the native calendar toolbar selector instead of the retired floating view dock', () => {
    const dockRules = [...css.matchAll(/\.calendar-dock-zone\s*\{([^}]*)\}/gs)]
    expect(dockRules.at(-1)?.[1]).toMatch(/display:\s*none/)
    expect(css).toMatch(/\.calendar-toolbar-actions\s*\{[^}]*display:\s*flex/s)
  })

  it('keeps the window controls fixed and visible in default and immersive workspaces', () => {
    const defaultControls = [...css.matchAll(/\.titlebar:not\(\.titlebar-immersive\) \.window-controls\s*\{([^}]*)\}/gs)]
    const immersiveControls = [...css.matchAll(/\.quadrant-mode \.titlebar-immersive \.window-controls\s*\{([^}]*)\}/gs)]
    expect(defaultControls.find((rule) => /grid-column:\s*2/.test(rule[1]))?.[1]).toMatch(/opacity:\s*1/)
    expect(immersiveControls.find((rule) => /grid-column:\s*2/.test(rule[1]))?.[1]).toMatch(/opacity:\s*1/)
    expect(css).toMatch(/--z-window-controls:\s*calc\(var\(--z-toast\) \+ 1\)/)
    const defaultTitlebars = [...css.matchAll(/\.titlebar:not\(\.titlebar-immersive\)\s*\{([^}]*)\}/gs)]
    const defaultTitlebar = defaultTitlebars.at(-1)?.[1] ?? ''
    const immersiveTitlebars = [...css.matchAll(/\.quadrant-mode \.titlebar-immersive\s*\{([^}]*)\}/gs)]
    expect(defaultTitlebar).toMatch(/position:\s*fixed/)
    expect(defaultTitlebar).toMatch(/top:\s*0/)
    expect(defaultTitlebar).toMatch(/right:\s*0/)
    expect(defaultTitlebar).toMatch(/z-index:\s*var\(--z-window-controls\)/)
    expect(immersiveTitlebars.at(-1)?.[1]).toMatch(/z-index:\s*var\(--z-window-controls\)/)
  })

  it('keeps habits clear of fixed window controls and focus controls inside the timer pane', () => {
    expect(css).toMatch(/--window-controls-width:\s*138px/)
    const focusActionRules = [...css.matchAll(/\.focus-header-actions\s*\{([^}]*)\}/gs)]
    const focusActionButtonRules = [...css.matchAll(/\.focus-header-action\s*\{([^}]*)\}/gs)]
    const preciseFocusActionRules = [...css.matchAll(/\.focus-view \.focus-header \.focus-header-actions\s*\{([^}]*)\}/gs)]
    const positionedFocusActions = focusActionRules.find((rule) => /grid-column:\s*1/.test(rule[1]))?.[1] ?? ''
    expect(positionedFocusActions).toMatch(/grid-column:\s*1/)
    expect(positionedFocusActions).toMatch(/gap:\s*0/)
    expect(positionedFocusActions).toMatch(/margin-right:\s*10px/)
    expect(focusActionButtonRules.at(-1)?.[1]).toMatch(/width:\s*32px/)
    expect(preciseFocusActionRules.at(-1)?.[1] ?? '').toMatch(/gap:\s*0/)
    const habitsActionRules = [...css.matchAll(/\.habits-view\s*>\s*\.module-header\s*>\s*div:last-child\s*\{([^}]*)\}/gs)]
    expect(habitsActionRules.at(-1)?.[1]).toMatch(/margin-right:\s*calc\(var\(--window-controls-width\) \+ 2px\)/)
  })

  it('marks the compact view controls as no-drag targets in the frameless shell', () => {
    const preferenceButtons = [...css.matchAll(/\.preference-icon-button\s*\{([^}]*)\}/gs)]
    expect(preferenceButtons.at(-1)?.[1]).toMatch(/-webkit-app-region:\s*no-drag/)
  })

  it('limits the frameless drag region to the task header copy, leaving view controls clickable', () => {
    const listHeaders = [...css.matchAll(/\.list-header\s*\{([^}]*)\}/gs)]
    const listHeaderCopies = [...css.matchAll(/\.list-header-copy\s*\{([^}]*)\}/gs)]

    expect(listHeaders.at(-1)?.[1]).toMatch(/-webkit-app-region:\s*no-drag/)
    expect(listHeaderCopies.at(-1)?.[1]).toMatch(/-webkit-app-region:\s*drag/)
  })

  it('matches TickTick’s near-balanced focus split pane', () => {
    const focusLayouts = [...css.matchAll(/\.focus-view \.focus-layout\s*\{([^}]*)\}/gs)]
    const focusClocks = [...css.matchAll(/\.focus-view \.focus-clock\s*\{([^}]*)\}/gs)]
    expect(focusLayouts.at(-1)?.[1]).toMatch(/grid-template-columns:\s*minmax\(0,\s*1\.14fr\)\s+minmax\(480px,\s*1fr\)/)
    expect(focusClocks.at(-1)?.[1]).toMatch(/transform:\s*translateX\(0\)/)
  })

  it('keeps TickTick focus controls in the timer pane while overview reaches the top edge', () => {
    const focusHeaders = [...css.matchAll(/\.focus-view \.focus-header\s*\{([^}]*)\}/gs)]
    const focusStats = [...css.matchAll(/\.focus-view \.focus-stats-card\s*\{([^}]*)\}/gs)]
    const focusSetupDisclosures = [...css.matchAll(/\.focus-setup-disclosure\s*\{([^}]*)\}/gs)]

    expect(focusHeaders.at(-1)?.[1]).toMatch(/grid-template-columns:\s*minmax\(0,\s*1\.14fr\)\s+minmax\(480px,\s*1fr\)/)
    expect(focusStats.at(-1)?.[1]).toMatch(/margin-top:\s*-68px/)
    expect(focusSetupDisclosures.at(-1)?.[1]).toMatch(/margin-top:\s*92px/)
  })

  it('keeps the focus title inset from the 50px activity rail', () => {
    const focusTitles = [...css.matchAll(/\.focus-view \.focus-header h1\s*\{([^}]*)\}/gs)]
    expect(focusTitles.at(-1)?.[1] ?? '').toMatch(/margin-left:\s*22px/)
  })

  it('renders TickTick’s focus-record empty state with an inline add control', () => {
    const recordHeadings = [...css.matchAll(/\.focus-records-heading\s*\{([^}]*)\}/gs)]
    const emptyStates = [...css.matchAll(/\.focus-record-empty\s*\{([^}]*)\}/gs)]
    const emptyArt = [...css.matchAll(/\.focus-record-empty-art\s*\{([^}]*)\}/gs)]

    expect(recordHeadings.at(-1)?.[1] ?? '').toMatch(/justify-content:\s*space-between/)
    expect(emptyStates.at(-1)?.[1] ?? '').toMatch(/place-items:\s*center/)
    expect(emptyArt.at(-1)?.[1] ?? '').toMatch(/width:\s*150px/)
  })

  it('keeps the selected empty-habit date in a compact pink day card', () => {
    const habitControls = [...css.matchAll(/\.habits-view button\s*\{([^}]*)\}/gs)]
    const weekButtons = [...css.matchAll(/\.ticktick-habit-week > button\s*\{([^}]*)\}/gs)]
    const selectedDays = [...css.matchAll(/\.ticktick-habit-week \.today\s*\{([^}]*)\}/gs)]
    const selectedDateRows = [...css.matchAll(/\.ticktick-habit-selected-date\s*\{([^}]*)\}/gs)]

    expect(habitControls.at(-1)?.[1] ?? '').toMatch(/-webkit-app-region:\s*no-drag/)
    expect(weekButtons.at(-1)?.[1] ?? '').toMatch(/border:\s*0/)
    expect(selectedDays.at(-1)?.[1] ?? '').toMatch(/background:\s*var\(--primary-soft\)/)
    expect(selectedDateRows.at(-1)?.[1] ?? '').toMatch(/font-size:\s*11px/)
  })

  it('keeps the TickTick habit empty artwork close to its explanatory copy', () => {
    const emptyContents = [...css.matchAll(/\.ticktick-habit-empty-content\s*\{([^}]*)\}/gs)]
    const artworkRules = [...css.matchAll(/\.ticktick-habit-artwork\s*\{([^}]*)\}/gs)]

    expect(emptyContents.at(-1)?.[1] ?? '').toMatch(/transform:\s*translateY\(-97px\)/)
    expect(artworkRules.at(-1)?.[1] ?? '').toMatch(/margin-bottom:\s*-26px/)
  })

  it('reserves the detail scrollbar gutter so property rows never shift as content grows', () => {
    const detailScrollRules = [...css.matchAll(/\.detail-scroll\s*\{([^}]*)\}/gs)]
    const detailScroll = detailScrollRules.at(-1)?.[1] ?? ''
    expect(detailScroll).toMatch(/overflow-y:\s*scroll/)
    expect(detailScroll).toMatch(/scrollbar-gutter:\s*stable/)
  })

  it('keeps detail-header actions clear of the fixed Windows control strip', () => {
    const detailHeaderRules = [...css.matchAll(/\.detail-header\s*\{([^}]*)\}/gs)]
    const detailHeader = detailHeaderRules.at(-1)?.[1] ?? ''

    expect(detailHeader).toMatch(/padding-right:\s*calc\(var\(--window-controls-width\)\s*\+\s*10px\)/)
  })

  it('keeps task-menu action glyphs left-aligned while reserving the far edge for real submenu chevrons', () => {
    expect(css).toMatch(/\.task-menu-section\s*>\s*button\s*>\s*svg:not\(:only-child\):last-child\s*\{[^}]*margin-left:\s*auto/s)
    expect(css).not.toMatch(/\.task-menu-section\s*>\s*button\s*>\s*svg:last-child\s*\{[^}]*margin-left:\s*auto/s)
  })

  it('uses TickTick’s centered 780px settings dialog without a thick outer frame', () => {
    const settingsLayers = [...css.matchAll(/\.settings-layer\s*\{([^}]*)\}/gs)]
    const settingsDialogs = [...css.matchAll(/\.settings-dialog\s*\{([^}]*)\}/gs)]
    expect(settingsLayers.at(-1)?.[1]).toMatch(/padding:\s*50px\s+0/)
    expect(settingsDialogs.at(-1)?.[1]).toMatch(/width:\s*min\(780px,\s*calc\(100vw\s*-\s*40px\)\)/)
    expect(settingsDialogs.at(-1)?.[1]).toMatch(/height:\s*min\(680px,\s*calc\(100vh\s*-\s*100px\)\)/)
    expect(settingsDialogs.at(-1)?.[1]).toMatch(/grid-template-columns:\s*200px\s+minmax\(0,\s*1fr\)/)
  })

  it('keeps settings typography compact and uses one selection outline', () => {
    const navHeadings = [...css.matchAll(/\.settings-nav h2\s*\{([^}]*)\}/gs)]
    const navButtons = [...css.matchAll(/\.settings-nav button\s*\{([^}]*)\}/gs)]
    const pageHeadings = [...css.matchAll(/\.settings-page > header h3\s*\{([^}]*)\}/gs)]
    const interfaceChoices = [...css.matchAll(/\.interface-style-options > button\s*\{([^}]*)\}/gs)]
    const activeInterfaceChoices = [...css.matchAll(/\.interface-style-options > button\.active\s*\{([^}]*)\}/gs)]

    expect(navHeadings.some((rule) => /font-size:\s*20px/.test(rule[1]))).toBe(true)
    expect(navButtons.some((rule) => /font-size:\s*14px/.test(rule[1]))).toBe(true)
    expect(pageHeadings.some((rule) => /font-size:\s*20px/.test(rule[1]))).toBe(true)
    expect(interfaceChoices.at(-1)?.[1]).toMatch(/min-height:\s*88px/)
    expect(activeInterfaceChoices.at(-1)?.[1]).toMatch(/box-shadow:\s*inset\s+0\s+0\s+0\s+1px\s+var\(--primary\)/)
    expect(activeInterfaceChoices.at(-1)?.[1]).not.toMatch(/0\s+0\s+0\s+2px/)
  })

  it('keeps task-workspace page titles at TickTick’s compact 20px scale', () => {
    const workspaceHeadings = [...css.matchAll(/\.list-header h1,\s*\.feature-header h1\s*\{([^}]*)\}/gs)]

    expect(workspaceHeadings.at(-1)?.[1]).toMatch(/font-size:\s*20px/)
  })

  it('uses fixed-size TickTick theme swatches instead of stretching them across the settings page', () => {
    const paletteRules = [...css.matchAll(/\.color-theme-palette\s*\{([^}]*)\}/gs)]
    const swatchRules = [...css.matchAll(/\.color-theme-palette button > span,\s*\.color-theme-palette label > span\s*\{([^}]*)\}/gs)]

    expect(paletteRules.at(-1)?.[1]).toMatch(/grid-template-columns:\s*repeat\(8,\s*53px\)/)
    expect(swatchRules.at(-1)?.[1]).toMatch(/width:\s*53px/)
    expect(swatchRules.at(-1)?.[1]).toMatch(/height:\s*53px/)
  })

  it('keeps TickTick display choices compact with restrained borders', () => {
    const displayCards = [...css.matchAll(/\.appearance-settings-page \.display-option-grid > button\s*\{([^}]*)\}/gs)]
    const displayLabels = [...css.matchAll(/\.appearance-settings-page \.display-option-grid > button strong\s*\{([^}]*)\}/gs)]

    expect(displayCards.at(-1)?.[1]).toMatch(/min-height:\s*49px/)
    expect(displayCards.at(-1)?.[1]).toMatch(/border:\s*1px\s+solid\s+#eef0f3/)
    expect(displayLabels.at(-1)?.[1]).toMatch(/font-size:\s*11px/)
  })

  it('renders settings dropdown values as borderless inline controls', () => {
    const settingSelects = [...css.matchAll(/\.settings-dialog \.settings-card > select\s*\{([^}]*)\}/gs)]

    expect(settingSelects.at(-1)?.[1]).toMatch(/border:\s*0/)
    expect(settingSelects.at(-1)?.[1]).toMatch(/background:\s*transparent/)
    expect(settingSelects.at(-1)?.[1]).toMatch(/text-align:\s*right/)
  })

  it('matches TickTick more-settings compact language and defaults geometry', () => {
    const languageRows = [...css.matchAll(/\.more-language-row\s*\{([^}]*)\}/gs)]
    const recognitionHeadings = [...css.matchAll(/\.task-title-recognition > h4\s*\{([^}]*)\}/gs)]
    const defaultRows = [...css.matchAll(/\.task-defaults-surface \.settings-card\s*\{([^}]*)\}/gs)]

    expect(languageRows.at(-1)?.[1]).toMatch(/height:\s*52px/)
    expect(recognitionHeadings.at(-1)?.[1]).toMatch(/font-size:\s*16px/)
    expect(defaultRows.some((rule) => /min-height:\s*40px/.test(rule[1]))).toBe(true)
  })

  it('keeps the entire TickTick-style settings surface on the active dark palette', () => {
    const darkNavRules = [...css.matchAll(/:root\[data-theme="dark"\]\s+\.settings-nav\s*\{([^}]*)\}/gs)]
    expect(darkNavRules.at(-1)?.[1]).toMatch(/background:\s*var\(--surface-muted\)/)
    expect(css).toMatch(/:root\[data-theme="dark"\]\s+\.more-language-row,\s*:root\[data-theme="dark"\]\s+\.task-title-recognition-card,\s*:root\[data-theme="dark"\]\s+\.task-defaults-surface\s+\.settings-card\s*\{[^}]*background:\s*var\(--surface-muted\)/s)
    const darkQuickAddRules = [...css.matchAll(/:root\[data-theme="dark"\]\s+\.quick-add\s*\{([^}]*)\}/gs)]
    expect(darkQuickAddRules.at(-1)?.[1]).toMatch(/background:\s*var\(--surface-muted\)/)
  })

  it('derives every navigation surface from the selected appearance colour', () => {
    const rootPaletteRules = [...css.matchAll(/:root\s*\{([^}]*)\}/gs)]
    const rootPalette = rootPaletteRules.at(-1)?.[1] ?? ''
    expect(rootPalette).toMatch(/--activity-rail-background:\s*var\(--primary\)/)
    expect(rootPalette).toMatch(/--sidebar-background:\s*color-mix\(in srgb, var\(--primary\) 14%, var\(--surface\)\)/)
    expect(rootPalette).toMatch(/--sidebar-active-background:\s*color-mix\(in srgb, var\(--primary\) 27%, var\(--surface\)\)/)
    const finalRailRules = [...css.matchAll(/\.activity-rail,\s*\.quadrant-mode \.activity-rail\s*\{([^}]*)\}/gs)]
    expect(finalRailRules.at(-1)?.[1]).toMatch(/background:\s*var\(--activity-rail-background\)/)
    const sidebarRules = [...css.matchAll(/\.sidebar\s*\{([^}]*)\}/gs)]
    expect(sidebarRules.some((rule) => /background:\s*var\(--sidebar-background\)/.test(rule[1]))).toBe(true)
  })

  it('carries the selected appearance accent through task focus and date controls', () => {
    const quickAddFocusRules = [...css.matchAll(/\.quick-add:focus-within,\s*\.quick-add\.is-editing\s*\{([^}]*)\}/gs)]
    const taskDateRules = [...css.matchAll(/\.date-meta\s*\{([^}]*)\}/gs)]
    const scheduleSelectedRules = [...css.matchAll(/\.schedule-days button\.selected::before\s*\{([^}]*)\}/gs)]

    expect(quickAddFocusRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
    expect(taskDateRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
    expect(scheduleSelectedRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
  })

  it('uses the appearance accent throughout the task scheduling flow', () => {
    const selectors = [
      '.quick-schedule .quick-date.has-value',
      '.schedule-trigger-quick.has-value',
      '.schedule-endpoint.active > button',
      '.schedule-all-day input:checked + i',
      '.schedule-days button.today',
      '.schedule-time-toggle > span.active',
      '.schedule-confirm',
    ]

    for (const selector of selectors) {
      const escapedSelector = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
      const rules = [...css.matchAll(new RegExp(`${escapedSelector}\\s*\\{([^}]*)\\}`, 'gs'))]
      expect(rules.at(-1)?.[1], selector).toMatch(/var\(--primary\)/)
    }
  })

  it('uses the selected appearance colour across all module-rail glyphs', () => {
    const themedActiveRules = [...css.matchAll(/:root\[data-color-theme\]\s+\.activity-button\.active\s*\{([^}]*)\}/gs)]
    const baseTaskIconRules = [...css.matchAll(/:root\s+\.activity-button\.activity-tasks\.active\s+\.activity-button-icon\s*\{([^}]*)\}/gs)]
    const themedTaskIconRules = [...css.matchAll(/:root\[data-color-theme\]\s+\.activity-button\.activity-tasks\.active\s+\.activity-button-icon\s*\{([^}]*)\}/gs)]
    const themedGlyphRules = [...css.matchAll(/:root\[data-color-theme\]\s+\.activity-button,\s*:root\[data-color-theme\]\s+\.quadrant-mode\s+\.activity-button\s*\{([^}]*)\}/gs)]
    const themedHoverRules = [...css.matchAll(/:root\[data-color-theme\]\s+\.activity-button:hover\s*\{([^}]*)\}/gs)]

    expect(themedGlyphRules.at(-1)?.[1]).toMatch(/color:\s*rgb\(255\s+255\s+255\s*\/\s*60%\)/)
    expect(themedActiveRules.at(-1)?.[1]).toMatch(/color:\s*#fff/i)
    expect(baseTaskIconRules.at(-1)?.[1]).toMatch(/background:\s*transparent/i)
    expect(baseTaskIconRules.at(-1)?.[1]).toMatch(/color:\s*var\(--primary\)/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/color:\s*#fff/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/--task-glyph-fill:\s*#fff/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/--task-glyph-check:\s*var\(--activity-rail-background\)/)
    expect(themedHoverRules.at(-1)?.[1]).toMatch(/background:\s*rgb\(255\s+255\s+255\s*\/\s*15%\)/)
  })

  it('applies every appearance palette to calendar task cards', () => {
    const themedCalendarRules = [...css.matchAll(/:root\[data-color-theme\]\s+\.calendar-content \.fc \.fc-event\.calendar-task\s*\{([^}]*)\}/gs)]
    const themedCalendar = themedCalendarRules.at(-1)?.[1] ?? ''
    expect(themedCalendar).toMatch(/--calendar-event-color:\s*var\(--primary\)\s*!important/)
    expect(themedCalendar).toMatch(/--calendar-event-bg:/)
  })

  it('matches TickTick’s compact tag-creation dialog geometry', () => {
    const dialogs = [...css.matchAll(/\.tag-create-dialog\s*\{([^}]*)\}/gs)]
    const nameFields = [...css.matchAll(/\.tag-create-name\s*\{([^}]*)\}/gs)]
    const dialog = dialogs.find((rule) => /width:/.test(rule[1]))?.[1] ?? ''
    expect(dialog).toMatch(/width:\s*min\(400px,\s*calc\(100vw\s*-\s*48px\)\)/)
    expect(dialog).toMatch(/padding:\s*23px\s+24px\s+17px/)
    expect(dialog).toMatch(/border-radius:\s*18px/)
    expect(nameFields.at(-1)?.[1]).toMatch(/height:\s*40px/)
  })

  it('starts the Eisenhower matrix at the TickTick workspace baseline', () => {
    const quadrantHeaders = [...css.matchAll(/\.quadrant-header\s*\{([^}]*)\}/gs)]
    const quadrantGrids = [...css.matchAll(/\.quadrant-grid\s*\{([^}]*)\}/gs)]
    const header = quadrantHeaders.at(-1)?.[1] ?? ''
    const grid = quadrantGrids.at(-1)?.[1] ?? ''

    expect(header).toMatch(/height:\s*0/)
    expect(grid).toMatch(/height:\s*100%/)
  })
})
