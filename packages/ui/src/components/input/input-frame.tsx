'use client'

import type { ReactNode } from 'react'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import type { DensityStep } from '../../core/density/steps'
import { ControlFrame } from '../../primitives/control/control-frame'
import { HeadlessShell } from '../../primitives/headless/headless-shell'
import { hasContent } from '../../utilities/children'

type InputFrameProps = {
	input: ReactNode
	prefix: ReactNode
	suffix: ReactNode
	/** The slots of the unit: the frame (`base`) and the affix slots. */
	slots: { readonly base: string; readonly prefix: string; readonly suffix: string }
	/** The `size` of the input. A step makes the frame a density scope. */
	density?: DensityStep
	/** Whether the input is disabled. Each affix slot then takes `aria-disabled`. */
	disabled?: boolean
}

/**
 * Density-scoped affix frame around the bare `<input>`. Each prefix and suffix
 * slot is a scope one step below the frame (`data-density="slot"`), so the slot
 * content renders one step smaller than the input. The caller resolves the
 * slots of its unit, with `affixed` from {@link hasContent}, which also
 * guards each affix here. Under `<HeadlessProvider>`, the frame and each affix
 * slot drop their element, and the affixes render bare beside the field.
 *
 * A disabled input dims its frame, the affixes included. Each affix slot then
 * takes `aria-disabled`, so AT reads the text of an affix, such as a card brand
 * or a list of tags, as part of an inactive control. WCAG 1.4.3 exempts that
 * text from the contrast minimum, and axe reads the state from the slot.
 *
 * @internal
 */
export function InputFrame({ input, prefix, suffix, slots, density, disabled }: InputFrameProps) {
	const hasPrefix = hasContent(prefix)

	const hasSuffix = hasContent(suffix)

	return (
		<ControlFrame density={density} className={cn(slots.base)}>
			{hasPrefix && (
				<HeadlessShell
					data-slot="prefix"
					data-density="slot"
					aria-disabled={ariaAttr(disabled)}
					className={cn(slots.prefix)}
				>
					{prefix}
				</HeadlessShell>
			)}

			{input}

			{hasSuffix && (
				<HeadlessShell
					data-slot="suffix"
					data-density="slot"
					aria-disabled={ariaAttr(disabled)}
					className={cn(slots.suffix)}
				>
					{suffix}
				</HeadlessShell>
			)}
		</ControlFrame>
	)
}
