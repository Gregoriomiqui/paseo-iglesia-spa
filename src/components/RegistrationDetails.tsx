import type { ReactNode } from 'react'
import { formatRegistrationDate, groupPaymentStatus, type RegisteredPerson } from '../domain/registrationLookup'

function PaymentBadge({ people }: { people: RegisteredPerson[] }) {
  const confirmed = groupPaymentStatus(people) === 'confirmed'
  return (
    <p
      className={
        'inline-flex self-start rounded-full px-4 py-1.5 font-bold ' +
        (confirmed ? 'bg-brand text-white' : 'border-2 border-ocean bg-white text-ocean')
      }
    >
      {confirmed ? 'Pago confirmado' : 'Pago en revisión'}
    </p>
  )
}

function PersonCard({ person }: { person: RegisteredPerson }) {
  return (
    <li className="rounded-2xl border border-line bg-white p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="font-display text-lg font-bold text-ink">{person.fullName}</p>
        {person.isPrincipal && (
          <span className="rounded-full bg-lagoon px-3 py-0.5 text-sm font-bold text-ink">Contacto principal</span>
        )}
      </div>
      <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-muted">
        <dt className="sr-only">RUT</dt>
        <dd>RUT {person.rutMasked}</dd>
        {person.age !== null && (
          <>
            <dt className="sr-only">Edad</dt>
            <dd>{person.age} años</dd>
          </>
        )}
        <dt className="sr-only">Transporte</dt>
        <dd>Bus: {person.needsTransport ? 'Sí' : 'No'}</dd>
        <dt className="sr-only">Asistencia</dt>
        <dd className={person.checkedIn ? 'font-bold text-brand' : undefined}>
          {person.checkedIn ? 'Ya ingresó' : 'Sin ingreso'}
        </dd>
      </dl>
    </li>
  )
}

/** `checkIn`: panel de admin que va debajo del badge de pago (SPEC-008 §6.5). */
export function RegistrationDetails({ people, checkIn }: { people: RegisteredPerson[]; checkIn?: ReactNode }) {
  const principal = people.find((p) => p.isPrincipal)
  const registeredAt = (principal ?? people[0]).registeredAt
  return (
    <>
      <div className="mt-6 flex flex-col gap-3">
        <PaymentBadge people={people} />
        {checkIn}
        {registeredAt && (
          <p className="text-muted">
            Inscrito el <span className="font-display">{formatRegistrationDate(registeredAt)}</span>
          </p>
        )}
        {principal && (
          <p className="text-ink">
            Contacto principal: {principal.fullName}
            {principal.phone && (
              <>
                {' · '}
                <a
                  href={`tel:${principal.phone.replace(/\s/g, '')}`}
                  className="font-display font-bold text-brand underline underline-offset-4"
                >
                  {principal.phone}
                </a>
              </>
            )}
          </p>
        )}
      </div>
      <ul aria-label="Personas inscritas" className="mt-8 flex flex-col gap-3">
        {people.map((person, index) => (
          <PersonCard key={`${person.rutMasked}-${index}`} person={person} />
        ))}
      </ul>
    </>
  )
}
