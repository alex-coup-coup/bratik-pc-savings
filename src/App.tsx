import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { BarChart3, Check, CircuitBoard, CloudOff, History, House, LockKeyhole, Moon, Settings2, Sun, Trophy, X } from 'lucide-react'
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'framer-motion'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Dashboard } from './dashboard'
import { BuildsView } from './builds'
import { HistoryView, OperationDialog, type OpDraft } from './operations'
import { SettingsView } from './settings'
import { dateText, today, type State } from './model'
import { save } from './storage'
import { errorText, type Commit } from './ui'

const AnalyticsView = lazy(() => import('./analytics'))
const routes = {
  home: { label: 'Главная', subtitle: 'Мой путь к игровому компьютеру', icon: House },
  build: { label: 'Сборка', subtitle: 'Комплектующие, бюджет и цены ДНС', icon: CircuitBoard },
  statistics: { label: 'Статистика', subtitle: 'Графики, календарь и достижения', icon: BarChart3 },
  history: { label: 'История', subtitle: 'Все операции по копилке', icon: History },
  settings: { label: 'Настройки', subtitle: 'Цель, оформление и резервные копии', icon: Settings2 },
}
type Route = keyof typeof routes
type InstallEvent = Event & { prompt: () => Promise<void> }
type Toast = { text: string; error?: boolean; achievement?: boolean; key: number }
const logo = import.meta.env.BASE_URL + 'icon-192.png'
function routeFromHash(): Route {
  const key = location.hash.slice(1)
  return Object.hasOwn(routes, key) ? key as Route : 'home'
}

