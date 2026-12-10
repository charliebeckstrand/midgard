import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'

// The values of each message of the avatar group, by key.
type AvatarGroupValues = {
	more: { count: number }
}

/**
 * The messages of the avatar group: the name of the avatar that counts the
 * avatars past `max`.
 *
 * @internal
 */
export const avatarGroupMessages: MessageSet<AvatarGroupValues> = defineMessages<AvatarGroupValues>(
	{
		more: {
			id: 'ui.avatarGroup.more',
			defaultMessage: '{count, number} more',
			description:
				'The name of the last avatar of a row of avatars, which stands for the avatars that the row does not show. The count is the number of those avatars.',
		},
	},
)
