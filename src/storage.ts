import { initialState, replan, today, unlock, validate, type State } from './model'

const STORE = 'snapshots'
const KEY = 'current'
let connection: Promise<IDBDatabase> | undefined

function open() {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('bratik-pc-savings', 1)
    request.onupgradeneeded = event => {
      if (event.oldVersion < 1) request.result.createObjectStore(STORE)
    }
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        connection = undefined
      }
      resolve(db)
    }
    request.onerror = () => reject(request.error)
  }).catch(error => {
    connection = undefined
    throw error
  })
  return connection
}
export type Change = (state: State) => void | State
type Result = { state: State; earned: string[] }

export async function save(change?: Change, updatePlan: 'keep' | 'reset' | 'none' = 'keep'): Promise<Result> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    const request = store.get(KEY)
    let result: Result
    let failure: unknown
    request.onsuccess = () => {
      try {
        const date = today()
        const previous = request.result === undefined ? initialState(date) : validate(request.result, date)
        const state = validate(change?.(previous) ?? previous, date)
        if (updatePlan !== 'none') replan(state, date, updatePlan === 'reset')
        const earned = updatePlan === 'none' ? [] : unlock(state, date)
        result = { state: validate(state, date), earned }
        if (request.result === undefined || JSON.stringify(request.result) !== JSON.stringify(result.state)) store.put(result.state, KEY)
      } catch (error) {
        failure = error
        tx.abort()
      }
    }
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(failure ?? tx.error ?? new Error('Не удалось сохранить данные.'))
  })
}

export function download(name: string, value: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
}

