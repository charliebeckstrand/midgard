import api from 'virtual:docs/api/modules/events'
import { ApiTable, Example } from '../../../kit/index.ts'
import MaskASecret from './mask-a-secret.tsx'
import RecordAnEvent from './record-an-event.tsx'
import ReportABug from './report-a-bug.tsx'
import TurnOnTheEvents from './turn-on-the-events.tsx'

export default function EventsPage() {
	return (
		<>
			<Example of={TurnOnTheEvents} />
			<Example of={ReportABug} />
			<Example of={RecordAnEvent} />
			<Example of={MaskASecret} />
			<ApiTable api={api} />
		</>
	)
}
