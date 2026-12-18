import { z } from 'zod'

export const VERSION = 1
export const INITIAL_GOAL = 11_599_400
export const MAX_MONEY = 100_000_000_000
export const CITIES = ['Щёлково', 'Лосино-Петровский', 'Обухово, Богородский городской округ', 'Ногинск'] as const
export const builds = ['Intel', 'AMD'] as const
export const statuses = ['planned', 'funded', 'owned'] as const
export const types = ['deposit', 'withdrawal', 'purchase', 'adjustment'] as const
export const typeLabels = { deposit: 'Пополнение', withdrawal: 'Снятие', purchase: 'Покупка комплектующего', adjustment: 'Корректировка' }
export const statusLabels = { planned: 'Планируется', funded: 'Накоплено', owned: 'Уже есть', purchased: 'Куплено' }
export const reminderLabels = { deposit: 'Регулярный взнос', week: 'Недельный план', month: 'Месячный план', backup: 'Резервная копия', deadline: 'Дата покупки' }

export function day(date = new Date()) {
  return [date.getFullYear().toString().padStart(4, '0'), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
function utcDate(value: string) { return new Date(value + 'T00:00:00Z') }
function dateKey(value: Date) { return value.toISOString().slice(0, 10) }
export function shift(value: string, days: number) {
  const date = utcDate(value)
  date.setUTCDate(date.getUTCDate() + days)
  return dateKey(date)
}
export function addMonths(value: string, months: number) {
  const date = utcDate(value)
  const number = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + months)
  const last = new Date(date)
  last.setUTCMonth(last.getUTCMonth() + 1, 0)
  date.setUTCDate(Math.min(number, last.getUTCDate()))
  return dateKey(date)
}
export function daysBetween(from: string, to: string) { return (utcDate(to).getTime() - utcDate(from).getTime()) / 86_400_000 }
export const monthKey = (date: string) => date.slice(0, 7)
export const monthStart = (month: string) => month + '-01'
export const monday = (date: string) => shift(date, -((utcDate(date).getUTCDay() + 6) % 7))
export const today = () => day()
const format = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 2, minimumFractionDigits: 0 })
export const money = (kopecks: number) => format.format(kopecks / 100)
export const rubles = (kopecks: number | null | undefined) => kopecks == null ? '' : String(kopecks / 100)
export const dateText = (date: string, full = false) => utcDate(date).toLocaleDateString('ru-RU', {
  timeZone: 'UTC', day: 'numeric', month: 'short', ...(full ? { year: 'numeric' } : {}),
})
export const monthText = (month: string) => utcDate(monthStart(month)).toLocaleDateString('ru-RU', { timeZone: 'UTC', month: 'long', year: 'numeric' })
export function parseMoney(value: string, allowNegative = false) {
  const cleaned = value.trim().replace(/\s/g, '').replace(',', '.')
  if (!/^-?\d+(\.\d{1,2})?$/.test(cleaned)) throw new Error('Введите сумму в рублях с точностью до двух знаков.')
  const [whole, fraction = ''] = cleaned.replace(/^-/, '').split('.')
  const result = (Number(whole) * 100 + Number(fraction.padEnd(2, '0'))) * (cleaned.startsWith('-') ? -1 : 1)
  if (!Number.isSafeInteger(result) || Math.abs(result) > MAX_MONEY || (!allowNegative && result < 0)) throw new Error('Сумма вне допустимого диапазона.')
  return result
}
export function validDay(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && value >= '1900-01-01' && value <= '9998-12-31'
    && Number.isFinite(utcDate(value).getTime()) && dateKey(utcDate(value)) === value
}
export function validUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch { return false }
}
const dateSchema = z.string().refine(validDay)
const amountSchema = z.int().min(0).max(MAX_MONEY)
const signedSchema = z.int().min(-MAX_MONEY).max(MAX_MONEY)
const idSchema = z.string().min(1).max(100)
const urlSchema = z.string().refine(value => !value || validUrl(value))
const availabilitySchema = z.partialRecord(z.enum(CITIES), z.enum(['yes', 'no', 'unknown']))
export const priceSchema = z.object({
  date: dateSchema, price: amountSchema, availability: availabilitySchema,
})
const partSchema = z.object({
  id: idSchema, build: z.enum(builds), category: z.string().trim().min(1).max(80),
  model: z.string().trim().min(1).max(160), specs: z.string().max(500), initial: amountSchema.nullable(),
  status: z.enum(statuses), url: urlSchema, prices: z.array(priceSchema), archived: z.boolean().optional(),
})
const operationSchema = z.object({
  id: idSchema, type: z.enum(types), amount: signedSchema, date: dateSchema, time: z.iso.time({ precision: -1 }),
  note: z.string().max(500), partId: idSchema.optional(),
})
const settingsSchema = z.object({
  title: z.string().trim().min(1).max(100), goal: amountSchema.min(1), start: dateSchema, end: dateSchema,
  regular: amountSchema, build: z.enum(builds), theme: z.enum(['dark', 'light', 'system']), animations: z.boolean(),
  reminders: z.record(z.enum(['deposit', 'week', 'month', 'backup', 'deadline']), z.boolean()),
})
const monthSchema = z.string().refine(value => validDay(monthStart(value)))
const planSchema = z.record(monthSchema, amountSchema)
const stateSchema = z.object({
  version: z.literal(VERSION), settings: settingsSchema, parts: z.array(partSchema), operations: z.array(operationSchema),
  plans: planSchema, achievements: z.record(z.string(), dateSchema), lastBackup: dateSchema.nullable(), created: dateSchema,
})
const backupSchema = z.object({ format: z.literal('bratik-pc-savings'), exportedAt: z.iso.datetime(), data: stateSchema })
const reportSchema = z.object({
  version: z.literal(1),
  entries: z.array(priceSchema.extend({ partId: idSchema })).min(1),
})
export type State = z.infer<typeof stateSchema>
export type Settings = State['settings']
export type Part = z.infer<typeof partSchema>
export type Operation = z.infer<typeof operationSchema>
export type Price = z.infer<typeof priceSchema>
export type Build = (typeof builds)[number]

