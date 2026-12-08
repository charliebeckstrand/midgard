import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import type { Mount } from 'ui/primitives/mount'
import { MountHold, useMountHold } from 'ui/primitives/mount'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

const steps = [
	{ value: 'shipping', label: 'Shipping', fieldLabel: 'Delivery instructions' },
	{ value: 'billing', label: 'Billing', fieldLabel: 'Company name' },
	{ value: 'gift', label: 'Gift', fieldLabel: 'Gift message' },
]

// `useMountHold` resolves the hold of one panel from the policy, and
// `MountHold` applies it. Under `always` and `lazy`, a panel that is not
// active stays in the tree in a hidden `<Activity>`, so its field keeps the
// text. Under `active`, the panel unmounts, and the text resets. A panel that
// is not present renders nothing.
function CheckoutPanel({
	active,
	mount,
	label,
	fieldLabel,
}: {
	active: boolean
	mount: Mount
	label: string
	fieldLabel: string
}) {
	const hold = useMountHold(active, mount)

	if (!hold.present) return null

	return (
		<MountHold hold={hold} name={label}>
			<Field>
				<Label>{fieldLabel}</Label>
				<Input />
			</Field>
		</MountHold>
	)
}

export default function MountPolicy({ mount }: { mount: Mount }) {
	const [step, setStep] = useState('shipping')

	return (
		<Stack gap="lg">
			<Text tone="muted">Type in the field, and then select another step.</Text>
			{/* Each pick shows another panel, so an arrow key moves only the focus. */}
			<Segment
				activation="manual"
				value={step}
				onValueChange={(value) => setStep(value ?? 'shipping')}
			>
				<SegmentControl aria-label="Checkout step">
					{steps.map(({ value, label }) => (
						<SegmentItem key={value} value={value}>
							{label}
						</SegmentItem>
					))}
				</SegmentControl>
			</Segment>
			{steps.map(({ value, label, fieldLabel }) => (
				<CheckoutPanel
					key={value}
					active={value === step}
					mount={mount}
					label={label}
					fieldLabel={fieldLabel}
				/>
			))}
		</Stack>
	)
}
