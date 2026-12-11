import { Button } from 'ui/button'
import { Calendar } from 'ui/calendar'
import {
	Dialog,
	DialogBody,
	DialogHeader,
	DialogPanel,
	DialogTitle,
	DialogTrigger,
} from 'ui/dialog'

export default function AutoWidth() {
	return (
		<Dialog>
			<DialogTrigger>
				<Button variant="outline">Pick a date</Button>
			</DialogTrigger>
			{/* The calendar has a width of its own, so the panel takes that width. */}
			<DialogPanel width="auto">
				<DialogHeader>
					<DialogTitle>Pick a date</DialogTitle>
				</DialogHeader>
				<DialogBody>
					<Calendar aria-label="Date" defaultValue={new Date(2026, 5, 15)} />
				</DialogBody>
			</DialogPanel>
		</Dialog>
	)
}
