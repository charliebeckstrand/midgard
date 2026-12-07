import { Example } from '../../../../kit/index.ts'
import StickyHeader from './sticky-header.tsx'
import WithHint from './with-hint.tsx'

export default function HeaderTab() {
	return (
		<>
			<Example of={StickyHeader} />
			<Example of={WithHint} />
		</>
	)
}
