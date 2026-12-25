import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Field, Fieldset, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, useFormSelector } from 'ui/modules/form'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'

type Profile = { name: string; email: string }

const empty: Profile = { name: '', email: '' }

function Clear({ onClear }: { onClear: () => void }) {
	const filled = useFormSelector((state) => Object.values(state.values).some(Boolean))

	return (
		filled && (
			<Button type="button" variant="plain" onClick={onClear}>
				Clear
			</Button>
		)
	)
}

export default function ControlledValues() {
	const [profile, setProfile] = useState(empty)

	const [loading, setLoading] = useState(false)

	const loadRef = useRef<HTMLButtonElement>(null)

	async function load() {
		setLoading(true)

		await new Promise((resolve) => setTimeout(resolve, 1000))

		setProfile({ name: 'Arlene McCoy', email: 'arlene@example.com' })

		setLoading(false)
	}

	function clear() {
		// A new reference on each press, because the form syncs only on a change of reference.
		setProfile({ ...empty })

		// Clear goes from view, so the focus moves to the button that stays.
		loadRef.current?.focus()
	}

	return (
		<Form defaultValues={empty} values={profile}>
			<Stack gap="lg">
				<Fieldset aria-label="Profile" disabled={loading}>
					<Stack gap="lg">
						<Field name="name" autoComplete="name">
							<Label>Name</Label>
							<Input />
						</Field>
						<Field name="email" autoComplete="email">
							<Label>Email</Label>
							<Input type="email" />
						</Field>
					</Stack>
				</Fieldset>
				<Flex gap="sm">
					<Button ref={loadRef} type="button" loading={loading} onClick={load}>
						Load profile
					</Button>
					<Clear onClear={clear} />
				</Flex>
			</Stack>
		</Form>
	)
}
