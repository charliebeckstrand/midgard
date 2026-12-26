import type { NextConfig } from 'next'

/*
 * The Next config that each app shares, with no gateway. It reads no
 * environment, so an app with no sign-in, such as elections, imports it with
 * no `BIFROST_URL`. `auth/config` adds the gateway rewrites to it.
 */

/**
 * Headers every page and route of the app sends. No site can frame a page,
 * and a page loads no plugin content and no `<base>` element. A form posts
 * only to the app. The browser uses only HTTPS and keeps the content type.
 * The `Referer` sent to other sites has no path or query, such as the token of
 * an emailed link.
 */
export const securityHeaders = [
	{
		key: 'Content-Security-Policy',
		value: "frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
	},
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
	// By default, `next dev` writes blocks for coding agents into an `AGENTS.md`
	// in the app: its agent rules, and how to handle its upgrade reminders. The
	// agent rules of the repository are in the root `CLAUDE.md`, so the app keeps
	// neither block. `agentUpgrade: false` also turns off the reminders of
	// `next dev` and `next build`, security advisories included. A person bumps
	// `next`, because the repository patches it (`patchedDependencies`).
	agentRules: false,
	experimental: { agentUpgrade: false },
	// The React Compiler memoizes each component and hook of the app, and of the
	// `ui` source it imports. `ui` runs its tests compiled (`test:compiler`), and
	// its grid reads the table engine through one boundary (CONVENTIONS §10.7).
	reactCompiler: true,
	// Cache Components prerenders a static shell for each route, and Partial
	// Prefetching sends it to a link before the click. Together they give an
	// instant navigation to a route whose request reads sit in `<Suspense>`.
	cacheComponents: true,
	partialPrefetching: true,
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
