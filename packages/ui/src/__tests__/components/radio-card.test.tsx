import { describe, expect, it, vi } from 'vitest'
import { Fieldset } from '../../components/fieldset'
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

	it('marks a checked card and a disabled one for styling', () => {
		const { container } = renderUI(
			<RadioGroup aria-label="Plan">
				<RadioCard name="plan" value="a" title="A" checked onChange={() => {}} />
				<RadioCard name="plan" value="b" title="B" disabled />
			</RadioGroup>,
		)

		const [a, b] = Array.from(container.querySelectorAll('[data-slot="radio-card"]'))

		expect(a).toHaveAttribute('data-checked', '')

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
})
