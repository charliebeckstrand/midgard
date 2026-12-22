import { Example } from '../../../../kit/index.ts'
import ClientInfiniteScroll from './client-infinite-scroll.tsx'
import GroupedWindow from './grouped-window.tsx'
import LoadError from './load-error.tsx'
import MasterDetailWindow from './master-detail-window.tsx'
import ServerInfiniteScroll from './server-infinite-scroll.tsx'

export default function VirtualizationTab() {
	return (
		<>
			<Example of={ClientInfiniteScroll} />
			<Example of={GroupedWindow} />
			<Example of={MasterDetailWindow} />
			<Example of={ServerInfiniteScroll} />
			<Example of={LoadError} />
		</>
	)
}
