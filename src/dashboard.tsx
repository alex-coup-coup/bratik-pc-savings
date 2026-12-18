import { ArrowDownLeft, ArrowDownToLine, ArrowRight, CalendarDays, CalendarRange, CircleCheck, Clock3, Coins, Crosshair, Plus, Sparkles, Target, TrendingUp, Wallet, Zap } from 'lucide-react'
import { ascOperations, buildSummary, dashboard, dateText, daysBetween, money, pct, today, type State } from './model'
import { Badge, Empty, Metric, OperationRow, Panel, Progress } from './ui'
import type { OpDraft } from './operations'

const quick = [100, 500, 1000, 2000, 5000, 10000]
const messages = ['Каждый рубль приближает тебя к цели', 'Твой компьютер становится ближе', 'Ещё один шаг к 240 Гц', 'Отличный темп, продолжай!', 'Твой будущий ПК уже ждёт тебя']
export function Dashboard({ state, open }: { state: State; open: (draft: OpDraft) => void }) {
  const result = dashboard(state)
  const { build, end, goal, title, regular, reminders } = state.settings
  const info = buildSummary(state, build)
  const recent = ascOperations(state.operations).reverse().slice(0, 4)
  const difference = !info.unknown && info.total > 0 ? info.cost - goal : 0
  const days = result.days
  const sinceBackup = daysBetween(state.lastBackup ?? state.created, today())
  const message = messages[state.operations.filter(op => op.type === 'deposit').length % messages.length]
  return <div className="stack dashboard">
    <div className="dashboard-top">
      <section className="hero">
        <div className="hero-scene" aria-hidden="true"><img src={import.meta.env.BASE_URL + 'gaming-pc.webp'} alt="" fetchPriority="high" /></div>
        <div className="hero-details">
          <span className="hero-target"><Crosshair size={16} /> {title}</span>
          <div className="hero-value"><span>Накоплено</span><strong>{money(result.saved)}</strong><small>из {money(goal)}</small></div>
          <div className="hero-progress">
            <div className="spread"><span>Прогресс цели</span><strong>{pct(result.progress)}</strong></div>
            <Progress value={result.progress} label="Прогресс цели" />
          </div>
        </div>
        <div className="hero-footer">
          <div><Wallet size={19} /><span><small>Осталось накопить</small><strong>{money(result.left)}</strong></span></div>
          <div><CalendarDays size={19} /><span><small>Плановая покупка</small><strong>{dateText(end, true)}</strong></span></div>
          <div><Clock3 size={19} /><span><small>До цели</small><strong>{days ? days + ' дн.' : 'Срок наступил'}</strong></span></div>
        </div>
      </section>
      <Panel className="quick-panel">
        <div className="quick-heading"><span className="icon-tile"><Zap size={21} /></span><div><h2>Пополнить копилку</h2><p className="muted small">Выбери сумму или введи свою</p></div></div>
        <button className="button primary" onClick={() => open({ type: 'deposit' })}><Plus size={21} /> Пополнить копилку</button>
        <div className="quick-grid">{quick.map(value => <button key={value} onClick={() => open({ type: 'deposit', amount: value * 100 })}>+{money(value * 100)}</button>)}</div>
        <button className="text-button withdraw" onClick={() => open({ type: 'withdrawal' })}><ArrowDownToLine size={17} /> Снять из копилки</button>
      </Panel>
    </div>
    <section className="stack compact">
      <div className="spread wrap"><h2>Темп накоплений</h2><span className="muted small">До плановой даты</span></div>
      <div className="grid-three rates">
        <Metric label="В день" value={money(result.rates[0])} icon={<Zap size={21} />} />
        <Metric label="В неделю" value={money(result.rates[1])} icon={<CalendarRange size={21} />} tone="blue" />
        <Metric label="В месяц" value={money(result.rates[2])} icon={<Target size={21} />} tone="violet" />
      </div>
    </section>
    <div className="dashboard-lower">
      <Panel className="month-panel">
        <div className="spread"><div className="quick-heading"><span className="icon-tile blue"><CalendarDays size={20} /></span><h2>Этот месяц</h2></div>
          <Badge tone={result.monthPlan ? 'accent' : 'neutral'}>{result.monthPlan ? pct(result.monthProgress) : 'Без плана'}</Badge>
        </div>
        <div className="month-amount"><strong>{money(result.monthResult)}</strong><span> / {result.monthPlan ? money(result.monthPlan) : '—'}</span></div>
        <Progress value={result.monthProgress} label="Месячный план" />
        <p className="pace"><TrendingUp size={17} /><span>{result.pace === 0 ? 'По графику накоплений' : (result.pace > 0 ? 'Опережение графика ' : 'Отставание от графика ') + money(Math.abs(result.pace))}</span></p>
      </Panel>
      <Panel className="assembly-panel">
        <div className="spread"><div className="quick-heading"><span className="icon-tile violet"><Coins size={20} /></span><h2>Моя сборка</h2></div><Badge tone="neutral">{build}</Badge></div>
        <div className="spread wrap"><span>Доступный остаток</span><strong>{money(result.cash)}</strong></div>
        <div className="spread wrap"><span>Потрачено на комплектующие</span><strong>{money(result.spent)}</strong></div>
        {difference > 0 ? <a href="#build" className="build-callout"><span>Стоимость сборки выше цели на {money(difference)}</span><ArrowRight size={17} /></a>
          : <a className="text-button" href="#build">Открыть сборку <ArrowRight size={17} /></a>}
      </Panel>
    </div>
    <Panel className="recent-panel">
      <div className="spread"><h2>Последние операции</h2><a href="#history" className="text-button">Вся история <ArrowRight size={17} /></a></div>
      {recent.length > 0 ? recent.map(op => <OperationRow key={op.id} op={op} partName={state.parts.find(part => part.id === op.partId)?.model} />)
        : <Empty icon={<ArrowDownLeft />} title="Здесь появятся операции" text="Начни с первого пополнения копилки." />}
    </Panel>
    <p className="motivation"><Sparkles size={16} /> {message}</p>
    <div className="reminders" aria-label="Напоминания">
      {reminders.backup && sinceBackup >= 7 && <a href="#settings"><Clock3 size={16} /> Пора скачать резервную копию</a>}
      {reminders.deadline && days > 0 && days <= 14 && <span><CalendarDays size={16} /> До плановой покупки {days} дн.</span>}
      {reminders.deposit && regular > 0 && result.monthResult < regular && Number(today().slice(-2)) >= 15 && <span><Coins size={16} /> До регулярного взноса {money(regular - result.monthResult)}</span>}
      {reminders.week && result.weekResult > 0 && regular > 0 && result.weekResult >= Math.round(regular * 12 / 52) && <span><CircleCheck size={16} /> Недельный план выполнен</span>}
      {reminders.month && result.monthPlan > 0 && result.monthResult >= result.monthPlan && <span><CircleCheck size={16} /> Месячный план выполнен</span>}
    </div>
  </div>
}

