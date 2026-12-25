import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import {
	Accordion,
	AccordionItem,
	AccordionPanel,
	AccordionTrigger,
} from '../../../components/accordion'
import { Tab, TabContent, TabContents, TabList, Tabs } from '../../../components/tabs'
import { renderUI, screen, waitFor } from '../../helpers'
import { sampleTravel, sampleUntil } from '../helpers/sample'
import { budget } from '../helpers/wall-clock'

/** A panel of an animating container whose content opens with a motion of its own. */
function AccordionPanelProbe() {
	return (
		<Tabs defaultValue="a">
			<TabList aria-label="Sections">
				<Tab value="a">A</Tab>
			</TabList>
			<TabContents animate="fade" data-testid="box">
				<TabContent value="a">
					<Accordion data-testid="content">
						<AccordionItem value="more">
							<AccordionTrigger>More</AccordionTrigger>
							<AccordionPanel>
								<div style={{ height: 300 }} />
							</AccordionPanel>
						</AccordionItem>
					</Accordion>
				</TabContent>
			</TabContents>
		</Tabs>
	)
}

/** Two panels, and a button for each change that comes after the switch. */
function ReflowProbe() {
	const [width, setWidth] = useState(400)

	const [height, setHeight] = useState(300)

	return (
		<div style={{ width }}>
			<button type="button" onClick={() => setWidth(380)}>
				Narrow
			</button>
			<button type="button" onClick={() => setHeight(400)}>
				Grow
			</button>
			<Tabs defaultValue="a">
				<TabList aria-label="Sections">
					<Tab value="a">A</Tab>
					<Tab value="b">B</Tab>
				</TabList>
				<TabContents animate="fade" data-testid="box">
					<TabContent value="a">
						<div style={{ height: 100 }} />
					</TabContent>
					<TabContent value="b">
						<div style={{ height }} />
					</TabContent>
				</TabContents>
			</Tabs>
		</div>
	)
}

const readHeight = (testId: string) => screen.getByTestId(testId).getBoundingClientRect().height

describe('CurrentContents content height (real Motion)', () => {
	it('follows an accordion that opens and closes in the panel, frame by frame', async () => {
		renderUI(<AccordionPanelProbe />)

		await waitFor(() => expect(readHeight('box')).toBeGreaterThan(0))

		const closed = readHeight('content')

		for (const [from, to] of [
			[closed, closed + 316],
			[closed + 316, closed],
		] as const) {
			const gaps: number[] = []

			screen.getByRole<HTMLElement>('button', { name: 'More' }).click()

			let moved = false

			await sampleUntil(
				() => {
					const content = readHeight('content')

					gaps.push(Math.abs(readHeight('box') - content))

					moved ||= Math.abs(content - from) > 1

					return content
				},
				(content) => moved && Math.abs(content - to) < 1,
				{ deadline: budget(5000) },
			)

			// A morph on top of the motion holds the box near its old height.
			expect(Math.max(...gaps)).toBeLessThan(1)
		}
	})

	it('starts the next morph from the height at rest after a resize stops a morph', async () => {
		renderUI(<ReflowProbe />)

		const box = screen.getByTestId('box')

		await waitFor(() => expect(readHeight('box')).toBeCloseTo(100, 0))

		screen.getByRole<HTMLElement>('tab', { name: 'B' }).click()

		await sampleUntil(
			() => readHeight('box'),
			(height) => height > 110,
			{ deadline: budget(5000) },
		)

		screen.getByText('Narrow').click()

		await waitFor(() => expect(box.style.height).toBe(''))

		expect(readHeight('box')).toBeCloseTo(300, 0)

		screen.getByText('Grow').click()

		const samples = await sampleTravel(box, 300, 400)

		expect(Math.min(...samples)).toBeGreaterThanOrEqual(299.5)
	})
})
