// The entry of `ui/code` in a React Server Component (the `react-server`
// condition). It gives the server `CodeBlock`. `primeCodeBlock` and `loadShiki`
// fill and start the highlighter of the client, so this entry does not give them.
export type { CodeBlockVariants, CodeVariants } from '../../recipes/kata/code'
export { Code, type CodeProps } from './code'
export type { CodeBlockProps } from './code-block'
export { CodeBlockServer as CodeBlock } from './code-block-server'
