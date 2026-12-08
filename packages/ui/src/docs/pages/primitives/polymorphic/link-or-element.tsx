import { ChevronRight } from 'lucide-react'
import { Icon } from 'ui/icon'
import type { PolymorphicProps } from 'ui/primitives/polymorphic'
import { Polymorphic } from 'ui/primitives/polymorphic'
import { Text } from 'ui/text'
import { person } from '../../../data/people.ts'
import { taskStatuses, tasks } from '../../../data/tasks.ts'

const [task] = tasks

const wade = person(1)

// With `href`, the row is the link that `UIProvider` registers, so it takes
// the hover color and the chevron. Without it, the row is the `as` element.
// The UI provider page (/providers/ui) shows how to register a link.
function Row({ label, children, ...props }: PolymorphicProps<'div'> & { label: string }) {
	return (
		<Polymorphic
			as="div"
			data-slot="row"
			className="grid grid-cols-[6rem_1fr_auto] items-center px-4 py-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-500 [a&]:hover:bg-zinc-950/5 dark:[a&]:hover:bg-white/5"
			{...props}
		>
			<Text tone="muted">{label}</Text>
			<Text>{children}</Text>
			<Icon icon={<ChevronRight />} mirror className="hidden text-zinc-500 in-[a]:block" />
		</Polymorphic>
	)
}

export default function LinkOrElement() {
	return (
		<div className="divide-y overflow-hidden divide-zinc-950/10 rounded-lg outline outline-zinc-950/10 dark:divide-white/10 dark:outline-white/10">
			<Row label="Assignee" href="/primitives/polymorphic">
				{wade.name}
			</Row>
			<Row label="Status">{task && taskStatuses[task.status]}</Row>
		</div>
	)
}
