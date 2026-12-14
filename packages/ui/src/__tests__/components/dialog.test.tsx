import type { ReactElement, RefObject } from 'react'
import { createRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AddressInput } from '../../components/address-input'
import { Card } from '../../components/card'
import { ColorPicker } from '../../components/color'
import { Combobox } from '../../components/combobox'
import { DatePicker } from '../../components/date-picker'
import type { DialogPanelProps } from '../../components/dialog'
import {
	Dialog,
	DialogClose,
	DialogHeader,
	DialogPanel,
	DialogTitle,
} from '../../components/dialog'
import { Listbox, ListboxOption } from '../../components/listbox'
import { Select, SelectOption } from '../../components/select'
import { GlassSurfacesContext } from '../../primitives/glass/context'
import { DensityProvider } from '../../providers/density'
import { k as heading } from '../../recipes/kata/heading'
import { createFixedStore } from '../../utilities/emitter'
import { act, bySlot, fireEvent, renderUI, screen, waitFor } from '../helpers'
import { landPresenceExits } from '../mocks/motion-react'

describe('Dialog', () => {
	it('renders children with role="dialog" when open', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>Dialog content</DialogPanel>
			</Dialog>,
		)

		const el = screen.getByRole('dialog')

		expect(el).toBeInTheDocument()

		expect(el).toHaveAttribute('aria-modal', 'true')

		expect(screen.getByText('Dialog content')).toBeInTheDocument()
	})

	it('renders the title as an h2, or at the level that it is given', () => {
		const { unmount } = renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogTitle>Modal title</DialogTitle>
				</DialogPanel>
			</Dialog>,
		)

		expect(screen.getByRole('heading', { level: 2, name: 'Modal title' })).toBeInTheDocument()

		unmount()

		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogTitle level={4}>Nested title</DialogTitle>
				</DialogPanel>
			</Dialog>,
		)

		const nested = screen.getByRole('heading', { level: 4, name: 'Nested title' })

		expect(nested).toHaveAttribute('data-slot', 'dialog-title')

		// The weight follows the level, as on `Heading`.
		expect(nested).toHaveClass(heading.weight[4])
	})

	it('does not render when closed', () => {
		renderUI(
			<Dialog open={false} onOpenChange={() => {}}>
				<DialogPanel>Hidden content</DialogPanel>
			</Dialog>,
		)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('opens uncontrolled from defaultOpen', () => {
		renderUI(
			<Dialog defaultOpen>
				<DialogPanel>Auto-open</DialogPanel>
			</Dialog>,
		)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		expect(screen.getByText('Auto-open')).toBeInTheDocument()
	})

	it('stays closed when uncontrolled with neither open nor defaultOpen', () => {
		renderUI(
			<Dialog>
				<DialogPanel>Hidden</DialogPanel>
			</Dialog>,
		)

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('closes itself when uncontrolled and a DialogClose is activated', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Dialog defaultOpen onOpenChange={onOpenChange}>
				<DialogPanel>
					<DialogClose>
						<button type="button">Done</button>
					</DialogClose>
				</DialogPanel>
			</Dialog>,
		)

		expect(screen.getByRole('dialog')).toBeInTheDocument()

		fireEvent.click(screen.getByText('Done'))

		// Uncontrolled: the panel unmounts on its own, and the optional
		// onOpenChange still observes the transition.
		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('puts an X close in a closable header, which closes the dialog', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Dialog defaultOpen onOpenChange={onOpenChange}>
				<DialogPanel footer={false}>
					<DialogHeader closable>
						<DialogTitle>Results</DialogTitle>
					</DialogHeader>
				</DialogPanel>
			</Dialog>,
		)

		const close = screen.getByRole('button', { name: 'Close' })

		expect(close).toHaveAttribute('data-slot', 'dialog-close')

		expect(bySlot(document.body, 'dialog-header')).toContainElement(close)

		fireEvent.click(close)

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('renders no X close in a header that is not closable', () => {
		renderUI(
			<Dialog defaultOpen>
				<DialogPanel footer={false}>
					<DialogHeader>
						<DialogTitle>Results</DialogTitle>
					</DialogHeader>
				</DialogPanel>
			</Dialog>,
		)

		expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument()
	})

	it('renders with placement="top"', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top">Top-placed</DialogPanel>
			</Dialog>,
		)

		// A single `align` holds at each width, so the panel stands at the top
		// with no prefix, and not at the foot.
		const classes = bySlot(document.body, 'dialog')?.className.split(' ')

		expect(classes).toEqual(expect.arrayContaining(['inset-4', 'mt-0', 'mb-auto']))

		expect(classes).not.toContain('mt-auto')

		expect(classes).not.toContain('sm:mt-auto')
	})

	it('floats in the middle at each width by default', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>Default</DialogPanel>
			</Dialog>,
		)

		const classes = bySlot(document.body, 'dialog')?.className.split(' ')

		expect(classes).toEqual(expect.arrayContaining(['mt-auto', 'mb-auto']))

		expect(classes?.some((name) => /^sm:m[tb]-/.test(name))).toBe(false)
	})

	it.for<[string, DialogPanelProps['align'], string[]]>([
		[
			'floats at the foot below `sm` and aligns to the top from it, by a per-breakpoint align',
			{ initial: 'bottom', sm: 'top' },
			['mt-auto', 'mb-0'],
		],
		[
			'floats in the middle below the first breakpoint of an align that names no `initial`',
			{ sm: 'top' },
			['mt-auto', 'mb-auto'],
		],
	])('%s', ([, align, below]) => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align={align}>Responsive</DialogPanel>
			</Dialog>,
		)

		const classes = bySlot(document.body, 'dialog')?.className.split(' ')

		expect(classes).toEqual(expect.arrayContaining([...below, 'sm:mt-0', 'sm:mb-auto']))

		// The panel floats below `sm` as it does at the top: inset from each edge, and round at each corner.
		expect(classes).toEqual(expect.arrayContaining(['inset-4', 'rounded-2xl']))

		expect(classes).not.toContain('rounded-b-none')
	})

	it('respects dismissOnBackdrop=false', () => {
		const onOpenChange = vi.fn()

		renderUI(
			<Dialog open onOpenChange={onOpenChange}>
				<DialogPanel dismissOnBackdrop={false}>Locked</DialogPanel>
			</Dialog>,
		)

		// The backdrop receives no click handler when dismissal is disabled, so
		// a press neither closes the dialog nor fires onOpenChange.
		const backdrop = bySlot(document.body, 'overlay-backdrop')

		expect(backdrop).not.toBeNull()

		fireEvent.click(backdrop as HTMLElement)

		expect(onOpenChange).not.toHaveBeenCalled()

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('renders with the glass surface while the Surfaces setting is glass', () => {
		renderUI(
			<GlassSurfacesContext value={createFixedStore(true)}>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel>Glassy</DialogPanel>
				</Dialog>
			</GlassSurfacesContext>,
		)

		// The setting resolves the panel to the transparent glass surface variant.
		const panel = bySlot(document.body, 'dialog')

		expect(panel?.classList).toContain('bg-transparent')

		expect(panel?.classList).not.toContain('bg-white')

		// A modal panel takes the deeper `lg` blur, not the `md` blur of a popover.
		expect(panel?.classList).toContain('backdrop-blur-lg')
	})

	it('renders the flat surface by default, with the glass behind the surfaces-glass variant', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>Flat</DialogPanel>
			</Dialog>,
		)

		// A server paints this half before hydration, so the root mark can make it glass.
		const panel = bySlot(document.body, 'dialog')

		expect(panel?.classList).toContain('bg-white')

		expect(panel?.classList).not.toContain('bg-transparent')

		expect(panel?.classList).toContain('surfaces-glass:bg-transparent')

		expect(panel?.classList).toContain('surfaces-glass:backdrop-blur-lg')
	})

	it('marks the glass panel as the group the item wash keys on', () => {
		renderUI(
			<GlassSurfacesContext value={createFixedStore(true)}>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel>Glassy</DialogPanel>
				</Dialog>
			</GlassSurfacesContext>,
		)

		const panel = bySlot(document.body, 'dialog')

		expect(panel?.className).toContain('group/glass')

		expect(panel).toHaveAttribute('data-glass', '')
	})

	it('leaves the group marker off the flat panel', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>Flat</DialogPanel>
			</Dialog>,
		)

		const panel = bySlot(document.body, 'dialog')

		expect(panel?.className).not.toContain('group/glass')

		expect(panel).not.toHaveAttribute('data-glass')
	})

	it('DialogTitle sizes on the title ramp', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogHeader>
						<DialogTitle>Settings</DialogTitle>
					</DialogHeader>
				</DialogPanel>
			</Dialog>,
		)

		expect(screen.getByText('Settings')).toHaveClass('density-text-[sm,base,lg,xl,2xl]')
	})

	it('DialogTitle follows an ambient compact density through the portal', () => {
		renderUI(
			<DensityProvider density="compact">
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel>
						<DialogHeader>
							<DialogTitle>Settings</DialogTitle>
						</DialogHeader>
					</DialogPanel>
				</Dialog>
			</DensityProvider>,
		)

		// The jsdom portal renders inline, so the provider span is an ancestor too.
		// The portal host must write the step itself.
		expect(screen.getByText('Settings').closest('[data-slot="portal"]')).toHaveAttribute(
			'data-density',
			'sm',
		)
	})
})

