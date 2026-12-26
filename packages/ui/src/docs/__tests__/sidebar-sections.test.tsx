import { readdirSync } from 'node:fs'
import path from 'node:path'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { appliedRules, setsProperty } from '../../__tests__/helpers/applied-rules.ts'
import { UIProvider } from '../../providers/ui'
import { SECTION_FOLDERS, sectionRootClasses, sectionRules } from '../app/section-marks.ts'
import { DocsSidebar } from '../app/sidebar.tsx'
import type { PageLink } from '../plugin/pages.ts'
import { DocsSearch } from '../search/ui/search-provider.tsx'

// The provider of the search loads the palette 1 s after its mount. This import
// loads it at collection, so a slow case does not wait for it
// (`preload-boundary.test.ts`).
import '../search/ui/search-palette.tsx'

// The title of each section of the docs sidebar opens and closes the section.
// Each section starts open. The state of each section persists in
// `localStorage` and in a cookie, and the docs server marks the root element
// for each closed section, so the first paint hides it. The section of the
// current page opens on a navigation.

const page = (category: string, name: string): PageLink => ({
	category,
	name,
	path: category === 'components' ? `/${name.toLowerCase()}` : `/${category}/${name.toLowerCase()}`,
	tabs: [],
})

const PAGES = [
	page('components', 'Badge'),
	page('components', 'Button'),
	page('modules', 'Grid'),
	page('structure', 'Stack'),
]

const sidebar = (pathname?: string) => (
	<MemoryRouter>
		<UIProvider pathname={pathname}>
			<DocsSearch>
				<DocsSidebar pages={PAGES} />
			</DocsSearch>
		</UIProvider>
	</MemoryRouter>
)

/** The title of the section with the label `name`. */
const title = (name: string) => screen.getByRole('button', { name })

/** Whether the section with the label `name` is open. */
const isOpen = (name: string) => title(name).getAttribute('aria-expanded') === 'true'

/** The key of each mark of the index rail. */
const marks = (container: HTMLElement) =>
	[...container.querySelectorAll<HTMLElement>('[data-slot="index-rail-track"] [data-mark]')].map(
		(mark) => mark.dataset.mark,
	)

afterEach(() => {
	localStorage.clear()
})

