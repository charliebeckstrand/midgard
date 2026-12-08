import { ChevronRight } from 'lucide-react'
import { Link as ReactRouterLink } from 'react-router'
import { Icon } from 'ui/icon'
import type { LinkProps } from 'ui/primitives/link'
import type { PolymorphicStaticProps } from 'ui/primitives/polymorphic'
import { PolymorphicStatic } from 'ui/primitives/polymorphic'
import { Text } from 'ui/text'
import { person } from '../../../data/people.ts'
import { taskStatuses, tasks } from '../../../data/tasks.ts'

const task = tasks[1]

const arlene = person(2)

// The router link of the app. In Next.js, it is `Link` from `next/link`.
function RouterLink({ href, ...props }: LinkProps) {
	return <ReactRouterLink to={href} {...props} />
}

// A module with no `'use client'`, such as a React Server Component, cannot
// read the link that `UIProvider` registers. `PolymorphicStatic` reads no
// context, so the module gives the router link as `render`.
function Row({ label, children, ...props }: PolymorphicStaticProps<'div'> & { label: string }) {
	return (
		<PolymorphicStatic
			as="div"
			data-slot="row"
			className="grid grid-cols-[6rem_1fr_auto] items-center px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 [a&]:hover:bg-zinc-950/5 dark:[a&]:hover:bg-white/5"
			{...props}
		>
			<Text tone="muted">{label}</Text>
			<Text>{children}</Text>
			<Icon icon={<ChevronRight />} mirror className="hidden text-zinc-500 in-[a]:block" />
		</PolymorphicStatic>
	)
}

export default function InAServerComponent() {
	return (
		<div className="divide-y divide-zinc-950/10 overflow-hidden rounded-lg outline outline-zinc-950/10 dark:divide-white/10 dark:outline-white/10">
			<Row label="Assignee" href="/primitives/polymorphic" render={<RouterLink href="" />}>
				{arlene.name}
			</Row>
			<Row label="Status">{task && taskStatuses[task.status]}</Row>
		</div>
	)
}
