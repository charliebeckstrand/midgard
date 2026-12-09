'use client'

import type { FloatingRootContext } from '@floating-ui/react'
import type { CSSProperties, ReactNode } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { ScaleStep } from '../../core/density/scale'
import type { FloatingSurfaceProps } from '../../primitives/floating/floating-surface'
import { FloatingSurface } from '../../primitives/floating/floating-surface'
import { useGlass } from '../../primitives/glass/context'
import { useIntl } from '../../primitives/intl/context'
import * as m from '../../primitives/motion/motion-elements'
import type { scale } from '../../recipes/kata/color-picker'
import { k } from '../../recipes/kata/color-picker'
import { Box } from '../../structure/box'
import { getTabbableElements } from '../../utilities/tabbable'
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
	children: ReactNode
}

/**
 * Portals the picker panel into a focus-managed, animated floating dialog
 * positioned by Floating UI. An explicit `size` makes the panel a density scope,
 * and the panel adopts glass styling from context.
 *
 * @remarks
 * Mounts only while `open`; {@link https://floating-ui.com | Floating UI}
 * supplies `floatingStyles` and the dismiss/role props. The open moves the
 * focus to the first tabbable control (`focusArrival`). `useFloatingDisclosure`'s
 * `returnFocusTo` gives the focus back: Escape returns focus to the trigger,
 * while an outside-press lets focus follow the pointer.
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
	children,
}: ColorPickerContentProps) {
	const intl = useIntl()

	const glass = useGlass()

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
			aria-label={intl.formatMessage(colorMessages.select)}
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
