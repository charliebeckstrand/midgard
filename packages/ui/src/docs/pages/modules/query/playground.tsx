import type { QueryBuilderProps } from 'ui/modules/query'
import { QueryBuilder } from 'ui/modules/query'
import { fields, seed } from './data.ts'

export default function QueryPlayground(props: QueryBuilderProps) {
	return <QueryBuilder {...props} fields={fields} defaultValue={seed} />
}
