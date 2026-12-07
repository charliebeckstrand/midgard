import { Link as ReactRouterLink } from 'react-router'
import { Heading } from 'ui/heading'
import type { LinkProps } from 'ui/primitives/link'
import { PolymorphicStatic, type PolymorphicStaticProps } from 'ui/primitives/polymorphic'
import { Text } from 'ui/text'
import { tasks } from '../../../data/tasks.ts'

const task = tasks[1]

// The router link of the app. In Next.js, it is `Link` from `next/link`.
function RouterLink({ href, ...props }: LinkProps) {
	return <ReactRouterLink to={href} {...props} />
}

// A module with no `'use client'`, such as a React Server Component, cannot
// read the link that `UIProvider` registers. `PolymorphicStatic` reads no
// context, so the module gives the router link as `render`.
function TaskCard({ children, ...props }: PolymorphicStaticProps<'div'>) {
	return (
		<PolymorphicStatic
			as="div"
			data-slot="task-card"
			className="block rounded-lg p-4 outline outline-zinc-950/10 focus-visible:outline-2 focus-visible:outline-blue-500 dark:outline-white/10"
			{...props}
		>
			{children}
		</PolymorphicStatic>
	)
}

export default function InAServerComponent() {
	return (
		<TaskCard href="/primitives/polymorphic" render={<RouterLink href="" />}>
			<Heading level={3}>{task?.title}</Heading>
			<Text tone="muted">{task?.description}</Text>
		</TaskCard>
	)
}
