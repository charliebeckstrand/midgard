'use client'

import { X } from 'lucide-react'
import type { DOMAttributes } from 'react'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { IconButton } from '../icon-button'

/**
 * The X close of a panel header: a `bare` icon button with the label "Close"
 * in the language of the reader. It stays live in a locked scope, as
 * `ButtonClose` does. `CommandPalette` also puts it at the end of the line of
 * its search field. It is a client part because it reads the language for its
 * `aria-label`, so the file of `ButtonClose` stays static.
 *
 * @internal
 */
export function ButtonCloseX({
	slot,
	...handlers
}: { slot: string } & DOMAttributes<HTMLButtonElement>) {
	const intl = useIntl()

	return (
		<IconButton
			{...handlers}
			lockable={false}
			data-slot={slot}
			aria-label={intl.formatMessage(intlMessages.close)}
			icon={X}
		/>
	)
}