const seedParts: [string, string, string, string, number | null][] = [
  ['cpu', 'Процессор', 'Intel Core i5-12400F OEM', 'OEM', 12299],
  ['gpu', 'Видеокарта', 'ASUS RTX 5060 Dual OC 8 ГБ', '8 ГБ', 70999],
  ['motherboard', 'Материнская плата', 'MSI PRO B760M-A DDR4 II', 'DDR4', 13999],
  ['cooler', 'Кулер', 'DeepCool AG400', '', 1699],
  ['psu', 'Блок питания', 'MSI MAG A650BN 650 Вт', '650 Вт', 5199],
  ['monitor', 'Монитор', 'MSI MAG 245F X24 23,8″ 240 Гц', '23,8″ · 240 Гц', 14999],
  ['ram', 'Оперативная память', 'Kingston FURY Beast 16 ГБ DDR4-3200', '16 ГБ · DDR4-3200', null],
  ['ssd', 'Накопитель', 'SSD', '', null],
  ['hdd', 'Жёсткий диск', 'HDD', '', null],
  ['case', 'Корпус', 'Корпус', '', null],
]
export function initialState(date = today()): State {
  const state: State = {
    version: VERSION, created: date, operations: [], plans: {}, achievements: {}, lastBackup: null,
    settings: {
      title: 'Игровой компьютер — CS2 240 Гц', goal: INITIAL_GOAL, start: date, end: addMonths(date, 12),
      regular: 966_617, build: 'Intel', theme: 'dark', animations: true,
      reminders: { deposit: true, week: true, month: true, backup: true, deadline: true },
    },
    parts: seedParts.map(([id, category, model, specs, initial]) => ({
      id: 'intel-' + id, build: 'Intel', category, model, specs, initial: initial === null ? null : initial * 100,
      status: initial === null ? 'owned' : 'planned', url: '', prices: [],
    })),
  }
  replan(state, date, true)
  return state
}
export const latestPrice = (part: Part) => part.prices.at(-1)
export const currentPrice = (part: Part) => latestPrice(part)?.price ?? part.initial
export const ascOperations = (operations: Operation[]) => [...operations].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
export const progressValue = (op: Operation) => op.type === 'purchase' ? 0 : op.type === 'withdrawal' ? -op.amount : op.amount
export const cashValue = (op: Operation) => op.type === 'purchase' ? -op.amount : progressValue(op)
export const net = (operations: Operation[]) => operations.reduce((sum, op) => sum + progressValue(op), 0)
export const deposits = (operations: Operation[]) => operations.filter(op => op.type === 'deposit')
export const deposited = (operations: Operation[]) => deposits(operations).reduce((sum, op) => sum + op.amount, 0)
export const percent = (actual: number, plan: number) => plan > 0 ? Math.max(0, actual / plan * 100) : 0
export const pct = (value: number) => value.toLocaleString('ru-RU', { maximumFractionDigits: 1 }) + '%'
export const purchaseOf = (state: State, partId: string) => state.operations.find(op => op.type === 'purchase' && op.partId === partId)
export const balance = (state: State) => state.operations.reduce((sum, op) => sum + cashValue(op), 0)

