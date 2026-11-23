import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Feather, LoaderCircle, LockKeyhole } from 'lucide-react'

const AUTH_KEY = 'yl-auth-ok'
const AUTH_ACCOUNT = 'YL'
const AUTH_PASSWORD = '9999'

/**
 * 简洁的整站登录门：进入应用前需输入账号密码（YL / 9999）。
 * 通过后写入 localStorage，下次访问免登录；右下角提供退出入口。
 * 注意：这是纯前端的访问门槛（防误访/防陌生人使用），不是加密级安全。
 */
export function SimpleAuthGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'loading' | 'locked' | 'unlocked'>('loading')

  useEffect(() => {
    try {
      setStatus(localStorage.getItem(AUTH_KEY) === '1' ? 'unlocked' : 'locked')
    } catch {
      setStatus('locked')
    }
  }, [])

  const unlock = () => {
    try { localStorage.setItem(AUTH_KEY, '1') } catch { /* 忽略隐私模式等场景 */ }
    setStatus('unlocked')
  }

  const lock = () => {
    try { localStorage.removeItem(AUTH_KEY) } catch { /* 同上 */ }
    setStatus('locked')
  }

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <LoaderCircle size={22} className="animate-spin text-muted-foreground" />
      </div>
    )
  }

  if (status === 'unlocked') {
    return (
      <>
        {children}
        <button
          type="button"
          onClick={lock}
          title="退出登录"
          className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-1.5 rounded-full border border-border bg-background/90 px-3 py-1.5 text-xs text-muted-foreground shadow-sm backdrop-blur transition hover:border-primary/50 hover:text-primary"
        >
          <LockKeyhole size={13} /> 退出
        </button>
      </>
    )
  }

  return <LoginCard onUnlock={unlock} />
}

function LoginCard({ onUnlock }: { onUnlock: () => void }) {
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (account.trim() === AUTH_ACCOUNT && password === AUTH_PASSWORD) {
      onUnlock()
    } else {
      setError('账号或密码不正确，请重试')
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-8 shadow-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-secondary">
            <Feather size={24} className="text-primary" />
          </div>
          <h1 className="font-serif text-2xl text-foreground">以美为桥 非遗入课</h1>
          <p className="mt-2 text-sm text-muted-foreground">请输入账号密码进入备课工具</p>
        </div>
        <form onSubmit={handleSubmit}>
          <label htmlFor="auth-account" className="mb-2 block text-sm font-medium">账号</label>
          <input
            id="auth-account"
            type="text"
            value={account}
            autoComplete="username"
            onChange={(event) => { setAccount(event.target.value); setError('') }}
            className="mb-5 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
          <label htmlFor="auth-password" className="mb-2 block text-sm font-medium">密码</label>
          <input
            id="auth-password"
            type="password"
            value={password}
            autoComplete="current-password"
            onChange={(event) => { setPassword(event.target.value); setError('') }}
            className="mb-3 h-12 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-ring/20"
          />
          {error ? (
            <p className="mb-3 text-xs text-red-600 dark:text-red-400">{error}</p>
          ) : null}
          <button
            type="submit"
            className="mt-2 flex min-h-12 w-full items-center justify-center rounded-lg bg-primary px-5 py-3 text-sm font-medium text-primary-foreground shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
          >
            进入工具
          </button>
        </form>
      </div>
    </div>
  )
}