export function App() {
  const [route, setRoute] = useState(routeFromHash)
  const [state, setState] = useState<State>()
  const [draft, setDraft] = useState<OpDraft>()
  const [loadError, setLoadError] = useState('')
  const [toast, setToast] = useState<Toast>()
  const [install, setInstall] = useState<InstallEvent>()
  const [offline, setOffline] = useState(!navigator.onLine)
  const channel = useRef<BroadcastChannel>(undefined)
  const sequence = useRef(0)
  const systemMotion = useReducedMotion()
  const date = useRef(today())
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  const animations = state?.settings.animations !== false && !systemMotion
  const notify = useCallback((text: string, error = false) => {
    setToast({ text, error, key: ++sequence.current })
  }, [])
  const refresh = useCallback(async () => {
    try { setState((await save()).state); setLoadError('') }
    catch (error) { setLoadError(errorText(error)) }
  }, [])

  useEffect(() => {
    void refresh()
    const medium = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('bratik-pc-savings') : undefined
    channel.current = medium
    if (medium) medium.onmessage = () => { void refresh() }
    const onHash = () => {
      setRoute(routeFromHash())
      setDraft(undefined)
      window.scrollTo(0, 0)
    }
    const onInstall = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent) }
    const onNetwork = () => setOffline(!navigator.onLine)
    const onFocus = () => { if (!document.hidden) void refresh() }
    const timer = window.setInterval(() => {
      const current = today()
      if (current !== date.current && !document.hidden) { date.current = current; void refresh() }
    }, 30_000)
    window.addEventListener('hashchange', onHash)
    window.addEventListener('beforeinstallprompt', onInstall)
    window.addEventListener('online', onNetwork)
    window.addEventListener('offline', onNetwork)
    document.addEventListener('visibilitychange', onFocus)
    return () => {
      medium?.close()
      channel.current = undefined
      window.removeEventListener('hashchange', onHash)
      window.removeEventListener('beforeinstallprompt', onInstall)
      window.removeEventListener('online', onNetwork)
      window.removeEventListener('offline', onNetwork)
      document.removeEventListener('visibilitychange', onFocus)
      window.clearInterval(timer)
    }
  }, [refresh])

  const theme = state?.settings.theme ?? 'dark'
  const [dark, setDark] = useState(true)
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      const isDark = theme === 'system' ? media.matches : theme === 'dark'
      setDark(isDark)
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light'
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#0b1120' : '#f1f5f9')
    }
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [theme])
  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(undefined), toast.achievement ? 6500 : 4200)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const commit: Commit = async (change, message, plan) => {
    const result = await save(change, plan)
    setState(result.state)
    channel.current?.postMessage('saved')
    if (result.earned.length) {
      setToast({ text: [message, 'Достижение: ' + result.earned.join(', ')].filter(Boolean).join(' · '), achievement: true, key: ++sequence.current })
    } else if (message) notify(message)
  }
  const routeInfo = routes[route]
  const toggleTheme = () => commit(next => { next.settings.theme = dark ? 'light' : 'dark' }).catch(error => notify(errorText(error), true))
  const brand = <><img src={logo} alt="" width="42" height="42" /><span><b>Братик</b><small>Копилка на ПК</small></span></>
  const links = (Object.keys(routes) as Route[]).map(key => {
    const Icon = routes[key].icon
    return <a key={key} href={'#' + key} aria-current={key === route ? 'page' : undefined}>
      <Icon size={20} strokeWidth={1.85} /><span>{routes[key].label}</span>
    </a>
  })

  return <MotionConfig reducedMotion={animations ? 'user' : 'always'} transition={{ duration: animations ? 0.22 : 0 }}>
    <div className="app-shell" data-animations={animations}>
      <aside className="sidebar">
        <a className="brand" href="#home" aria-label="Братик — копилка на ПК">{brand}</a>
        <nav className="desktop-nav" aria-label="Основное меню">{links}</nav>
        <div className="sidebar-footer"><LockKeyhole size={17} /><div><strong>Личная копилка</strong><small>Данные на этом устройстве</small></div></div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <a className="brand mobile-brand" href="#home" aria-label="Братик — копилка на ПК">{brand}</a>
          <div className="header-date">{dateText(today(), true)}</div>
          <div className="header-actions">
            {offline && <span className="connection"><CloudOff size={17} /> Офлайн</span>}
            <button type="button" className="icon-button theme-button" aria-label="Переключить тему" onClick={toggleTheme}>{dark ? <Sun size={20} /> : <Moon size={20} />}</button>
          </div>
        </header>
        <main className="main-content">
          <div className="page-title"><h1>{routeInfo.label}</h1><p>{routeInfo.subtitle}</p></div>
          {needRefresh && <div className="update-banner"><span>Доступна новая версия</span><button className="button secondary" onClick={() => updateServiceWorker(true)}>Обновить</button></div>}
          {loadError ? <section className="panel"><h2>Хранилище недоступно</h2><p className="muted">{loadError}</p><button className="button secondary" onClick={refresh}>Повторить</button></section>
            : !state ? <div className="panel muted" role="status">Загружаем копилку…</div>
            : <Suspense fallback={<div className="panel muted" role="status">Загружаем статистику…</div>}>
              {route === 'home' && <Dashboard state={state} open={setDraft} />}
              {route === 'build' && <BuildsView state={state} open={setDraft} commit={commit} notify={notify} />}
              {route === 'statistics' && <AnalyticsView state={state} />}
              {route === 'history' && <HistoryView state={state} open={setDraft} commit={commit} />}
              {route === 'settings' && <SettingsView state={state} commit={commit} notify={notify} install={install ? async () => {
                try { await install.prompt(); setInstall(undefined) } catch (error) { notify(errorText(error), true) }
              } : undefined} />}
            </Suspense>}
        </main>
      </div>
      <nav className="mobile-nav" aria-label="Основное меню на телефоне">{links}</nav>
      {draft && <OperationDialog draft={draft} commit={commit} close={() => setDraft(undefined)} />}
      <AnimatePresence>{toast && <motion.div key={toast.key} role={toast.error ? 'alert' : 'status'}
        className={'toast' + (toast.error ? ' error' : '')} initial={animations ? { y: 12, opacity: 0 } : false}
        animate={{ y: 0, opacity: 1 }} exit={animations ? { y: 8, opacity: 0 } : undefined}>
        <span className="icon-tile">{toast.error ? <X size={17} /> : toast.achievement ? <Trophy size={18} /> : <Check size={18} />}</span>
        <span>{toast.text}</span>
        <button type="button" className="icon-button" aria-label="Закрыть уведомление" onClick={() => setToast(undefined)}><X size={17} /></button>
      </motion.div>}</AnimatePresence>
    </div>
  </MotionConfig>
}

