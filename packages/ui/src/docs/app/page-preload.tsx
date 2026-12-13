import { usePageCode } from './use-page-code.ts'

/**
 * Preloads the code of the page at `page`, a URL with the basename, while it
 * is mounted. It renders a module preload for each file. A preload does not
 * run the module, and a preload that fails does nothing. React puts the
 * preloads in the head, and it removes them when the component unmounts.
 */
export function PagePreload({ page }: { page: string }) {
	return usePageCode()(page).files.map((href) => (
		<link key={href} rel="modulepreload" href={href} />
	))
}
