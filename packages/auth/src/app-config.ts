import type { NextConfig } from 'next'

/*
 * The Next config that each app shares, with no gateway. It reads no
 * environment, so an app with no sign-in, such as elections, imports it with
 * no `BIFROST_URL`. `auth/config` adds the gateway rewrites to it.
 */

/**
 * Headers every page and route of the app sends: no framing by any site, HTTPS
 * only, no content-type sniffing, and no path or query (such as an emailed
 * link's token) in the `Referer` sent to other sites.
 */
export const securityHeaders = [
	{ key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
	{ key: 'X-Frame-Options', value: 'DENY' },
	{ key: 'Strict-Transport-Security', value: 'max-age=63072000' },
	{ key: 'X-Content-Type-Options', value: 'nosniff' },
	{ key: 'Referrer-Policy', value: 'same-origin' },
]

// The condition of a module of the repository that defines messages.
const definesMessages = {
	all: [{ not: 'foreign' as const }, { content: /\bdefineMessages?\b/ }],
}

/**
 * The Next config that each app of the repository shares. Pass it to
 * {@link withAuth}, or spread it into a config that adds keys of its own.
 *
 * @remarks It sends {@link securityHeaders} on every path. A config that sets
 * its own `headers` replaces this function, so it must return these headers
 * too.
 */
export const appConfig: NextConfig = {
	devIndicators: false,
	async headers() {
		return [{ source: '/:path*', headers: securityHeaders }]
	},
	// `next build` writes a self-contained server into `.next/standalone`, with
	// the dependencies that it traces. The Dockerfile at the repository root
	// copies that server into the image that App Platform runs.
	output: 'standalone',
	// When `next dev` finds a coding agent, it writes an `AGENTS.md` and a
	// `CLAUDE.md` into the app. The agent rules of the repository are in the
	// root `CLAUDE.md`, so the app keeps no second copy.
	agentRules: false,
	// The React Compiler memoizes each component and hook of the app, and of the
	// `ui` source it imports. `ui` runs its tests compiled (`test:compiler`), and
	// its grid reads the table engine through one boundary (CONVENTIONS §10.7).
	reactCompiler: true,
	// Cache Components prerenders a static shell for each route, and Partial
	// Prefetching sends it to a link before the click. Together they give an
	// instant navigation to a route whose request reads sit in `<Suspense>`.
	cacheComponents: true,
	partialPrefetching: true,
	experimental: {
		// For the browser floor (`.browserslistrc`), Lightning CSS writes a list
		// of `:lang()` selectors in place of `:dir()`. That list reads the
		// language and not the `dir` attribute. The `rtl` and `ltr` variants of
		// ui read only `:dir()` where the browser has it, so the build keeps
		// `:dir()`. A browser of the floor with no `:dir()` reads the
		// `@supports` rule beside it.
		lightningCssFeatures: { exclude: ['dir-selector'] },
	},
	turbopack: {
		// The message loader of ui precompiles each message: the descriptors of
		// each module that defines messages, and each translation in a `lang`
		// folder. A module of a dependency defines no message, and the docs app
		// of ui does not build with Next.
		rules: {
			'*.ts': { loaders: ['ui/scripts/intl/loader'], condition: definesMessages },
			'*.tsx': { loaders: ['ui/scripts/intl/loader'], condition: definesMessages },
			'*.json': {
				loaders: ['ui/scripts/intl/loader'],
				condition: { all: [{ not: 'foreign' }, { path: /\/lang\/[a-z]{2,3}\.json$/ }] },
			},
		},
		// Each message is precompiled, so the bundle has no message parser. A
		// message that reaches FormatJS as text shows as its raw text, and a
		// development build logs the error. Turbopack resolves the target from
		// the folder of the app, so the target is an entry of ui, not of
		// FormatJS.
		resolveAlias: {
			'@formatjs/icu-messageformat-parser': 'ui/primitives/intl/no-parser',
		},
	},
}
