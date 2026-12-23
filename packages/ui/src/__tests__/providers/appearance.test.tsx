import { cleanup } from '@testing-library/react'
import { MotionConfigContext } from 'motion/react'
import type { ReactElement } from 'react'
import { use } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeCookie } from '../../core/cookie'
import { readRootDensity, writeRootDensity } from '../../core/density'
import { FOCUS_ROOT_CLASSES } from '../../core/focus/root'
import { usePrefersReducedMotion } from '../../hooks/use-prefers-reduced-motion'
import { useStoredChoice } from '../../hooks/use-stored-choice'
import { SidebarLayout } from '../../layouts/sidebar/sidebar'
import { useDensityStep } from '../../primitives/density'
import { useReaderGlass } from '../../primitives/glass/context'
import { MarkMotionContext } from '../../primitives/mark/context'
import { MotionRoot } from '../../primitives/motion'
import {
	AppearanceDirectionField,
	AppearanceFocusField,
	AppearanceLanguageField,
	AppearanceProvider,
	AppearanceSettings,
	AppearanceSidebarField,
	useAppearance,
} from '../../providers/appearance'
import { FOCUS, MARK_MOTION } from '../../providers/appearance/appearance-storage'
import { useGlass, useResolvedGlass } from '../../providers/glass'
import { LocaleProvider, useLocale } from '../../providers/locale'
import type { StoredChoice } from '../../utilities/stored-choice'
import { parseChoice, writeChoice } from '../../utilities/stored-choice'
import {
	act,
	bySlot,
	fireEvent,
	getSlot,
	present,
	renderUI,
	screen,
	setupUser,
	stubMatchMedia,
	waitFor,
	within,
} from '../helpers'
import { attach } from '../helpers/attach'
import { hydrate, serverMarkup } from '../helpers/hydrate'

function Probe() {
	const { theme, density, motion, setTheme, setDensity, setMotion } = useAppearance()

	return (
		<>
			<output data-testid="state">{`${theme} ${density} ${motion}`}</output>
			<button type="button" onClick={() => setTheme('dark')}>
				Dark
			</button>
			<button type="button" onClick={() => setDensity('compact')}>
				Compact
			</button>
			<button type="button" onClick={() => setMotion('reduced')}>
				Reduced
			</button>
		</>
	)
}

// Shows the JS readers of reduced motion: the hook, and the Motion config.
function MotionProbe() {
	const reduced = usePrefersReducedMotion()

	const config = use(MotionConfigContext)

	return <output data-testid="motion">{`${reduced} ${config.reducedMotion}`}</output>
}

// A mounted density reader re-renders when the root step changes, outside
// `act()`. Unmount it before the step is removed.
afterEach(() => {
	cleanup()

	document.documentElement.classList.remove(
		'dark',
		'light',
		'reduced-motion',
		'sidebar-offcanvas',
		'surfaces-glass',
		...FOCUS_ROOT_CLASSES,
	)

	writeRootDensity(document.documentElement, 'md')
})

