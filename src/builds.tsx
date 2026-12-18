import { useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronRight, CircuitBoard, Cpu, ExternalLink, Fan, HardDrive, Monitor, Pencil, Plus, Server, ShoppingBag, Tags, Trash2, Upload, Zap } from 'lucide-react'
import {
  addPrice, balance, builds, buildSummary, CITIES, currentPrice, dateText, importPrices, latestPrice,
  money, net, parseMoney, purchaseOf, rubles, statusLabels, statuses, today, daysBetween, INITIAL_GOAL,
  type Build, type Part, type Price, type State,
} from './model'
import { ActionForm, Badge, Empty, field, Field, Metric, Modal, Notice, Panel, Progress, type Commit } from './ui'
import type { OpDraft } from './operations'

function partIcon(category: string) {
  const name = category.toLocaleLowerCase('ru')
  if (name.includes('процессор')) return Cpu
  if (name.includes('монитор')) return Monitor
  if (name.includes('кулер')) return Fan
  if (name.includes('питания')) return Zap
  if (name.includes('диск') || name.includes('накопитель')) return HardDrive
  if (name.includes('корпус')) return Server
  return CircuitBoard
}
const shownPrice = (value: number | null | undefined) => value == null ? '—' : money(value)
const delta = (value: number) => value === 0 ? 'Без изменений' : (value > 0 ? '+' : '−') + money(Math.abs(value))
const tint = (value: number) => value > 0 ? 'negative' : value < 0 ? 'positive' : 'muted'
const availability = { yes: 'В наличии', no: 'Нет в наличии', unknown: 'Нет данных' }

