import { describe, expect, it, vi } from 'vitest'
import { Field, Fieldset, Label } from '../../components/fieldset'
import type { RadioGroupProps } from '../../components/radio'
import { RadioCard, RadioGroup } from '../../components/radio'
import { bySlot, renderUI, screen, setupUser } from '../helpers'

function Plans({ onChange = () => {} }: { onChange?: (value: string) => void }) {
	return (
		<RadioGroup aria-label="Plan">
			<RadioCard
				name="plan"
				value="starter"
				title="Starter"
				description="For one person."
				onChange={() => onChange('starter')}
			>
				<span>Badge</span>
			</RadioCard>
			<RadioCard
				name="plan"
				value="team"
				title="Team"
				description="For a small team."
				onChange={() => onChange('team')}
			/>
		</RadioGroup>
	)
}

describe('RadioCard', () => {
	it('renders with data-slot="radio-card" around a native radio', () => {
		const { container } = renderUI(<Plans />)

		const card = bySlot(container, 'radio-card')

		expect(card?.tagName).toBe('LABEL')

		expect(bySlot(card as HTMLElement, 'radio')).toHaveAttribute('type', 'radio')
	})

	it('is named by its title and described by its description, badges left out', () => {
		renderUI(<Plans />)

		const radio = screen.getByRole('radio', { name: 'Starter' })

		expect(radio).toHaveAccessibleDescription('For one person.')
	})

	it('chooses the radio from a click anywhere on the card', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(<Plans onChange={onChange} />)

		await user.click(screen.getByText('For a small team.'))

		expect(onChange).toHaveBeenCalledWith('team')
	})

	it('marks a disabled card for styling', () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<RadioCard name="plan" value="a" title="A" />
				<RadioCard name="plan" value="b" title="B" disabled />
			</RadioGroup>,
		)

		const [a, b] = Array.from(container.querySelectorAll('[data-slot="radio-card"]'))

		expect(a).not.toHaveAttribute('data-disabled')

		expect(b).toHaveAttribute('data-disabled', '')

		expect(screen.getByRole('radio', { name: 'B' })).toBeDisabled()
	})

	it('follows an enclosing disabled Fieldset', () => {
		renderUI(
			<Fieldset disabled>
				<RadioGroup aria-label="Plan">
					<RadioCard name="plan" value="a" title="A" />
				</RadioGroup>
			</Fieldset>,
		)

		expect(screen.getByRole('radio', { name: 'A' })).toBeDisabled()
	})

	it('does not take the id of a Field that holds its group', () => {
		renderUI(
			<Field>
				<Label>Plan</Label>
				<RadioGroup>
					<RadioCard name="plan" value="a" title="A" />
					<RadioCard name="plan" value="b" title="B" />
				</RadioGroup>
			</Field>,
		)

		expect(screen.getAllByRole('radio').map((radio) => radio.id)).toEqual(['', ''])
	})

	it('keeps its state in a read-only group', async () => {
		const user = setupUser()

		const onChange = vi.fn()

		renderUI(
			<RadioGroup aria-label="Plan" readOnly>
				<RadioCard name="plan" value="a" title="A" defaultChecked />
				<RadioCard name="plan" value="b" title="B" onChange={onChange} />
			</RadioGroup>,
		)

		await user.click(screen.getByText('B'))

		expect(screen.getByRole('radio', { name: 'A' })).toBeChecked()

		expect(onChange).not.toHaveBeenCalled()
	})

	it('adds the label of the consumer after its title', () => {
		renderUI(
			<>
				<span id="plan-note">Billed yearly</span>
				<RadioCard name="plan" value="a" title="A" aria-labelledby="plan-note" />
			</>,
		)

		expect(screen.getByRole('radio', { name: 'A Billed yearly' })).toBeInTheDocument()
	})
})

describe('the columns of a RadioGroup', () => {
	function group(props: RadioGroupProps) {
		renderUI(
			<RadioGroup aria-label="Plan" {...props}>
				<RadioCard name="plan" value="a" title="A" />
				<RadioCard name="plan" value="b" title="B" />
			</RadioGroup>,
		)

		return screen.getByRole('radiogroup', { name: 'Plan' })
	}

	it.each([undefined, 1] as const)('keeps the stack of the variant with columns %s', (columns) => {
		const radiogroup = group({ columns })

		expect(radiogroup).not.toHaveAttribute('data-columns')

		expect(radiogroup).toHaveAttribute('data-variant', 'outline')

		expect(radiogroup).not.toHaveClass('grid')
	})

	it.each([
		['outline', 2],
		['separated', 2],
		['outline', { initial: 1, md: 2 }],
	] as const)('is a grid of separated cards in an %s group with columns %o', (variant, columns) => {
		const radiogroup = group({ variant, columns })

		expect(radiogroup).toHaveAttribute('data-columns', '')

		expect(radiogroup).toHaveAttribute('data-variant', 'separated')

		expect(radiogroup).toHaveClass('grid')
	})
})
