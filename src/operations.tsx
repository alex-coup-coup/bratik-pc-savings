import { useState } from 'react'
import { Download, History, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { ascOperations, cashValue, csv, money, parseMoney, rubles, today, typeLabels, types, type Operation, type Part, type State } from './model'
import { ActionForm, Empty, field, Field, Modal, Notice, OperationRow, Panel, type Commit } from './ui'
import { download } from './storage'

export type OpDraft = { type: Operation['type']; amount?: number; previous?: Operation; part?: Part }
export function OperationDialog({ draft, close, commit }: { draft: OpDraft; close: () => void; commit: Commit }) {
  const { previous, part } = draft
  const [id] = useState(() => previous?.id ?? crypto.randomUUID())
  const [type, setType] = useState(draft.type)
  const [editing, setEditing] = useState<Operation>()
  const [reviewing, setReviewing] = useState(false)
  const title = previous ? 'Изменить операцию' : part ? 'Купить комплектующее' : typeLabels[draft.type]
  const defaultTime = new Date().toTimeString().slice(0, 5)
  async function submit(data: FormData) {
    const op = reviewing && editing ? editing : {
      id, type, amount: parseMoney(field(data, 'amount'), type === 'adjustment'), date: field(data, 'date'),
      time: field(data, 'time'), note: field(data, 'note'), ...(part ? { partId: part.id } : {}),
    }
    if (!reviewing && (previous || part)) { setEditing(op); setReviewing(true); return }
    await commit(state => {
      const index = state.operations.findIndex(item => item.id === id)
      if (previous) {
        if (index < 0 || JSON.stringify(state.operations[index]) !== JSON.stringify(previous)) throw new Error('Операция изменилась в другой вкладке. Откройте её заново.')
        state.operations[index] = op
      } else {
        if (index >= 0) return
        if (part && !state.parts.some(item => item.id === part.id && !item.archived)) {
          throw new Error('Комплектующее удалено из сборки.')
        }
        state.operations.push(op)
      }
    }, previous ? 'Операция обновлена' : part ? 'Покупка сохранена' : type === 'deposit' ? 'Копилка пополнена' : 'Операция сохранена')
    close()
  }
  return <Modal title={title} close={close}>
    {part && <p className="muted">{part.model}</p>}
    {previous && <p className="muted small operation-id">ID <code>{previous.id}</code></p>}
    {reviewing && editing ? <ActionForm key="confirmation" submit={submit} button={part && !previous ? 'Подтвердить покупку' : 'Подтвердить изменение'}>
      <Notice>{typeLabels[editing.type]} · {money(cashValue(editing))} · {editing.date}. Баланс и статистика будут пересчитаны.</Notice>
      <button type="button" className="button secondary" onClick={() => setReviewing(false)}>Назад к форме</button>
    </ActionForm> : <ActionForm key="details" submit={submit} button={previous || part ? 'Проверить операцию' : type === 'deposit' ? 'Пополнить' : 'Сохранить'}>
      {previous && !part && <Field label="Тип"><select value={type} onChange={event => setType(event.target.value as Operation['type'])}>
        {types.filter(item => item !== 'purchase').map(item => <option value={item} key={item}>{typeLabels[item]}</option>)}
      </select></Field>}
      <Field label={part ? 'Фактическая стоимость, ₽' : 'Сумма, ₽'}>
        <input name="amount" inputMode="decimal" placeholder="0" required defaultValue={rubles(editing?.amount ?? previous?.amount ?? draft.amount)} />
      </Field>
      <div className="form-grid">
        <Field label="Дата"><input name="date" type="date" defaultValue={editing?.date ?? previous?.date ?? today()} max={today()} required /></Field>
        <Field label="Время"><input name="time" type="time" defaultValue={editing?.time ?? previous?.time ?? defaultTime} required /></Field>
      </div>
      <Field label={type === 'withdrawal' ? 'Причина снятия' : 'Комментарий'}>
        <textarea name="note" maxLength={500} required={type === 'withdrawal'} defaultValue={editing?.note ?? previous?.note ?? ''} rows={2} />
      </Field>
      {type === 'adjustment' && <p className="muted small">Положительная сумма увеличивает баланс, отрицательная уменьшает.</p>}
    </ActionForm>}
  </Modal>
}

export function HistoryView({ state, open, commit }: { state: State; open: (draft: OpDraft) => void; commit: Commit }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [removing, setRemoving] = useState<Operation>()
  const items = ascOperations(state.operations).reverse().filter(op => {
    const part = state.parts.find(part => part.id === op.partId)
    return (filter === 'all' || op.type === filter) && [op.note, op.id, op.date, money(op.amount), typeLabels[op.type], part?.model]
      .some(value => value?.toLocaleLowerCase('ru').includes(search.trim().toLocaleLowerCase('ru')))
  })
  return <div className="stack">
    <div className="toolbar">
      <label className="search"><Search size={18} /><input type="search" aria-label="Поиск операций" placeholder="Поиск операций" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <select aria-label="Тип операции" value={filter} onChange={event => setFilter(event.target.value)}>
        <option value="all">Все операции</option>{types.map(type => <option key={type} value={type}>{typeLabels[type]}</option>)}
      </select>
      <button className="button secondary" onClick={() => download('bratik-history-' + today() + '.csv', csv(state), 'text/csv;charset=utf-8')}><Download size={18} /> CSV</button>
      <button className="button primary" onClick={() => open({ type: 'adjustment' })}><Plus size={19} /> Корректировка</button>
    </div>
    <Panel>
      {items.length ? items.map(op => {
        const part = state.parts.find(part => part.id === op.partId)
        return <OperationRow key={op.id} op={op} partName={part?.model} actions={<div className="row-actions">
          <button className="icon-button" aria-label="Изменить операцию" onClick={() => open({ type: op.type, previous: op, part })}><Pencil size={16} /></button>
          <button className="icon-button" aria-label="Удалить операцию" onClick={() => setRemoving(op)}><Trash2 size={16} /></button>
        </div>} />
      }) : <Empty icon={<History />} title={state.operations.length ? 'Операции не найдены' : 'Операций пока нет'} text={state.operations.length ? 'Попробуйте изменить поиск или фильтр.' : 'Пополнения, снятия и покупки появятся здесь.'} />}
    </Panel>
    {removing && <Modal title="Удалить операцию?" close={() => setRemoving(undefined)}>
      <ActionForm button="Подтвердить удаление" danger submit={async () => {
        await commit(state => {
          const index = state.operations.findIndex(op => op.id === removing.id)
          if (index < 0 || JSON.stringify(state.operations[index]) !== JSON.stringify(removing)) throw new Error('Операция изменилась в другой вкладке.')
          state.operations.splice(index, 1)
        }, 'Операция удалена')
        setRemoving(undefined)
      }}>
        <Notice>{typeLabels[removing.type]} · {money(cashValue(removing))}. Баланс и связанные статусы изменятся.</Notice>
      </ActionForm>
    </Modal>}
  </div>
}

