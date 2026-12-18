import { useState } from 'react'
import { Award, CalendarDays, ChartNoAxesCombined, ChevronLeft, ChevronRight, CircleCheck, Cpu, Flag, Gem, Goal, Medal, PiggyBank, Rocket, Star, Target, Trophy } from 'lucide-react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { achievements, addMonths, ascOperations, currentPrice, dashboard, dateText, daysBetween, deposited, deposits, money, monthKey, monthStart, monthText, net, pct, percent, progressValue, purchaseOf, shift, today, type State } from './model'
import { Comparison } from './builds'
import { Badge, Empty, Metric, OperationRow, Panel, Progress } from './ui'

const periods = [['week', 'Неделя'], ['month', 'Месяц'], ['quarter', '3 месяца'], ['half', 'Полгода'], ['year', 'Год'], ['all', 'Всё время']] as const
const colors = ['#52dcb4', '#38bdf8', '#8b5cf6', '#f59e85', '#ffc661', '#576ad7', '#81bef2', '#b9df92']
const chartTick = { fill: 'var(--muted)', fontSize: 11 }
const tooltipStyle = { background: 'var(--panel-solid)', border: '1px solid var(--line)', color: 'var(--text)', borderRadius: 12, fontSize: 12 }
const axisValue = (value: number) => value === 0 ? '0' : Math.abs(value) >= 100_000 ? Math.round(value / 100_000) + ' тыс.' : String(Math.round(value / 100))
const fmt = (value: unknown) => typeof value === 'number' ? money(value) : '—'