export function Comparison({ state }: { state: State }) {
  return <Panel className="comparison">
    <h2>Сравнение сборок</h2>
    <div className="comparison-grid">
      {builds.map(build => {
        const summary = buildSummary(state, build)
        const complete = summary.total > 0 && !summary.unknown
        return <div key={build}>
          <div className="spread"><h3>{build}</h3>{state.settings.build === build && <Badge>Активная</Badge>}</div>
          {summary.total ? <>
            <p><span>Стоимость{!complete && ' от'}</span><strong>{money(summary.cost)}</strong></p>
            <p><span>Осталось накопить{!complete && ' от'}</span><strong>{money(summary.shortfall)}</strong></p>
            {!complete && <small className="muted">Без цены: {summary.unknown}</small>}
          </> : <p className="muted">Добавьте комплектующие</p>}
        </div>
      })}
    </div>
  </Panel>
}
function PartForm({ part, build, close, commit }: { part?: Part; build: Build; close: () => void; commit: Commit }) {
  const [id] = useState(() => part?.id ?? crypto.randomUUID())
  return <Modal title={part ? 'Редактировать комплектующее' : 'Добавить комплектующее'} close={close}>
    <ActionForm submit={async form => {
      const initialValue = field(form, 'initial')
      const url = field(form, 'url')
      if (url && !/^https:\/\/(?:[a-z0-9-]+\.)*dns-shop\.ru(?::443)?(?:\/|$)/i.test(url)) throw new Error('Вставьте HTTPS-ссылку на товар на сайте dns-shop.ru.')
      await commit(state => {
        const index = state.parts.findIndex(item => item.id === id)
        if (part && (index < 0 || JSON.stringify(state.parts[index]) !== JSON.stringify(part))) throw new Error('Комплектующее изменилось в другой вкладке. Откройте его заново.')
        const next: Part = {
          id, build, category: field(form, 'category'), model: field(form, 'model'), specs: field(form, 'specs'),
          initial: initialValue ? parseMoney(initialValue) : null, status: field(form, 'status') as Part['status'],
          url, prices: part?.prices ?? [],
        }
        if (index >= 0) state.parts[index] = next
        else state.parts.push(next)
      }, part ? 'Комплектующее обновлено' : 'Комплектующее добавлено')
      close()
    }}>
      <Field label="Комплектующее"><input name="category" required maxLength={80} defaultValue={part?.category} placeholder="Например, процессор" /></Field>
      <Field label="Модель"><input name="model" required maxLength={160} defaultValue={part?.model} /></Field>
      <Field label="Характеристики"><textarea name="specs" maxLength={500} defaultValue={part?.specs} rows={2} /></Field>
      <div className="form-grid">
        <Field label="Первоначальная цена, ₽"><input name="initial" inputMode="decimal" defaultValue={rubles(part?.initial)} /></Field>
        <Field label="Статус"><select name="status" defaultValue={part?.status ?? 'planned'}>
          {statuses.map(status => <option key={status} value={status}>{statusLabels[status]}</option>)}
        </select></Field>
      </div>
      <Field label="Ссылка на товар в ДНС"><input name="url" type="url" placeholder="https://www.dns-shop.ru/…" defaultValue={part?.url} /></Field>
    </ActionForm>
  </Modal>
}
function PriceForm({ part, commit, close }: { part: Part; commit: Commit; close: () => void }) {
  const [date, setDate] = useState(today())
  const sameDay = part.prices.find(item => item.date === date)
  return <Modal title="Зафиксировать цену" close={close}>
    <p className="muted">{part.model}</p>
    <ActionForm submit={async form => {
      const availability: Price['availability'] = {}
      CITIES.forEach((city, index) => {
        const value = field(form, 'city-' + index)
        if (value) availability[city] = value as 'yes' | 'no' | 'unknown'
      })
      await commit(state => addPrice(state, part.id, { date, price: parseMoney(field(form, 'price')), availability }), 'Цена сохранена')
      close()
    }}>
      <div className="form-grid">
        <Field label="Цена, ₽"><input key={date} inputMode="decimal" name="price" required defaultValue={rubles(sameDay?.price)} /></Field>
        <Field label="Дата проверки"><input type="date" name="date" max={today()} required value={date} onChange={event => setDate(event.target.value)} /></Field>
      </div>
      {CITIES.map((city, index) => <Field label={city} key={city}><select key={date} name={'city-' + index} defaultValue={sameDay?.availability[city] ?? ''}>
        <option value="">Не проверялось</option>
        {Object.entries(availability).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></Field>)}
      {sameDay && <Notice>Запись за выбранную дату обновится.</Notice>}
    </ActionForm>
  </Modal>
}
function StoreLink({ part }: { part: Part }) {
  return part.url ? <a className="text-button" href={part.url} target="_blank" rel="noopener noreferrer">Открыть в ДНС <ExternalLink size={14} /></a> : <span className="muted small">Ссылка ДНС не указана</span>
}
function PriceCard({ part, edit }: { part: Part; edit: () => void }) {
  const last = latestPrice(part)
  const prices = part.prices.map(item => item.price)
  const value = currentPrice(part)
  const diff = part.initial === null || value === null ? null : value - part.initial
  return <Panel className="part-card">
    <div className="spread"><h3>{part.model}</h3><button className="icon-button" aria-label={'Обновить цену ' + part.model} onClick={edit}><Pencil size={17} /></button></div>
    <div className="price-pairs">
      <div><small>Первоначальная</small><strong>{shownPrice(part.initial)}</strong></div>
      <div><small>Последняя известная</small><strong>{shownPrice(last?.price)}</strong></div>
      <div><small>Минимум / максимум</small><strong>{prices.length ? shownPrice(Math.min(...prices)) + ' / ' + shownPrice(Math.max(...prices)) : '—'}</strong></div>
      <div><small>Последняя проверка</small><strong>{last ? dateText(last.date, true) : '—'}</strong></div>
    </div>
    {last && diff !== null && <span className={tint(diff)}>{delta(diff)} к исходной цене</span>}
    {(!last || daysBetween(last.date, today()) >= 7) && <small className="warning-text"><AlertTriangle size={14} /> {last ? 'Цена старше недели' : 'Актуальная цена не проверялась'}</small>}
    <details>
      <summary>История цен и наличие</summary>
      <ul className="plain-list">
        {[...part.prices].reverse().map(item => <li key={item.date}><span>{dateText(item.date, true)}</span><strong>{money(item.price)}</strong></li>)}
        {!last && <li className="muted">История пуста</li>}
      </ul>
      <ul className="plain-list">
        {CITIES.map(city => {
          const entry = [...part.prices].reverse().find(item => item.availability[city])
          return <li key={city}><span>{city}{entry && <small> · {dateText(entry.date)}</small>}</span><strong>{entry ? availability[entry.availability[city]!] : 'Не проверялось'}</strong></li>
        })}
      </ul>
      <p className="muted small">ID для отчёта <code>{part.id}</code></p>
    </details>
    <StoreLink part={part} />
  </Panel>
}

export function BuildsView({ state, open, commit, notify }: { state: State; open: (draft: OpDraft) => void; commit: Commit; notify: (message: string, error?: boolean) => void }) {
  const [tab, setTab] = useState<'parts' | 'prices'>('parts')
  const [editing, setEditing] = useState<Part | 'new'>()
  const [removing, setRemoving] = useState<Part>()
  const [pricing, setPricing] = useState<Part>()
  const file = useRef<HTMLInputElement>(null)
  const build = state.settings.build
  const summary = buildSummary(state, build)
  const difference = summary.cost - state.settings.goal
  const removingPurchase = removing ? purchaseOf(state, removing.id) : undefined
  const run = (fn: Parameters<Commit>[0], message: string, reset = false) => commit(fn, message, reset ? 'reset' : 'keep').catch(error => notify(error.message, true))
  return <div className="stack">
    <div className="toolbar">
      <div className="segments" aria-label="Сборка">
        {builds.map(item => <button key={item} aria-pressed={build === item} onClick={() => run(s => { s.settings.build = item }, 'Выбрана сборка ' + item)}>{item}</button>)}
      </div>
      <div className="segments" aria-label="Раздел сборки">
        <button aria-pressed={tab === 'parts'} onClick={() => setTab('parts')}>Комплектующие</button>
        <button aria-pressed={tab === 'prices'} onClick={() => setTab('prices')}>Мониторинг ДНС</button>
      </div>
      <div className="toolbar-end">
        {tab === 'parts' ? <button className="button primary" onClick={() => setEditing('new')}><Plus size={18} /> Добавить</button>
          : <button className="button secondary" onClick={() => file.current?.click()}><Upload size={18} /> Импорт JSON</button>}
      </div>
      <input type="file" accept=".json,application/json" hidden ref={file} onChange={async event => {
        const selected = event.target.files?.[0]
        event.target.value = ''
        if (!selected) return
        try {
          const source = await selected.text()
          await run(s => importPrices(s, source), 'Отчёт о ценах импортирован')
        } catch { notify('Не удалось прочитать файл.', true) }
      }} />
    </div>
    {tab === 'parts' && <>
      <div className="grid-four">
        <Metric label="Всего накоплено" value={money(net(state.operations))} />
        <Metric label="Доступный остаток" value={money(balance(state))} />
        <Metric label={'Потрачено на ' + build} value={money(summary.spent)} />
        <Metric label={'Оставшиеся покупки' + (summary.unknown ? ' от' : '')} value={summary.total ? money(summary.left) : '—'} />
      </div>
      {summary.total > 0 && <Panel className="build-progress">
        <div className="spread"><h2>Прогресс сборки</h2><strong>{summary.bought} из {summary.total} уже есть или куплено</strong></div>
        <Progress value={summary.bought / summary.total * 100} label="Прогресс сборки" />
      </Panel>}
      {!!summary.total && !summary.unknown && difference !== 0 && summary.cost > 0 && <Notice>
        <div className="spread wrap"><span>Цель {money(state.settings.goal)} · Стоимость сборки {money(summary.cost)} · {difference > 0 ? 'Разница ' + money(difference) : 'Ниже цели на ' + money(-difference)}</span>
          <button className="text-button" onClick={() => run(s => {
            const updated = buildSummary(s, build)
            if (updated.unknown || !updated.cost) throw new Error('Укажите все цены в сборке.')
            s.settings.goal = updated.cost
          }, 'Цель обновлена', true)}>Обновить цель <ChevronRight size={16} /></button>
        </div>
      </Notice>}
      <Comparison state={state} />
      {build === 'Intel' && state.settings.goal !== INITIAL_GOAL && <p className="muted small">Исторический ориентир накоплений {money(INITIAL_GOAL)}</p>}
      {summary.parts.length ? <div className="parts-grid">
        {summary.parts.map(part => {
          const Icon = partIcon(part.category)
          const purchase = purchaseOf(state, part.id)
          const status = purchase ? 'purchased' : part.status
          const price = currentPrice(part)
          const last = latestPrice(part)
          const change = part.initial === null || price === null ? null : price - part.initial
          return <Panel className="part-card" key={part.id}>
            <div className="spread"><span className="icon-tile"><Icon size={20} /></span><Badge tone={status === 'planned' ? 'neutral' : 'accent'}>{statusLabels[status]}</Badge></div>
            <div><small className="muted">{part.category}</small><h3>{part.model}</h3>{part.specs && <p className="muted small">{part.specs}</p>}</div>
            <div className="price-pairs"><div><small>Первоначальная</small><strong>{shownPrice(part.initial)}</strong></div><div><small>Текущая</small><strong>{shownPrice(price)}</strong></div>
              {purchase && <div><small>Цена покупки</small><strong>{money(purchase.amount)}</strong></div>}
              {change !== null && <div><small>Изменение</small><strong className={tint(change)}>{delta(change)}</strong></div>}
            </div>
            <small className="muted">{last ? 'Цена обновлена ' + dateText(last.date, true) : 'Цена не проверялась'}</small>
            <StoreLink part={part} />
            <div className="spread part-actions">
              <div className="row-actions">
                <button className="icon-button" onClick={() => setEditing(part)} aria-label={'Редактировать ' + part.model}><Pencil size={17} /></button>
                <button className="icon-button" onClick={() => setRemoving(part)} aria-label={'Удалить ' + part.model}><Trash2 size={17} /></button>
              </div>
              {purchase ? <span className="text-button"><Check size={17} /> Куплено</span> : status !== 'owned' &&
                <button className="button secondary" onClick={() => open({ type: 'purchase', amount: price ?? undefined, part })}><ShoppingBag size={16} /> Купить</button>}
            </div>
          </Panel>
        })}
      </div> : <Panel><Empty icon={<Cpu />} title="Сборка пока пуста" text="Добавьте комплектующие, модели и известные цены." /></Panel>}
    </>}
    {tab === 'prices' && <>
      <Notice>Цены и наличие обновляются вручную или через импорт JSON. Вкладка хранит только внесённые проверки.</Notice>
      {summary.parts.some(part => part.status !== 'owned') ? <div className="parts-grid">
        {summary.parts.filter(part => part.status !== 'owned').map(part => <PriceCard key={part.id} part={part} edit={() => setPricing(part)} />)}
      </div> : <Panel><Empty icon={<Tags />} title="Нет комплектующих для мониторинга" text="Добавьте запланированные покупки в сборку." /></Panel>}
    </>}
    {editing && <PartForm part={editing === 'new' ? undefined : editing} build={editing === 'new' ? build : editing.build} close={() => setEditing(undefined)} commit={commit} />}
    {pricing && <PriceForm part={pricing} close={() => setPricing(undefined)} commit={commit} />}
    {removing && <Modal title="Удалить комплектующее?" close={() => setRemoving(undefined)}>
      <ActionForm danger button="Подтвердить удаление" submit={async () => {
        await commit(s => {
          const current = s.parts.find(part => part.id === removing.id)
          if (!current || JSON.stringify(current) !== JSON.stringify(removing)) throw new Error('Комплектующее изменилось в другой вкладке.')
          const purchase = purchaseOf(s, current.id)
          if (purchase?.id !== removingPurchase?.id) throw new Error('Покупка изменилась в другой вкладке.')
          if (purchase) current.archived = true
          else s.parts = s.parts.filter(part => part.id !== current.id)
        }, 'Комплектующее удалено')
        setRemoving(undefined)
      }}><Notice>{removingPurchase
          ? removing.model + ' исчезнет из сборки. Покупка останется в истории и учёте расходов.'
          : removing.model + ' и его история цен будут удалены.'}</Notice></ActionForm>
    </Modal>}
  </div>
}

