import { useState } from 'react'
import { Button } from 'ui/button'
import {
	Sheet,
	SheetBody,
	SheetDescription,
	SheetHeader,
	SheetPanel,
	SheetTitle,
	SheetTrigger,
} from 'ui/sheet'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

const activity = [
	'Mia Chen uploaded brand-guide.pdf.',
	'Tom Cook renamed the folder Drafts to Archive.',
	'Ravi Shah shared the project with the design team.',
]

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger>
				<Button variant="outline">Show activity</Button>
			</SheetTrigger>
			<SheetPanel>
				<SheetHeader>
					<SheetTitle>Activity</SheetTitle>
					<SheetDescription>The last changes in this project</SheetDescription>
				</SheetHeader>
				<SheetBody>
					<Stack gap="sm">
						{activity.map((line) => (
							<Text key={line} tone="muted">
								{line}
							</Text>
						))}
					</Stack>
				</SheetBody>
				{/* With no footer of its own, the sheet shows the standard Close button. */}
			</SheetPanel>
		</Sheet>
	)
}
