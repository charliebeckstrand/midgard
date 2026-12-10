import '../setup/grid-modules'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../../components/button'
import { Dialog, DialogBody, DialogPanel } from '../../components/dialog'
import { Icon } from '../../components/icon'
import { renderUI, setupUser } from '../helpers'
import { axe } from '../helpers/axe'
import { baseline, interactive, overlays, rows } from './cases'

/**
 * Component a11y compliance gate (axe-core): every component, rendered in its
 * canonical correctly-wired form (`cases/`), must be axe-clean. Catches static
 * role/name/ARIA/label/structure defects; does not cover keyboard behavior,
 * focus management, live regions, contrast, or touch-target geometry. Rules
 * unevaluable in jsdom (color-contrast, target-size, region) are disabled in
 * helpers/axe.ts.
 */

describe('a11y baseline (axe)', () => {
	it.each(rows(baseline))('%s has no axe violations', async (_name, { element }) => {
		const { container } = renderUI(element)

		expect(await axe(container)).toHaveNoViolations()
	})
})

/**
 * Overlay gate: these components portal their content to `document.body`.
 * Renders each in its canonical open state (`cases/overlays.tsx`) and
 * asserts the whole document is clean. Cleanup resets `document.body`
 * between cases.
 */
describe('a11y baseline (axe): overlays', () => {
	it.each(rows(overlays))('%s has no axe violations', async (_name, { element }) => {
		renderUI(element)

		expect(await axe(document.body)).toHaveNoViolations()
	})
})

/**
 * Interactive gate: overlays with no controlled-open prop (tooltip, the
 * select/combobox/date-picker popovers). Each case carries an `open` step that
 * drives the real interaction before the axe check runs. Same body scope
 * and cleanup as the overlays gate.
 */
describe('a11y baseline (axe): interactive', () => {
	it.each(rows(interactive))('%s has no axe violations', async (_name, { element, open }) => {
		const user = setupUser()

		renderUI(element)

		await open(user)

		expect(await axe(document.body)).toHaveNoViolations()
	})
})

// Teeth check: asserts a known defect (icon-only button with no accessible
// name, WCAG 4.1.2) surfaces, confirming the matcher is wired.
describe('a11y baseline (axe): teeth check', () => {
	it('detects an icon-only button with no accessible name', async () => {
		// The Button warns of the same defect in development.
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

		const { container } = renderUI(
			<Button>
				<Icon icon={<svg />} />
			</Button>,
		)

		const { violations } = await axe(container)

		expect(violations.map((violation) => violation.id)).toContain('button-name')

		expect(warn).toHaveBeenCalledWith(expect.stringContaining('has no accessible name'))
	})
})

// Overlay teeth check: an open dialog with no accessible name (no title or
// aria-label, WCAG 4.1.2) must surface against `document.body`.
describe('a11y baseline (axe): overlays teeth check', () => {
	it('detects an open dialog with no accessible name', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogBody>No title, so no accessible name.</DialogBody>
				</DialogPanel>
			</Dialog>,
		)

		const { violations } = await axe(document.body)

		expect(violations.map((violation) => violation.id)).toContain('aria-dialog-name')
	})
})
