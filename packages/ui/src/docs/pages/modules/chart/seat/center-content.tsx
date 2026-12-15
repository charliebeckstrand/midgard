import { SeatChart } from 'ui/modules/chart'
import { Stat, StatValue } from 'ui/stat'

export default function CenterContent() {
	return (
		<SeatChart
			aria-label="House seats"
			groups={[
				{ seats: 214, color: 'blue', label: 'Democrats' },
				{ seats: 18, color: 'zinc', label: 'Not called', hollow: true },
				{ seats: 203, color: 'red', label: 'Republicans' },
			]}
		>
			<Stat className="items-center">
				<StatValue>435</StatValue>
			</Stat>
		</SeatChart>
	)
}
