import { Container } from 'ui/structure/container'

export default function ContainerPlayground() {
	return (
		<div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700">
			<Container>
				<div className="rounded-md bg-zinc-950/5 px-3 py-2 text-sm dark:bg-white/10">
					Orders ship within two business days.
				</div>
			</Container>
		</div>
	)
}
