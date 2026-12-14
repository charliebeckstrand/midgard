import type { FormEvent } from 'react'
import { useState } from 'react'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from 'ui/popover'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { files } from './files.ts'

export default function WithForm() {
	const [open, setOpen] = useState(false)

	const [name, setName] = useState(files.report)

	function save(event: FormEvent<HTMLFormElement>) {
		event.preventDefault()

		setName(String(new FormData(event.currentTarget).get('name')))

		setOpen(false)
	}

	return (
		<>
			<Popover placement="bottom-start" open={open} onOpenChange={setOpen}>
				<PopoverTrigger>
					<Button variant="outline">Rename</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Rename the file" initialFocus>
					<form onSubmit={save}>
						<Stack gap="md">
							<Field>
								<Label>Name</Label>
								<Input name="name" defaultValue={name} required />
							</Field>
							<Flex justify="end" gap="sm">
								<PopoverClose>
									<Button type="button" variant="plain">
										Cancel
									</Button>
								</PopoverClose>
								<Button type="submit">Save</Button>
							</Flex>
						</Stack>
					</form>
				</PopoverContent>
			</Popover>
			<Text>Value: {name}</Text>
		</>
	)
}
