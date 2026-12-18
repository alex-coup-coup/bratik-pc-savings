import 'fake-indexeddb/auto'
import { describe, expect, it, vi } from 'vitest'
import { addMonths, backup, balance, buildSummary, dashboard, importPrices, initialState, parseMoney, readBackup, replan, today, type Operation, validate } from './model'
import { save } from './storage'

const date = '2026-12-18'
const entry = (id: string, type: Operation['type'], amount: number, patch: Partial<Operation> = {}): Operation =>
  ({ id, type, amount, date, time: '10:00', note: '', ...patch })

describe('Накопления и сборка', () => {
  it('сохраняет историческую цель и точную сумму Intel', () => {
    const state = initialState(date)
    expect(state.settings.goal).toBe(11_599_400)
    expect(buildSummary(state, 'Intel').cost).toBe(11_919_400)
    expect(dashboard(state, date).rates[2]).toBe(966_617)
    expect(buildSummary(state, 'Intel').cost - state.settings.goal).toBe(320_000)
    expect(Object.values(state.plans).reduce((sum, amount) => sum + amount, 0)).toBe(state.settings.goal)
  })
  it('списывает только доступный остаток и восстанавливает его после удаления покупки', () => {
    const state = initialState(date)
    state.operations.push(entry('in', 'deposit', 2_000_000))
    state.operations.push(entry('buy', 'purchase', 1_229_900, { partId: 'intel-cpu' }))
    const result = dashboard(validate(state, date), date)
    expect(result.saved).toBe(2_000_000)
    expect(result.cash).toBe(770_100)
    expect(buildSummary(state, 'Intel').spent).toBe(1_229_900)
    state.settings.build = 'AMD'
    expect(dashboard(state, date).saved).toBe(2_000_000)
    state.operations.pop()
    expect(balance(state)).toBe(2_000_000)
    expect(buildSummary(state, 'Intel').spent).toBe(0)
  })
  it('отклоняет недостаточный остаток и вторую покупку той же детали', () => {
    const state = initialState(date)
    state.operations.push(entry('in', 'deposit', 100))
    state.operations.push(entry('buy', 'purchase', 101, { partId: 'intel-cpu' }))
    expect(() => validate(state, date)).toThrow('недостаточно средств')
    state.operations[1].amount = 50
    state.operations.push(entry('buy2', 'purchase', 50, { partId: 'intel-cpu' }))
    expect(() => validate(state, date)).toThrow('уже есть покупка')
  })
  it('удаление купленной детали из сборки сохраняет расход в истории', () => {
    const state = initialState(date)
    state.operations.push(entry('in', 'deposit', 2_000_000))
    state.operations.push(entry('buy', 'purchase', 1_229_900, { partId: 'intel-cpu' }))
    state.parts[0].archived = true
    const stored = validate(state, date)
    expect(buildSummary(stored, 'Intel').parts).toHaveLength(9)
    expect(buildSummary(stored, 'Intel').spent).toBe(1_229_900)
    expect(balance(stored)).toBe(770_100)
  })
  it('считает в копейках и отклоняет неоднозначный ввод', () => {
    expect(parseMoney('1 234,56')).toBe(123456)
    expect(parseMoney('-0,01', true)).toBe(-1)
    for (const raw of ['-2', '1e3', '2,001', 'Infinity', '']) expect(() => parseMoney(raw)).toThrow()
  })
})
describe('Календарь и импорт', () => {
  it('фиксирует дату цели и закрытый месяц при отставании', () => {
    const state = initialState(date)
    const previous = state.plans['2026-12']
    const january = state.plans['2027-01']
    const february = state.plans['2027-02']
    replan(state, '2027-01-03')
    expect(state.plans['2026-12']).toBe(previous)
    expect(state.plans['2027-01']).toBe(january)
    expect(state.plans['2027-02']).toBeGreaterThan(february)
    expect(state.settings.end).toBe('2027-12-18')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
  })
  it('принимает корректную резервную копию и отклоняет повреждённые или неизвестные версии', () => {
    const state = initialState(date)
    expect(readBackup(backup(state), date)).toEqual(state)
    expect(() => readBackup('{', date)).toThrow()
    expect(() => readBackup(backup(state).replace('"version": 1', '"version": 99'), date)).toThrow()
  })
  it('повторно импортирует день без дублирования цены', () => {
    const state = initialState(date)
    const source = JSON.stringify({ version: 1, entries: [{ partId: 'intel-cpu', date, price: 1_199_900, availability: { 'Щёлково': 'yes' } }] })
    importPrices(state, source)
    importPrices(state, source)
    expect(validate(state, date).parts[0].prices).toHaveLength(1)
    expect(buildSummary(state, 'Intel').cost).toBe(11_889_400)
  })
})
describe('IndexedDB', () => {
  it('сериализует одновременные записи и полностью откатывает некорректный импорт', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 18, 12))
    try {
      await save(() => initialState(today()), 'none')
      await Promise.all(['tab1', 'tab2'].map(id => save(state => { state.operations.push(entry(id, 'deposit', 100)) })))
      const prior = (await save()).state
      expect(balance(prior)).toBe(200)
      const source = JSON.stringify({ version: 1, entries: [
        { partId: 'intel-cpu', date, price: 500, availability: {} },
        { partId: 'unknown', date, price: 500, availability: {} },
      ] })
      await expect(save(state => importPrices(state, source))).rejects.toThrow('неизвестное комплектующее')
      expect((await save()).state).toEqual(prior)
    } finally { vi.useRealTimers() }
  })
})