describe('AppearanceProvider', () => {
	it('defaults to the system theme, the snug density, and the system motion', () => {
		renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		expect(screen.getByTestId('state')).toHaveTextContent('system snug system')
	})

	it('reads the stored choices and ignores an unknown value', () => {
		localStorage.setItem('theme', 'dark')

		localStorage.setItem('density', 'huge')

		renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		expect(screen.getByTestId('state')).toHaveTextContent('dark snug system')

		expect(document.documentElement).toHaveClass('dark')
	})

	it('applies and stores a new choice', async () => {
		const user = setupUser()

		renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		await user.click(screen.getByRole('button', { name: 'Dark' }))

		await user.click(screen.getByRole('button', { name: 'Compact' }))

		await user.click(screen.getByRole('button', { name: 'Reduced' }))

		expect(screen.getByTestId('state')).toHaveTextContent('dark compact reduced')

		expect(document.documentElement).toHaveClass('dark', 'reduced-motion')

		expect(localStorage.getItem('theme')).toBe('dark')

		expect(localStorage.getItem('density')).toBe('compact')

		expect(localStorage.getItem('motion')).toBe('reduced')

		expect(readRootDensity(document.documentElement)).toBe('sm')
	})

	it('applies a choice whose write to storage throws, until another tab writes the key', async ({
		signal,
	}) => {
		const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('Quota exceeded', 'QuotaExceededError')
		})

		renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		await setupUser().click(screen.getByRole('button', { name: 'Dark' }))

		expect(screen.getByTestId('state')).toHaveTextContent('dark snug system')

		setItem.mockRestore()

		signal.throwIfAborted()

		// Another tab writes the key and the cookie of the choice.
		localStorage.setItem('theme', 'light')

		writeCookie('theme', 'light', 60)

		act(() => {
			window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }))
		})

		expect(screen.getByTestId('state')).toHaveTextContent('light snug system')
	})

	it('writes the stored density on the root element and opens no scope of its own', () => {
		localStorage.setItem('density', 'loose')

		const { container } = renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		expect(readRootDensity(document.documentElement)).toBe('lg')

		expect(bySlot(container, 'density')).toBeNull()
	})

	it('gives the root step to a client reader with no scope', async () => {
		localStorage.setItem('density', 'compact')

		function StepProbe() {
			return <output data-testid="step">{useDensityStep()}</output>
		}

		renderUI(
			<AppearanceProvider>
				<StepProbe />
			</AppearanceProvider>,
		)

		// The provider writes the root in an effect, and the reader hears it
		// through a MutationObserver, which reports in a microtask.
		await waitFor(() => expect(screen.getByTestId('step')).toHaveTextContent('sm'))
	})

	it('follows a change from another tab', () => {
		renderUI(
			<AppearanceProvider>
				<Probe />
			</AppearanceProvider>,
		)

		act(() => {
			localStorage.setItem('theme', 'light')

			window.dispatchEvent(new StorageEvent('storage', { key: 'theme' }))
		})

		expect(screen.getByTestId('state')).toHaveTextContent('light snug system')

		expect(document.documentElement).not.toHaveClass('dark')
	})

	it('marks the root and reduces motion for the JS readers under the reduced motion', () => {
		localStorage.setItem('motion', 'reduced')

		// The platform asks for no reduction, so only the setting can reduce.
		stubMatchMedia(() => false)

		renderUI(
			<AppearanceProvider>
				<MotionRoot>
					<MotionProbe />
				</MotionRoot>
			</AppearanceProvider>,
		)

		expect(document.documentElement).toHaveClass('reduced-motion')

		expect(screen.getByTestId('motion')).toHaveTextContent('true always')
	})

	it('leaves the platform to decide under the system motion', () => {
		stubMatchMedia(() => false)

		renderUI(
			<AppearanceProvider>
				<MotionRoot>
					<MotionProbe />
				</MotionRoot>
			</AppearanceProvider>,
		)

		expect(document.documentElement).not.toHaveClass('reduced-motion')

		expect(screen.getByTestId('motion')).toHaveTextContent('false user')
	})

	it('marks the root while the sidebar is offcanvas', async () => {
		function SidebarProbe() {
			const { sidebar, setSidebar } = useAppearance()

			return (
				<button
					type="button"
					onClick={() => setSidebar(sidebar === 'locked' ? 'offcanvas' : 'locked')}
				>
					{sidebar}
				</button>
			)
		}

		const user = setupUser()

		renderUI(
			<AppearanceProvider>
				<SidebarProbe />
			</AppearanceProvider>,
		)

		const button = screen.getByRole('button', { name: 'locked' })

		expect(document.documentElement).not.toHaveClass('sidebar-offcanvas')

		await user.click(button)

		expect(button).toHaveTextContent('offcanvas')

		expect(document.documentElement).toHaveClass('sidebar-offcanvas')

		expect(localStorage.getItem('sidebar')).toBe('offcanvas')

		await user.click(button)

		expect(document.documentElement).not.toHaveClass('sidebar-offcanvas')
	})

	it('marks the root and turns the modal panels glass while the surfaces are glass', async () => {
		function GlassProbe() {
			const { surfaces, setSurfaces } = useAppearance()

			const panel = useReaderGlass()

			const surface = useResolvedGlass(true)

			const ambient = useGlass()

			return (
				<button type="button" onClick={() => setSurfaces(surfaces === 'glass' ? 'solid' : 'glass')}>
					{`${surfaces} ${panel ?? 'flat'} ${surface ?? 'flat'} ${ambient}`}
				</button>
			)
		}

		const user = setupUser()

		renderUI(
			<AppearanceProvider>
				<GlassProbe />
			</AppearanceProvider>,
			{ glass: true },
		)

		const button = screen.getByRole('button')

		// The default is solid. The setting changes only the modal panels: a
		// `glass` prop and the ambient flag do not follow it.
		expect(button).toHaveTextContent('solid flat glass true')

		expect(document.documentElement).not.toHaveClass('surfaces-glass')

		await user.click(button)

		expect(button).toHaveTextContent('glass glass glass true')

		expect(document.documentElement).toHaveClass('surfaces-glass')

		expect(localStorage.getItem('surfaces')).toBe('glass')

		await user.click(button)

		expect(button).toHaveTextContent('solid flat glass true')

		expect(document.documentElement).not.toHaveClass('surfaces-glass')
	})

	it('holds the Mark motion choice of the reader to the mark animate of the app', () => {
		let read: () => string = () => ''

		function MarkProbe() {
			const store = use(MarkMotionContext)

			read = store.get

			return null
		}

		renderUI(
			<AppearanceProvider mark={{ animate: 'reduced' }}>
				<MarkProbe />
			</AppearanceProvider>,
		)

		expect(read()).toBe('reduced')

		writeChoice(MARK_MOTION, 'none')

		expect(read()).toBe('none')

		cleanup()

		renderUI(
			<AppearanceProvider>
				<MarkProbe />
			</AppearanceProvider>,
		)

		expect(read()).toBe('none')

		writeChoice(MARK_MOTION, 'default')

		expect(read()).toBe('default')
	})

	it('throws when useAppearance has no provider', () => {
		expect(() => renderUI(<Probe />)).toThrow(
			'useAppearance must be used within <AppearanceProvider>',
		)
	})
})

