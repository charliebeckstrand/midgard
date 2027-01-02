import { describe, expect, it } from 'vitest'
import { ProgressBar, ProgressGauge } from '../../components/progress'
import { GAUGE_STEP_GAP } from '../../components/progress/progress-gauge-constants'
import { stepLevel, stepShare, stepTransition } from '../../components/progress/progress-steps'
import { LocaleProvider } from '../../providers/locale'
import { bySlot, renderUI, screen } from '../helpers'

describe('ProgressBar', () => {
	it('sets progressbar role and aria attributes', () => {
		const { container } = renderUI(<ProgressBar value={50} max={100} aria-label="Progress" />)

		const el = bySlot(container, 'progress-bar')

		expect(el).toHaveRole('progressbar')

		expect(el).toHaveAttribute('aria-valuenow', '50')

		expect(el).toHaveAttribute('aria-valuemin', '0')

		expect(el).toHaveAttribute('aria-valuemax', '100')
	})

	it.each([
		['NaN', Number.NaN],
		['undefined', undefined],
	])('renders an indeterminate bar, with no aria-valuenow, for value=%s', (_name, value) => {
		renderUI(<ProgressBar value={value} aria-label="Loading" />)

		expect(screen.getByRole('progressbar')).not.toHaveAttribute('aria-valuenow')
	})

	it('clamps aria-valuenow to max when value exceeds it', () => {
		const { container } = renderUI(<ProgressBar value={150} max={100} aria-label="Progress" />)

		expect(bySlot(container, 'progress-bar')).toHaveAttribute('aria-valuenow', '100')
	})

	it('keeps the progressbar role when a consumer passes another role', () => {
		// The props type has no `role`, so a cast reaches the spread.
		const stray = { role: 'status' } as Record<string, string>

		renderUI(<ProgressBar value={50} aria-label="Progress" {...stray} />)

		expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
	})

	it('honors aria-labelledby instead of aria-label', () => {
		const { container } = renderUI(
			<>
				<span id="lbl">Progress</span>
				<ProgressBar value={50} aria-labelledby="lbl" />
			</>,
		)

		const el = bySlot(container, 'progress-bar')

		expect(el).toHaveAttribute('aria-labelledby', 'lbl')
	})
})

describe('ProgressBar with a raw CSS color', () => {
	/** The element that carries the raw color, and the one with the palette fill, if any. */
	const fills = (container: HTMLElement) => ({
		raw: [...container.querySelectorAll<HTMLElement>('.bg-\\(--progress-fill\\)')].map((el) =>
			el.style.getPropertyValue('--progress-fill'),
		),
		palette: container.querySelectorAll('[class*="bg-zinc-600"], [class*="bg-blue-600"]').length,
	})

	it('fills the bar with the color, and not with a palette color', () => {
		const { container } = renderUI(<ProgressBar value={50} color="#ffcc00" aria-label="Share" />)

		expect(fills(container)).toEqual({ raw: ['#ffcc00'], palette: 0 })
	})

	it('fills the steps and the sweep with the color', () => {
		const steps = renderUI(
			<ProgressBar value={1} max={2} steps={2} color="#ffcc00" aria-label="Steps" />,
		)

		expect(fills(steps.container)).toEqual({ raw: ['#ffcc00', '#ffcc00'], palette: 0 })

		const sweep = renderUI(<ProgressBar color="#ffcc00" aria-label="Loading" />)

		expect(fills(sweep.container)).toEqual({ raw: ['#ffcc00'], palette: 0 })

		const marked = renderUI(
			<ProgressBar color="#ffcc00" marks={[{ value: 50 }]} aria-label="Loading to a mark" />,
		)

		expect(fills(marked.container)).toEqual({ raw: ['#ffcc00'], palette: 0 })
	})

	it('fills each segment with its own color, raw or palette', () => {
		const { container } = renderUI(
			<ProgressBar
				segments={[
					{ value: 30, color: '#ffcc00', label: 'A' },
					{ value: 20, color: 'blue', label: 'B' },
				]}
				aria-label="Split"
			/>,
		)

		expect(fills(container)).toEqual({ raw: ['#ffcc00'], palette: 1 })
	})
})

