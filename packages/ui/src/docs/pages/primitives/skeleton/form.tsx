import { type FormEvent, useState } from 'react'
import { Button, ButtonSkeleton } from 'ui/button'
import { ControlSkeleton } from 'ui/control'
import { Heading, HeadingSkeleton } from 'ui/heading'
import { Input } from 'ui/input'
import { ReadyReveal } from 'ui/primitives/ready-reveal'
import { Stack } from 'ui/structure/stack'
import { Textarea, TextareaSkeleton } from 'ui/textarea'
import { resetButtonProps } from '../../../kit/reset-button.tsx'

// Chrome puts all fields that have no form into one form for the page. Thus a
// password field with no form can make the password manager of Chrome use a
// field of another example, such as a combobox, as the username.
function prevent(event: FormEvent) {
	event.preventDefault()
}

const simulateProps = { variant: 'outline', children: 'Simulate load' } as const

export default function Form() {
	const [ready, setReady] = useState(false)

	return (
		<>
			<Button {...(ready ? resetButtonProps : simulateProps)} onClick={() => setReady(!ready)} />
			<form onSubmit={prevent}>
				<Stack gap="lg">
					<ReadyReveal ready={ready} placeholder={<HeadingSkeleton level={3} />}>
						<Heading level={3}>Create account</Heading>
					</ReadyReveal>
					<ReadyReveal ready={ready} placeholder={<ControlSkeleton />}>
						<Input aria-label="Email" placeholder="Email" />
					</ReadyReveal>
					<ReadyReveal ready={ready} placeholder={<ControlSkeleton />}>
						<Input aria-label="Password" placeholder="Password" type="password" />
					</ReadyReveal>
					<ReadyReveal ready={ready} placeholder={<TextareaSkeleton />}>
						<Textarea aria-label="Bio" placeholder="Bio" />
					</ReadyReveal>
					<ReadyReveal ready={ready} placeholder={<ButtonSkeleton />}>
						<Button color="blue">Sign up</Button>
					</ReadyReveal>
				</Stack>
			</form>
		</>
	)
}
