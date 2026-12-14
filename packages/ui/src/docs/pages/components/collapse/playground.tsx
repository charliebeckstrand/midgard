import type { CollapseProps } from 'ui/collapse'
import { Collapse, CollapseIndicator, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Text } from 'ui/text'

export default function CollapsePlayground(props: CollapseProps) {
	return (
		<Collapse {...props}>
			<CollapseTrigger>
				Show details
				<CollapseIndicator />
			</CollapseTrigger>
			<CollapsePanel>
				<Text tone="muted">
					Your order ships in one business day. You get a tracking link by email.
				</Text>
			</CollapsePanel>
		</Collapse>
	)
}
