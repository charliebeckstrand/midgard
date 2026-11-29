import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Stack } from 'ui/structure/stack'

export default function Severity() {
	return (
		<Stack gap="lg">
			<Field severity="error">
				<Label>Username</Label>
				<Input defaultValue="admin" />
				<Message>This username is taken.</Message>
			</Field>
			<Field severity="warning">
				<Label>Email</Label>
				<Input type="email" defaultValue="wade@exmaple.com" />
				<Message>Check the domain. Did you mean example.com?</Message>
			</Field>
			<Field severity="success">
				<Label>Promo code</Label>
				<Input defaultValue="SPRING25" />
				<Message>The code takes 25% off your order.</Message>
			</Field>
		</Stack>
	)
}
