// @vitest-environment node
import { join } from 'node:path'
import { API } from 'typescript/sync'
import { describe, expect, onTestFinished, vi } from 'vitest'
import { uiRoot } from '../../__tests__/helpers/walk-source.ts'
import type { ApiExtractor, BarrelApi } from '../plugin/api.ts'
import { createApiExtractor } from '../plugin/api.ts'
import { it } from './helpers/extractor.ts'

// The API data that the docs plugin makes for some components whose props
// have a union, an inherited tag, a default that is a sentence, an
// `@internal` tag, a `Responsive<T>` type, density levels, a range, or a kind
// of device.

const BARRELS = [
	'components/calendar',
	'components/card',
	'components/color',
	'components/confirm',
	'components/date-picker',
	'components/description-list',
	'components/hold-button',
	'components/menu',
	'components/segment',
	'components/sparkline',
	'components/table',
	'components/tabs',
	'components/icon-button',
	'components/pdf-viewer',
	'providers/density',
	'structure/flex',
]

let loaded: Promise<BarrelApi> | undefined

/** The components of `BARRELS`. The first call extracts them, one barrel at a time. */
function load(extractor: ApiExtractor): Promise<BarrelApi> {
	loaded ??= (async () => {
		const parts: BarrelApi[] = []

		for (const barrel of BARRELS) parts.push(await extractor.extract(barrel))

		return Object.assign({}, ...parts)
	})()

	return loaded
}

function findProp(api: BarrelApi, component: string, name: string) {
	return api[component]?.props.find((prop) => prop.name === name)
}

