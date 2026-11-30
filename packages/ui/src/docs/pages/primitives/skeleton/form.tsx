import type { FormEvent } from 'react'
import { Button, ButtonSkeleton } from 'ui/button'
import { ControlSkeleton } from 'ui/control'
import { Heading, HeadingSkeleton } from 'ui/heading'
import { Input } from 'ui/input'
import { ReadyReveal } from 'ui/primitives/ready-reveal'
import { Stack } from 'ui/structure/stack'
import { Textarea, TextareaSkeleton } from 'ui/textarea'

// Chrome puts all fields that have no form into one form for the page. Thus a
// password field with no form can make the password manager of Chrome use a
// field of another example, such as a combobox, as the username.
function prevent(event: FormEvent) {
	event.preventDefault()
}

export default function Form() {
	return (
		<form onSubmit={prevent}>
			<Stack gap="lg">
				<ReadyReveal ready={false} placeholder={<HeadingSkeleton level={3} />}>
					<Heading level={3}>Create account</Heading>
				</ReadyReveal>
				<ReadyReveal ready={false} placeholder={<ControlSkeleton />}>
					<Input aria-label="Email" placeholder="Email" />
				</ReadyReveal>
				<ReadyReveal ready={false} placeholder={<ControlSkeleton />}>
					<Input aria-label="Password" placeholder="Password" type="password" />
				</ReadyReveal>
				<ReadyReveal ready={false} placeholder={<TextareaSkeleton />}>
					<Textarea aria-label="Bio" placeholder="Bio" />
				</ReadyReveal>
				<ReadyReveal ready={false} placeholder={<ButtonSkeleton />}>
					<Button color="blue">Sign up</Button>
				</ReadyReveal>
			</Stack>
		</form>
	)
}
