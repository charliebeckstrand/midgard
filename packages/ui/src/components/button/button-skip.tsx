'use client'

import { CornerDownLeft } from 'lucide-react'
import type { MouseEvent } from 'react'
import { focusSkipTarget } from '../../primitives/focus/focus-skip-target'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useLandmark } from '../../primitives/landmark/context'
import { k } from '../../recipes/kata/button-skip'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { Icon } from '../icon'
import { Kbd } from '../kbd'
import { Button } from './button'

const messages = defineMessages({
	skipToContent: {
		id: 'ui.buttonSkip.skipToContent',
		defaultMessage: 'Skip to content',
		description:
			'The link first in the tab order of a page that moves the focus past the navigation or the header to the main content.',
	},
})

/** Props for {@link ButtonSkip}. @internal */
export type ButtonSkipProps = {
	/** The id of the main landmark, which the link names and focuses. */
	targetId: string
}

/**
 * The "Skip to content" link of a layout (WCAG 2.4.1): first in the tab order,
 * and visible only with the focus. It moves the focus to the main landmark,
 * which takes `tabindex="-1"` until it loses the focus. Inside the main
 * landmark of another layout, the page has its skip link, so it renders
 * nothing.
 *
 * @internal
 */
export function ButtonSkip({ targetId }: ButtonSkipProps) {
	const intl = useIntl()

	if (useLandmark() === 'main') return null

	// The link moves the focus to its target itself. The hash would scroll only,
	// and a router can read a change of the hash as a navigation. A click with
	// Ctrl, Meta, or Alt stays with the browser, such as a new tab.
	const skip = (event: MouseEvent<HTMLElement>) => {
		if (hasBrowserModifier(event)) return

		event.preventDefault()

		const target = event.currentTarget.ownerDocument.getElementById(targetId)

		if (target) focusSkipTarget(target)
	}

	return (
		<Button
			href={`#${targetId}`}
			onClick={skip}
			variant="plain"
			color="inherit"
			// The key tells the reader to press Enter. Its icon is decorative, so
			// the name of the link stays its text.
			suffix={
				<Kbd>
					<Icon icon={CornerDownLeft} />
				</Kbd>
			}
			className={k().base}
		>
			{intl.formatMessage(messages.skipToContent)}
		</Button>
	)
}