function Charts({ state }: { state: State }) {
  const [period, setPeriod] = useState<(typeof periods)[number][0]>('all')
  const date = today()
  const monthOffsets = { month: -1, quarter: -3, half: -6, year: -12 }
  const all = ascOperations(state.operations)
  const from = period === 'week' ? shift(date, -6) : period === 'all' ? undefined : shift(addMonths(date, monthOffsets[period]), 1)
  const range = all.filter(op => !from || op.date >= from)
  const income = deposits(range)
  const expenses = range.filter(op => op.type === 'purchase' || op.type === 'withdrawal').reduce((sum, op) => sum + op.amount, 0)
  const partData = state.parts.filter(part => !part.archived && part.status !== 'owned' && part.build === state.settings.build)
    .map(part => ({ name: part.category, value: purchaseOf(state, part.id)?.amount ?? currentPrice(part) ?? 0 })).filter(item => item.value > 0)
  const savings = state.parts.filter(part => part.initial !== null && part.status !== 'owned').reduce((sum, part) => {
    const purchase = purchaseOf(state, part.id)
    const observed = part.prices.filter(item => (!from || item.date >= from)).at(-1)
    const price = purchase ? (!from || purchase.date >= from ? purchase.amount : undefined) : observed?.price
    return sum + (price === undefined ? 0 : Math.max(0, part.initial! - price))
  }, 0)
  const first = from ?? [all[0]?.date, state.settings.start, date].filter(Boolean).sort()[0]
  const pointsByDay = new Map<string, number>()
  let saved = net(all.filter(op => op.date < first))
  if (range.some(op => progressValue(op) !== 0)) {
    pointsByDay.set(first, saved)
    for (const op of range) {
      if (!progressValue(op)) continue
      saved += progressValue(op)
      pointsByDay.set(op.date, saved)
    }
    pointsByDay.set(date, saved)
  }
  const points = [...pointsByDay].map(([key, value]) => ({ date: key, label: dateText(key), value }))
  const firstMonth = monthKey(first)
  const monthKeys = [...new Set([...Object.keys(state.plans), ...range.map(op => monthKey(op.date))])]
    .filter(month => month >= firstMonth && month <= monthKey(date)).sort()
  const monthData = monthKeys.map(month => ({
    month, label: month.slice(5) + '.' + month.slice(2, 4), plan: state.plans[month] ?? 0,
    actual: net(range.filter(op => monthKey(op.date) === month && op.date >= state.settings.start)),
    deposits: deposited(range.filter(op => monthKey(op.date) === month)),
  }))
  const { left } = dashboard(state)
  const active = all.filter(op => progressValue(op) !== 0)
  const start = active[0]?.date
  const days = start ? daysBetween(start, date) + 1 : 0
  const rate = days > 0 ? net(all) / days : 0
  const predictedDays = rate > 0 ? Math.ceil(left / rate) : 0
  const reliable = deposits(all).length >= 2 && days >= 7 && predictedDays > 0 && predictedDays <= 36_500
  const predicted = reliable ? shift(date, predictedDays) : state.settings.end

  return <div className="stack">
    <div className="segments filter-scroll" aria-label="Период статистики">
      {periods.map(([key, label]) => <button key={key} aria-pressed={key === period} onClick={() => setPeriod(key)}>{label}</button>)}
    </div>
    <div className="grid-four">
      <Metric label="Среднее пополнение" value={income.length ? money(Math.round(deposited(income) / income.length)) : '—'} />
      <Metric label="Крупнейшее пополнение" value={income.length ? money(income.reduce((max, op) => Math.max(max, op.amount), 0)) : '—'} />
      <Metric label="Пополнения" value={income.length} />
      <Metric label="Общие расходы" value={money(expenses)} note="Покупки и снятия" />
    </div>
    <div className="chart-grid">
      <Panel className="chart-panel"><h2>Рост накоплений</h2>
        {points.length ? <div className="chart" role="group" aria-label="График накоплений">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ left: 0, right: 12, top: 10 }}>
              <defs><linearGradient id="chart-fill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={colors[0]} stopOpacity={0.45} /><stop offset="100%" stopColor={colors[0]} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} minTickGap={20} />
              <YAxis tick={chartTick} tickFormatter={axisValue} width={47} axisLine={false} tickLine={false} />
              <Tooltip formatter={value => [fmt(value), 'Накоплено']} contentStyle={tooltipStyle} />
              <Area type="linear" dataKey="value" stroke={colors[0]} strokeWidth={2} fill="url(#chart-fill)" dot={{ r: 2 }} isAnimationActive={state.settings.animations} />
            </AreaChart>
          </ResponsiveContainer>
        </div> : <Empty icon={<ChartNoAxesCombined />} title="Нет накоплений за период" text="График появится после первой операции." />}
      </Panel>
      <Panel className="chart-panel"><h2>Пополнения по месяцам</h2>
        {income.length ? <div className="chart" role="group" aria-label="Столбчатый график пополнений">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthData} margin={{ right: 12, top: 10 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} minTickGap={10} />
              <YAxis width={47} tick={chartTick} tickFormatter={axisValue} axisLine={false} tickLine={false} />
              <Tooltip formatter={value => [fmt(value), 'Пополнения']} contentStyle={tooltipStyle} />
              <Bar dataKey="deposits" fill={colors[0]} radius={[5, 5, 0, 0]} maxBarSize={38} isAnimationActive={state.settings.animations} />
            </BarChart>
          </ResponsiveContainer>
        </div> : <Empty icon={<PiggyBank />} title="Пополнений за период нет" />}
      </Panel>
      <Panel className="chart-panel"><h2>План и факт по месяцам</h2>
        {monthData.some(item => item.plan || item.actual) ? <>
          <div className="chart" role="group" aria-label="График плана и фактических накоплений">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthData} margin={{ right: 12, top: 10 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tick={chartTick} axisLine={false} tickLine={false} minTickGap={10} />
                <YAxis width={47} tick={chartTick} tickFormatter={axisValue} axisLine={false} tickLine={false} />
                <Tooltip formatter={(value, name) => [fmt(value), name === 'plan' ? 'План' : 'Факт']} contentStyle={tooltipStyle} />
                <Bar dataKey="plan" fill={colors[2]} radius={[5, 5, 0, 0]} maxBarSize={24} isAnimationActive={state.settings.animations} />
                <Bar dataKey="actual" fill={colors[0]} radius={[5, 5, 0, 0]} maxBarSize={24} isAnimationActive={state.settings.animations} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-legend"><span><i style={{ background: colors[2] }} />План месяца</span><span><i style={{ background: colors[0] }} />Факт за выбранный период</span></div>
        </> : <Empty icon={<Target />} title="Нет плана за период" />}
      </Panel>
      <Panel className="chart-panel"><h2>Стоимость комплектующих</h2>
        {partData.length ? <>
          <div className="chart chart-pie" role="group" aria-label="Распределение известных цен комплектующих">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={partData} dataKey="value" nameKey="name" innerRadius="48%" outerRadius="82%" paddingAngle={3} stroke="none" isAnimationActive={state.settings.animations}>
                  {partData.map((_, index) => <Cell key={index} fill={colors[index % colors.length]} />)}
                </Pie>
                <Tooltip formatter={value => fmt(value)} contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-legend">{partData.map((part, index) => <span key={index}><i style={{ background: colors[index % colors.length] }} />{part.name}</span>)}</div>
        </> : <Empty icon={<Cpu />} title="Нет цен комплектующих" />}
      </Panel>
    </div>
    <div className="split">
      <Metric icon={<CalendarDays size={20} />} label="Прогноз достижения цели" value={left === 0 ? 'Цель достигнута' : dateText(predicted, true)}
        note={left === 0 ? undefined : reliable ? 'По среднему темпу чистых накоплений за всё время' : 'Плановая дата. Для устойчивого прогноза пока мало данных.'} />
      <Metric icon={<Gem size={20} />} label="Экономия от снижения цен" value={money(savings)} note="По ценам покупок и последним проверкам за период" />
    </div>
    <Comparison state={state} />
  </div>
}
function Calendar({ state }: { state: State }) {
  const [month, setMonth] = useState(monthKey(today()))
  const first = monthStart(month)
  const next = addMonths(first, 1)
  const operations = ascOperations(state.operations.filter(op => monthKey(op.date) === month && op.date >= state.settings.start))
  const income = deposits(operations)
  const amount = net(operations)
  const plan = state.plans[month] ?? 0
  const difference = amount - plan
  const offset = (new Date(first + 'T00:00:00Z').getUTCDay() + 6) % 7
  const count = daysBetween(first, next)
  function changeMonth(value: string) {
    if (value >= '1900-01' && value <= '9998-12') setMonth(value)
  }
  return <div className="stack">
    <Panel className="calendar">
      <div className="spread wrap">
        <h2 className="capitalize">{monthText(month)}</h2>
        <div className="toolbar">
          <button className="icon-button" aria-label="Предыдущий месяц" onClick={() => changeMonth(monthKey(addMonths(first, -1)))}><ChevronLeft size={20} /></button>
          <input type="month" aria-label="Выбрать месяц и год" value={month} onChange={event => changeMonth(event.target.value)} />
          <button className="icon-button" aria-label="Следующий месяц" onClick={() => changeMonth(monthKey(next))}><ChevronRight size={20} /></button>
        </div>
      </div>
      <div className="calendar-grid">
        {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(label => <span className="weekday" key={label}>{label}</span>)}
        {Array.from({ length: offset }, (_, i) => <span key={'empty-' + i} />)}
        {Array.from({ length: count }, (_, index) => {
          const key = shift(first, index)
          const value = deposited(income.filter(op => op.date === key))
          return <div key={key} className={'calendar-day' + (key === today() ? ' current' : '') + (value ? ' has-deposit' : '')} title={value ? money(value) : undefined}>
            <span>{index + 1}</span>{value > 0 && <small>{money(value)}</small>}
          </div>
        })}
      </div>
    </Panel>
    <div className="grid-four">
      <Metric label="План на месяц" value={plan ? money(plan) : '—'} />
      <Metric label="Внесено" value={money(deposited(income))} note={'Чистые накопления ' + money(amount)} />
      <Metric label="Осталось внести" value={plan ? money(Math.max(0, -difference)) : '—'} />
      <Metric label="Выполнение плана" value={plan ? pct(percent(amount, plan)) : '—'} note={plan ? (difference >= 0 ? 'Сверх плана ' : 'Отставание ') + money(Math.abs(difference)) : 'План на этот месяц отсутствует'} />
    </div>
    <Panel><div className="spread"><h2>Пополнения месяца</h2>{plan > 0 && <Badge>{pct(percent(amount, plan))}</Badge>}</div>
      {plan > 0 && <Progress value={percent(amount, plan)} label="Выполнение месячного плана" />}
      {income.length ? [...income].reverse().map(op => <OperationRow key={op.id} op={op} />) : <Empty title="В этом месяце пополнений нет" />}
    </Panel>
  </div>
}
const awardIcons = [Rocket, Star, Medal, Flag, Target, Goal, Gem, Trophy, Cpu, Award, CircleCheck]
function Awards({ state }: { state: State }) {
  const count = achievements.filter(([id]) => state.achievements[id]).length
  return <div className="stack">
    <Panel className="spread"><h2>Достижения</h2><Badge>{count} из {achievements.length}</Badge></Panel>
    <div className="parts-grid">{achievements.map(([id, title, description], index) => {
      const Icon = awardIcons[index]
      const earned = state.achievements[id]
      return <Panel className={'award ' + (earned ? 'earned' : '')} key={id}><span className="icon-tile"><Icon size={22} /></span>
        <div><h3>{title}</h3><p className="muted small">{description}</p>{earned && <small className="positive">Получено {dateText(earned, true)}</small>}</div>
      </Panel>
    })}</div>
  </div>
}
export default function AnalyticsView({ state }: { state: State }) {
  const [tab, setTab] = useState('charts')
  return <div className="stack">
    <div className="segments" aria-label="Раздел статистики">
      {[['charts', 'Графики'], ['calendar', 'Календарь'], ['awards', 'Достижения']].map(([key, label]) => <button key={key}
        aria-pressed={key === tab} onClick={() => setTab(key)}>{label}</button>)}
    </div>
    {tab === 'charts' ? <Charts state={state} /> : tab === 'calendar' ? <Calendar state={state} /> : <Awards state={state} />}
  </div>
}

