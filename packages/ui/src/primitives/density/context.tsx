'use client'

import type { ReactNode } from 'react'
import { createContext } from '../../core/create-context'
import type { DensityStep } from '../../core/density/steps'

const density = createContext<DensityStep | null>('Density', { default: null })

/**
 * The density context: the step of the nearest density scope under the root,
 * or `null` outside each such scope. It carries the same value as the
 * `data-density` attribute of that scope. The root element is the scope of the
 * app, and the context does not hold it. A client component reads the context
 * only when it needs the step as a JS value. A stepped `density-*` class reads
 * the step in CSS. {@link Density} provides it.
 *
 * @internal
 */
export const DensityContext = density[0]

/**
 * Reads the step of the nearest density scope, or `null` outside each such
 * scope. Use it when "no scope" must differ from a step. A `PortalHost` writes the
 * step of its scope, and it writes nothing at the root, so its panel follows
 * the root element. Each other reader uses {@link useDensityStep}.
 *
 * @internal
 */
export const useDensityScope = density[1]

/**
 * Props for {@link Density}: the `step` of the scope and its `children`.
 *
 * @internal
 */
export type DensityProps = {
	/** The step of the scope. Omit it to render the children with no scope. */
	step?: DensityStep
	children: ReactNode
}

/**
 * Opens a density scope in context: client descendants read `step` through
 * {@link useDensityStep}. With no `step`, it renders its children alone.
 *
 * @remarks
 * The context half of a scope. The `density` prop of `PolymorphicStatic`
 * (and so of Box, Card, Badge, and Table) writes `data-density` and opens
 * the context in one place. A static host can open a scope because it reads
 * nothing (REFERENCE §2). It writes no `data-density`, so it is internal. An
 * app opens a scope with `DensityProvider` or the `density` prop of a host.
 *
 * @internal
 */
export function Density({ step, children }: DensityProps) {
	return step ? <DensityContext value={step}>{children}</DensityContext> : children
}
