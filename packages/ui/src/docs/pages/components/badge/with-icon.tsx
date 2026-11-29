import { Check, Clock, X } from 'lucide-react'
import { Badge } from 'ui/badge'
import { Icon } from 'ui/icon'
import { Flex } from 'ui/structure/flex'

export default function WithIcon() {
	return (
		<Flex gap="sm" wrap>
			<Badge color="green" prefix={<Icon icon={<Check />} />}>
				Verified
			</Badge>
			<Badge color="amber" prefix={<Icon icon={<Clock />} />}>
				Pending
			</Badge>
			<Badge variant="outline" suffix={<Icon icon={<X />} />}>
				Declined
			</Badge>
		</Flex>
	)
}
