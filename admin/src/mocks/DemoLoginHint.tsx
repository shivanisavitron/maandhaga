/** Shown on the login page in mock mode only (lazy-loaded behind `import.meta.env.MODE === 'mock'`). */
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demoAccounts'

export default function DemoLoginHint({ onFill }: { onFill: (email: string, password: string) => void }) {
  return (
    <div className="mb-5 border border-nude bg-beige p-4 text-sm text-charcoal" data-testid="demo-login-hint">
      <p className="font-medium">Demo mode: no backend</p>
      <p className="mt-1 text-muted">Everything is stored in this browser only. Password for both accounts: {DEMO_PASSWORD}</p>
      <ul className="mt-3 space-y-3">
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.role}>
            <p>
              <span className="font-medium">{a.label}</span> <span className="text-muted">{a.email}</span>
            </p>
            <p className="text-xs text-muted">{a.note}</p>
            <button type="button" className="mt-1 text-charcoal underline underline-offset-4" onClick={() => onFill(a.email, DEMO_PASSWORD)}>
              Fill in the {a.label.toLowerCase()} login
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
