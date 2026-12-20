import { Avatar, AvatarGroup } from 'ui/avatar'
import { members } from './members.ts'

export default function AvatarGroupExample() {
	return (
		<AvatarGroup max={3} role="group" aria-label="Project members">
			{members.map((member) => (
				<Avatar
					key={member.name}
					color={member.color}
					initials={member.initials}
					alt={member.name}
				/>
			))}
		</AvatarGroup>
	)
}
