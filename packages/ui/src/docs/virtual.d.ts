// The virtual modules of the docs plugin (`plugin/index.ts`).

declare module 'virtual:docs/api/*' {
	const api: import('./plugin/api.ts').BarrelApi

	export default api
}

declare module 'virtual:docs/page/*' {
	const page: import('./plugin/page-model.ts').PageModel

	export default page
}

declare module 'virtual:docs/pages' {
	const pages: readonly import('./plugin/pages.ts').PageLink[]

	export default pages
}

declare module 'virtual:docs/search' {
	const entries: readonly import('./search/types.ts').SearchEntry[]

	export default entries
}

declare module 'virtual:docs/skeletons' {
	const skeletons: readonly import('./plugin/skeletons.ts').Skeleton[]

	export default skeletons
}
