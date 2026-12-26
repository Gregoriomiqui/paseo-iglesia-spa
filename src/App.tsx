import { useEffect } from 'react'
import { AdminPage } from './components/AdminPage'
import { EventInfoBanner } from './components/EventInfoBanner'
import { LegalPage } from './components/LegalPage'
import { RegistrationLookupPage } from './components/RegistrationLookupPage'
import { RegistrationWizard } from './components/RegistrationWizard'
import { SiteFooter } from './components/SiteFooter'
import { privacyPolicy } from './content/legal/privacyPolicy'
import { termsAndConditions } from './content/legal/termsAndConditions'
import { PATHS, navigate, resolveRoute, usePathname } from './ui/router'

function RegistrationPage() {
  return (
    <>
      <header className="max-w-3xl">
        <div className="flex items-center gap-4 sm:gap-6">
          <img
            src="/logo.png"
            alt=""
            width={320}
            height={311}
            className="size-16 shrink-0 object-contain sm:size-24"
          />
          <h1 className="font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl lg:text-5xl">
            Registro para paseo Iglesia Acym La Florida
          </h1>
        </div>
        <p className="mt-5 max-w-2xl text-lg text-muted">
          Inscribe a tu grupo familiar, hasta 5 personas por inscripción. Al final verás el total a pagar según la
          edad de cada uno.
        </p>
      </header>

      <div className="mt-10 grid gap-12 lg:grid-cols-[minmax(0,21rem)_minmax(0,1fr)] lg:gap-16">
        <main className="lg:order-2">
          <RegistrationWizard />
        </main>
        <aside className="lg:sticky lg:top-8 lg:order-1 lg:self-start">
          <EventInfoBanner />
        </aside>
      </div>
    </>
  )
}

function App() {
  const route = resolveRoute(usePathname())

  useEffect(() => {
    if (route.name === 'unknown') navigate(PATHS.home, { replace: true })
  }, [route.name])

  return (
    <div className="mx-auto min-h-svh max-w-6xl px-4 py-8 sm:px-6 lg:py-14">
      {route.name === 'privacy' && <LegalPage document={privacyPolicy} />}
      {route.name === 'terms' && <LegalPage document={termsAndConditions} />}
      {route.name === 'registration' && (
        <RegistrationLookupPage key={route.registrationId} registrationId={route.registrationId ?? ''} />
      )}
      {route.name === 'admin' && <AdminPage />}
      {(route.name === 'home' || route.name === 'unknown') && <RegistrationPage />}
      <SiteFooter openInNewTab={route.name === 'home' || route.name === 'unknown'} />
    </div>
  )
}

export default App
