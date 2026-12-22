import { TimeAgo } from 'ui/time-ago'
import { SECOND, useNow } from './use-now.ts'

export default function TimeAgoPlayground() {
	const now = useNow()

	return <TimeAgo value={now - 30 * SECOND} />
}
