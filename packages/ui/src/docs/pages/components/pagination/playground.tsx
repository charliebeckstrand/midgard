import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import type { PaginationProps } from 'ui/pagination'
import {
	Pagination,
	PaginationList,
	PaginationNext,
	PaginationPage,
	PaginationPages,
	PaginationPrevious,
} from 'ui/pagination'

const TOTAL_PAGES = 10

export default function PaginationPlayground(props: PaginationProps) {
	const [page, setPage] = useState(1)

	const currentRef = useRef<HTMLButtonElement>(null)

	// A step onto the first or the last page disables the button that was pressed,
	// so the focus moves to the current page.
	const step = (next: number) => {
		flushSync(() => setPage(next))

		if (next === 1 || next === TOTAL_PAGES) currentRef.current?.focus()
	}

	return (
		<Pagination {...props}>
			<PaginationPrevious onClick={() => step(page - 1)} disabled={page === 1} />
			<PaginationList>
				<PaginationPages page={page} count={TOTAL_PAGES}>
					{(item) => (
						<PaginationPage
							ref={item === page ? currentRef : undefined}
							current={item === page}
							onClick={() => setPage(item)}
						>
							{item}
						</PaginationPage>
					)}
				</PaginationPages>
			</PaginationList>
			<PaginationNext onClick={() => step(page + 1)} disabled={page === TOTAL_PAGES} />
		</Pagination>
	)
}