export function buildSummary(state: State, build: Build) {
  const purchases = new Map(state.operations.filter(op => op.type === 'purchase').map(op => [op.partId, op.amount]))
  const buildParts = state.parts.filter(part => part.build === build)
  const parts = buildParts.filter(part => !part.archived)
  const required = parts.filter(part => part.status !== 'owned')
  const remaining = required.filter(part => !purchases.has(part.id))
  const costOf = (part: Part) => purchases.get(part.id) ?? currentPrice(part)
  const cost = required.reduce((sum, part) => sum + (costOf(part) ?? 0), 0)
  const left = remaining.reduce((sum, part) => sum + (currentPrice(part) ?? 0), 0)
  const unknown = remaining.filter(part => currentPrice(part) === null).length
  return {
    parts, cost, left, unknown,
    spent: buildParts.reduce((sum, part) => sum + (purchases.get(part.id) ?? 0), 0),
    bought: parts.length - remaining.length, total: parts.length,
    shortfall: Math.max(0, left - balance(state)),
  }
}
function allocatePlans(start: string, end: string, remaining: number) {
  const days = daysBetween(start, end)
  if (days <= 0) return {}
  const plans: Record<string, number> = {}
  let previous = 0
  for (let month = monthKey(start); monthStart(month) < end; month = monthKey(addMonths(monthStart(month), 1))) {
    const endOfMonth = addMonths(monthStart(month), 1)
    const cumulative = Math.round(remaining * (daysBetween(start, endOfMonth < end ? endOfMonth : end) / days))
    plans[month] = cumulative - previous
    previous = cumulative
  }
  return plans
}
export function replan(state: State, date = today(), resetCurrent = false) {
  const { start, end, goal } = state.settings
  const month = monthKey(date)
  const firstFuture = addMonths(monthStart(month), 1)
  const closed = Object.fromEntries(Object.entries(state.plans).filter(([key]) => key < month))
  if (resetCurrent || !(month in state.plans)) {
    const from = start > date ? start : date
    const saved = net(state.operations)
    const remaining = Math.max(0, goal - saved)
    const plans = allocatePlans(from, end, remaining)
    const currentSaved = net(state.operations.filter(op => monthKey(op.date) === month && op.date >= start))
    if (monthStart(month) < end && start < firstFuture) {
      plans[month] = Math.max(0, (plans[month] ?? 0) + currentSaved + (!Object.keys(plans).length ? remaining : 0))
    }
    state.plans = { ...closed, ...plans }
    return
  }
  // The target of the current month remains stable. Future months absorb any shortfall.
  const projected = Math.max(0, state.plans[month] - net(state.operations.filter(op => monthKey(op.date) === month && op.date >= start)))
  const remaining = Math.max(0, goal - net(state.operations) - projected)
  state.plans = {
    ...closed, [month]: state.plans[month],
    ...allocatePlans(start > firstFuture ? start : firstFuture, end, remaining),
  }
}
export function dashboard(state: State, date = today()) {
  const { goal, end, start } = state.settings
  const saved = net(state.operations)
  const left = Math.max(0, goal - saved)
  const from = start > date ? start : date
  const days = Math.max(0, daysBetween(date, end))
  const term = Math.max(1, daysBetween(from, end))
  let fullMonths = Math.max(0, (Number(end.slice(0, 4)) - Number(from.slice(0, 4))) * 12 + Number(end.slice(5, 7)) - Number(from.slice(5, 7)))
  if (addMonths(from, fullMonths) > end && fullMonths > 0) fullMonths--
  const anchor = addMonths(from, fullMonths)
  const months = fullMonths + Math.max(0, daysBetween(anchor, end)) / daysBetween(anchor, addMonths(from, fullMonths + 1))
  const expected = Math.round(goal * Math.min(1, Math.max(0, daysBetween(start, date)) / daysBetween(start, end)))
  const month = monthKey(date)
  const monthPlan = state.plans[month] ?? 0
  const monthResult = net(state.operations.filter(op => monthKey(op.date) === month && op.date >= start))
  return {
    saved, left, days, cash: balance(state), progress: percent(saved, goal),
    pace: saved - expected, monthPlan, monthResult, monthProgress: percent(monthResult, monthPlan),
    rates: [Math.round(left / term), Math.round(left * Math.min(7, term) / term), Math.round(left / Math.max(1, months))],
    weekResult: net(state.operations.filter(op => op.date >= monday(date))),
    spent: state.operations.filter(op => op.type === 'purchase').reduce((sum, op) => sum + op.amount, 0),
  }
}