describe('Dialog click containment', () => {
	it('keeps a click in the panel from the click handler of a consumer ancestor', () => {
		const onRowClick = vi.fn()

		// A clickable card that opens its own Dialog. React carries a click in the
		// portal up the component tree, so the card sees it unless the panel stops it.
		renderUI(
			<Card onClick={onRowClick}>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Confirm">
						<button type="button">Delete</button>
					</DialogPanel>
				</Dialog>
			</Card>,
		)

		fireEvent.click(screen.getByText('Delete'))

		expect(onRowClick).not.toHaveBeenCalled()
	})
})

/*
 * `onOpenComplete` says the panel is up, not that an animation ran. Its landing rides on
 * `onAnimationComplete`, which the global motion mock fires only when the `animate` target
 * changes between renders (never on a mount) so no arrival resolves in jsdom. Dialog
 * picks its preset off the `sm` breakpoint rather than a prop, so it has no in-test way to
 * change that target either; the shared gate-and-latch shape is pinned on Sheet, which
 * does. The Drawer suite records the same gap.
 */
describe('Dialog onOpenComplete', () => {
	it('says nothing while the dialog is closed', () => {
		const onOpenComplete = vi.fn()

		renderUI(
			<Dialog open={false} onOpenChange={() => {}}>
				<DialogPanel onOpenComplete={onOpenComplete}>content</DialogPanel>
			</Dialog>,
		)

		expect(onOpenComplete).not.toHaveBeenCalled()
	})
})

