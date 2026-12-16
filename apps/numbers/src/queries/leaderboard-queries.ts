'use client'

import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import type { BoardName } from '../api/leaderboard-api'
import { readBoard } from '../api/leaderboard-api'
import type { Difficulty } from '../utilities/game'

/**
 * The prefix of the query keys of the board `board` of the day `date`, for each
 * reader. A new run on that board makes them stale.
 */
export const boardKey = (date: string, board: BoardName) => ['numbers-board', date, board] as const

/**
 * The query of the board `board` of the day `date` (`YYYYMMDD`) for the reader
 * `viewer`: the id of the signed-in user, or `null`. The answer holds the row of
 * the reader, so the key holds the reader. A sign-in keeps the query cache of
 * the page, and the board of a reader with no session does not answer for the
 * signed-in reader.
 */
const boardQuery = (date: string, board: BoardName, viewer: string | null) =>
	queryOptions({
		queryKey: [...boardKey(date, board), viewer] as const,
		queryFn: () => readBoard(date, board),
	})

/**
 * The board `board` of the day `date` for the reader `viewer` (see
 * {@link boardQuery}). A reader with no session can read it too. While a new day
 * loads, the board of the last day stays as placeholder data, so the table keeps
 * its rows and its height until the new rows arrive.
 */
export function useBoard(date: string, board: BoardName, viewer: string | null) {
	return useQuery({ ...boardQuery(date, board, viewer), placeholderData: keepPreviousData })
}

/**
 * Reads the boards of a day for the reader `viewer` ahead of their tabs: the
 * solo board, and the vs CPU board of `difficulty`, the level of the reader,
 * which the Vs CPU tab opens on. The menu reads the boards of today when it
 * opens, so the leaderboard opens with its rows, and the leaderboard reads the
 * boards of each day that the arrows go to, so a tab opens with its rows.
 */
export function usePrefetchBoards(viewer: string | null, difficulty: Difficulty) {
	const client = useQueryClient()

	return useCallback(
		(date: string) => {
			for (const board of ['solo', difficulty] as const) {
				void client.prefetchQuery(boardQuery(date, board, viewer))
			}
		},
		[client, viewer, difficulty],
	)
}
