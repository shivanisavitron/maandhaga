/** Shown on the login page in mock mode only (lazy-loaded behind `import.meta.env.MODE === 'mock'`). */
import { DEMO_EMAIL, DEMO_PASSWORD } from './demoAccount'

export default function DemoLoginHint({ onFill }: { onFill: (email: string, password: string) => void }) {
  return (
    <div className="mb-5 border border-nude bg-beige p-4 text-sm text-charcoal" data-testid="demo-login-hint">
      <p className="font-medium">Demo mode: no backend</p>
      <p className="mt-1 text-muted">
        Sign in as the demo customer: <span className="text-charcoal">{DEMO_EMAIL}</span> / <span className="text-charcoal">{DEMO_PASSWORD}</span>. Or create any account, it is
        stored only in this browser.
      </p>
      <button type="button" className="mt-3 text-charcoal underline underline-offset-4" onClick={() => onFill(DEMO_EMAIL, DEMO_PASSWORD)}>
        Fill in the demo login
      </button>
    </div>
  )
}
