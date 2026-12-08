import { Card } from 'ui/card'
import type { SplitProps } from 'ui/structure/split'
import { Split } from 'ui/structure/split'

export default function SplitPlayground(props: SplitProps) {
	return (
		<Split {...props}>
			<Card>Left</Card>
			<Card>Right</Card>
		</Split>
	)
}
