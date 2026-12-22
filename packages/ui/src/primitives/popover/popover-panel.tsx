'use client'

import { useComposedRefs, useIsPresent } from 'motion/react'
import type { AriaRole, ComponentProps, ReactNode } from 'react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import type { DensityStep } from '../../core/density/steps'
import { useA11yRoving } from '../../hooks/a11y/use-a11y-roving'
import { k } from '../../recipes/kata/popover'
import { scrollWithin } from '../../utilities/scroll-within'
import { Density } from '../density/context'
import { focusArrival } from '../focus/focus-arrival'
import { useFocusKeep } from '../focus/use-focus-keep'
import { MotionRoot } from '../motion'
import * as m from '../motion/motion-elements'
import { VirtualItemSourceContext, useVirtualItemSourceRegistry } from '../virtual/context'

/**
 * Props for {@link PopoverPanel}. The panel `<m.div>` takes the rest, except
 * the keys that Motion gives its own meaning (as in `CurrentContent`). The
 * panel also owns its tab stop and `aria-multiselectable`.
 *
 * @internal
 */
export type PopoverPanelProps = Omit<
	ComponentProps<'div'>,
	| 'role'
	| 'tabIndex'
	| 'aria-multiselectable'
	| 'onDrag'
	| 'onDragStart'
	| 'onDragEnd'
	| 'onAnimationStart'
> & {
	children: ReactNode
	/**
	 * ARIA role for the panel. Override the `listbox` default for menus and the
	 * like. Set `'none'` for a panel that only holds a widget with its own
	 * role. The listbox of a Combobox is an example. The panel then renders no
	 * role attribute: it is focusable (`tabIndex={-1}`), and a browser ignores
	 * `role="none"` on a focusable element.
	 *
	 * @defaultValue 'listbox'
	 */
	role?: AriaRole
	/**
	 * CSS selector matching the navigable option rows.
	 *
	 * @defaultValue '[role="option"]:not([data-disabled])'
	 */
	itemSelector?: string
	/**
	 * Move focus into the panel on open: onto the selected option, or the
	 * panel container when none is selected. A focus that is already in the
	 * panel stays. The move runs at each open, also on a reopen during the exit.
	 *
	 * @defaultValue true
	 */
	autoFocus?: boolean
	/**
	 * Gives the element in the panel that takes the arrival focus. When it gives
	 * `null`, the panel takes the focus. The panel calls it at each arrival (see
	 * `autoFocus`), when the rows are in the DOM. Thus it can read the event that
	 * opened the owner, as a menu does: a key opens it on its first row. When it
	 * gives `false`, the focus does not move, as in a menu with `keepFocus` that
	 * a press of the pointer opened.
	 *
	 * @defaultValue The selected item, which scrolls into view in the panel.
	 */
	arrivalTarget?: (panel: HTMLElement) => HTMLElement | null | false
	/**
	 * Enable WAI-ARIA type-ahead: jump to the item whose label matches typed keys.
	 *
	 * @defaultValue false
	 */
	typeahead?: boolean
	/**
	 * Hold Tab inside the panel: Tab / Shift+Tab step through the rows and wrap
	 * at the ends rather than carrying focus to whatever follows the portal.
	 * For a panel the user leaves by dismissing it, such as a menu closed with
	 * `Escape` or a selection. Not for one whose owner keeps focus and expects Tab
	 * to exit.
	 *
	 * @defaultValue false
	 */
	trapTab?: boolean
	/**
	 * Make the panel one Tab stop. The panel sets `tabIndex=0` on one row and
	 * `tabIndex=-1` on the other rows, and moves the `0` to the row that gets
	 * focus. Use it for a panel that stays in the page, where Tab must reach a
	 * row. A `static` menu is an example.
	 *
	 * @defaultValue false
	 */
	manageTabIndex?: boolean
	/**
	 * Apply glass surface chrome instead of the default popover surface.
	 *
	 * @remarks Items inside take the deeper glass wash on hover and focus.
	 *
	 * @defaultValue false
	 */
	glass?: boolean
	/**
	 * Sets `aria-multiselectable` on a `role="listbox"` panel that allows multiple selections.
	 * @defaultValue false
	 */
	multiselectable?: boolean
	/**
	 * The density step. Omit it to take the step of the nearest density scope.
	 * A step makes the panel a density scope: it writes `data-density` and opens
	 * the density context around the rows. A portaled panel is not in the DOM
	 * subtree of its trigger, so it opens its own scope.
	 */
	density?: DensityStep
	/**
	 * The open state of the owner, such as a menu or a listbox. The panel stamps
	 * `data-open` while it is `true`. Omit it for a panel that has no open state,
	 * such as a `static` menu.
	 *
	 * @defaultValue No open state: the panel stamps no `data-open`.
	 */
	open?: boolean
}