describe('AppearanceSettings', () => {
	/**
	 * Renders `ui`, presses its settings button with `user`, and gives the dialog
	 * that opens. A case that acts again in the dialog gives its own `user`.
	 */
	async function openSettings(
		ui: ReactElement = (
			<AppearanceProvider>
				<AppearanceSettings />
			</AppearanceProvider>
		),
		user = setupUser(),
	): Promise<HTMLElement> {
		renderUI(ui)

		await user.click(screen.getByRole('button', { name: 'Settings' }))

		return screen.findByRole('dialog', { name: 'Settings' })
	}

	it('renders a bare button by default, and the fill style of variant', () => {
		const { unmount } = renderUI(
			<AppearanceProvider>
				<AppearanceSettings />
			</AppearanceProvider>,
		)

		expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('data-variant', 'bare')

		unmount()

		renderUI(
			<AppearanceProvider>
				<AppearanceSettings variant="plain" />
			</AppearanceProvider>,
		)

		expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute(
			'data-variant',
			'plain',
		)
	})

	it('opens from its own trigger, after the handler of the trigger', async () => {
		const onClick = vi.fn()

		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings
					trigger={
						<button type="button" onClick={onClick}>
							Settings
						</button>
					}
				/>
			</AppearanceProvider>,
		)

		expect(dialog).toBeInTheDocument()

		expect(onClick).toHaveBeenCalledOnce()

		expect(screen.getByText('Settings', { selector: 'button' })).toHaveAttribute(
			'data-slot',
			'appearance-settings-trigger',
		)
	})

	it('shows the density level name without its step', async () => {
		const dialog = await openSettings()

		expect(dialog).toHaveTextContent('Snug')

		expect(dialog).not.toHaveTextContent('(md)')
	})

	it('opens a flat dialog with the Surfaces picker at Solid by default', async () => {
		const dialog = await openSettings()

		expect(dialog).not.toHaveAttribute('data-glass')

		expect(dialog).toHaveTextContent('Surfaces')

		expect(dialog).toHaveTextContent('Solid')
	})

	it('opens a glass dialog while the surfaces are glass', async () => {
		localStorage.setItem('surfaces', 'glass')

		const dialog = await openSettings()

		expect(getSlot(dialog, 'dialog')).toHaveAttribute('data-glass', '')

		expect(dialog).toHaveTextContent('Glass')
	})

	it('shows the motion picker at the system motion', async () => {
		const dialog = await openSettings()

		expect(dialog).toHaveTextContent('Motion')

		expect(dialog).toHaveTextContent('System')
	})

	it('shows the "UI" and "Mark" tabs when the app has no tabs', async () => {
		const dialog = await openSettings()

		expect(
			within(dialog)
				.getAllByRole('tab')
				.map((tab) => tab.textContent),
		).toEqual(['UI', 'Mark'])
	})

	it('picks the Mark motion on the "Mark" tab', async () => {
		const user = setupUser()

		const dialog = await openSettings(undefined, user)

		await user.click(within(dialog).getByRole('tab', { name: 'Mark' }))

		const picker = await within(dialog).findByRole('combobox', { name: 'Animate' })

		expect(picker).toHaveTextContent('Default')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Reduced' }))

		expect(localStorage.getItem('markMotion')).toBe('reduced')
	})

	it('picks the Focus on the "UI" tab, and marks the root with its class', async () => {
		const user = setupUser()

		const dialog = await openSettings(undefined, user)

		const picker = await within(dialog).findByRole('combobox', { name: 'Focus' })

		expect(picker).toHaveTextContent('Default')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Aurora' }))

		expect(localStorage.getItem('focus')).toBe('aurora')

		expect(document.documentElement).toHaveClass('focus-aurora')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Stone' }))

		expect(document.documentElement).toHaveClass('focus-stone')

		expect(document.documentElement).not.toHaveClass('focus-aurora')
	})

	it('gives the focus of the app to a reader with the Focus choice "Default"', () => {
		writeChoice(FOCUS, 'default')

		const { rerender } = renderUI(
			<AppearanceProvider focus="rose">
				<span />
			</AppearanceProvider>,
		)

		expect(document.documentElement).toHaveClass('focus-rose')

		writeChoice(FOCUS, 'aurora')

		expect(document.documentElement).toHaveClass('focus-aurora')

		expect(document.documentElement).not.toHaveClass('focus-rose')

		writeChoice(FOCUS, 'default')

		rerender(
			<AppearanceProvider>
				<span />
			</AppearanceProvider>,
		)

		for (const name of [...document.documentElement.classList])
			expect(name.startsWith('focus-')).toBe(false)
	})

	it('offers the built-in Focus looks, each with a swatch', async () => {
		const user = setupUser()

		const dialog = await openSettings(undefined, user)

		await user.click(await within(dialog).findByRole('combobox', { name: 'Focus' }))

		const options = screen.getAllByRole('option')

		expect(options.map((option) => option.textContent)).toEqual([
			'Default',
			'Aurora',
			'Emerald',
			'Violet',
			'Rose',
			'Stone',
		])

		for (const option of options)
			expect(option.querySelector('[data-slot="swatch"]')).not.toBeNull()
	})

	it('paints the focus ring in a CSS color of the app for the choice "Default"', () => {
		writeChoice(FOCUS, 'default')

		const root = document.documentElement

		const { unmount } = renderUI(
			<AppearanceProvider focus="#e11d48">
				<span />
			</AppearanceProvider>,
		)

		expect(root.style.getPropertyValue('--focus-600')).toBe('#e11d48')

		expect(root.style.getPropertyValue('--focus-500')).toBe('#e11d48')

		writeChoice(FOCUS, 'violet')

		expect(root).toHaveClass('focus-violet')

		expect(root.style.getPropertyValue('--focus-600')).toBe('')

		writeChoice(FOCUS, 'default')

		unmount()

		expect(root.style.getPropertyValue('--focus-600')).toBe('')
	})

	it('offers "Default" and the presets of the app only', async () => {
		const user = setupUser()

		const dialog = await openSettings(
			<AppearanceProvider
				focus={{
					color: 'stone',
					presets: [
						'aurora',
						{ name: 'Rose', color: 'red' },
						{ name: 'Brand', color: 'oklch(0.6 0.2 300)' },
						// Each name names one preset, so these do not count.
						{ name: 'default', color: 'blue' },
						{ name: 'Rose', color: 'blue' },
					],
				}}
			>
				<AppearanceSettings />
			</AppearanceProvider>,
			user,
		)

		const root = document.documentElement

		expect(root).toHaveClass('focus-stone')

		const picker = await within(dialog).findByRole('combobox', { name: 'Focus' })

		await user.click(picker)

		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
			'Default',
			'Aurora',
			'Rose',
			'Brand',
		])

		await user.click(screen.getByRole('option', { name: 'Brand' }))

		expect(localStorage.getItem('focus')).toBe('Brand')

		expect(root.style.getPropertyValue('--focus-600')).toBe('oklch(0.6 0.2 300)')

		expect(root).not.toHaveClass('focus-stone')

		// A preset of the app can take the name of a built-in preset, and it
		// keeps the color that the app gives.
		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Rose' }))

		expect(root.style.getPropertyValue('--focus-600')).toBe('red')

		expect(root).not.toHaveClass('focus-rose')
	})

	it('lets the app give the Focus picker outside the dialog, with a swatch in each CSS color', async () => {
		const user = setupUser()

		renderUI(
			<AppearanceProvider
				focus={{
					presets: [
						{ name: 'Brand', color: 'rebeccapurple' },
						// A CSS color with the name of a palette slot.
						{ name: 'Signal', color: 'red' },
					],
				}}
			>
				<AppearanceFocusField />
			</AppearanceProvider>,
		)

		const picker = screen.getByRole('combobox', { name: 'Focus' })

		await user.click(picker)

		const brand = screen.getByRole('option', { name: 'Brand' })

		// The swatch of each CSS color inks in the color that the ring takes, also
		// a color with the name of a palette slot.
		const swatch = (name: string) =>
			screen.getByRole('option', { name }).querySelector<HTMLElement>('[data-slot="swatch"]')

		expect(swatch('Brand')?.style.color).toBe('rebeccapurple')

		expect(swatch('Signal')?.style.color).toBe('red')

		expect(swatch('Signal')?.className).not.toMatch(/\btext-red/)

		await user.click(brand)

		expect(localStorage.getItem('focus')).toBe('Brand')

		expect(document.documentElement.style.getPropertyValue('--focus-600')).toBe('rebeccapurple')
	})

	it('gives the focus cookie back from localStorage when the cookie is missing', () => {
		localStorage.setItem('focus', 'aurora')

		renderUI(<AppearanceProvider>{null}</AppearanceProvider>)

		expect(document.cookie).toContain('focus=aurora')
	})

	it('keeps a preset of the app that has the old name halo', () => {
		localStorage.setItem('focus', 'halo')

		renderUI(
			<AppearanceProvider focus={{ presets: [{ name: 'halo', color: 'gold' }] }}>
				{null}
			</AppearanceProvider>,
		)

		expect(document.documentElement.style.getPropertyValue('--focus-600')).toBe('gold')

		expect(document.documentElement).not.toHaveClass('focus-aurora')
	})

	it('reads a stored halo, the old name of aurora, as aurora', () => {
		localStorage.setItem('focus', 'halo')

		renderUI(<AppearanceProvider>{null}</AppearanceProvider>)

		expect(document.documentElement).toHaveClass('focus-aurora')

		expect(document.cookie).toContain('focus=aurora')
	})

	it('offers only the Mark motion that the app allows', async () => {
		const user = setupUser()

		const dialog = await openSettings(
			<AppearanceProvider mark={{ animate: 'reduced' }}>
				<AppearanceSettings />
			</AppearanceProvider>,
			user,
		)

		await user.click(within(dialog).getByRole('tab', { name: 'Mark' }))

		const picker = await within(dialog).findByRole('combobox', { name: 'Animate' })

		expect(picker).toHaveTextContent('Reduced')

		await user.click(picker)

		expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual([
			'Reduced',
			'None',
		])
	})

	it('shows no tabs when the app allows one Mark motion and has no tabs', async () => {
		const dialog = await openSettings(
			<AppearanceProvider mark={{ animate: 'none' }}>
				<AppearanceSettings />
			</AppearanceProvider>,
		)

		await within(dialog).findByRole('combobox', { name: 'Focus' })

		expect(within(dialog).queryByRole('tablist')).not.toBeInTheDocument()

		expect(within(dialog).queryByRole('combobox', { name: 'Animate' })).not.toBeInTheDocument()
	})

	it('shows no "Mark" tab when the app allows one Mark motion', async () => {
		const dialog = await openSettings(
			<AppearanceProvider mark={{ animate: 'none' }}>
				<AppearanceSettings tabs={[{ label: 'Game', children: <p>Game fields</p> }]} />
			</AppearanceProvider>,
		)

		expect(
			within(dialog)
				.getAllByRole('tab')
				.map((tab) => tab.textContent),
		).toEqual(['UI', 'Game'])
	})

	it('switches the "UI" tab of the pickers and each tab of the app', async () => {
		const user = setupUser()

		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings tabs={[{ label: 'Game', children: <p>Game fields</p> }]}>
					<p>More fields</p>
				</AppearanceSettings>
			</AppearanceProvider>,
			user,
		)

		expect(within(dialog).getByRole('tab', { name: 'UI' })).toHaveAttribute('aria-selected', 'true')

		expect(dialog).toHaveTextContent('Appearance')

		expect(dialog).toHaveTextContent('More fields')

		expect(dialog).not.toHaveTextContent('Game fields')

		await user.click(within(dialog).getByRole('tab', { name: 'Game' }))

		expect(await within(dialog).findByText('Game fields')).toBeInTheDocument()

		expect(within(dialog).getByRole('tab', { name: 'Game' })).toHaveAttribute(
			'aria-selected',
			'true',
		)
	})

	it('shows no sidebar picker outside a sidebar layout', async () => {
		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings>
					<AppearanceSidebarField />
				</AppearanceSettings>
			</AppearanceProvider>,
		)

		expect(dialog).not.toHaveTextContent('Sidebar')
	})

	it('shows no sidebar picker of its own inside a sidebar layout', async () => {
		renderUI(
			<AppearanceProvider>
				<SidebarLayout sidebar={<div>side</div>} actions={<AppearanceSettings />}>
					body
				</SidebarLayout>
			</AppearanceProvider>,
		)

		await setupUser().click(screen.getAllByRole('button', { name: 'Settings' })[0] as HTMLElement)

		expect(await screen.findByRole('dialog', { name: 'Settings' })).not.toHaveTextContent('Sidebar')
	})

	it('puts the pickers in order, with the fields of children after them', async () => {
		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings>
					<p>More fields</p>
				</AppearanceSettings>
			</AppearanceProvider>,
		)

		const labels = Array.from(dialog.querySelectorAll('label, p'), (node) => node.textContent)

		expect(labels).toEqual(['Appearance', 'Surfaces', 'Density', 'Motion', 'Focus', 'More fields'])
	})

	it('picks the sidebar mode inside a sidebar layout, and shows its key', async () => {
		const user = setupUser()

		renderUI(
			<AppearanceProvider>
				<SidebarLayout
					sidebar={<div>side</div>}
					actions={
						<AppearanceSettings>
							<AppearanceSidebarField />
						</AppearanceSettings>
					}
				>
					body
				</SidebarLayout>
			</AppearanceProvider>,
		)

		// The navbar and the header both hold the actions. The first button opens the dialog.
		await user.click(screen.getAllByRole('button', { name: 'Settings' })[0] as HTMLElement)

		const dialog = await screen.findByRole('dialog', { name: 'Settings' })

		expect(dialog).toHaveTextContent('Sidebar')

		expect(dialog).toHaveTextContent('Locked')

		// The key sits before the chevron, and a mousedown on either keeps the focus.
		const suffix = present(dialog.querySelector('kbd')?.parentElement, 'sidebar suffix')

		expect(suffix.firstElementChild).toHaveTextContent('⌃B')

		expect(suffix.lastElementChild?.tagName.toLowerCase()).toBe('svg')

		expect(fireEvent.mouseDown(suffix)).toBe(false)

		await user.click(screen.getByRole('combobox', { name: 'Sidebar' }))

		await user.click(screen.getByRole('option', { name: 'Offcanvas' }))

		expect(localStorage.getItem('sidebar')).toBe('offcanvas')

		expect(document.documentElement).toHaveClass('sidebar-offcanvas')
	})

	it('puts the sidebar picker in a tab of the app, with the label of the app', async () => {
		const user = setupUser()

		renderUI(
			<AppearanceProvider>
				<SidebarLayout
					sidebar={<div>side</div>}
					actions={
						<AppearanceSettings
							tabs={[{ label: 'Sidebar', children: <AppearanceSidebarField label="Variant" /> }]}
						/>
					}
				>
					body
				</SidebarLayout>
			</AppearanceProvider>,
		)

		await user.click(screen.getAllByRole('button', { name: 'Settings' })[0] as HTMLElement)

		const dialog = await screen.findByRole('dialog', { name: 'Settings' })

		await user.click(within(dialog).getByRole('tab', { name: 'Sidebar' }))

		const picker = await within(dialog).findByRole('combobox', { name: 'Variant' })

		expect(picker).toHaveTextContent('Locked')

		expect(within(dialog).queryByRole('combobox', { name: 'Sidebar' })).toBeNull()
	})

	it('renders the fields of children only while the dialog is open', async () => {
		const user = setupUser()

		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings>
					<p>Field</p>
				</AppearanceSettings>
			</AppearanceProvider>,
			user,
		)

		expect(dialog).toHaveTextContent('Field')

		await user.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByText('Field')).toBeNull())
	})

	it('shows no language picker under a locale provider with no locales', async () => {
		const dialog = await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US">
					<AppearanceSettings>
						<AppearanceLanguageField />
					</AppearanceSettings>
				</LocaleProvider>
			</AppearanceProvider>,
		)

		expect(dialog).not.toHaveTextContent('Language')
	})

	it('picks the language under a locale provider with locales', async () => {
		const user = setupUser()

		await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US" locales={['en-US', 'en-GB']}>
					<LocaleOutput />
					<AppearanceSettings>
						<AppearanceLanguageField />
					</AppearanceSettings>
				</LocaleProvider>
			</AppearanceProvider>,
			user,
		)

		const picker = screen.getByRole('combobox', { name: 'Language' })

		expect(picker).toHaveTextContent('System')

		await user.click(picker)

		// Each locale has its name in its own language.
		expect(screen.getByRole('option', { name: 'English (United States)' })).toBeInTheDocument()

		await user.click(screen.getByRole('option', { name: 'English (United Kingdom)' }))

		expect(localStorage.getItem('locale')).toBe('en-GB')

		expect(screen.getByTestId('locale')).toHaveTextContent('en-GB')
	})

	it('shows no direction picker by default', async () => {
		const dialog = await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US" locales={['en-US', 'en-GB']}>
					<AppearanceSettings />
				</LocaleProvider>
			</AppearanceProvider>,
		)

		expect(dialog).not.toHaveTextContent('Direction')
	})

	it('lays out the app in the chosen direction, over the direction of its locale', async () => {
		const user = setupUser()

		const dialog = await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US" locales={['en-US', 'en-GB']}>
					<p>App</p>
					<LocaleProvider locale="en-GB">
						<p>Region</p>
					</LocaleProvider>
					<AppearanceSettings>
						<AppearanceDirectionField />
					</AppearanceSettings>
				</LocaleProvider>
			</AppearanceProvider>,
			user,
		)

		// The direction of a node: the `dir` of its nearest element with one.
		const readDir = (node: Element) => node.closest('[dir]')?.getAttribute('dir')

		const picker = screen.getByRole('combobox', { name: 'Direction' })

		expect(picker).toHaveTextContent('System')

		expect(readDir(screen.getByText('App'))).toBe('ltr')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Right to left' }))

		expect(readDir(screen.getByText('App'))).toBe('rtl')

		// The dialog portals out of the app, and takes the direction of the scope.
		expect(readDir(dialog)).toBe('rtl')

		// A nested provider with its own locale keeps the direction of its locale.
		expect(readDir(screen.getByText('Region'))).toBe('ltr')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'System' }))

		expect(readDir(screen.getByText('App'))).toBe('ltr')
	})

	it('sets the direction of the app from a picker under a nested provider', async () => {
		const user = setupUser()

		await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US" dir="rtl">
					<p>App</p>
					<LocaleProvider currency="EUR">
						<AppearanceSettings>
							<AppearanceDirectionField />
						</AppearanceSettings>
					</LocaleProvider>
				</LocaleProvider>
			</AppearanceProvider>,
			user,
		)

		const readDir = (node: Element) => node.closest('[dir]')?.getAttribute('dir')

		// System keeps the `dir` of the provider.
		expect(readDir(screen.getByText('App'))).toBe('rtl')

		const picker = screen.getByRole('combobox', { name: 'Direction' })

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'Left to right' }))

		expect(readDir(screen.getByText('App'))).toBe('ltr')

		await user.click(picker)

		await user.click(screen.getByRole('option', { name: 'System' }))

		expect(readDir(screen.getByText('App'))).toBe('rtl')
	})

	it('stores no direction choice', async () => {
		const user = setupUser()

		const setItem = vi.spyOn(Storage.prototype, 'setItem')

		await openSettings(
			<AppearanceProvider>
				<LocaleProvider locale="en-US">
					<AppearanceSettings>
						<AppearanceDirectionField />
					</AppearanceSettings>
				</LocaleProvider>
			</AppearanceProvider>,
			user,
		)

		setItem.mockClear()

		await user.click(screen.getByRole('combobox', { name: 'Direction' }))

		await user.click(screen.getByRole('option', { name: 'Right to left' }))

		expect(setItem).not.toHaveBeenCalled()

		expect(document.cookie).not.toContain('dir')
	})

	it('shows no direction picker outside a locale provider', async () => {
		const dialog = await openSettings(
			<AppearanceProvider>
				<AppearanceSettings>
					<AppearanceDirectionField />
				</AppearanceSettings>
			</AppearanceProvider>,
		)

		expect(dialog).not.toHaveTextContent('Direction')
	})
})

