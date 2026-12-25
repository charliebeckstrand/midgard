import { Check } from 'lucide-react'
import { Avatar } from 'ui/avatar'
import { Icon } from 'ui/icon'
import { Timeline, TimelineItem, TimelineTimestamp, TimelineTitle } from 'ui/timeline'
import { person } from '../../../data/people.ts'

const wade = person(1)

const arlene = person(2)

// The build has no person, so its row shows an icon in the color of its status.
export default function WithAvatar() {
	return (
		<Timeline>
			<TimelineItem marker={<Avatar initials={wade.initials} color={wade.color} />}>
				<TimelineTimestamp>9:02 AM</TimelineTimestamp>
				<TimelineTitle>{wade.name} opened the request</TimelineTitle>
			</TimelineItem>
			<TimelineItem status="active" marker={<Icon icon={<Check />} />}>
				<TimelineTimestamp>9:05 AM</TimelineTimestamp>
				<TimelineTitle>Build passed</TimelineTitle>
			</TimelineItem>
			<TimelineItem marker={<Avatar initials={arlene.initials} color={arlene.color} />}>
				<TimelineTimestamp>9:11 AM</TimelineTimestamp>
				<TimelineTitle>{arlene.name} approved the request</TimelineTitle>
			</TimelineItem>
		</Timeline>
	)
}
