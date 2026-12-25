import { CreditCard, House, Package, Truck } from 'lucide-react'
import { Icon } from 'ui/icon'
import { Timeline, TimelineItem, TimelineTimestamp, TimelineTitle } from 'ui/timeline'

export default function WithPlainIcon() {
	return (
		<Timeline variant="plain">
			<TimelineItem marker={<Icon icon={<CreditCard />} />}>
				<TimelineTimestamp>Monday</TimelineTimestamp>
				<TimelineTitle>Payment received</TimelineTitle>
			</TimelineItem>
			<TimelineItem marker={<Icon icon={<Package />} />}>
				<TimelineTimestamp>Tuesday</TimelineTimestamp>
				<TimelineTitle>Packed</TimelineTitle>
			</TimelineItem>
			<TimelineItem current marker={<Icon icon={<Truck />} />}>
				<TimelineTimestamp>Wednesday</TimelineTimestamp>
				<TimelineTitle>Out for delivery</TimelineTitle>
			</TimelineItem>
			<TimelineItem marker={<Icon icon={<House />} />}>
				<TimelineTimestamp>Friday</TimelineTimestamp>
				<TimelineTitle>Delivered</TimelineTitle>
			</TimelineItem>
		</Timeline>
	)
}
