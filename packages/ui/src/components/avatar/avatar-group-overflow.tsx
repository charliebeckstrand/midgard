'use client'

import { useIntl } from '../../primitives/intl/context'
import { Avatar } from './avatar'
import { avatarGroupMessages } from './avatar-group-messages'

/**
 * The last avatar of an {@link AvatarGroup} with `max`. It shows `+N`, and its
 * name is "N more", in the language of the reader. A client leaf, because the
 * name takes the count as a value.
 *
 * @internal
 */
export function AvatarGroupOverflow({ count }: { count: number }) {
	const intl = useIntl()

	return (
		<Avatar initials={`+${count}`} alt={intl.formatMessage(avatarGroupMessages.more, { count })} />
	)
}
