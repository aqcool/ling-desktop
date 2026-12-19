import { expect, it } from 'vitest'
import styles from '../src/client/TerminalBlock.styles.ts'

it('centers the status dot on the first visual command line', () => {
  expect(styles.runState.split(/\s+/)).toEqual(expect.arrayContaining([
    '[top:calc(var(--dsl-terminal-line-height)_/_2)]',
    '[transform:translateY(-50%)]',
  ]))
  expect(styles.promptLine.split(/\s+/)).toEqual(expect.arrayContaining(['[line-height:var(--dsl-terminal-line-height)]']))
})