// Writes the locale tag that the page reads.
function LocaleOutput() {
	return <output data-testid="locale">{useLocale().locale}</output>
}

/** A stored choice, with its copy in the cookie of the same name. */
const MIRRORED: StoredChoice<'a' | 'b'> = {
	key: 'mirrored',
	values: ['a', 'b'],
	fallback: 'a',
}

function MirroredProbe() {
	const [value, setValue] = useStoredChoice(MIRRORED)

	return (
		<button type="button" onClick={() => setValue('b')}>
			{value}
		</button>
	)
}

describe('a stored choice with a cookie', () => {
	it('writes each choice to its cookie', () => {
		renderUI(<MirroredProbe />)

		fireEvent.click(screen.getByRole('button'))

		expect(screen.getByRole('button')).toHaveTextContent('b')

		expect(document.cookie).toContain('mirrored=b')
	})

	it('gives the cookie back from localStorage when the cookie is missing', () => {
		localStorage.setItem('mirrored', 'b')

		renderUI(<MirroredProbe />)

		expect(document.cookie).toContain('mirrored=b')
	})

	it('gives the fallback to the hydration render, so a reader can put the value in the markup', () => {
		function MarkupProbe() {
			const [value] = useStoredChoice(MIRRORED)

			return <output>{value}</output>
		}

		// The server has no cookie of the reader, so it renders the fallback.
		const markup = serverMarkup(<MarkupProbe />)

		writeCookie('mirrored', 'b')

		const container = attach(markup)

		const { onRecoverableError } = hydrate(container, <MarkupProbe />)

		// The hydration render matches the server text, and the stored value
		// applies in the render after hydration.
		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container).toHaveTextContent('b')
	})

	it('parses the value of a cookie, as a server reads it', () => {
		expect(parseChoice(MIRRORED, 'b')).toBe('b')

		expect(parseChoice(MIRRORED, 'c')).toBe('a')

		expect(parseChoice(MIRRORED, undefined)).toBe('a')
	})
})

