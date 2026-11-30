import { type FormEvent, useState } from 'react'
import { Button, ButtonSkeleton } from 'ui/button'
import { ControlSkeleton } from 'ui/control'
import { Label } from 'ui/fieldset'
import { Heading, HeadingSkeleton } from 'ui/heading'
import { Input } from 'ui/input'
import { Reveal } from 'ui/primitives/reveal'
import { Stack } from 'ui/structure/stack'
import { Switch, SwitchField } from 'ui/switch'
import { Textarea, TextareaSkeleton } from 'ui/textarea'

// Chrome puts all fields that have no form into one form for the page. Thus a
// password field with no form can make the password manager of Chrome use a
// field of another example, such as a combobox, as the username.
function prevent(event: FormEvent) {
	event.preventDefault()
}

// One flag gates each leaf, so the leaves reveal together. Only the first
// reveal has `loadingLabel`, so the announcer speaks the load one time.
export default function Form() {
	const [loading, setLoading] = useState(true)

	return (
		<Stack gap="lg">
			<SwitchField>
				<Switch checked={loading} onChange={(event) => setLoading(event.target.checked)} />
				<Label>Loading</Label>
			</SwitchField>
			<form onSubmit={prevent}>
				<Stack gap="lg">
					<Reveal
						loading={loading}
						loadingLabel="Loading the form"
						fallback={<HeadingSkeleton level={3} />}
					>
						<Heading level={3}>Create account</Heading>
					</Reveal>
					<Reveal loading={loading} fallback={<ControlSkeleton />}>
						<Input aria-label="Email" placeholder="Email" />
					</Reveal>
					<Reveal loading={loading} fallback={<ControlSkeleton />}>
						<Input aria-label="Password" placeholder="Password" type="password" />
					</Reveal>
					<Reveal loading={loading} fallback={<TextareaSkeleton />}>
						<Textarea aria-label="Bio" placeholder="Bio" />
					</Reveal>
					<Reveal loading={loading} fallback={<ButtonSkeleton />}>
						<Button color="blue">Sign up</Button>
					</Reveal>
				</Stack>
			</form>
		</Stack>
	)
}
