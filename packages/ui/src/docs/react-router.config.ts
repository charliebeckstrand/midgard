import path from 'node:path'
import type { Config } from '@react-router/dev/config'
import { writeFontFiles } from './plugin/font-files.ts'
import { writeImportMap } from './plugin/import-map.ts'
import { writeCriticalCss } from './plugin/styles.ts'
import { docsTarget, moveUnderBase } from './plugin/target.ts'

// The build renders each page to its own HTML file, and the browser hydrates
// it. At run time, the docs server renders only a page whose address has picks
// of its playground, with the server bundle of this build
// (`scripts/docs/picks.ts`). Each file links the critical
// CSS of its page, so the first paint does not wait for the full stylesheet.
const target = docsTarget()

const config: Config = {
	appDirectory: 'app',
	// The folder of the build, and the path of the site that it is for (`plugin/target.ts`).
	buildDirectory: target.buildDir,
	basename: target.base,
	ssr: false,
	// Each path with no params. The not-found route has none of its own: the
	// host gives the SPA fallback document for any other path. The dev server
	// does not prerender: it sends the SPA document, and the browser renders
	// the page. Thus the first page loads faster, but a hydration mismatch
	// shows only in a build.
	prerender:
		process.env.NODE_ENV === 'production' ? ({ getStaticPaths }) => getStaticPaths() : false,
	// With a base, the build first moves the assets and the fallback document
	// into the folder of the base, where React Router wrote the pages. Thus each
	// step after the move finds each file of the build in that folder.
	buildEnd: async () => {
		const { base, clientDir } = target

		await moveUnderBase(clientDir, base)

		const stylesheet = path.join(import.meta.dirname, 'app', 'app.css')

		await writeCriticalCss(path.join(clientDir, base), base, stylesheet)

		// After the critical CSS, which holds the basic font faces (`plugin/font-files.ts`).
		writeFontFiles(path.join(clientDir, base), base)

		writeImportMap(path.join(clientDir, base))
	},
}

export default config