describe('AppearanceProvider at hydration', () => {
	// Records the values of each render, so a case can see a render after hydration.
	function RenderProbe({ renders }: { renders: string[] }) {
		const { motion, surfaces } = useAppearance()

		renders.push(`${motion} ${surfaces}`)

		return null
	}

	// Counts its renders. It reads no choice.
	function StillProbe({ renders }: { renders: string[] }) {
		renders.push('still')

		return null
	}

	it('gives the defaults to the hydration render, and renders only the readers of a choice after it', () => {
		const element = (renders: string[], still: string[]) => (
			<AppearanceProvider>
				<RenderProbe renders={renders} />
				<StillProbe renders={still} />
			</AppearanceProvider>
		)

		// The server has no cookie of the reader, so it renders the defaults.
		const markup = serverMarkup(element([], []))

		writeCookie('motion', 'reduced')

		writeCookie('surfaces', 'glass')

		const container = attach(markup)

		const renders: string[] = []

		const still: string[] = []

		const { onRecoverableError } = hydrate(container, element(renders, still))

		expect(renders).toEqual(['system solid', 'reduced glass'])

		// The contexts of the provider carry stores, so a choice after hydration
		// does not render a part that reads no choice.
		expect(still).toEqual(['still'])

		expect(onRecoverableError).not.toHaveBeenCalled()
	})

	it('gives the fallback mode to the inline panel of the sidebar until hydration ends', () => {
		const element = (
			<AppearanceProvider>
				<SidebarLayout sidebar={<nav>Pages</nav>}>Main</SidebarLayout>
			</AppearanceProvider>
		)

		const markup = serverMarkup(element)

		writeCookie('sidebar', 'offcanvas')

		const container = attach(markup)

		const { consoleError, onRecoverableError } = hydrate(container, element)

		expect(consoleError).not.toHaveBeenCalled()

		expect(onRecoverableError).not.toHaveBeenCalled()
	})
})
