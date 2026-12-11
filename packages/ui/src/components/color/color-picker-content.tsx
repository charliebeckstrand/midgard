'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import type { FloatingSurfaceProps } from '../../primitives/floating/floating-surface'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { PopoverGlassContext, useGlass } from '../../primitives/glass/context'
import { useIntl } from '../../primitives/intl/context'
import * as m from '../../primitives/motion/motion-elements'
import type { scale } from '../../recipes/kata/color-picker'
import { k } from '../../recipes/kata/color-picker'
import { Box } from '../../structure/box'
import { getTabbableElements } from '../../utilities/tabbable'
import { Dialog, DialogBody, DialogHeader, DialogPanel, DialogTitle } from '../dialog'
import { colorMessages } from './color-messages'

/** The arrival target of the panel: its first tabbable control. */
function firstTabbable(surface: HTMLElement): HTMLElement | null {
	return getTabbableElements(surface)[0] ?? null
}

type ColorPickerContentProps = {
	open: boolean
	/** The dialog id, which the trigger names in `aria-controls`. */
	id?: string
	setFloating: (node: HTMLElement | null) => void
	/** Gives the trigger, for the `reference` of the surface. */
	reference: () => Element | null
	floatingStyles: CSSProperties
	getFloatingProps: FloatingSurfaceProps['getFloatingProps']
	context: FloatingRootContext
	/**
	 * The density step of `<ColorPicker>`. Omit it to take the step of the
	 * nearest density scope of the picker, which the portal carries. A step
	 * makes the panel a density scope.
	 */
	size?: ScaleStep<typeof scale>
	/**
	 * The element that gets the focus when the dialog closes: the trigger. The
	 * dialog then does not rely on the order of its own focus return and the
	 * return of the picker disclosure. Without it, the dialog can return the
	 * focus to the control that had it at the open.
	 */
	returnFocusRef?: RefObject<HTMLElement | null>
	/**
	 * Render the panel as a Dialog in the middle of the screen in place of the
	 * popover. The picker gives `true` on a phone when its `dialog` prop is on.
	 */
	dialog?: boolean
	children: ReactNode
}

/**
 * Portals the picker panel into a focus-managed, animated floating dialog
 * positioned by Floating UI, or into a Dialog in the middle of the screen with
 * `dialog`. An explicit `size` makes the panel a density scope, and the panel
 * adopts glass styling from context.
 *
 * @remarks
 * Mounts only while `open`; {@link https://floating-ui.com | Floating UI}
 * supplies `floatingStyles` and the dismiss/role props. The open of the
 * popover moves the focus to the first tabbable control (`focusArrival`).
 * `useFloatingDisclosure`'s `returnFocusTo` gives the focus back: Escape
 * returns focus to the trigger, while an outside-press lets focus follow the
 * pointer. The open of the dialog moves the focus to the dialog, and each
 * close of the dialog returns the focus to `returnFocusRef`, the trigger.
 *
 * @internal
 */
export function ColorPickerContent({
	open,
	id,
	setFloating,
	reference,
	floatingStyles,
	getFloatingProps,
	context,
	size,
	dialog = false,
	returnFocusRef,
	children,
}: ColorPickerContentProps) {
	const intl = useIntl()

	const label = intl.formatMessage(colorMessages.select)

	const glass = useGlass()

	if (dialog) {
		// The panel floats in the middle of the screen, as each Dialog does, and
		// is as wide as the color panel. The open focus goes to the dialog, not
		// to the first tabbable control. On a phone, a focus on the hex field
		// opens the on-screen keyboard, and a script focus shows a focus ring.
		// The footer is the standard Close button.
		return (
			// The panel takes the glass of the popover that it replaces.
			<PopoverGlassContext value={glass}>
				<Dialog open={open} onOpenChange={(next) => context.onOpenChange(next)}>
					<DialogPanel size={size} width="auto" returnFocusTo={returnFocusRef}>
						<DialogHeader>
							<DialogTitle>{label}</DialogTitle>
						</DialogHeader>

						<DialogBody>
							<div id={id} data-slot="color-picker-dialog">
								{children}
							</div>
						</DialogBody>
					</DialogPanel>
				</Dialog>
			</PopoverGlassContext>
		)
	}

	return (
		// `useFloatingDisclosure`'s `returnFocusTo` restores focus on Escape, but not on an
		// outside press, where focus follows the pointer. The arrival focus goes to
		// the first tabbable control.
		<FloatingSurface
			open={open}
			density={size}
			setFloating={setFloating}
			reference={reference}
			floatingStyles={floatingStyles}
			getFloatingProps={getFloatingProps}
			focus={{ context, mode: 'modal' }}
			initialFocus={firstTabbable}
			id={id}
			role="dialog"
			aria-modal="true"
			aria-label={label}
			className={cn(k.portal)}
			tabIndex={-1}
		>
			<m.div
				{...k.content.motion}
				data-slot="color-picker-content"
				// Half the glass marker; the `group/glass` class of `k.content.glass` is
				// the other half. See `onGlass` in `recipes/kiso/iro/ramp.ts`.
				data-glass={dataAttr(glass)}
				className={cn(k.content.base, glass && k.content.glass)}
			>
				<Box
					bg={glass ? 'none' : 'popover'}
					outline={glass || undefined}
					radius="lg"
					p="md"
					className={cn(k.content.scroll)}
				>
					{children}
				</Box>
			</m.div>
		</FloatingSurface>
	)
}
