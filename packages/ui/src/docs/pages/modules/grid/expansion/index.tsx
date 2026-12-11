import { Example } from '../../../../kit/index.ts'
import ExpandableRows from './expandable-rows.tsx'
import GroupedExpandableRows from './grouped-expandable-rows.tsx'

export default function ExpandTab() {
	return (
		<>
			<Example of={ExpandableRows} />
			<Example of={GroupedExpandableRows} />
		</>
	)
}