describe('DocsSidebar sections', () => {
	it('opens each section at the start', () => {
		render(sidebar('/button'))

		expect(['Components', 'Modules', 'Structure'].map(isOpen)).toEqual([true, true, true])
	})

	it('closes and opens a section with its title, and stores the state', () => {
		const { container } = render(sidebar('/button'))

		fireEvent.click(title('Modules'))

		expect(isOpen('Modules')).toBe(false)

		expect(localStorage.getItem('docs-section-modules')).toBe('closed')

		expect(document.cookie).toContain('docs-section-modules=closed')

		expect(
			container.querySelector('[data-docs-section="modules"] [data-slot="collapse-panel"]'),
		).not.toHaveAttribute('data-open')

		fireEvent.click(title('Modules'))

		expect(isOpen('Modules')).toBe(true)

		expect(localStorage.getItem('docs-section-modules')).toBe('open')
	})

	it('keeps a closed section closed after a remount', () => {
		const first = render(sidebar('/button'))

		fireEvent.click(title('Structure'))

		first.unmount()

		render(sidebar('/button'))

		expect(isOpen('Structure')).toBe(false)

		expect(isOpen('Modules')).toBe(true)
	})

	it('opens the section of the current page, and stores it as open', () => {
		localStorage.setItem('docs-section-components', 'closed')

		render(sidebar('/button'))

		expect(isOpen('Components')).toBe(true)

		expect(localStorage.getItem('docs-section-components')).toBe('open')
	})

	it('opens a closed section on a navigation to a page in it', () => {
		const { rerender } = render(sidebar('/modules/grid'))

		fireEvent.click(title('Components'))

		expect(isOpen('Components')).toBe(false)

		rerender(sidebar('/badge'))

		expect(isOpen('Components')).toBe(true)
	})

	it('lets the reader close the section of the current page until the next navigation', () => {
		const { rerender } = render(sidebar('/button'))

		fireEvent.click(title('Components'))

		expect(isOpen('Components')).toBe(false)

		rerender(sidebar('/button'))

		expect(isOpen('Components')).toBe(false)

		rerender(sidebar('/badge'))

		expect(isOpen('Components')).toBe(true)
	})

	it('opens the released section on a navigation back to its page', () => {
		const { rerender } = render(sidebar('/button'))

		fireEvent.click(title('Components'))

		rerender(sidebar('/modules/grid'))

		expect(isOpen('Components')).toBe(false)

		rerender(sidebar('/button'))

		expect(isOpen('Components')).toBe(true)
	})

	it('closes the section of the current page in each copy of the sidebar', () => {
		const { container } = render(
			<MemoryRouter>
				<UIProvider pathname="/button">
					<DocsSearch>
						<DocsSidebar pages={PAGES} />
						<DocsSidebar pages={PAGES} />
					</DocsSearch>
				</UIProvider>
			</MemoryRouter>,
		)

		const titles = () =>
			[
				...container.querySelectorAll(
					'[data-docs-section="components"] [data-slot="collapse-trigger"]',
				),
			].map((trigger) => trigger.getAttribute('aria-expanded'))

		expect(titles()).toEqual(['true', 'true'])

		fireEvent.click(screen.getAllByRole('button', { name: 'Components' })[1] as HTMLElement)

		expect(titles()).toEqual(['false', 'false'])

		expect(localStorage.getItem('docs-section-components')).toBe('closed')
	})

	it('keeps a closed current section closed in a copy that mounts later, as in a drawer', () => {
		const shell = (drawer: boolean) => (
			<MemoryRouter>
				<UIProvider pathname="/button">
					<DocsSearch>
						<DocsSidebar pages={PAGES} />
						{drawer && <DocsSidebar pages={PAGES} />}
					</DocsSearch>
				</UIProvider>
			</MemoryRouter>
		)

		const { rerender } = render(shell(true))

		fireEvent.click(screen.getAllByRole('button', { name: 'Components' })[1] as HTMLElement)

		rerender(shell(false))

		rerender(shell(true))

		expect(
			screen.getAllByRole('button', { name: 'Components' }).map((title) => title.ariaExpanded),
		).toEqual(['false', 'false'])

		expect(localStorage.getItem('docs-section-components')).toBe('closed')
	})

	it('folds the dots of the index rail into the components while they are closed', () => {
		const { container } = render(sidebar('/modules/grid'))

		// The default rail has no icons, so its marks are the letters only.
		const rest = ['modules/G', 'structure/S']

		expect(marks(container)).toEqual(['components/B', ...rest])

		fireEvent.click(title('Components'))

		expect(marks(container)).toEqual(rest)

		fireEvent.click(title('Components'))

		expect(marks(container)).toEqual(['components/B', ...rest])
	})

	it('applies a change in another tab', () => {
		render(sidebar('/button'))

		act(() => {
			localStorage.setItem('docs-section-modules', 'closed')

			window.dispatchEvent(new StorageEvent('storage', { key: 'docs-section-modules' }))
		})

		expect(isOpen('Modules')).toBe(false)
	})

	it('renders each section open in the server markup, with the stored state', () => {
		localStorage.setItem('docs-section-modules', 'closed')

		const markup = document.createElement('div')

		markup.innerHTML = renderToString(sidebar('/button'))

		const expanded = [...markup.querySelectorAll('[data-slot="collapse-trigger"]')].map((trigger) =>
			trigger.getAttribute('aria-expanded'),
		)

		expect(expanded).toEqual(['true', 'true', 'true'])

		expect(markup.querySelector('[data-docs-section="components"]')).toHaveAttribute(
			'data-docs-current',
		)

		expect(markup.querySelector('style')?.textContent).toContain(
			sectionRules(['components', 'modules', 'structure']),
		)
	})

	it('turns the chevron of a closed title in the server markup, and not the icon of the section', () => {
		const markup = document.body.appendChild(document.createElement('div'))

		markup.innerHTML = renderToString(sidebar('/button'))

		document.documentElement.classList.add('docs-section-closed-modules')

		// The selector of the rule that turns the chevron, before its declarations.
		const [turn] = sectionRules(['modules'])
			.split('}')
			.filter((rule) => rule.endsWith('{rotate:-90deg'))
			.map((rule) => rule.slice(0, rule.indexOf('{')))

		const icons = [
			...markup.querySelectorAll(
				'[data-docs-section="modules"] [data-slot="collapse-trigger"] svg',
			),
		]

		try {
			expect(icons.map((icon) => icon.matches(turn ?? ''))).toEqual([false, true])
		} finally {
			document.documentElement.classList.remove('docs-section-closed-modules')

			markup.remove()
		}
	})

	it('turns the chevron of a closed title the other way only in a right-to-left box', () => {
		const markup = document.body.appendChild(document.createElement('div'))

		const html = renderToString(sidebar('/button'))

		markup.innerHTML = `<div dir="rtl">${html}</div><div dir="ltr">${html}</div><div dir="rtl"><div dir="ltr">${html}</div></div>`

		const style = document.head.appendChild(document.createElement('style'))

		style.textContent = sectionRules(['modules'])

		const rules = appliedRules(style.sheet?.cssRules ?? [])

		const chevrons = [
			...markup.querySelectorAll('[data-docs-section="modules"] [data-docs-chevron]'),
		]

		const turned = () => chevrons.map((chevron) => setsProperty(chevron, rules, 'rotate', '90deg'))

		try {
			// The section is open until the root has its class.
			expect(turned()).toEqual([false, false, false])

			document.documentElement.classList.add('docs-section-closed-modules')

			expect(turned()).toEqual([true, false, false])
		} finally {
			document.documentElement.classList.remove('docs-section-closed-modules')

			style.remove()

			markup.remove()
		}
	})
})

describe('sectionRootClasses', () => {
	it('gives a class for each closed section in the cookies', () => {
		expect(
			sectionRootClasses(
				'theme=dark; docs-section-modules=closed; docs-section-structure=open; docs-section-primitives=closed',
			),
		).toEqual(['docs-section-closed-modules', 'docs-section-closed-primitives'])
	})

	it('gives no class for a cookie name that is not a section folder', () => {
		expect(
			sectionRootClasses(
				'docs-section-Bad"x=closed; docs-section-=closed; docs-section-nope=closed',
			),
		).toEqual([])
	})

	it('gives one list for one set of closed sections, in any cookie order', () => {
		const classes = ['docs-section-closed-modules', 'docs-section-closed-structure']

		expect(
			sectionRootClasses('docs-section-structure=closed; docs-section-modules=closed'),
		).toEqual(classes)

		expect(
			sectionRootClasses(
				'docs-section-modules=closed; docs-section-structure=closed; docs-section-modules=closed',
			),
		).toEqual(classes)
	})

	it('gives no class with no cookies', () => {
		expect(sectionRootClasses()).toEqual([])
	})
})

describe('SECTION_FOLDERS', () => {
	it('names each section folder of the pages, in the order of the sidebar', () => {
		const pages = path.resolve(import.meta.dirname, '..', 'pages')

		const folders = readdirSync(pages, { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => entry.name)

		expect(SECTION_FOLDERS).toEqual(
			folders.toSorted(
				(a, b) => Number(a !== 'components') - Number(b !== 'components') || a.localeCompare(b),
			),
		)
	})
})
