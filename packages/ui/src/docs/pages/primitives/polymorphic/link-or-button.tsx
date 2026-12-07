import { Polymorphic, type PolymorphicProps } from 'ui/primitives/polymorphic'
import { Flex } from 'ui/structure/flex'

// One component, two elements. With `href`, the action is the link that
// `UIProvider` registers. Without it, the action is the `as` element. The UI
// provider page (/providers/ui) shows how to register a link.
function Action({ children, ...props }: PolymorphicProps<'button'>) {
	return (
		<Polymorphic
			as="button"
			data-slot="action"
			className="rounded-lg px-3 py-1.5 text-sm/6 font-medium outline outline-zinc-950/10 hover:bg-zinc-950/5 focus-visible:outline-2 focus-visible:outline-blue-500 dark:outline-white/10 dark:hover:bg-white/5"
			{...props}
		>
			{children}
		</Polymorphic>
	)
}

export default function LinkOrButton() {
	return (
		<Flex gap="sm">
			<Action href="/primitives/polymorphic">View</Action>
			<Action type="button">Archive</Action>
		</Flex>
	)
}