describe('ProgressBar segments and marks', () => {
	const seats = [
		{ value: 252, color: 'blue', label: 'Democrats' },
		{ value: 161, color: 'red', label: 'Republicans', from: 'end' },
	] as const

	it('is an image with a description of each segment and the marks', () => {
		renderUI(
			<ProgressBar
				max={435}
				segments={[...seats]}
				marks={[{ value: 218, label: '218 for a majority.' }]}
				aria-label="House seats"
			/>,
		)

		const bar = screen.getByRole('img', { name: 'House seats' })

		expect(bar).not.toHaveAttribute('aria-valuenow')

		expect(bar).toHaveAccessibleDescription(
			'Democrats 252, Republicans 161, of 435. 218 for a majority.',
		)
	})

	it('stays a progressbar at the value of one segment', () => {
		renderUI(
			<ProgressBar
				max={10}
				segments={[{ value: 4, color: 'green', label: 'Done' }]}
				aria-label="Tasks"
			/>,
		)

		expect(screen.getByRole('progressbar', { name: 'Tasks' })).toHaveAttribute('aria-valuenow', '4')
	})

	it('draws the segments from the end in reverse order after a spacer', () => {
		const { container } = renderUI(
			<ProgressBar
				max={100}
				segments={[
					{ value: 30, color: 'blue', label: 'A' },
					{ value: 20, color: 'red', label: 'B', from: 'end' },
					{ value: 10, color: 'amber', label: 'C', from: 'end' },
				]}
				aria-label="Split"
			/>,
		)

		const row = bySlot(container, 'progress-bar')?.firstElementChild

		const from = [...(row?.children ?? [])].map((el) => el.getAttribute('data-from') ?? 'spacer')

		expect(from).toEqual(['start', 'spacer', 'end', 'end'])
	})

	it('leaves out the spacer when the segments fill the bar', () => {
		const { container } = renderUI(
			<ProgressBar max={413} segments={[...seats]} aria-label="House seats" />,
		)

		expect(bySlot(container, 'progress-bar')?.firstElementChild?.children).toHaveLength(2)
	})

	it('keeps a plain value as a progressbar under marks, with the mark label as its description', () => {
		const { container } = renderUI(
			<ProgressBar value={60} marks={[{ value: 50, label: 'Half' }]} aria-label="Lead" />,
		)

		const bar = screen.getByRole('progressbar', { name: 'Lead' })

		expect(bar).toHaveAttribute('aria-valuenow', '60')

		expect(bar).toHaveAccessibleDescription('Half')

		expect(container.querySelectorAll('[data-slot=progress-mark]')).toHaveLength(1)
	})

	it('sets no description when the marks have no label', () => {
		renderUI(<ProgressBar value={60} marks={[{ value: 50 }]} aria-label="Lead" />)

		expect(screen.getByRole('progressbar', { name: 'Lead' })).not.toHaveAttribute(
			'aria-describedby',
		)
	})

	it('keeps only the description of the consumer when the marks have no label', () => {
		renderUI(
			<ProgressBar value={60} marks={[{ value: 50 }]} aria-label="Lead" aria-describedby="note" />,
		)

		expect(screen.getByRole('progressbar', { name: 'Lead' })).toHaveAttribute(
			'aria-describedby',
			'note',
		)
	})

	it('keeps the description of the consumer', () => {
		renderUI(
			<>
				<span id="note">Unofficial.</span>
				<ProgressBar
					max={435}
					segments={[...seats]}
					aria-label="House seats"
					aria-describedby="note"
				/>
			</>,
		)

		expect(screen.getByRole('img')).toHaveAccessibleDescription(
			'Unofficial. Democrats 252, Republicans 161, of 435.',
		)
	})

	it('writes the description in the digits of the locale', () => {
		renderUI(
			<LocaleProvider locale="ar-EG">
				<ProgressBar max={435} segments={[...seats]} aria-label="House seats" />
			</LocaleProvider>,
		)

		expect(screen.getByRole('img').getAttribute('aria-describedby')).toBeTruthy()

		expect(screen.getByText(/٢٥٢/)).toBeInTheDocument()
	})
})

