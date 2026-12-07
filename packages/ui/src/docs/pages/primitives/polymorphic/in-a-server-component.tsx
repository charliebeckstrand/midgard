import { Link as ReactRouterLink } from 'react-router'
import type { LinkProps } from 'ui/primitives/link'
import { PolymorphicStatic, type PolymorphicStaticProps } from 'ui/primitives/polymorphic'
import { Flex } from 'ui/structure/flex'

// The router link of the app. In Next.js, it is `Link` from `next/link`.
function RouterLink({ href, ...props }: LinkProps) {
	return <ReactRouterLink to={href} {...props} />
}

// A module with no `'use client'`, such as a React Server Component, cannot
// read the link that `UIProvider` registers. `PolymorphicStatic` reads no
// context, so the module gives the router link as `render`.
function Action({ children, ...props }: PolymorphicStaticProps<'button'>) {
	return (
		<PolymorphicStatic
			as="button"
			data-slot="action"
			className="rounded-lg px-3 py-1.5 text-sm/6 font-medium outline outline-zinc-950/10 hover:bg-zinc-950/5 focus-visible:outline-2 focus-visible:outline-blue-500 dark:outline-white/10 dark:hover:bg-white/5"
			{...props}
		>
			{children}
		</PolymorphicStatic>
	)
}

export default function InAServerComponent() {
	return (
		<Flex gap="sm">
			<Action href="/primitives/polymorphic" render={<RouterLink href="" />}>
				View
			</Action>
			<Action type="button">Archive</Action>
		</Flex>
	)
}