describe('Dialog onCloseComplete', () => {
	const dialog = (open: boolean, onCloseComplete: () => void) => (
		<Dialog open={open} onOpenChange={() => {}}>
			<DialogPanel onCloseComplete={onCloseComplete} aria-label="Panel">
				content
			</DialogPanel>
		</Dialog>
	)

	it('reports once the exit completes, not at the close', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(dialog(true, onCloseComplete))

		rerender(dialog(false, onCloseComplete))

		// The mock presence holds the exit until the test lands it.
		expect(onCloseComplete).not.toHaveBeenCalled()

		act(() => landPresenceExits())

		expect(onCloseComplete).toHaveBeenCalledOnce()
	})

	it('says nothing for an open, or for a panel that mounts closed', () => {
		const onCloseComplete = vi.fn()

		const { rerender } = renderUI(dialog(false, onCloseComplete))

		rerender(dialog(true, onCloseComplete))

		expect(onCloseComplete).not.toHaveBeenCalled()
	})
})

/** A picker in a row of the `initialFocus` case, with the ref of its focus target. */
type PickerCase = () => { ref: RefObject<HTMLElement | null>; picker: ReactElement }

const pickers: [string, PickerCase][] = [
	[
		'Listbox',
		() => {
			const ref = createRef<HTMLButtonElement>()

			const picker = (
				<Listbox ref={ref} aria-label="Picker">
					<ListboxOption value="a">A</ListboxOption>
				</Listbox>
			)

			return { ref, picker }
		},
	],
	[
		'Select',
		() => {
			const ref = createRef<HTMLButtonElement>()

			const picker = (
				<Select ref={ref} aria-label="Picker">
					<SelectOption value="a">A</SelectOption>
				</Select>
			)

			return { ref, picker }
		},
	],
	[
		'DatePicker',
		() => {
			const ref = createRef<HTMLButtonElement>()

			return { ref, picker: <DatePicker ref={ref} aria-label="Picker" /> }
		},
	],
	[
		'DatePicker with input',
		() => {
			const ref = createRef<HTMLInputElement>()

			return { ref, picker: <DatePicker input ref={ref} aria-label="Picker" /> }
		},
	],
	[
		'ColorPicker',
		() => {
			const ref = createRef<HTMLButtonElement>()

			return { ref, picker: <ColorPicker ref={ref} aria-label="Picker" /> }
		},
	],
	[
		'Combobox',
		() => {
			const ref = createRef<HTMLInputElement>()

			const picker = (
				<Combobox ref={ref} aria-label="Picker">
					<div>Option</div>
				</Combobox>
			)

			return { ref, picker }
		},
	],
	[
		'AddressInput',
		() => {
			const ref = createRef<HTMLInputElement>()

			return {
				ref,
				picker: <AddressInput ref={ref} aria-label="Picker" provider={async () => []} />,
			}
		},
	],
]

describe('Dialog initialFocus on a picker', () => {
	// A button comes first, so the focus goes to the picker only through `initialFocus`.
	it.each(pickers)('moves the focus to the ref of %s', async (_, makeCase) => {
		const { ref, picker } = makeCase()

		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel initialFocus={ref}>
					<button type="button">First</button>
					{picker}
				</DialogPanel>
			</Dialog>,
		)

		expect(ref.current).not.toBeNull()

		await waitFor(() => expect(document.activeElement).toBe(ref.current))
	})
})

describe('Dialog autoFocus', () => {
	// React focuses the field in the commit, before the overlay reads the
	// focus. That focus is in the panel, so the dialog root does not take it.
	it('keeps the focus on a field with autoFocus', async () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel>
					<button type="button">First</button>
					<input aria-label="Name" autoFocus />
				</DialogPanel>
			</Dialog>,
		)

		const input = screen.getByRole('textbox', { name: 'Name' })

		expect(input).toHaveFocus()

		await new Promise((resolve) => setTimeout(resolve, 0))

		expect(input).toHaveFocus()
	})
})
