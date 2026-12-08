import type { AvatarProps } from 'ui/avatar'
import { Avatar } from 'ui/avatar'

export default function AvatarPlayground(props: AvatarProps) {
	return <Avatar initials="WC" alt="Wade Cooper" {...props} />
}
