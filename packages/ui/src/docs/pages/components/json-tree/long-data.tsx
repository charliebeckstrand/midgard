import { JsonTree } from 'ui/json-tree'

const orders = Array.from({ length: 200 }, (_, index) => ({
	id: index + 1,
	total: ((index * 37) % 500) / 10,
	shipped: index % 3 !== 0,
}))

export default function LongData() {
	// More than 100 nodes under `maxHeight`, so the tree renders only the rows in
	// view. A branch opens and closes with no animation there.
	return <JsonTree data={orders} defaultExpandDepth={2} maxHeight="320px" />
}
