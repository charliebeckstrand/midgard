import type { ClassValue } from 'clsx'
import clsx from 'clsx'
import { twMerge } from '../utilities/tw-merge'

/**
 * One argument's step in the memo: the merge for the path walked so far, and
 * the branch each further argument takes.
 *
 * @internal
 */
type MemoNode = { value?: string; next?: Map<string, MemoNode> }

/**
 * Nodes the memo grows to before it stops recording. A node holds its key
 * string for the process lifetime. Nodes, not entries, are therefore the bound
 * that matters, and the only counter this module keeps.
 *
 * Past the cap `cn` keeps answering from what it holds and merges the surplus
 * directly; it never clears. A first cut that cleared wholesale at its cap
 * measured *slower* than no memo at all, on a hundred-thousand-row grid scroll.
 * There the clear repopulated continually, and every call paid the walk and the
 * merge both.
 *
 * Read only where a node would be created, so a call that hits never touches it.
 * A snapshot taken once per call cost ~2% of the hit path for nothing.
 *
 * @internal
 */
const MEMO_CAP = 4_096

let root: MemoNode = {}

let nodes = 0

/** Nodes the memo currently holds: the measure {@link MEMO_CAP} bounds. @internal */
export function cnMemoNodes(): number {
	return nodes
}

/** Test-only: empties the memo, so the next call records from no nodes. @internal */
export function __resetCnMemo(): void {
	root = {}

	nodes = 0
}

/**
 * Whether every argument can branch the memo. Strings branch by value; booleans
 * and nullish all render as nothing, so they share the `''` branch. An array
 * branches on each of its items in turn, as `clsx` flattens it. A recipe keeps
 * many class lists as arrays of strings, so these calls keep the memo. Objects
 * and numbers cannot branch, and send the whole call to the plain merge.
 *
 * @remarks Asked before the walk, not during it. A walk that tested as it went
 * would branch on the leading arguments, and only then meet one it cannot key.
 * That strands nodes on a path no call can ever complete.
 *
 * @internal
 */
function keyable(inputs: readonly ClassValue[]): boolean {
	for (const input of inputs) {
		if (input == null || typeof input === 'string' || typeof input === 'boolean') continue

		if (Array.isArray(input) && keyable(input)) continue

		return false
	}

	return true
}

/**
 * Walks the memo from `node` along `inputs`, and creates each missing node. An
 * array walks its items in place. Returns `null` when the walk must create a
 * node past {@link MEMO_CAP}.
 *
 * @internal
 */
function walk(node: MemoNode, inputs: readonly ClassValue[]): MemoNode | null {
	let at = node

	for (const input of inputs) {
		if (Array.isArray(input)) {
			const inner = walk(at, input)

			if (!inner) return null

			at = inner

			continue
		}

		const key = typeof input === 'string' ? input : ''

		let branch = at.next?.get(key)

		if (!branch) {
			// Asked here rather than once at entry: this is the only place a node is
			// created, so the hit path (every call on a mounted tree) never reads
			// the counter at all.
			if (nodes >= MEMO_CAP) return null

			branch = {}

			nodes++

			at.next ??= new Map()

			at.next.set(key, branch)
		}

		at = branch
	}

	return at
}

/**
 * Class composer for the package: `clsx` for conditional input plus
 * `tailwind-merge` extended with the density utilities (`utilities/tw-merge.ts`).
 * A later class replaces an earlier class of each property that it covers.
 *
 * @remarks
 * Memoized on its arguments, which is what makes it cheap enough to call once
 * per element per render. `tailwind-merge` caches too, but on the *joined*
 * class string. `clsx` builds that string fresh on every call, so the lookup has
 * to internalize a new key before it can read the cache. That costs more than
 * the merge it was meant to skip. Branching on the arguments sidesteps the join.
 * A call site hands down the same string objects render after render, such as a
 * recipe's memoized output or a literal `className`. A repeat call is therefore
 * a couple of `Map` reads. Measured at ~20× the un-memoized call, and
 * ~13% off a ten-thousand-row grid mount.
 *
 * Only string, boolean, and nullish arguments, and arrays of them, are
 * memoized. Objects and numbers take the plain merge, carrying no stable
 * identity to branch on.
 *
 * The memo is resident for the process lifetime and never invalidates. That is
 * safe because the merge is pure: the same arguments always yield the same
 * classes. It is also bounded by {@link MEMO_CAP}.
 */
export function cn(...inputs: ClassValue[]): string {
	if (!keyable(inputs)) return twMerge(clsx(inputs))

	const node = walk(root, inputs)

	if (!node) return twMerge(clsx(inputs))

	if (node.value !== undefined) return node.value

	// Ungated: the walk reached the end, so every node on this path already
	// exists and counted. Recording adds a string, never a node.
	node.value = twMerge(clsx(inputs))

	return node.value
}
