import type { TestProject } from 'vitest/node'

declare module 'vitest' {
	interface ProvidedContext {
		/** The shuffle seed that the replay command gives to Vitest. */
		propertySeed: number
	}
}

/** Give each worker the seed of the run before it collects the properties. */
export function setup(project: TestProject): void {
	project.provide('propertySeed', project.vitest.config.sequence.seed)
}