export const achievements = [
  ['first', 'Первый шаг', 'Первое пополнение'],
  ['5k', 'Начало положено', 'Накопить 5 000 ₽'],
  ['10k', 'Уверенный старт', 'Накопить 10 000 ₽'],
  ['25', 'Четверть пути', 'Достичь 25% цели'],
  ['50', 'На полпути', 'Достичь 50% цели'],
  ['75', 'Почти у цели', 'Достичь 75% цели'],
  ['90', 'Финишная прямая', 'Достичь 90% цели'],
  ['100', 'Миссия выполнена', 'Достичь 100% цели'],
  ['upgrade', 'Первый апгрейд', 'Купить первое комплектующее'],
  ['discipline', 'Дисциплина', 'Выполнить три месячных плана подряд'],
  ['dream', 'Компьютер мечты', 'Купить все запланированные комплектующие'],
] as const
export function unlock(state: State, date = today()) {
  const saved = net(state.operations)
  const progress = percent(saved, state.settings.goal)
  const purchased = state.operations.some(op => op.type === 'purchase')
  const discipline = Object.keys(state.plans).some(month => [0, -1, -2].every(offset => {
    const key = monthKey(addMonths(monthStart(month), offset))
    return key <= monthKey(date) && state.plans[key] > 0
      && net(state.operations.filter(op => monthKey(op.date) === key && op.date >= state.settings.start)) >= state.plans[key]
  }))
  const build = buildSummary(state, state.settings.build)
  const buildPurchased = state.operations.some(op => op.type === 'purchase' && build.parts.some(part => part.id === op.partId))
  const conditions = [
    state.operations.some(op => op.type === 'deposit'), saved >= 500_000, saved >= 1_000_000,
    progress >= 25, progress >= 50, progress >= 75, progress >= 90, progress >= 100,
    purchased, discipline, buildPurchased && build.bought === build.total,
  ]
  const newlyEarned: string[] = []
  achievements.forEach(([key, title], index) => {
    if (conditions[index] && !state.achievements[key]) {
      state.achievements[key] = date
      newlyEarned.push(title)
    }
  })
  return newlyEarned
}

