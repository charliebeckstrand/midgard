import { act, fireEvent, renderHook, screen } from '@testing-library/react'
import type { ReactElement } from 'react'
import { useEffect } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { PanelCloseCheck } from '../../primitives/panel/context'
import {
	PanelA11yContext,
	usePanelA11y,
	usePanelCloseCheck,
	usePanelState,
} from '../../primitives/panel/context'
import { PanelClose } from '../../primitives/panel/panel-close'
import { PanelRoot } from '../../primitives/panel/panel-root'
import { PanelTrigger } from '../../primitives/panel/panel-trigger'
import { createPanel } from '../../primitives/panel/slots'
import { k } from '../../recipes/kata/panel'
import { bySlot, renderUI } from '../helpers'
import { deferred } from '../helpers/deferred'

describe('createPanel', () => {
	const { Title, Description, Header, Body, Footer, Content } = createPanel('dialog', k())

	it.each<[string, () => ReactElement, string, string]>([
		['Title renders with correct data-slot', () => <Title>My Title</Title>, 'dialog-title', 'H2'],
		[
			'Description renders with correct data-slot',
			() => <Description>My Description</Description>,
			'dialog-description',
			'P',
		],
		[
			'Header renders with correct data-slot',
			() => <Header>Header content</Header>,
			'dialog-header',
			'DIV',
		],
		['Body renders with correct data-slot', () => <Body>Body content</Body>, 'dialog-body', 'DIV'],
		[
			'Footer renders with correct data-slot',
			() => <Footer>footer buttons</Footer>,
			'dialog-footer',
			'DIV',
		],
		[
			'Content renders with correct data-slot',
			() => <Content>content area</Content>,
			'dialog-content',
			'DIV',
		],
	])('%s', (_name, ui, slot, tagName) => {
		const { container } = renderUI(ui())

		const el = bySlot(container, slot)

		expect(el).toBeInTheDocument()

		expect(el?.tagName).toBe(tagName)
	})

	it('Body keeps its anchor, which the resize floor of a sheet or a drawer selects', () => {
		const { container } = renderUI(<Body data-slot="custom-body">Body content</Body>)

		expect(bySlot(container, 'dialog-body')).toBeInTheDocument()
	})

	it('Footer keeps the mark that the default footer looks for', () => {
		const { container } = renderUI(<Footer data-panel-footer="custom">footer buttons</Footer>)

		expect(bySlot(container, 'dialog-footer')).toHaveAttribute('data-panel-footer', '')
	})

	it('Title applies custom className', () => {
		const { container } = renderUI(<Title className="custom">Title</Title>)

		const title = bySlot(container, 'dialog-title')

		expect(title?.className).toContain('custom')
	})

	it('Title uses titleId from context', () => {
		const { container } = renderUI(
			<PanelA11yContext value={{ titleId: 'my-title' }}>
				<Title>Title</Title>
			</PanelA11yContext>,
		)

		const title = bySlot(container, 'dialog-title')

		expect(title).toHaveAttribute('id', 'my-title')
	})

	it.each<[string, () => ReactElement, string]>([
		[
			'Title sizes on the title ramp, which follows the nearest scope',
			() => <Title>Title</Title>,
			'density-text-[sm,base,lg,xl,2xl]',
		],
		[
			'Title weight is sourced from the heading scale (h2 → semibold)',
			() => <Title>Title</Title>,
			'font-semibold',
		],
	])('%s', (_name, ui, className) => {
		const { container } = renderUI(ui())

		expect(bySlot(container, 'dialog-title')?.className).toContain(className)
	})
})

describe('usePanelA11y', () => {
	it('returns empty object outside provider', () => {
		const { result } = renderHook(() => usePanelA11y())

		expect(result.current).toEqual({})
	})
})

describe('PanelClose', () => {
	it('throws a descriptive error when rendered outside a modal panel root', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})

		expect(() =>
			renderUI(
				<PanelClose>
					<button type="button">Close</button>
				</PanelClose>,
			),
		).toThrow('A panel part must be rendered inside a Dialog, Sheet, or Drawer')
	})
})

describe('PanelTrigger', () => {
	// The page under a panel that is not modal stays live, so its trigger takes a press while it is open.
	it('keeps an open panel open', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<PanelRoot defaultOpen onOpenChange={onOpenChange}>
				<PanelTrigger>Open</PanelTrigger>
			</PanelRoot>,
		)

		const trigger = screen.getByText('Open')

		fireEvent.click(trigger)

		expect(trigger).toHaveAttribute('data-open')

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})

describe('PanelRoot close checks', () => {
	function Check({ check }: { check: PanelCloseCheck }) {
		const addCheck = usePanelCloseCheck()

		useEffect(() => addCheck?.(check), [addCheck, check])

		return null
	}

	/** Renders an open root with `checks`, clicks its close part, and gives the change handler. */
	function closeWith(...checks: PanelCloseCheck[]) {
		const onOpenChange = vi.fn()

		const tree = (shown: PanelCloseCheck[]) => (
			<PanelRoot open onOpenChange={onOpenChange}>
				{shown.map((check) => (
					<Check key={checks.indexOf(check)} check={check} />
				))}
				<PanelClose>
					<button type="button">Close</button>
				</PanelClose>
			</PanelRoot>
		)

		const { rerender } = renderUI(tree(checks))

		const close = () => fireEvent.click(screen.getByText('Close'))

		close()

		return {
			onOpenChange,
			close,
			showChecks: (...shown: PanelCloseCheck[]) => rerender(tree(shown)),
		}
	}

	it('closes at once when each check passes', () => {
		const { onOpenChange } = closeWith(
			() => true,
			() => true,
		)

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('stays open on a refusal, and closes after the check goes', () => {
		const { onOpenChange, close, showChecks } = closeWith(() => false)

		expect(onOpenChange).not.toHaveBeenCalled()

		showChecks()

		close()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
	})

	it('still asks a check after another one goes', () => {
		const passes = () => true

		const refuses = () => false

		const { onOpenChange, close, showChecks } = closeWith(passes, refuses)

		showChecks(refuses)

		close()

		expect(onOpenChange).not.toHaveBeenCalled()
	})

	it('asks no check at an open', () => {
		const check = vi.fn(() => false)

		const onOpenChange = vi.fn()

		function Opener() {
			const { setOpen } = usePanelState()

			return (
				<button type="button" onClick={() => setOpen(true)}>
					Open
				</button>
			)
		}

		renderUI(
			<PanelRoot open={false} onOpenChange={onOpenChange}>
				<Check check={check} />
				<Opener />
			</PanelRoot>,
		)

		fireEvent.click(screen.getByText('Open'))

		expect(check).not.toHaveBeenCalled()

		expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(true)
	})

	it('asks the checks after a question that passes', async () => {
		let asked = false

		const answer = deferred<boolean>()

		const first = () => {
			if (asked) return true

			asked = true

			return answer.promise
		}

		const second = vi.fn(() => false)

		const { onOpenChange } = closeWith(first, second)

		expect(second).not.toHaveBeenCalled()

		await act(async () => answer.resolve(true))

		expect(second).toHaveBeenCalledOnce()

		expect(onOpenChange).not.toHaveBeenCalled()
	})
})
