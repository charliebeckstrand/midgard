'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import type { CSSProperties, HTMLProps, KeyboardEventHandler, ReactNode } from 'react'
import { cn } from '../../core/cn'
import type { ScaleStep } from '../../core/density/scale'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { PopoverPanel } from '../../primitives/popover/popover-panel'
import type { scale } from '../../recipes/kata/listbox'
import { k } from '../../recipes/kata/listbox'

type ListboxPanelProps = {
	id: string
	open: boolean
	glass: boolean
	multiple: boolean
	/**
	 * The density step of the listbox. Omit it to take the step of the nearest
	 * density scope of the listbox, which the portal carries. A step makes the
	 * panel a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/** Accessible name for the listbox, threaded from the trigger's name. */
	ariaLabel?: string
	ariaLabelledby?: string
	floatingStyles: CSSProperties
	context: FloatingRootContext
	getFloatingProps: (userProps?: HTMLProps<HTMLElement>) => Record<string, unknown>
	setFloating: (node: HTMLElement | null) => void
	/** Gives the trigger, for the `reference` of the surface. */
	reference: () => Element | null
	flushPending: () => void
	/** Tab keydown anywhere in the panel: close and carry focus past the trigger. */
	onTabOut: KeyboardEventHandler<HTMLElement>
	children: ReactNode
}

/**
 * Internal: the listbox menu surface, on the shared floating shell
 * (`FloatingSurface`). Owns the entry/exit animation and the listbox role; the
 * caller supplies floating positioning and open state.
 *
 * Not exported from the package barrel.
 */
export function ListboxPanel({
	id,
	open,
	glass,
	multiple,
	size,
	ariaLabel,
	ariaLabelledby,
	floatingStyles,
	context,
	getFloatingProps,
	setFloating,
	reference,
	flushPending,
	onTabOut,
	children,
}: ListboxPanelProps) {
	// The portal carries the density scope of the listbox. An explicit `size` is
	// the scope of the `PopoverPanel` inside.
	return (
		// Non-modal: focus moves into the panel on open and stays contained. Tab
		// exits through `onTabOut`: it commits at the option, closes, and carries
		// focus past the trigger. A select closes on Tab and does not trap focus.
		// `closeOnFocusOut` dismisses on any other focus departure. The
		// `PopoverPanel` gives the arrival focus, and the `returnFocusTo` of
		// `useFloatingDisclosure` restores focus, so the surface takes no `initialFocus`.
		<FloatingSurface
			open={open}
			setFloating={setFloating}
			reference={reference}
			floatingStyles={floatingStyles}
			getFloatingProps={getFloatingProps}
			focus={{ context, mode: 'tab-order' }}
			onExitComplete={flushPending}
			className={cn(k.portal)}
			tabIndex={-1}
			onKeyDown={onTabOut}
		>
			<PopoverPanel
				density={size}
				open={open}
				id={id}
				role="listbox"
				aria-label={ariaLabel}
				aria-labelledby={ariaLabelledby}
				multiselectable={multiple || undefined}
				typeahead
				glass={glass}
				className={cn(k().options)}
			>
				{children}
			</PopoverPanel>
		</FloatingSurface>
	)
}