function checkState(state: State, date: string) {
  const { start, end } = state.settings
  if (end <= start || daysBetween(start, end) > 36_600) throw new Error('Дата окончания должна быть позже начала. Максимальный срок — 100 лет.')
  if (state.created > date || (state.lastBackup && state.lastBackup > date) || Object.entries(state.achievements).some(([id, earned]) => earned > date || !achievements.some(([key]) => key === id))) throw new Error('Недопустимая дата или идентификатор в данных.')
  if (new Set(state.parts.map(part => part.id)).size !== state.parts.length
      || new Set(state.operations.map(op => op.id)).size !== state.operations.length) throw new Error('В данных есть повторяющиеся идентификаторы.')
  for (const part of state.parts) {
    if (part.prices.some((price, i) => price.date > date || (i > 0 && part.prices[i - 1].date >= price.date))) {
      throw new Error('История цен должна содержать уникальные даты в порядке возрастания.')
    }
  }
  const parts = new Map(state.parts.map(part => [part.id, part]))
  const purchased = new Set<string>()
  let cash = 0
  for (const op of ascOperations(state.operations)) {
    if (op.date > date || (!op.amount && op.type !== 'purchase') || (op.type !== 'adjustment' && op.amount < 0)) throw new Error('Проверьте сумму и дату операции.')
    if (op.type === 'withdrawal' && !op.note.trim()) throw new Error('Укажите причину снятия.')
    if (op.type === 'purchase') {
      const part = op.partId ? parts.get(op.partId) : undefined
      if (!part || part.status === 'owned' || purchased.has(part.id)) throw new Error('Для комплектующего уже есть покупка или покупка недоступна.')
      purchased.add(part.id)
    } else if (op.partId) {
      throw new Error('С комплектующим можно связать только покупку.')
    }
    cash += cashValue(op)
    if (cash < 0) throw new Error('На дату операции в копилке недостаточно средств.')
    if (cash > MAX_MONEY) throw new Error('Доступный остаток превышает допустимую сумму.')
  }
  if (state.operations.reduce((sum, op) => sum + Math.abs(op.amount), 0) > MAX_MONEY) throw new Error('Оборот копилки превышает допустимую сумму.')
  if (builds.some(build => buildSummary(state, build).cost > MAX_MONEY)) throw new Error('Стоимость сборки превышает допустимую сумму.')
}
export function validate(state: unknown, date = today()): State {
  const parsed = stateSchema.safeParse(state)
  if (!parsed.success) throw new Error('Некорректная структура данных. Проверьте формат дат и сумм.')
  checkState(parsed.data, date)
  return parsed.data
}
export function readBackup(source: string, date = today()) {
  const parsed = backupSchema.safeParse(JSON.parse(source))
  if (!parsed.success) throw new Error('Некорректный файл или неподдерживаемая версия резервной копии.')
  return validate(parsed.data.data, date)
}
export function backup(state: State) {
  return JSON.stringify({ format: 'bratik-pc-savings', exportedAt: new Date().toISOString(), data: state }, null, 2)
}
export function addPrice(state: State, partId: string, price: Price) {
  const part = state.parts.find(part => part.id === partId)
  if (!part) throw new Error('В отчёте указано неизвестное комплектующее: ' + partId)
  part.prices = [...part.prices.filter(item => item.date !== price.date), price].sort((a, b) => a.date.localeCompare(b.date))
}
export function importPrices(state: State, source: string) {
  const parsed = reportSchema.safeParse(JSON.parse(source))
  if (!parsed.success) throw new Error('Файл не соответствует формату отчёта о ценах версии 1.')
  const keys = new Set<string>()
  for (const { partId, ...price } of parsed.data.entries) {
    const key = JSON.stringify([partId, price.date])
    if (keys.has(key)) throw new Error('В отчёте повторяется комплектующее с одной и той же датой.')
    keys.add(key)
    addPrice(state, partId, price)
  }
}
export function csv(state: State) {
  const cell = (value: string) => '"' + (/^[\s]*[=+\-@]/.test(value) ? "'" : '') + value.replaceAll('"', '""') + '"'
  return '\uFEFFДата;Время;Сумма, ₽;Тип;Комментарий;Идентификатор\r\n'
    + ascOperations(state.operations).map(op => [
      cell(op.date), cell(op.time), (cashValue(op) / 100).toFixed(2).replace('.', ','),
      cell(typeLabels[op.type]), cell(op.note), cell(op.id),
    ].join(';')).join('\r\n')
}