/**
 * Animated listbox-style panel for floating dropdowns (Select, Combobox,
 * Menu). Wires up roving keyboard navigation, optional type-ahead and Tab
 * containment, and autofocus on open. Autofocus lands on the `arrivalTarget`,
 * by default the selected item, or on the panel itself when there is no
 * target. When `arrivalTarget` gives `false`, the focus does not move. The
 * arrival focus follows the one rule of floating surfaces
 * (`focusArrival`), as the `initialFocus` of `FloatingSurface` does: a focus
 * that is already in the panel stays. Autofocus runs at the mount and again when a
 * panel that opens during its exit becomes present, so that reopen takes the
 * focus too. While the panel is present, it takes the focus of a row that
 * leaves the DOM with the focus. A `VirtualOptions` inside registers its item source here, so the
 * keys reach options outside the rendered window.
 *
 * @remarks Defaults to `role="listbox"`; override `role` for menus and the
 * like. `role="none"` renders no role attribute. `aria-multiselectable` is honored
 * only on listbox roles. Pass `glass` for the translucent surface variant.
 * Pass `open` from the owner, and the panel stamps `data-open` while it is open.
 *
 * @internal
 */
export function PopoverPanel({
	className,
	children,
	role = 'listbox',
	itemSelector = '[role="option"]:not([data-disabled])',
	autoFocus = true,
	arrivalTarget,
	typeahead = false,
	trapTab = false,
	manageTabIndex = false,
	glass = false,
	multiselectable,
	density,
	open,
	onKeyDown: onKeyDownProp,
	ref,
	...props
}: PopoverPanelProps) {
	const panelRef = useRef<HTMLDivElement>(null)

	// The autofocus and the roving read the node, so a consumer `ref` joins it.
	const [node, setNode] = useState<HTMLDivElement | null>(null)

	const setPanel = useComposedRefs(panelRef, setNode, ref)

	// A `VirtualOptions` inside `children` registers its item source here. With
	// none, the roving queries the DOM.
	const { sourceRef: virtualSourceRef, registry } = useVirtualItemSourceRegistry()

	const handleKeyDown = useA11yRoving(panelRef, {
		itemSelector,
		focusOnEmpty: true,
		paging: true,
		typeahead,
		trapTab,
		manageTabIndex,
		itemSource: virtualSourceRef,
	})

	// The arrival focus follows the one rule of floating panels (`focusArrival`).
	// It is keyed on the presence of the panel, not on `open`. `AnimatePresence`
	// holds an exiting panel at the props of its last open render, so `open`
	// stays `true` through the exit, and a reopen inside the exit does not change
	// it. The presence turns false at the close and true at the reopen, so the
	// mounted panel takes the focus again. Outside an `AnimatePresence` the panel
	// is present. The effect is passive, so a `FloatingSurface` around the panel
	// has dropped `inert` by then.
	const present = useIsPresent()

	const arrives = autoFocus && present

	// A row that has the focus can leave the open panel, as when its action
	// removes it. The panel then takes the focus, so the keys go on. A floating
	// panel gives the focus back by itself at its close.
	useFocusKeep(present ? node : null, { returnsFocus: open !== undefined })

	// An effect event: the target can be a new function on each render, and only
	// a change of `arrives` moves the focus.
	const arrive = useEffectEvent(() => {
		focusArrival(panelRef.current, (panel) => {
			if (arrivalTarget) return arrivalTarget(panel)

			// `:is()` applies the attribute to each selector in a list such as
			// `'a, button'`. A bare suffix applies only to the last one.
			const selected = panel.querySelector<HTMLElement>(`:is(${itemSelector})[data-selected]`)

			// The focus scrolls nothing (`focusArrival`). The scroll to the selected
			// item stays within the panel.
			if (selected) scrollWithin(selected, { block: 'nearest' })

			return selected
		})
	})

	useEffect(() => {
		if (arrives) arrive()
	}, [arrives])

	return (
		<MotionRoot>
			<m.div
				{...props}
				ref={setPanel}
				// After the spread: `ListboxPanel` finds the panel by this anchor
				// (CONVENTIONS.md §3.9).
				data-slot="popover-panel"
				// Half the marker `hannou.tint.glass` keys on; the `group/glass` class
				// of the glass surface is the other half. See `tint.glass` in `recipes/kiso/hannou/tint.ts`.
				data-glass={dataAttr(glass)}
				data-density={density}
				data-open={dataAttr(open)}
				role={role === 'none' ? undefined : role}
				// ARIA allows `aria-multiselectable` on listbox and grid roles; this
				// panel only sets it on the listbox role.
				aria-multiselectable={role === 'listbox' ? multiselectable : undefined}
				tabIndex={-1}
				{...k.motion}
				// Roving is a keyboard model no consumer switches off, so a consumer's
				// preventDefault() does not cancel it (CONVENTIONS.md §3.9).
				onKeyDown={composeEventHandlers(onKeyDownProp, handleKeyDown, {
					checkForDefaultPrevented: false,
				})}
				className={cn(k({ surface: glass ? 'glass' : 'flat' }).base, className)}
			>
				<Density step={density}>
					<VirtualItemSourceContext value={registry}>{children}</VirtualItemSourceContext>
				</Density>
			</m.div>
		</MotionRoot>
	)
}
