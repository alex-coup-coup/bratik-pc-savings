import { useRef, useState } from 'react'
import { Download, HardDrive, Smartphone, Upload } from 'lucide-react'
import { backup, builds, csv, dateText, initialState, parseMoney, readBackup, reminderLabels, rubles, today, type State, type Settings } from './model'
import { download } from './storage'
import { ActionForm, errorText, field, Field, Modal, Notice, Panel, type Commit } from './ui'

export async function makeBackup(commit: Commit) {
  let payload = ''
  const date = today()
  await commit(state => {
    state.lastBackup = date
    payload = backup(state)
  }, 'Резервная копия скачана', 'none')
  download('bratik-backup-' + date + '.json', payload, 'application/json;charset=utf-8')
}

export function SettingsView({ state, commit, notify, install }: { state: State; commit: Commit; notify: (message: string, error?: boolean) => void; install?: () => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [restoring, setRestoring] = useState<State>()
  const [reset, setReset] = useState(false)
  const [persistent, setPersistent] = useState<boolean>()
  const settings = state.settings
  const reminders = Object.keys(reminderLabels) as (keyof Settings['reminders'])[]

  function runBackup() { return makeBackup(commit).catch(error => notify(errorText(error), true)) }
  return <div className="settings-grid">
    <Panel>
      <h2>Цель и оформление</h2>
      <ActionForm key={JSON.stringify(settings)} submit={async form => {
        const input: Settings = {
          title: field(form, 'title'), goal: parseMoney(field(form, 'goal')), regular: parseMoney(field(form, 'regular')),
          start: field(form, 'start'), end: field(form, 'end'), build: field(form, 'build') as Settings['build'],
          theme: field(form, 'theme') as Settings['theme'], animations: form.has('animations'),
          reminders: Object.fromEntries(reminders.map(key => [key, form.has('reminder-' + key)])) as Settings['reminders'],
        }
        const goalChanged = ['goal', 'start', 'end'].some(key => settings[key as keyof Settings] !== input[key as keyof Settings])
        await commit(s => {
          if (JSON.stringify(s.settings) !== JSON.stringify(settings)) throw new Error('Настройки изменились в другой вкладке. Проверьте обновлённую форму.')
          s.settings = input
        }, 'Настройки сохранены', goalChanged ? 'reset' : 'keep')
      }} button="Сохранить настройки">
        <Field label="Название цели"><input name="title" defaultValue={settings.title} maxLength={100} required /></Field>
        <div className="form-grid">
          <Field label="Целевая сумма, ₽"><input name="goal" inputMode="decimal" defaultValue={rubles(settings.goal)} required /></Field>
          <Field label="Регулярный взнос за месяц, ₽"><input name="regular" inputMode="decimal" defaultValue={rubles(settings.regular)} required /></Field>
          <Field label="Дата начала"><input type="date" name="start" defaultValue={settings.start} required /></Field>
          <Field label="Дата окончания"><input type="date" name="end" defaultValue={settings.end} required /></Field>
          <Field label="Активная сборка"><select name="build" defaultValue={settings.build}>{builds.map(build => <option key={build}>{build}</option>)}</select></Field>
          <Field label="Тема"><select name="theme" defaultValue={settings.theme}><option value="dark">Тёмная</option><option value="light">Светлая</option><option value="system">Системная</option></select></Field>
        </div>
        <label className="toggle"><input type="checkbox" name="animations" defaultChecked={settings.animations} /> Анимации</label>
        <fieldset><legend>Напоминания в открытом приложении</legend>
          {reminders.map(key => <label key={key} className="toggle"><input type="checkbox" name={'reminder-' + key} defaultChecked={settings.reminders[key]} /> {reminderLabels[key]}</label>)}
        </fieldset>
        <p className="small muted">Сумма регулярного взноса используется для подсказок. Календарный план рассчитывается по цели и сроку.</p>
      </ActionForm>
    </Panel>
    <div className="stack">
      <Panel>
        <h2>Резервное копирование</h2>
        <p className="muted">{state.lastBackup ? 'Последняя копия: ' + dateText(state.lastBackup, true) : 'Резервные копии ещё не создавались.'}</p>
        <div className="settings-actions">
          <button className="button primary" onClick={runBackup}><Download size={18} /> Скачать резервную копию</button>
          <button className="button secondary" onClick={() => file.current?.click()}><Upload size={18} /> Восстановить из файла</button>
          <button className="button secondary" onClick={() => download('bratik-history-' + today() + '.csv', csv(state), 'text/csv;charset=utf-8')}><Download size={18} /> Экспорт истории в CSV</button>
          <input type="file" accept=".json,application/json" hidden ref={file} onChange={async event => {
            const selected = event.target.files?.[0]
            event.target.value = ''
            if (!selected) return
            try { setRestoring(readBackup(await selected.text())) }
            catch { notify('Не удалось открыть резервную копию. Проверьте файл и его версию.', true) }
          }} />
          <button className="button secondary" onClick={async () => {
            try { setPersistent(await navigator.storage?.persist?.() ?? false) } catch { setPersistent(false) }
          }}><HardDrive size={18} /> Запросить постоянное хранилище</button>
          {persistent !== undefined && <p className="muted" role="status">{persistent ? 'Браузер включил постоянное хранилище.' : 'Браузер не предоставил постоянное хранилище.'}</p>}
        </div>
      </Panel>
      <Panel>
        <h2>Установка и использование</h2>
        <ul className="instructions">
          <li>iPhone: Safari → Поделиться → На экран «Домой».</li>
          <li>Android: Chrome → Установить приложение или Добавить на главный экран.</li>
          <li>После первой полной загрузки приложение работает офлайн. Для переноса на другое устройство скачайте JSON и восстановите его там.</li>
          <li>Отметьте комплектующее купленным через кнопку «Купить». При ошибке исправьте покупку в истории.</li>
        </ul>
        {install && <button className="button secondary" onClick={install}><Smartphone size={18} /> Установить приложение</button>}
        <p className="muted small">Версия 1.0.0 · Данные хранятся на этом устройстве</p>
      </Panel>
      <Panel>
        <h2>Сброс данных</h2>
        <p className="muted">Операции, настройки, достижения и сохранённые цены будут удалены.</p>
        <button className="button danger" onClick={() => setReset(true)}>Сбросить приложение</button>
      </Panel>
    </div>
    {restoring && <Modal title="Восстановить данные?" close={() => setRestoring(undefined)}>
      <ActionForm button="Заменить текущие данные" danger submit={async () => {
        await commit(() => restoring, 'Данные восстановлены', 'none')
        setRestoring(undefined)
      }}>
        <Notice>Файл содержит операций: {restoring.operations.length}, комплектующих: {restoring.parts.length}. Перед заменой можно скачать текущие данные.</Notice>
        <button className="button secondary" type="button" onClick={runBackup}><Download size={18} /> Скачать текущую копию</button>
      </ActionForm>
    </Modal>}
    {reset && <Modal title="Подтвердите полный сброс" close={() => setReset(false)}>
      <ActionForm button="Сбросить данные" danger submit={async form => {
        if (field(form, 'confirm') !== 'СБРОС') throw new Error('Введите слово СБРОС заглавными буквами.')
        await commit(() => initialState(), 'Приложение сброшено', 'none')
        setReset(false)
      }}>
        <Notice>Можно скачать резервную копию перед удалением.</Notice>
        <button className="button secondary" type="button" onClick={runBackup}><Download size={18} /> Скачать резервную копию</button>
        <Field label="Введите слово СБРОС"><input name="confirm" required autoComplete="off" /></Field>
      </ActionForm>
    </Modal>}
  </div>
}