describe('ProgressBar steps', () => {
	const findSteps = (container: HTMLElement) =>
		Array.from(bySlot(container, 'progress-steps')?.children ?? []) as HTMLElement[]

	it('has no steps row without steps', () => {
		const { container } = renderUI(<ProgressBar value={40} aria-label="Progress" />)

		expect(bySlot(container, 'progress-steps')).toBeNull()
	})

	it.each([
		[5, 5],
		[3.4, 3],
		[1, 2],
		[{ count: 4, shape: 'rounded' as const }, 4],
	])('divides the track into the steps of steps=%o', (steps, drawn) => {
		const { container } = renderUI(<ProgressBar value={40} steps={steps} aria-label="Progress" />)

		expect(findSteps(container)).toHaveLength(drawn)
	})

	it('rounds each step of the rounded shape only', () => {
		const flat = renderUI(<ProgressBar value={2} max={4} steps={4} aria-label="Flat" />)

		const round = renderUI(
			<ProgressBar value={2} max={4} steps={{ count: 4, shape: 'rounded' }} aria-label="Round" />,
		)

		expect(findSteps(flat.container)[1]?.className).not.toContain('rounded-full')

		expect(findSteps(round.container)[1]?.className).toContain('rounded-full')
	})

	it('keeps the role and the value with steps', () => {
		const { container } = renderUI(
			<ProgressBar value={3} max={5} steps={5} aria-label="Onboarding" />,
		)

		const el = bySlot(container, 'progress-bar')

		expect(el).toHaveRole('progressbar')

		expect(el).toHaveAttribute('aria-valuenow', '3')

		expect(el).toHaveAttribute('aria-valuemax', '5')
	})

	it('shows no steps when indeterminate', () => {
		const { container } = renderUI(<ProgressBar steps={5} aria-label="Loading" />)

		const el = bySlot(container, 'progress-bar')

		expect(el).toHaveRole('progressbar')

		expect(el).not.toHaveAttribute('aria-valuenow')

		expect(bySlot(container, 'progress-steps')).toBeNull()
	})
})

describe('ProgressGauge', () => {
	it('sets progressbar role and aria attributes', () => {
		const { container } = renderUI(<ProgressGauge value={75} max={100} aria-label="Progress" />)

		const el = bySlot(container, 'progress-gauge')

		expect(el).toHaveRole('progressbar')

		expect(el).toHaveAttribute('aria-valuenow', '75')

		expect(el).toHaveAttribute('aria-valuemax', '100')
	})

	it('clamps aria-valuenow to max when value exceeds it', () => {
		const { container } = renderUI(<ProgressGauge value={150} max={100} aria-label="Progress" />)

		expect(bySlot(container, 'progress-gauge')).toHaveAttribute('aria-valuenow', '100')
	})

	it('renders a numeric readout when centerLabel is true', () => {
		renderUI(<ProgressGauge value={42} centerLabel aria-label="Progress" />)

		expect(screen.getByText('42')).toBeInTheDocument()
	})

	it('writes the numeric readout in the digits of the locale', () => {
		renderUI(
			<LocaleProvider locale="ar-EG">
				<ProgressGauge value={42} centerLabel aria-label="Progress" />
			</LocaleProvider>,
		)

		expect(screen.getByText('٤٢')).toBeInTheDocument()
	})

	it('renders a custom label node when provided', () => {
		renderUI(<ProgressGauge value={75} centerLabel={<span>3 of 4</span>} aria-label="Progress" />)

		expect(screen.getByText('3 of 4')).toBeInTheDocument()
	})

	it.each([
		['centerLabel={false}', false],
		['no centerLabel', undefined],
	])('renders no readout slot for %s', (_name, centerLabel) => {
		const { container } = renderUI(
			<ProgressGauge value={40} centerLabel={centerLabel} aria-label="Used" />,
		)

		expect(bySlot(container, 'progress-gauge')?.querySelector('span')).toBeNull()
	})

	it('reads a NaN value as zero', () => {
		const { container } = renderUI(
			<ProgressGauge value={Number.NaN} centerLabel aria-label="Progress" />,
		)

		const el = bySlot(container, 'progress-gauge')

		expect(el).toHaveAttribute('aria-valuenow', '0')

		expect(screen.getByText('0')).toBeInTheDocument()

		for (const circle of el?.querySelectorAll('circle') ?? []) {
			expect(circle.getAttribute('stroke-dasharray')).not.toBe('NaN')
		}
	})

	it.each([
		[0, '1'],
		[5, '5'],
		[18, '6'],
	])('holds strokeWidth=%s between 1 and 6', (strokeWidth, drawn) => {
		const { container } = renderUI(
			<ProgressGauge value={40} strokeWidth={strokeWidth} aria-label="Progress" />,
		)

		for (const circle of bySlot(container, 'progress-gauge')?.querySelectorAll('circle') ?? []) {
			expect(circle).toHaveAttribute('stroke-width', drawn)
		}
	})

	it.each([36, 50])('keeps a positive ring radius for strokeWidth=%i', (strokeWidth) => {
		const { container } = renderUI(
			<ProgressGauge value={40} strokeWidth={strokeWidth} aria-label="Progress" />,
		)

		for (const circle of bySlot(container, 'progress-gauge')?.querySelectorAll('circle') ?? []) {
			expect(Number(circle.getAttribute('r'))).toBeGreaterThan(0)
		}
	})

	const findArcs = (container: HTMLElement) =>
		Array.from(bySlot(container, 'progress-gauge')?.querySelectorAll('circle') ?? [])

	it('draws a continuous ring with no steps', () => {
		const { container } = renderUI(<ProgressGauge value={40} aria-label="Progress" />)

		expect(findArcs(container)).toHaveLength(2)
	})

	it.each([
		[8, 8],
		[3.4, 3],
		[1, 2],
		[100, 24],
		[{ count: 6, shape: 'rounded' as const }, 6],
	])('draws a track arc and a fill arc for each step of steps=%o', (steps, drawn) => {
		const { container } = renderUI(<ProgressGauge value={40} steps={steps} aria-label="Progress" />)

		expect(findArcs(container)).toHaveLength(drawn * 2)
	})

	it('gives each arc the pitch of a step, less the gap', () => {
		const { container } = renderUI(<ProgressGauge value={40} steps={8} aria-label="Progress" />)

		const [arc] = findArcs(container)

		const radius = Number(arc?.getAttribute('r'))

		const dash = Number(arc?.getAttribute('stroke-dasharray')?.split(' ')[0])

		expect(dash + GAUGE_STEP_GAP).toBeCloseTo((2 * Math.PI * radius) / 8)
	})

	it('shortens a rounded arc by its caps and gives it round caps', () => {
		const { container } = renderUI(
			<ProgressGauge
				value={40}
				steps={{ count: 8, shape: 'rounded' }}
				strokeWidth={3}
				aria-label="Progress"
			/>,
		)

		const [arc] = findArcs(container)

		const radius = Number(arc?.getAttribute('r'))

		const dash = Number(arc?.getAttribute('stroke-dasharray')?.split(' ')[0])

		expect(dash + GAUGE_STEP_GAP + 3).toBeCloseTo((2 * Math.PI * radius) / 8)

		expect(arc).toHaveAttribute('stroke-linecap', 'round')
	})

	it('keeps the role and the value with steps', () => {
		const { container } = renderUI(
			<ProgressGauge value={3} max={8} steps={8} centerLabel={3} aria-label="Working on" />,
		)

		const el = bySlot(container, 'progress-gauge')

		expect(el).toHaveRole('progressbar')

		expect(el).toHaveAttribute('aria-valuenow', '3')

		expect(el).toHaveAttribute('aria-valuemax', '8')
	})
})

