import pages from 'virtual:docs/pages'

/**
 * The section of the page of an entry, such as `modules` for
 * `/modules/grid/sorting` or `components` for `/button#api-Button`. Each
 * result shows the name of its section, and a page shows the icon of its
 * section.
 */
export function findSection(href: string): string {
	const path = href.split('#')[0] ?? href

	const page = pages.find((link) => path === link.path || path.startsWith(`${link.path}/`))

	return page?.category ?? ''
}