describe('API extractor', { timeout: 60_000 }, () => {
	it('lists the props of each arm of a union', async ({ extractor }) => {
		const api = await load(extractor)

		for (const component of ['IconButton', 'TabList']) {
			expect(findProp(api, component, 'aria-label')).toMatchObject({
				type: 'string',
				required: true,
			})

			expect(findProp(api, component, 'aria-labelledby')).toMatchObject({
				type: 'string',
				required: true,
			})
		}

		expect(findProp(api, 'DatePicker', 'input')?.required).toBeUndefined()
	})

	it('reads each tag from the ComponentProps argument', async ({ extractor }) => {
		const api = await load(extractor)

		expect(api.TableHead?.elements).toEqual(['thead'])

		expect(api.TableFoot?.elements).toEqual(['tfoot'])

		expect(api.CardTitle?.elements).toEqual(['h3'])

		expect(api.TableCell?.elements).toEqual(['td'])

		expect(api.TableHeader?.elements).toEqual(['th'])
	})

	it('reads the tags of a component that a cast types to its public props', async ({
		extractor,
	}) => {
		const api = await load(extractor)

		expect(api.Calendar?.elements).toEqual(['div'])

		expect(api.CalendarRange?.elements).toEqual(['div'])
	})

	it('keeps only the tags whose attributes the props take', async ({ extractor }) => {
		const api = await load(extractor)

		// `Omit<ButtonProps & { href?: never }, 'href'>` has no link.
		expect(api.HoldButton?.elements).toEqual(['button'])

		// `Pick<TabProps, …>` has no button attributes.
		expect(api.SegmentItem?.elements).toBeUndefined()
	})

	it('gives a default as code, and a default that is a sentence as prose', async ({
		extractor,
	}) => {
		const api = await load(extractor)

		expect(findProp(api, 'IconButton', 'color')).toMatchObject({
			default: "'zinc'",
			defaultValue: 'zinc',
		})

		// The default-value gate holds a name as the code of the default.
		expect(findProp(api, 'ColorPanel', 'swatches')?.default).toBe('DEFAULT_SWATCHES')

		// A constant gives a value only when it sets a value for each breakpoint.
		expect(findProp(api, 'ColorPanel', 'swatches')?.defaultValue).toBeUndefined()

		const initialFocus = findProp(api, 'Confirm', 'initialFocus')

		expect(initialFocus?.default).toBeUndefined()

		expect(initialFocus?.description).toMatch(
			/Default: the dialog: the root of the overlay, which does not move as\s+the panel arrives\. A screen reader reads its name, Tab goes to the first\s+control, and no on-screen keyboard opens\.$/,
		)
	})

	it('gives the name of an exported type, not the name of an internal type', async ({
		extractor,
	}) => {
		const api = await load(extractor)

		// An alias of the internal `Size` gives the name `Size`, which the barrel
		// does not export. `PdfViewerPageSize` writes its shape, so it keeps its name.
		expect(findProp(api, 'PdfViewer', 'pageSize')?.type).toBe('PdfViewerPageSize')
	})

	it('leaves out an internal prop', async ({ extractor }) => {
		const api = await load(extractor)

		// `ContextMenu` sets the `disabled` of `Menu`. A dropdown ignores it.
		expect(findProp(api, 'Menu', 'disabled')).toBeUndefined()

		expect(findProp(api, 'Menu', 'sheet')).toBeDefined()
	})

	it('gives the values of a responsive type, and the value of a default constant', async ({
		extractor,
	}) => {
		const api = await load(extractor)

		expect(findProp(api, 'DescriptionList', 'orientation')).toMatchObject({
			type: 'Responsive<Orientation>',
			values: ['horizontal', 'vertical'],
			responsive: true,
			default: 'DESCRIPTION_LIST_ORIENTATION',
			defaultValue: { initial: 'vertical', sm: 'horizontal' },
		})

		// An alias of `Responsive<T>` passes too, with a single default.
		expect(findProp(api, 'Flex', 'direction')).toMatchObject({
			type: 'ResponsiveDirection',
			values: ['col', 'col-reverse', 'row', 'row-reverse'],
			responsive: true,
			default: "'row'",
			defaultValue: 'row',
		})
	})

	it('gives the density levels in step order', async ({ extractor }) => {
		const api = await load(extractor)

		expect(findProp(api, 'DensityProvider', 'density')?.values).toEqual([
			'compact',
			'snug',
			'loose',
		])
	})

	it('gives the range of a number prop from its @minimum and @maximum tags', async ({
		extractor,
	}) => {
		const api = await load(extractor)

		expect(findProp(api, 'Sparkline', 'strokeWidth')).toMatchObject({
			type: 'number',
			default: '1.5',
			minimum: 1,
			maximum: 4,
		})

		expect(findProp(api, 'Sparkline', 'width')).not.toHaveProperty('minimum')
	})

	it('gives the kind of device of a prop from its @media tag', async ({ extractor }) => {
		const api = await load(extractor)

		expect(findProp(api, 'Menu', 'sheet')).toMatchObject({ media: 'phone' })

		expect(findProp(api, 'DatePicker', 'dialog')).toMatchObject({ media: 'phone' })

		expect(findProp(api, 'Table', 'hover')).toMatchObject({ media: 'hover' })

		expect(findProp(api, 'Table', 'striped')).not.toHaveProperty('media')
	})

	it('updates the snapshot one time with each file that a refresh names', async () => {
		// The extractor makes its own API. The spy on `createSnapshot` gives that API
		// as its `this`. The types give the getter as a method, so the spy names it
		// as a value.
		const create = vi.spyOn(API.prototype as { createSnapshot: unknown }, 'createSnapshot', 'get')

		const extractor = createApiExtractor(uiRoot)

		onTestFinished(() => extractor.close())

		const file = join(uiRoot, 'src/components/badge/badge.tsx')

		await extractor.extract('components/badge')

		// `updateSnapshot` is private in the types. Its first read keeps the method
		// on the API, so the spy then wraps that method.
		const api = create.mock.contexts[0] as unknown as {
			updateSnapshot: (base: { isDisposed(): boolean }, params: unknown) => unknown
		}

		void api.updateSnapshot

		const update = vi.spyOn(api, 'updateSnapshot')

		// Each environment of Vite gives the same change.
		extractor.refresh({ file, type: 'update' })

		extractor.refresh({ file, type: 'update' })

		await extractor.extract('components/badge')

		await extractor.extract('components/badge')

		expect(update.mock.calls).toEqual([
			[
				expect.anything(),
				{
					fileNotifications: { created: [], changed: [file], deleted: [] },
					ensurePrograms: true,
				},
			],
		])

		// The extractor disposes the snapshot that the update replaces.
		expect(update.mock.calls[0]?.[0].isDisposed()).toBe(true)
	})
})