describe('progress steps', () => {
	it('gives the level of a value in steps, held between 0 and the count', () => {
		expect(stepLevel(2.5, 5, 5)).toBe(2.5)

		expect(stepLevel(50, 100, 8)).toBe(4)

		expect(stepLevel(150, 100, 8)).toBe(8)

		expect(stepLevel(1, 0, 8)).toBe(0)
	})

	it('gives each step its share of the level', () => {
		expect([0, 1, 2, 3, 4].map((index) => stepShare(index, 2.5))).toEqual([1, 1, 0.5, 0, 0])
	})

	it('fills the steps of a rise one after another, from the first', () => {
		const [first, second, third] = [0, 1, 2].map((index) => stepTransition(index, 0, 3, false))

		expect(first?.delay).toBe(0)

		expect(second?.delay).toBeCloseTo(first?.duration ?? 0)

		expect(third?.delay).toBeCloseTo((first?.duration ?? 0) * 2)
	})

	it('empties the steps of a fall one after another, from the last', () => {
		const [first, , third] = [0, 1, 2].map((index) => stepTransition(index, 3, 0, false))

		expect(third?.delay).toBe(0)

		expect(first?.delay).toBeCloseTo((third?.duration ?? 0) * 2)
	})

	it('moves at the same pace through a part of a step', () => {
		const whole = stepTransition(0, 0, 1, false)

		const half = stepTransition(1, 0, 1.5, false)

		expect(half.duration).toBeCloseTo(whole.duration / 2)
	})

	it('does not move a step outside the change, or under reduced motion', () => {
		expect(stepTransition(4, 0, 2, false).duration).toBe(0)

		expect(stepTransition(0, 0, 2, true).duration).toBe(0)
	})
})
