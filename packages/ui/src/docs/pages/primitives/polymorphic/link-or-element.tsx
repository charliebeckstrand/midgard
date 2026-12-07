import { Code } from 'ui/code'
import { Heading } from 'ui/heading'
import { Polymorphic, type PolymorphicProps } from 'ui/primitives/polymorphic'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { tasks } from '../../../data/tasks.ts'

const [task] = tasks

// With `href`, the card is the link that `UIProvider` registers. Without it,
// the card is the `as` element. The UI provider page (/providers/ui) shows how
// to register a link.
function TaskCard({ children, ...props }: PolymorphicProps<'div'>) {
	return (
		<Polymorphic
			as="div"
			data-slot="task-card"
			className="block rounded-lg p-4 outline outline-zinc-950/10 focus-visible:outline-2 focus-visible:outline-blue-500 dark:outline-white/10"
			{...props}
		>
			{children}
		</Polymorphic>
	)
}

// The readout reads the element from the page, so it shows `a` only when the
// card renders a link.
export default function LinkOrElement({ linked }: { linked: boolean }) {
	return (
		<Stack gap="md" className="group">
			<TaskCard href={linked ? '/primitives/polymorphic' : undefined}>
				<Heading level={3}>{task?.title}</Heading>
				<Text tone="muted">{task?.description}</Text>
			</TaskCard>
			<Text>
				Element: <Code className="hidden group-has-[a]:inline">a</Code>
				<Code className="group-has-[a]:hidden">div</Code>
			</Text>
		</Stack>
	)
}
