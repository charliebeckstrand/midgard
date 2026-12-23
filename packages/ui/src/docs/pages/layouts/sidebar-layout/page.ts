import type { PageSource } from '../../../plugin/page-source.ts'

// A layout fills the area of its example as it fills a window: `viewport`
// gives the area a height, and `page` takes the padding away.
export default {
	api: 'layouts/sidebar',
	examples: [
		{ file: 'app-shell', viewport: true, page: true },
		{ file: 'with-aside', viewport: true, page: true },
		{ file: 'with-footer', viewport: true, page: true },
		{ file: 'drawer-at-each-width', viewport: true, page: true },
	],
} satisfies PageSource
