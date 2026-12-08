import { CircleDollarSign, Clock, ShoppingCart } from 'lucide-react'
import type { ReactNode } from 'react'
import { Badge } from 'ui/badge'
import { useDensityStep } from 'ui/primitives/density'
import { useIntl } from 'ui/primitives/intl'
import type { DensityLevel } from 'ui/providers/density'
import { DensityProvider } from 'ui/providers/density'
import { Flex } from 'ui/structure/flex'
import { orders } from '../../../data/commerce.ts'

type StatChipProps = {
	icon: ReactNode
	label: string
	shortLabel: string
	value: string
}

// The CSS sets the size of the badge at each step. The chip reads the step
// only to change its content: the lg step shows the full label, the md step
// shows the short label, and a smaller step also drops the icon.
//
// The chip reads the step of the `DensityProvider` around it, which the server
// also renders. Outside each provider, the step comes from the root element,
// and it is `md` on the server and in the hydration render.
function StatChip({ icon, label, shortLabel, value }: StatChipProps) {
	const step = useDensityStep()

	const wide = step === 'lg' || step === 'xl'

	const narrow = step === 'sm' || step === 'xs'

	return (
		<Badge prefix={narrow ? undefined : icon}>
			{wide ? label : shortLabel} {value}
		</Badge>
	)
}

export default function ContentByStep({ density }: { density: DensityLevel }) {
	const intl = useIntl()

	const revenue = orders.reduce((sum, order) => sum + order.amount, 0)

	const pending = orders.filter((order) => order.status === 'pending').length

	return (
		<DensityProvider density={density}>
			<Flex gap="sm" wrap>
				<StatChip
					icon={<CircleDollarSign />}
					label="Total revenue"
					shortLabel="Revenue"
					value={intl.formatNumber(revenue, { style: 'currency', currency: 'USD' })}
				/>
				<StatChip
					icon={<ShoppingCart />}
					label="Total orders"
					shortLabel="Orders"
					value={intl.formatNumber(orders.length)}
				/>
				<StatChip
					icon={<Clock />}
					label="Pending orders"
					shortLabel="Pending"
					value={intl.formatNumber(pending)}
				/>
			</Flex>
		</DensityProvider>
	)
}
