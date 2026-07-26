import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

const css = readFileSync(resolve(process.cwd(), 'src/renderer/styles.css'), 'utf8')

describe('desktop layer and semantic color contracts', () => {
  it('reveals scrollbars only while their scrollable region is hovered', () => {
    expect(css).toMatch(/\*\s*\{[^}]*scrollbar-color:\s*transparent\s+transparent/)
    expect(css).toMatch(/\*:hover\s*\{[^}]*scrollbar-color:\s*var\(--border-strong\)\s+transparent/)
    expect(css).toMatch(/::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*transparent/)
    expect(css).toMatch(/\*:hover::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*var\(--border-strong\)/)
  })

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

  it('keeps the calendar source navigator visible at the 960px desktop comparison width', () => {
    expect(css).toMatch(/@media \(max-width: 600px\)\s*\{\s*\.calendar-side-panel\s*\{\s*display:\s*none/s)
    expect(css).not.toMatch(/@media \(max-width: 959px\)\s*\{\s*\.calendar-side-panel\s*\{\s*display:\s*none/s)
  })

  it('keeps task navigation docked at the 960px desktop comparison width', () => {
    expect(css).toMatch(/@media \(max-width: 600px\)\s*\{[\s\S]*?\.sidebar\s*\{\s*position:\s*fixed/s)
    expect(css).not.toMatch(/@media \(max-width: 959px\)\s*\{[\s\S]*?\.sidebar\s*\{\s*position:\s*fixed/s)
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
    const defaultTitlebar = defaultTitlebars.find((rule) => /position:\s*fixed/.test(rule[1]))?.[1] ?? ''
    const immersiveTitlebars = [...css.matchAll(/\.quadrant-mode \.titlebar-immersive\s*\{([^}]*)\}/gs)]
    expect(defaultTitlebar).toMatch(/position:\s*fixed/)
    expect(defaultTitlebar).toMatch(/top:\s*0/)
    expect(defaultTitlebar).toMatch(/right:\s*0/)
    expect(defaultTitlebar).toMatch(/z-index:\s*var\(--z-window-controls\)/)
    expect(immersiveTitlebars.at(-1)?.[1]).toMatch(/z-index:\s*var\(--z-window-controls\)/)
  })

  it('dims the fixed window controls while the settings overlay is open', () => {
    const settingsControlRules = [...css.matchAll(/body:has\(\.settings-layer\)\s+\.titlebar:not\(\.titlebar-immersive\)\s+\.window-controls\s*\{([^}]*)\}/gs)]

    expect(settingsControlRules.at(-1)?.[1]).toMatch(/background:\s*transparent/)
  })

  it('keeps color surfaces flush with the window top while insetting controls', () => {
    expect(css).toMatch(/--window-content-top-inset:\s*20px/)
    expect(css).toMatch(/\.workspace\s*\{[^}]*padding-top:\s*0/s)
    expect(css).toMatch(/\.activity-rail\s*\{[^}]*padding-top:\s*18px/s)
    expect(css).toMatch(/\.sidebar-scroll\s*\{[^}]*margin-top:\s*35px/s)
    expect(css).toMatch(/\.sidebar-scroll\s*\{[^}]*padding-top:\s*0/s)
    expect(css).toMatch(/\.main-content\s*>\s*\.list-pane\s*\{[^}]*padding-top:\s*var\(--window-content-top-inset\)/s)
    expect(css).toMatch(/\.list-header\s*\{[^}]*height:\s*70px/s)
    expect(css).toMatch(/\.detail-panel\s*\{[^}]*top:\s*0/s)
    expect(css).toMatch(/\.detail-header\s*\{[^}]*margin-top:\s*var\(--window-content-top-inset\)[^}]*height:\s*70px/s)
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

  it('keeps the desktop sidebar detail in the workspace flow and preserves a narrow-screen drawer', () => {
    const detailLayout = css.split('/* Desktop task detail split layout */').at(-1) ?? ''

    expect(detailLayout).toMatch(/@media \(min-width: 1180px\)[\s\S]*\.workspace > \.detail-panel:not\(\.detail-modal\)\s*\{[^}]*position:\s*relative[^}]*flex:\s*0 0 var\(--detail-width\)[^}]*transform:\s*none/s)
    expect(detailLayout).toMatch(/\.workspace--task-detail-open > \.main-content\.task-pane-resizable\s*\{[^}]*flex:\s*1 1 0[^}]*width:\s*auto/s)
    expect(detailLayout).toMatch(/\.workspace--task-detail-open > \.main-content\.task-pane-resizable > \.list-pane\s*\{[^}]*width:\s*min\(var\(--task-pane-width,\s*504px\),\s*100%\)/s)
    expect(detailLayout).toMatch(/\.workspace--task-detail-open > \.detail-panel:not\(\.detail-modal\)\s*\{[^}]*width:\s*min\(var\(--detail-width[^}]*flex:\s*0 1 min\(var\(--detail-width/s)
    expect(detailLayout).toMatch(/@media \(min-width: 1180px\)[\s\S]*\.workspace > \.detail-scrim:not\(\.detail-modal-scrim\)\s*\{[^}]*display:\s*none/s)
    expect(detailLayout).toMatch(/@media \(max-width: 1179px\)[\s\S]*\.workspace > \.detail-panel:not\(\.detail-modal\)\s*\{[^}]*position:\s*absolute/s)
  })

  it('keeps the quadrant task modal compact and centered during its entrance', () => {
    const quadrantModal = [...css.matchAll(/\.quadrant-mode \.detail-panel\.detail-modal\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(quadrantModal).toMatch(/width:\s*min\(480px,\s*calc\(100vw\s*-\s*48px\)\)/)
    expect(quadrantModal).toMatch(/height:\s*min\(420px,\s*calc\(100vh\s*-\s*80px\)\)/)
    expect(css).toMatch(/@keyframes modal-in\s*\{\s*from\s*\{[^}]*transform:\s*translate\(50%,\s*-50%\)\s+translateY\(-8px\)\s+scale\(\.985\)[^}]*\}\s*to\s*\{[^}]*transform:\s*translate\(50%,\s*-50%\)/s)
  })

  it('keeps image-theme navigation sharp', () => {
    const imageNavigation = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.activity-rail,\s*:root\[data-theme-source="image"\]\s+\.sidebar\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(imageNavigation).toMatch(/backdrop-filter:\s*none/)
  })

  it('keeps the settings entrance centered', () => {
    const settingsDialogs = [...css.matchAll(/\.settings-dialog\s*\{([^}]*)\}/gs)]

    expect(settingsDialogs.some((rule) => /animation:\s*settings-dialog-in\s+180ms\s+var\(--ease\)/.test(rule[1]))).toBe(true)
    expect(css).toMatch(/@keyframes settings-dialog-in\s*\{\s*from\s*\{[^}]*transform:\s*translateY\(-8px\)\s+scale\(\.985\)[^}]*\}\s*to\s*\{[^}]*transform:\s*none/s)
  })

  it('opens a compact 480 by 420 task composer above the four-quadrant matrix', () => {
    const layers = [...css.matchAll(/\.quadrant-create-layer\s*\{([^}]*)\}/gs)]
    const dialogs = [...css.matchAll(/\.quadrant-create-dialog\s*\{([^}]*)\}/gs)]
    const toolbars = [...css.matchAll(/\.quadrant-create-toolbar\s*\{([^}]*)\}/gs)]
    const editor = [...css.matchAll(/\.quadrant-create-editor\s*\{([^}]*)\}/gs)]
    const layer = layers.find((rule) => /position:\s*fixed/.test(rule[1]))?.[1] ?? ''
    const dialog = dialogs.find((rule) => /width:\s*min\(480px/.test(rule[1]))?.[1] ?? ''

    expect(layer).toMatch(/position:\s*fixed/)
    expect(layer).toMatch(/z-index:\s*calc\(var\(--z-modal\)\s*\+\s*2\)/)
    expect(layer).toMatch(/place-items:\s*center/)
    expect(dialog).toMatch(/width:\s*min\(480px,\s*calc\(100vw\s*-\s*48px\)\)/)
    expect(dialog).toMatch(/height:\s*min\(420px,\s*calc\(100vh\s*-\s*64px\)\)/)
    expect(dialog).toMatch(/border-radius:\s*17px/)
    expect(toolbars.find((rule) => /min-height:\s*62px/.test(rule[1]))?.[1]).toMatch(/min-height:\s*62px/)
    expect(editor.find((rule) => /flex:\s*1/.test(rule[1]))?.[1]).toMatch(/flex:\s*1/)
    expect(css).toMatch(/\.quadrant-create-priority\s*\{[^}]*cursor|\.quadrant-create-priority\s*\{[^}]*width:\s*34px/s)
    expect(css).toMatch(/\.floating-menu\.quadrant-create-more-menu\s*,?[^\{]*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*3\)/s)
    expect(css).toMatch(/body:has\(\.quadrant-create-layer\)[^{]*\.floating-menu\.schedule-popover\s*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*3\)/s)
  })

  it('uses TickTick’s compact detail rhythm: a shared 48px toolbar, short title runway, immediate child-task flow, 45px property rows, and 56px action bar', () => {
    const tickTickDetail = css.split('/* TickTick task detail refinement */').at(-1) ?? ''

    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s*\{[^}]*background:\s*var\(--surface\)/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-header\s*\{[^}]*height:\s*48px[^}]*min-height:\s*48px[^}]*border-bottom:\s*1px solid var\(--border\)/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-scroll\s*\{[^}]*padding:\s*7px\s+26px\s+18px/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-title-input\s*\{[^}]*min-height:\s*40px/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.rich-editor--compact\s*\{[^}]*min-height:\s*92px/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.rich-editor--compact\s+\.rich-editor-content\s*\{[^}]*min-height:\s*82px/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-footer\s*>\s*\.detail-footer-list\s*\{[^}]*border:\s*0\s*!important[^}]*background:\s*transparent\s*!important/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-properties\s*\{[^}]*border-top:\s*1px solid var\(--border\)[^}]*border-bottom:\s*1px solid var\(--border\)/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-properties\s+\.property-row\s*\{[^}]*min-height:\s*45px/s)
    expect(tickTickDetail).toMatch(/\.detail-panel--ticktick\s+\.detail-footer\s*\{[^}]*min-height:\s*56px[^}]*border-top:\s*1px solid var\(--border\)/s)
  })

  it('keeps icon-free more-menu labels in a full-width text column', () => {
    const rows = [...css.matchAll(/\.preference-menu-row\s*\{([^}]*)\}/gs)]
    const row = rows.at(-1)?.[1] ?? ''

    expect(row).toMatch(/display:\s*flex/)
    expect(row).toMatch(/justify-content:\s*flex-start/)
    expect(css).toMatch(/\.preference-menu-row\s*>\s*span\s*\{[^}]*flex:\s*1/s)
  })

  it('pins board and timeline controls to the workspace edge while list controls follow the center pane', () => {
    const taskControls = [...css.matchAll(/\.task-view-controls\s*\{([^}]*)\}/gs)]
    const desktopControls = taskControls.find((rule) => /right:\s*16px/.test(rule[1]))?.[1] ?? ''
    const listControls = [...css.matchAll(/\.task-view-controls\.list-layout-controls\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(desktopControls).toMatch(/right:\s*16px/)
    expect(desktopControls).toMatch(/left:\s*auto/)
    expect(desktopControls).toMatch(/top:\s*28px/)
    expect(listControls).toMatch(/right:\s*auto/)
    expect(listControls).toMatch(/left:\s*min\(428px,\s*calc\(100%\s*-\s*76px\)\)/)
  })

  it('uses the measured 504px TickTick task-list center pane', () => {
    const listPaneRules = [...css.matchAll(/\.main-content\.structured-view > \.list-pane\s*\{([^}]*)\}/gs)]
    const listPane = listPaneRules.at(-1)?.[1] ?? ''

    expect(listPane).toMatch(/width:\s*min\(504px,\s*100%\)/)
  })

  it('keeps TickTick-style add rows and task rules inside the measured end gutter', () => {
    const quickAdd = [...css.matchAll(/\.main-content\.structured-view\s+\.quick-add\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const scroll = [...css.matchAll(/\.main-content\.structured-view\s+\.item-scroll\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(quickAdd).toMatch(/margin:\s*6px\s+20px\s+8px/)
    expect(scroll).toMatch(/padding:\s*0\s+20px\s+14px/)
  })

  it('keeps the default blue theme sidebar selection neutral for lists and tags', () => {
    const defaultBlueShell = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const selectedSidebarRows = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.nav-item\.active,\s*:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.list-nav-row\.active,\s*:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.tag-nav-row\.active,\s*:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.folder-heading\.active\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(defaultBlueShell).toMatch(/--sidebar-background:\s*#fff(?:fff)?/i)
    expect(defaultBlueShell).toMatch(/--sidebar-active-background:\s*#efefef/i)
    expect(selectedSidebarRows).toMatch(/background:\s*var\(--sidebar-active-background\)/)
    expect(selectedSidebarRows).toMatch(/color:\s*var\(--sidebar-active-color\)/)
  })

  it('preserves the measured TickTick board card width outside the scrollbar gutter', () => {
    const columns = [...css.matchAll(/\.board-columns\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const column = [...css.matchAll(/\.board-column\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const items = [...css.matchAll(/\.board-items\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const groups = [...css.matchAll(/\.board-task-group\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(columns).toMatch(/gap:\s*12px/)
    expect(column).toMatch(/width:\s*270px/)
    expect(items).toMatch(/width:\s*270px/)
    expect(items).toMatch(/scrollbar-color:\s*transparent\s+transparent/)
    expect(items).toMatch(/scrollbar-gutter:\s*stable/)
    expect(groups).toMatch(/width:\s*258px/)
    expect(css).toMatch(/\.board-items::-webkit-scrollbar\s*\{[^}]*width:\s*6px/s)
    expect(css).toMatch(/\.board-items:hover::-webkit-scrollbar-thumb\s*\{[^}]*background:\s*color-mix/s)
  })

  it('keeps board move-menu icons adjacent to their labels', () => {
    expect(css).toMatch(/\.board-section-move-menu button > span:not\(\.list-semantic-icon\)\s*\{[^}]*flex:\s*1/s)
    expect(css).not.toMatch(/\.board-section-move-menu button > span\s*\{[^}]*flex:\s*1/s)
  })

  it('does not compress a completed-only board heading as the last button', () => {
    expect(css).toMatch(/\.board-task-group-header > button \+ button\s*\{[^}]*width:\s*28px/s)
    expect(css).not.toMatch(/\.board-task-group-header > button:last-child\s*\{[^}]*width:\s*28px/s)
  })

  it('aligns task navigation and structured surfaces to the measured TickTick top inset', () => {
    const sidebarScroll = [...css.matchAll(/\.sidebar-scroll\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const navItem = [...css.matchAll(/\.nav-item\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const structured = [...css.matchAll(/\.main-content\.structured-view > \.list-pane,\s*\.main-content\.structured-view > \.board-view,\s*\.main-content\.structured-view > \.timeline-view\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(sidebarScroll).toMatch(/margin-top:\s*27px/)
    expect(sidebarScroll).toMatch(/padding-left:\s*9px/)
    expect(navItem).toMatch(/height:\s*38px/)
    expect(structured).toMatch(/padding-top:\s*12px/)
  })

  it('aligns the timeline chrome to the measured 62, 99, and 126px baselines', () => {
    const headerRules = [...css.matchAll(/\.ticktick-timeline \.timeline-list-header\s*\{([^}]*)\}/gs)]
    const header = headerRules.at(-1)?.[1] ?? ''
    const monthRules = [...css.matchAll(/\.timeline-month-strip\s*\{([^}]*)\}/gs)]
    const dateRules = [...css.matchAll(/\.timeline-date-strip\s*\{([^}]*)\}/gs)]
    const timelineControls = [...css.matchAll(/\.task-view-controls\.timeline-layout-controls\s*\{([^}]*)\}/gs)]
    const timelinePopovers = [...css.matchAll(/\.task-view-controls\.timeline-layout-controls \.preference-popover\s*\{([^}]*)\}/gs)]

    expect(header).toMatch(/height:\s*42px/)
    expect(header).toMatch(/min-height:\s*42px/)
    expect(header).toMatch(/padding-left:\s*21px/)
    expect(monthRules.at(-1)?.[1]).toMatch(/height:\s*37px/)
    expect(dateRules.at(-1)?.[1]).toMatch(/height:\s*27px/)
    expect(timelineControls.at(-1)?.[1]).toMatch(/top:\s*calc\(var\(--window-content-top-inset\) \+ 8px\)/)
    expect(timelinePopovers.at(-1)?.[1]).toMatch(/top:\s*28px/)
  })

  it('keeps week-density task titles readable above the date marker', () => {
    expect(css).toMatch(/\.timeline-task-pill\s*\{[^}]*position:\s*relative[^}]*z-index:\s*1/s)
    expect(css).toMatch(/\.ticktick-timeline\[data-timeline-scale="week"\] \.timeline-task-pill\s*\{[^}]*margin-inline:\s*3px[^}]*padding-inline:\s*6px/s)
    expect(css).toMatch(/\.ticktick-timeline\[data-timeline-scale="week"\] \.timeline-task-pill > span\s*\{[^}]*text-overflow:\s*clip/s)
  })

  it('renders task sort and more controls as unframed icons', () => {
    expect(css).toMatch(/\.task-view-controls \.preference-icon-button\s*\{[^}]*border:\s*0[^}]*background:\s*transparent/s)
    expect(css).toMatch(/\.task-view-controls \.view-preference-options\.is-open > \.preference-icon-button\s*\{\s*background:\s*transparent/s)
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

  it('keeps the default white focus chrome continuous and matches TickTick’s mode switcher', () => {
    const whiteThemeFocusTabs = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-header\s+\.focus-mode-tabs\s*\{([^}]*)\}/gs)]
    const whiteThemeFocusTabButtons = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-header\s+\.focus-mode-tabs\s+button\s*\{([^}]*)\}/gs)]
    const whiteThemeActiveFocusTabs = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-header\s+\.focus-mode-tabs\s+button\.active\s*\{([^}]*)\}/gs)]
    const whiteThemeFocusLayouts = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-layout\s*\{([^}]*)\}/gs)]
    const whiteThemeFocusOffsets = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-header\s+h1,[\s\S]*?\{([^}]*)\}/gs)]

    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view,\s*:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.habits-layout[\s\S]*?\{\s*background:\s*#FAFAFA/s)
    expect(whiteThemeFocusOffsets.at(-1)?.[1]).toMatch(/transform:\s*translateY\(14px\)/)
    expect(whiteThemeFocusTabs.at(-1)?.[1]).toMatch(/border-radius:\s*17px/)
    expect(whiteThemeFocusTabs.at(-1)?.[1]).toMatch(/background:\s*#F1F1F1/i)
    expect(whiteThemeFocusTabButtons.at(-1)?.[1]).toMatch(/padding:\s*0\s+20px/)
    expect(whiteThemeFocusTabButtons.at(-1)?.[1]).toMatch(/font-size:\s*14px/)
    expect(whiteThemeActiveFocusTabs.at(-1)?.[1]).toMatch(/background:\s*#FFFFFF/i)
    expect(whiteThemeActiveFocusTabs.at(-1)?.[1]).toMatch(/color:\s*var\(--text-secondary\)/)
    expect(whiteThemeFocusLayouts.at(-1)?.[1]).toMatch(/border-top:\s*0/)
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

    expect(detailHeaderRules.some(([, rule]) => /padding-right:\s*calc\(var\(--window-controls-width\)\s*\+\s*10px\)/.test(rule))).toBe(true)
  })

  it('uses a non-overlapping settings header row and a dedicated appearance pane scrollport', () => {
    const settingsContentRules = [...css.matchAll(/\.settings-content\s*\{([^}]*)\}/gs)]
    const settingsScrollRules = [...css.matchAll(/\.settings-scroll\s*\{([^}]*)\}/gs)]
    const appearanceScrollRules = [...css.matchAll(/\.settings-scroll\.settings-scroll-appearance\s*\{([^}]*)\}/gs)]
    const appearancePaneRules = [...css.matchAll(/\.settings-scroll-appearance\s+\.appearance-pane\s*\{([^}]*)\}/gs)]

    expect(settingsContentRules.at(-1)?.[1] ?? '').toMatch(/grid-template-rows:\s*56px\s+minmax\(0,\s*1fr\)/)
    expect(settingsScrollRules.at(-1)?.[1] ?? '').toMatch(/height:\s*auto/)
    expect(settingsScrollRules.at(-1)?.[1] ?? '').toMatch(/margin-top:\s*0/)
    expect(appearanceScrollRules.at(-1)?.[1] ?? '').toMatch(/overflow:\s*hidden/)
    expect(appearancePaneRules.at(-1)?.[1] ?? '').toMatch(/overflow-y:\s*auto/)
  })

  it('keeps the detail close control compact and square', () => {
    const detailCloseRules = [...css.matchAll(/\.detail-header\s+\.detail-close\s*\{([^}]*)\}/gs)]
    const detailClose = detailCloseRules.at(-1)?.[1] ?? ''

    expect(detailClose).toMatch(/width:\s*32px/)
    expect(detailClose).toMatch(/height:\s*32px/)
    expect(detailClose).toMatch(/align-self:\s*center/)
    expect(detailClose).toMatch(/-webkit-app-region:\s*no-drag/)
  })

  it('opens grouping and sorting choices below the parent popover', () => {
    expect(css).toMatch(/\.preference-choice-row\s*\{[^}]*min-height:\s*44px/s)
    expect(css).toMatch(/\.preference-submenu\s*\{[^}]*position:\s*absolute/s)
    expect(css).toMatch(/\.preference-submenu\s*\{[^}]*border-radius:\s*16px/s)
    expect(css).toMatch(/\.direct-sort-popover \.preference-submenu\s*\{[^}]*top:\s*calc\(100%\s*\+\s*6px\)[^}]*right:\s*0/s)
  })

  it('keeps task-menu action glyphs left-aligned while reserving the far edge for real submenu chevrons', () => {
    expect(css).toMatch(/\.task-menu-section\s*>\s*button\s*>\s*svg:not\(:only-child\):last-child\s*\{[^}]*margin-left:\s*auto/s)
    expect(css).not.toMatch(/\.task-menu-section\s*>\s*button\s*>\s*svg:last-child\s*\{[^}]*margin-left:\s*auto/s)
  })

  it('uses strong action text and quieter utility labels in the TickTick-style task menu', () => {
    const actionRules = [...css.matchAll(/\.task-menu-section\s*>\s*button,\s*\.task-submenu-list\s*>\s*button\s*\{([^}]*)\}/gs)]
    const dateHeadingRules = [...css.matchAll(/(?:^|\n)\.task-menu-date-heading\s*\{([^}]*)\}/gs)]
    const priorityHeadingRules = [...css.matchAll(/(?:^|\n)\.priority-menu-section\s*>\s*span\s*\{([^}]*)\}/gs)]

    expect(actionRules.at(-1)?.[1]).toMatch(/color:\s*var\(--text\)/)
    expect(actionRules.at(-1)?.[1]).toMatch(/font-size:\s*14px/)
    expect(actionRules.at(-1)?.[1]).toMatch(/font-weight:\s*400/)
    expect(dateHeadingRules.at(-1)?.[1]).toMatch(/color:\s*var\(--text-muted\)/)
    expect(dateHeadingRules.at(-1)?.[1]).toMatch(/font-size:\s*12px/)
    expect(priorityHeadingRules.at(-1)?.[1]).toMatch(/color:\s*var\(--text-muted\)/)
    expect(priorityHeadingRules.at(-1)?.[1]).toMatch(/font-size:\s*12px/)
  })

  it('uses TickTick’s compact rounded task-menu frame', () => {
    const taskMenuRules = [...css.matchAll(/\.task-actions-menu\s*\{([^}]*)\}/gs)]
    const taskMenu = taskMenuRules.at(-1)?.[1] ?? ''

    expect(taskMenu).toMatch(/width:\s*200px/)
    expect(taskMenu).toMatch(/border-radius:\s*12px/)
    expect(taskMenu).toMatch(/box-shadow:\s*0\s+10px\s+28px/)
  })

  it('reserves a stable inline slot for the task menu so it cannot cover the due date', () => {
    const taskMoreRules = [...css.matchAll(/\.task-more\s*\{([^}]*)\}/gs)]
    const taskMore = taskMoreRules.find((rule) => /position:\s*static/.test(rule[1]))?.[1] ?? ''

    expect(taskMore).toMatch(/position:\s*static/)
    expect(taskMore).toMatch(/flex:\s*0\s+0\s+28px/)
    expect(taskMore).toMatch(/opacity:\s*0/)
  })

  it('uses the measured TickTick settings dialog geometry without a thick outer frame', () => {
    const settingsLayers = [...css.matchAll(/\.settings-layer\s*\{([^}]*)\}/gs)]
    const settingsDialogs = [...css.matchAll(/\.settings-dialog\s*\{([^}]*)\}/gs)]
    const desktopLayer = settingsLayers.find((rule) => /padding:\s*50px\s+0/.test(rule[1]))?.[1] ?? ''
    const desktopDialog = settingsDialogs.find((rule) => /width:\s*min\(780px/.test(rule[1]))?.[1] ?? ''

    expect(desktopLayer).toMatch(/padding:\s*50px\s+0/)
    expect(desktopDialog).toMatch(/width:\s*min\(780px,\s*calc\(100vw\s*-\s*40px\)\)/)
    expect(desktopDialog).toMatch(/height:\s*min\(680px,\s*calc\(100vh\s*-\s*100px\)\)/)
    expect(desktopDialog).toMatch(/grid-template-columns:\s*200px\s+minmax\(0,\s*1fr\)/)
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

  it('keeps every task-list grouping heading on one shared typography scale', () => {
    const headingRules = [...css.matchAll(/\.task-group-heading,\s*\.completed-section-heading\s*\{([^}]*)\}/gs)]
    const countRules = [...css.matchAll(/\.task-group-heading small,\s*\.completed-section-heading small\s*\{([^}]*)\}/gs)]
    const heading = headingRules.at(-1)?.[1] ?? ''
    const count = countRules.at(-1)?.[1] ?? ''

    expect(heading).toMatch(/color:\s*var\(--text\)/)
    expect(heading).toMatch(/font-size:\s*14px/)
    expect(heading).toMatch(/font-weight:\s*700/)
    expect(count).toMatch(/color:\s*var\(--text-muted\)/)
    expect(count).toMatch(/font-size:\s*12px/)
    expect(count).toMatch(/font-weight:\s*400/)
    expect(css).not.toMatch(/:root\[data-theme="light"\]\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.task-group-heading\s*\{/)
  })

  it('keeps eight colour theme swatches in each desktop row', () => {
    const paletteRules = [...css.matchAll(/\.color-theme-palette\s*\{([^}]*)\}/gs)]
    const swatchRules = [...css.matchAll(/\.color-theme-palette button > span,\s*\.color-theme-palette label > span\s*\{([^}]*)\}/gs)]

    expect(paletteRules.at(-1)?.[1]).toMatch(/grid-template-columns:\s*repeat\(8,\s*minmax\(0,\s*1fr\)\)/)
    expect(swatchRules.at(-1)?.[1]).toMatch(/width:\s*100%/)
    expect(swatchRules.at(-1)?.[1]).toMatch(/max-width:\s*53px/)
    expect(swatchRules.at(-1)?.[1]).toMatch(/height:\s*53px/)
  })

  it('uses the compact TickTick palette geometry for custom theme colours', () => {
    const menuRules = [...css.matchAll(/\.floating-menu\.full-color-picker-menu\.theme-color-picker-menu\s*\{([^}]*)\}/gs)]
    const customSwatchRules = [...css.matchAll(/\.floating-menu\.full-color-picker-menu\.theme-color-picker-menu section > div > button,\s*\.floating-menu\.full-color-picker-menu\.theme-color-picker-menu \.full-color-custom-add,\s*\.floating-menu\.full-color-picker-menu\.theme-color-picker-menu \.full-color-saved\s*\{([^}]*)\}/gs)]
    const editorActionRules = [...css.matchAll(/\.custom-color-editor-actions\s*\{([^}]*)\}/gs)]

    expect(menuRules.at(-1)?.[1]).toMatch(/width:\s*246px/)
    expect(menuRules.at(-1)?.[1]).toMatch(/border-radius:\s*12px/)
    expect(customSwatchRules.at(-1)?.[1]).toMatch(/width:\s*18px/)
    expect(customSwatchRules.at(-1)?.[1]).toMatch(/height:\s*18px/)
    expect(editorActionRules.at(-1)?.[1]).toMatch(/grid-template-columns:\s*repeat\(2,/)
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
    const railRules = [...css.matchAll(/\.activity-rail,\s*\.quadrant-mode \.activity-rail\s*\{([^}]*)\}/gs)]
    expect(
      railRules.some(([, rule]) => /background:\s*var\(--activity-rail-background\)/.test(rule)),
    ).toBe(true)
    const sidebarRules = [...css.matchAll(/\.sidebar\s*\{([^}]*)\}/gs)]
    expect(sidebarRules.some((rule) => /background:\s*var\(--sidebar-background\)/.test(rule[1]))).toBe(true)
  })

  it('keeps image theme cards in three desktop columns and scopes colour rail treatments to colour mode', () => {
    const imageGridRules = [...css.matchAll(/\.image-theme-grid\s*\{([^}]*)\}/gs)]
    const imageGrid = imageGridRules.find((rule) => /min-width:\s*0/.test(rule[1]))?.[1] ?? ''

    expect(imageGrid).toMatch(/grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/)
    expect(imageGrid).toMatch(/min-width:\s*0/)
    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme\]\s+\.activity-button/)
    expect(css).toMatch(/:root\[data-theme-source="image"\]\s+\.sidebar/)
    expect(css).toMatch(/:root\[data-theme-source="image"\]\s+\.sidebar\s+\.folder-heading\.active\s*\{[^}]*background:\s*var\(--image-sidebar-active\)/s)
  })

  it('keeps image themes visible below transparent title chrome while preserving a readable light content canvas', () => {
    const imageChromeRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.titlebar:not\(\.titlebar-immersive\)\s+\.window-controls\s*\{([^}]*)\}/gs)]

    expect(imageChromeRules.at(-1)?.[1] ?? '').toMatch(/background:\s*transparent/)
    expect(imageChromeRules.at(-1)?.[1] ?? '').toMatch(/backdrop-filter:\s*none/)
    expect(css).toMatch(/:root\[data-theme-source="image"\]\s+\.main-content,[\s\S]*background:\s*linear-gradient\(var\(--image-content-surface\)/s)
    expect(css).toMatch(/:root\[data-theme-source="image"\]\s+\.detail-panel\s*\{[^}]*background:\s*var\(--image-detail-surface\)\s*!important/s)
    expect(css).toMatch(/--text:\s*var\(--image-content-text\)/)
  })

  it('gives the image-theme work canvas a centered wallpaper layer instead of a plain white fill', () => {
    const imageCanvasRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.main-content,\s*:root\[data-theme-source="image"\]\s+\.main-content\.calendar-active,\s*:root\[data-theme-source="image"\]\s+\.calendar-content\s*\{([^}]*)\}/gs)]
    const imageCanvas = imageCanvasRules.at(-1)?.[1] ?? ''

    expect(imageCanvas).toMatch(/background:\s*linear-gradient\(var\(--image-content-surface\),\s*var\(--image-content-surface\)\),\s*var\(--app-background-image\)\s+var\(--app-background-position,\s*center\)\s*\/\s*cover\s+no-repeat\s*!important/s)
  })

  it('extends the image-theme glass treatment to the window controls and calendar navigation', () => {
    const imageControlRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.titlebar\s+\.window-controls\s*\{([^}]*)\}/gs)]
    const imageCalendarSideRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.calendar-side-panel\s*\{([^}]*)\}/gs)]

    expect(imageControlRules.at(-1)?.[1] ?? '').toMatch(/background:\s*color-mix\(in srgb, var\(--image-content-surface\) 60%, transparent\)/)
    expect(imageCalendarSideRules.at(-1)?.[1] ?? '').toMatch(/background:\s*linear-gradient\(var\(--image-content-surface\),\s*var\(--image-content-surface\)\),\s*var\(--app-background-image\)/s)
    expect(imageCalendarSideRules.at(-1)?.[1] ?? '').toMatch(/color:\s*var\(--image-content-text\)/)
  })

  it('keeps the image below the chrome and makes archive navigation part of the dark sidebar layer', () => {
    const imageTitlebarRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.titlebar:not\(\.titlebar-immersive\)\s*\{([^}]*)\}/gs)]
    const imageFooterRules = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.sidebar-footer\s*\{([^}]*)\}/gs)]

    expect(imageTitlebarRules.at(-1)?.[1] ?? '').toMatch(/background:\s*transparent/)
    expect(imageTitlebarRules.at(-1)?.[1] ?? '').toMatch(/backdrop-filter:\s*none/)
    expect(imageFooterRules.at(-1)?.[1] ?? '').toMatch(/background:\s*transparent\s*!important/)
    expect(imageFooterRules.at(-1)?.[1] ?? '').toMatch(/border-top:\s*0/)
  })

  it('keeps image-theme workspace surfaces in the normal layout flow', () => {
    const finalImageSurfaceRule = [...css.matchAll(/:root\[data-theme-source="image"\]\s+\.main-content,\s*:root\[data-theme-source="image"\]\s+\.detail-panel,\s*:root\[data-theme-source="image"\]\s+\.titlebar:not\(\.titlebar-immersive\)\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(finalImageSurfaceRule).not.toMatch(/position:\s*fixed/)
    expect(finalImageSurfaceRule).not.toMatch(/top:\s*0/)
    expect(finalImageSurfaceRule).not.toMatch(/right:\s*0/)
  })

  it('carries the selected appearance accent through task focus and date controls', () => {
    const quickAddFocusRules = [...css.matchAll(/\.quick-add:focus-within,\s*\.quick-add\.is-editing\s*\{([^}]*)\}/gs)]
    const taskDateRules = [...css.matchAll(/\.date-meta\s*\{([^}]*)\}/gs)]
    const scheduleSelectedRules = [...css.matchAll(/\.schedule-days button\.selected::before\s*\{([^}]*)\}/gs)]

    expect(quickAddFocusRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
    expect(taskDateRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
    expect(scheduleSelectedRules.at(-1)?.[1]).toMatch(/var\(--primary\)/)
  })

  it('derives the quick-add surface and placeholder from the active content text', () => {
    const themedSurface = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme\]\s+\.quick-add\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const themedInteraction = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme\]\s+\.quick-add:hover,\s*:root\[data-theme-source="color"\]\[data-color-theme\]\s+\.quick-add:focus-within,\s*:root\[data-theme-source="color"\]\[data-color-theme\]\s+\.quick-add\.is-editing\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const placeholder = [...css.matchAll(/\.quick-add\s*>\s*input::placeholder\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(themedSurface).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--text\)\s*3%,\s*transparent\)/)
    expect(themedInteraction).toMatch(/background:\s*color-mix\(in srgb,\s*var\(--text\)\s*5%,\s*transparent\)/)
    expect(placeholder).toMatch(/color-mix\(in srgb,\s*var\(--text\)\s*30%,\s*transparent\)/)
    expect(placeholder).not.toMatch(/#[\da-f]{3,8}/i)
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
    const iconBoxRules = [...css.matchAll(/\.activity-button-icon\s*\{([^}]*)\}/gs)]
    const iconSvgRules = [...css.matchAll(/\.activity-button-icon\s*>\s*svg\s*\{([^}]*)\}/gs)]
    const fixedIconBox = iconBoxRules.find((rule) => /width:\s*22px/.test(rule[1]))?.[1] ?? ''

    expect(themedGlyphRules.at(-1)?.[1]).toMatch(/color:\s*rgb\(255\s+255\s+255\s*\/\s*60%\)/)
    expect(themedActiveRules.at(-1)?.[1]).toMatch(/color:\s*#fff/i)
    expect(baseTaskIconRules.at(-1)?.[1]).toMatch(/background:\s*transparent/i)
    expect(baseTaskIconRules.at(-1)?.[1]).toMatch(/color:\s*inherit/i)
    expect(baseTaskIconRules.at(-1)?.[1]).toMatch(/--task-glyph-fill:\s*currentColor/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/color:\s*#fff/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/--task-glyph-fill:\s*#fff/i)
    expect(themedTaskIconRules.at(-1)?.[1]).toMatch(/--task-glyph-check:\s*var\(--activity-rail-background\)/)
    expect(themedHoverRules.at(-1)?.[1]).toMatch(/background:\s*rgb\(255\s+255\s+255\s*\/\s*15%\)/)
    expect(fixedIconBox).toMatch(/width:\s*22px/)
    expect(fixedIconBox).toMatch(/height:\s*22px/)
    expect(iconSvgRules.at(-1)?.[1]).toMatch(/width:\s*21px/)
    expect(iconSvgRules.at(-1)?.[1]).toMatch(/height:\s*21px/)
  })

  it('keeps every activity-rail button on the same fixed track across modules', () => {
    const railTopRules = [...css.matchAll(/\.activity-rail,\s*\.quadrant-mode \.activity-rail\s*\{([^}]*)\}/gs)]
    const railGroupRules = [...css.matchAll(/\.activity-primary,\s*\.activity-secondary,\s*\.quadrant-mode \.activity-primary,\s*\.quadrant-mode \.activity-secondary\s*\{([^}]*)\}/gs)]
    const railButtonRules = [...css.matchAll(/\.activity-button,\s*\.quadrant-mode \.activity-button\s*\{([^}]*)\}/gs)]

    expect(railTopRules.at(-1)?.[1]).toMatch(/padding-top:\s*18px/)
    expect(railGroupRules.at(-1)?.[1]).toMatch(/grid-auto-rows:\s*38px/)
    expect(railButtonRules.at(-1)?.[1]).toMatch(/width:\s*38px/)
    expect(railButtonRules.at(-1)?.[1]).toMatch(/height:\s*38px/)
    expect(railButtonRules.at(-1)?.[1]).toMatch(/min-width:\s*38px/)
    expect(railButtonRules.at(-1)?.[1]).toMatch(/max-height:\s*38px/)
    expect(railButtonRules.at(-1)?.[1]).toMatch(/padding:\s*0/)
  })

  it('gives sortable activity buttons a stable drag affordance and lifted state', () => {
    const sortableRules = [...css.matchAll(/\.activity-primary \.activity-sortable\s*\{([^}]*)\}/gs)]
    const draggingRules = [...css.matchAll(/\.activity-primary \.activity-sortable\.dragging\s*\{([^}]*)\}/gs)]

    expect(sortableRules.at(-1)?.[1]).toMatch(/cursor:\s*grab/)
    expect(sortableRules.at(-1)?.[1]).toMatch(/touch-action:\s*none/)
    expect(draggingRules.at(-1)?.[1]).toMatch(/cursor:\s*grabbing/)
    expect(draggingRules.at(-1)?.[1]).toMatch(/box-shadow:/)
  })

  it('does not override list colours with the global appearance palette', () => {
    expect(css).not.toMatch(/:root\[data-color-theme\]\s+\.calendar-content \.fc \.fc-event\.calendar-task\s*\{/)
  })

  it('uses dark text and event copy across every light appearance, including image themes', () => {
    const lightTextRules = [...css.matchAll(/:root\[data-theme="light"\]\[data-theme-source="color"\]\[data-color-theme\]\s*\{([^}]*)\}/gs)]
    const lightEventRules = [...css.matchAll(/:root\[data-theme="light"\]\s+\.calendar-content\s+\.fc\s+\.fc-event,[\s\S]*?\{([^}]*)\}/gs)]
    const lightEventMetaRules = [...css.matchAll(/:root\[data-theme="light"\]\s+\.calendar-event-copy\s+small,[\s\S]*?\{([^}]*)\}/gs)]
    const eventTitleRules = [...css.matchAll(/\.calendar-event-copy\s+strong\s*\{([^}]*)\}/gs)]

    expect(lightTextRules.at(-1)?.[1]).toMatch(/--text:\s*#24262a/i)
    expect(lightTextRules.at(-1)?.[1]).toMatch(/--text-secondary:\s*#3c414a/i)
    expect(lightTextRules.at(-1)?.[1]).toMatch(/--text-muted:\s*#8f959f/i)
    expect(lightTextRules.at(-1)?.[1]).toMatch(/--text-faint:\s*#c7cbd2/i)
    expect(lightEventRules.at(-1)?.[1]).toMatch(/--fc-event-text-color:\s*var\(--text\)/)
    expect(lightEventRules.at(-1)?.[1]).toMatch(/color:\s*var\(--text\)/)
    expect(lightEventMetaRules.at(-1)?.[1]).toMatch(/color:\s*var\(--text-secondary\)/)
    expect(eventTitleRules.at(-1)?.[1]).toMatch(/font-size:\s*12px/)
  })

  it('uses dark rail glyphs for the default white colour theme', () => {
    const defaultGlyphRules = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.activity-button,\s*:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.quadrant-mode\s+\.activity-button\s*\{([^}]*)\}/gs)]
    const defaultActiveRules = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.activity-button\.active\s*\{([^}]*)\}/gs)]
    const defaultTaskActiveRules = [...css.matchAll(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.activity-button\.activity-tasks\.active\s+\.activity-button-icon\s*\{([^}]*)\}/gs)]

    expect(defaultGlyphRules.at(-1)?.[1]).toMatch(/color:\s*#888e97/i)
    expect(defaultActiveRules.at(-1)?.[1]).toMatch(/color:\s*var\(--primary\)/)
    expect(defaultTaskActiveRules.at(-1)?.[1]).toMatch(/background:\s*transparent/)
    expect(defaultTaskActiveRules.at(-1)?.[1]).toMatch(/color:\s*var\(--primary\)/)
    expect(defaultTaskActiveRules.at(-1)?.[1]).toMatch(/--task-glyph-fill:\s*currentColor/i)
    expect(defaultTaskActiveRules.at(-1)?.[1]).toMatch(/--task-glyph-check:\s*#fff/i)
    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.focus-view\s+\.focus-timer-card,[\s\S]*?background:\s*#FAFAFA/i)
    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.habits-layout,[\s\S]*?background:\s*#FAFAFA/i)
    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.calendar-content\s+\.fc,[\s\S]*?--fc-page-bg-color:\s*#FAFAFA/i)
  })

  it('styles the calendar display-settings subdialogs and their classic preview mode', () => {
    const displayOptions = [...css.matchAll(/\.calendar-display-options\s*\{([^}]*)\}/gs)]
      .find((rule) => /display:\s*grid/.test(rule[1]))?.[1] ?? ''
    const classicEvents = [...css.matchAll(/\.calendar-content-style-classic\s+\.calendar-content\s+\.fc\s+\.fc-event\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''
    const weekdaylessMonth = [...css.matchAll(/\.calendar-month-stream\.calendar-without-weekends\s+\.calendar-stream-weekdays,\s*\.calendar-month-stream\.calendar-without-weekends\s+\.calendar-stream-grid\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(displayOptions).toMatch(/display:\s*grid/)
    expect(displayOptions).toMatch(/background:\s*var\(--surface-muted\)/)
    expect(classicEvents).toMatch(/border-left:\s*3px\s+solid/)
    expect(weekdaylessMonth).toMatch(/repeat\(5,/)
  })

  it('derives calendar display-settings interaction accents from the active theme', () => {
    const displaySettings = css.split('/* TickTick-inspired calendar display settings */')[1]?.split('.calendar-workspace')[0] ?? ''

    expect(displaySettings).toMatch(/\.calendar-display-settings-group > button\[aria-checked="true"\] > i\s*\{[^}]*background:\s*var\(--primary\)/s)
    expect(displaySettings).toMatch(/\.calendar-color-tabs button\[aria-selected="true"\]\s*\{[^}]*background:\s*var\(--primary-soft\)[^}]*color:\s*var\(--primary\)/s)
    expect(displaySettings).toMatch(/\.calendar-style-options > button\[aria-checked="true"\] \.calendar-style-option-label\s*\{[^}]*color:\s*var\(--primary\)/s)
    expect(displaySettings).not.toMatch(/#(?:e58910|d97903|df8107|fcf1e3)|rgb\(229\s+137\s+16/i)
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

  it('keeps the filter editor in a compact independent modal layer with usable selects', () => {
    const layers = [...css.matchAll(/\.filter-create-layer\s*\{([^}]*)\}/gs)]
    const dialogs = [...css.matchAll(/\.filter-create-dialog\s*\{([^}]*)\}/gs)]
    const advancedDialogs = [...css.matchAll(/\.filter-create-dialog-advanced\s*\{([^}]*)\}/gs)]
    const chainLists = [...css.matchAll(/\.filter-chain-list\s*\{([^}]*)\}/gs)]
    const rows = [...css.matchAll(/\.filter-create-row\s*\{([^}]*)\}/gs)]
    const layer = layers.find((rule) => /position:\s*fixed/.test(rule[1]))?.[1] ?? ''
    const dialog = dialogs.find((rule) => /width:\s*min\(600px/.test(rule[1]))?.[1] ?? ''
    const row = rows.find((rule) => /grid-template-columns:\s*88px/.test(rule[1]))?.[1] ?? ''

    expect(layer).toMatch(/position:\s*fixed/)
    expect(layer).toMatch(/z-index:\s*var\(--z-modal\)/)
    expect(layer).toMatch(/place-items:\s*center/)
    expect(dialog).toMatch(/width:\s*min\(600px,\s*100%\)/)
    expect(dialog).toMatch(/border-radius:\s*18px/)
    expect(advancedDialogs.at(-1)?.[1]).toMatch(/width:\s*min\(560px,\s*100%\)/)
    expect(advancedDialogs.at(-1)?.[1]).toMatch(/min-height:\s*454px/)
    expect(chainLists.at(-1)?.[1]).toMatch(/display:\s*flex/)
    expect(chainLists.at(-1)?.[1]).toMatch(/flex-wrap:\s*wrap/)
    expect(row).toMatch(/grid-template-columns:\s*88px\s+minmax\(0,\s*1fr\)/)
    expect(css).toMatch(/body:has\(\.filter-create-layer\)\s+\.floating-menu\.settings-select-menu\s*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*1\)/s)
    expect(css).toMatch(/\.floating-menu\.filter-option-menu\s*\{[^}]*z-index:\s*calc\(var\(--z-modal\)\s*\+\s*1\)/s)
  })

  it('keeps the Eisenhower matrix in TickTick’s titled four-card layout', () => {
    const quadrantMainRules = [...css.matchAll(/\.quadrant-mode\s+\.main-content\s*\{([^}]*)\}/gs)]
    const quadrantHeaders = [...css.matchAll(/\.quadrant-header\s*\{([^}]*)\}/gs)]
    const quadrantGrids = [...css.matchAll(/\.quadrant-grid\s*\{([^}]*)\}/gs)]
    const quadrantColumns = [...css.matchAll(/\.quadrant-column\s*\{([^}]*)\}/gs)]
    const main = quadrantMainRules.at(-1)?.[1] ?? ''
    const header = quadrantHeaders.at(-1)?.[1] ?? ''
    const grid = quadrantGrids.at(-1)?.[1] ?? ''
    const column = quadrantColumns.at(-1)?.[1] ?? ''

    expect(main).toMatch(/padding:\s*0\s+12px\s+16px\s+14px/)
    expect(header).toMatch(/height:\s*53px/)
    expect(header).toMatch(/padding:\s*0\s+150px\s+0\s+7px/)
    expect(grid).toMatch(/height:\s*calc\(100%\s*-\s*53px\)/)
    expect(grid).toMatch(/gap:\s*8px/)
    expect(column).toMatch(/border-radius:\s*10px/)
    expect(column).toMatch(/background:\s*#fff/)
    expect(css).toMatch(/:root\[data-theme-source="color"\]\[data-color-theme="blue"\]\s+\.quadrant-mode\s*\{[^}]*--color-content-surface:\s*#FAFAFA/is)
  })

  it('matches the TickTick task-list type scale inside quadrant task groups', () => {
    const quadrantGroupHeadings = [...css.matchAll(/\.quadrant-group h3 > button\s*\{([^}]*)\}/gs)]
    const quadrantGroupCounts = [...css.matchAll(/\.quadrant-group h3 small\s*\{([^}]*)\}/gs)]
    const quadrantTaskTitles = [...css.matchAll(/\.quadrant-task-title\s*\{([^}]*)\}/gs)]
    const quadrantTaskMeta = [...css.matchAll(/\.quadrant-task-meta\s*\{([^}]*)\}/gs)]
    const quadrantListMeta = [...css.matchAll(/\.quadrant-task-list\s*\{([^}]*)\}/gs)]
    const quadrantDates = [...css.matchAll(/\.quadrant-task-date\s*\{([^}]*)\}/gs)]

    expect(quadrantGroupHeadings.at(-1)?.[1]).toMatch(/font-size:\s*14px/)
    expect(quadrantGroupHeadings.at(-1)?.[1]).toMatch(/font-weight:\s*700/)
    expect(quadrantGroupHeadings.at(-1)?.[1]).toMatch(/color:\s*var\(--text\)/)
    expect(quadrantGroupCounts.at(-1)?.[1]).toMatch(/font-size:\s*12px/)
    expect(quadrantTaskTitles.at(-1)?.[1]).toMatch(/font-size:\s*13px/)
    expect(quadrantTaskTitles.at(-1)?.[1]).toMatch(/font-weight:\s*400/)
    expect(quadrantTaskMeta.at(-1)?.[1]).toMatch(/font-size:\s*11px/)
    expect(quadrantListMeta.at(-1)?.[1]).toMatch(/gap:\s*3px/)
    expect(quadrantListMeta.at(-1)?.[1]).toMatch(/var\(--text-muted\)\s*78%/)
    expect(quadrantDates.at(-1)?.[1]).toMatch(/color:\s*var\(--primary\)/)
    expect(quadrantDates.at(-1)?.[1]).toMatch(/font-weight:\s*400/)
  })

  it('center-crops local profile images in both avatar surfaces', () => {
    expect(css).toMatch(/\.activity-brand,\s*\.quadrant-mode \.activity-brand\s*\{[^}]*padding:\s*0/s)
    expect(css).toMatch(/\.activity-brand > \[data-profile-avatar\]\s*\{[^}]*aspect-ratio:\s*1[^}]*object-fit:\s*cover[^}]*object-position:\s*50% 50%/s)
    expect(css).toMatch(/\.profile-avatar-preview > \[data-profile-avatar\]\s*\{[^}]*object-fit:\s*cover[^}]*object-position:\s*center/s)
  })

  it('uses the same compact type scale for board cards and TickTick task rows', () => {
    const cardTitles = [...css.matchAll(/\.board-card-main > strong\s*\{([^}]*)\}/gs)]
    const cardDates = [...css.matchAll(/\.board-card-main small\s*\{([^}]*)\}/gs)]

    expect(cardTitles.at(-1)?.[1]).toMatch(/font-size:\s*13px/)
    expect(cardTitles.at(-1)?.[1]).toMatch(/font-weight:\s*400/)
    expect(cardDates.at(-1)?.[1]).toMatch(/font-size:\s*11px/)
  })

  it('collapses task metadata in a narrow task pane before it can crowd the title', () => {
    expect(css).toMatch(/\.list-pane\s*\{[^}]*container-type:\s*inline-size/s)
    expect(css).toMatch(/\.item-body\s*\{[^}]*min-width:\s*0[^}]*overflow:\s*hidden/s)
    expect(css).toMatch(/@container\s*\(max-width:\s*420px\)\s*\{[\s\S]*?\.list-pane\s+\.task-row\s+\.item-meta\s*\{[^}]*display:\s*none/s)
  })

  it('keeps the unused workspace illustration faint and anchored at the lower right', () => {
    const emptyWorkspace = [...css.matchAll(/\.task-workspace-empty-detail\s*\{([^}]*)\}/gs)].at(-1)?.[1] ?? ''

    expect(emptyWorkspace).toMatch(/bottom:\s*28px/)
    expect(emptyWorkspace).toMatch(/color:\s*color-mix\(in srgb,\s*var\(--text-muted\)\s*8%,\s*transparent\)/)
  })

  it('uses a 12px hit area for every desktop pane divider', () => {
    const taskPaneDivider = [...css.matchAll(/\.task-pane-resizer\s*\{([^}]*)\}/gs)].find(([, rule]) => /cursor:\s*col-resize/.test(rule))?.[1] ?? ''
    const arrangePaneDivider = [...css.matchAll(/\.calendar-arrange-resizer\s*\{([^}]*)\}/gs)].find(([, rule]) => /cursor:\s*col-resize/.test(rule))?.[1] ?? ''

    expect(taskPaneDivider).toMatch(/width:\s*12px/)
    expect(taskPaneDivider).toMatch(/margin-left:\s*-6px/)
    expect(taskPaneDivider).toMatch(/user-select:\s*none/)
    expect(arrangePaneDivider).toMatch(/width:\s*12px/)
    expect(arrangePaneDivider).toMatch(/margin-left:\s*-6px/)
    expect(arrangePaneDivider).toMatch(/user-select:\s*none/)
  })
})
