// @vitest-environment node
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { findPages } from '../plugin/pages.ts'
import { formatPage, writeDocs } from './helpers/docs-folder.ts'

// The pages of the docs come from their folders. A folder in a section folder
// is a page, and a folder in the folder of a page is a tab.

describe('findPages', () => {
	it('gives the components first, and names each page by its folder or by its source', async () => {
		const root = await writeDocs({
			'components/date-picker/index.ts': '',
			'docs/pages/modules/grid/page.ts': formatPage({ tabs: ['Grid', 'Sort by'] }),
			'docs/pages/modules/grid/sort-by/page.ts': formatPage({}),
			'docs/pages/components/date-picker/page.ts': formatPage({}),
			'docs/pages/providers/ui/page.ts': formatPage({ name: 'UIProvider', api: 'providers/ui' }),
		})

		expect(await findPages(path.join(root, 'docs'))).toEqual([
			{
				path: '/date-picker',
				name: 'DatePicker',
				category: 'components',
				folder: 'components/date-picker',
				tabs: [],
				barrel: 'components/date-picker',
				home: undefined,
			},
			{
				path: '/modules/grid',
				name: 'Grid',
				category: 'modules',
				folder: 'modules/grid',
				tabs: ['sort-by'],
				barrel: undefined,
				home: 'Grid',
			},
			{
				path: '/providers/ui',
				name: 'UIProvider',
				category: 'providers',
				folder: 'providers/ui',
				tabs: [],
				barrel: 'providers/ui',
				home: undefined,
			},
		])
	})

	it.for([
		['a tab with no folder', ['Grid', 'Sorting', 'Gone'], '(gone,sorting) are not its folders'],
		['a folder that is no tab', ['Grid'], 'are not its folders (sorting)'],
	] as const)('throws for %s', async ([, tabs, message]) => {
		const root = await writeDocs({
			'pages/modules/grid/page.ts': formatPage({ tabs }),
			'pages/modules/grid/sorting/page.ts': formatPage({}),
		})

		await expect(findPages(root)).rejects.toThrow(message)
	})
})
