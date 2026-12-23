import { useIntl } from 'ui/primitives/intl'
import { Stat, StatLabel, StatValue } from 'ui/stat'

export default function StatPlayground() {
	const intl = useIntl()

	return (
		<Stat>
			<StatLabel>Revenue</StatLabel>
			<StatValue>
				{intl.formatNumber(1234, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}
			</StatValue>
		</Stat>
	)
}
