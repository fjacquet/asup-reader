import { expect, it } from 'vitest'
import { minimalSystem, richSystem } from './deck'

it('fixtures yield systems', () => {
  expect(richSystem().history.serial).toBeTruthy()
  expect(minimalSystem().history.serial).toBeTruthy()
})
