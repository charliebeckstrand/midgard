import { useState } from 'react'
import { Accordion, AccordionItem, AccordionPanel, AccordionTrigger } from 'ui/accordion'
import { Text } from 'ui/text'
import { items } from './items.ts'

export default function Controlled() {
	const [open, setOpen] = useState<string | null>('returns')

	return (
		<>
			<Accordion region={false} value={open} onValueChange={setOpen}>
				{items.map((item) => (
					<AccordionItem key={item.value} value={item.value}>
						<AccordionTrigger>{item.title}</AccordionTrigger>
						<AccordionPanel>{item.body}</AccordionPanel>
					</AccordionItem>
				))}
			</Accordion>
			<Text>Value: {items.find((item) => item.value === open)?.title ?? 'Empty'}</Text>
		</>
	)
}
