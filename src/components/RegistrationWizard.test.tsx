import { render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { privacyPolicy } from '../content/legal/privacyPolicy'
import { termsAndConditions } from '../content/legal/termsAndConditions'
import { fetchSeatsTaken } from '../infra/transportAvailability'
import { RegistrationWizard } from './RegistrationWizard'

vi.mock('../infra/transportAvailability', () => ({ fetchSeatsTaken: vi.fn() }))

/** Values as typed in the form (option labels as shown on screen). */
interface PersonData {
  firstName: string
  lastName: string
  rut: string
  sex: 'Femenino' | 'Masculino'
  age: string
  email?: string
  phone?: string
  needsTransport: 'Sí' | 'No'
}

const PRINCIPAL: PersonData = {
  firstName: 'María',
  lastName: 'Pérez',
  rut: '12.345.678-5',
  sex: 'Femenino',
  age: '35',
  email: 'maria@gmail.com',
  phone: '912345678',
  needsTransport: 'Sí',
}

/** RUTs válidos y distintos para participantes adicionales. */
const EXTRA_RUTS = ['10.000.013-K', '10.000.004-0', '10.000.018-0', '10.000.027-K']

function extra(n: number, overrides: Partial<PersonData> = {}): PersonData {
  return {
    firstName: `Hijo${n}`,
    lastName: 'Pérez',
    rut: EXTRA_RUTS[n - 1],
    sex: 'Masculino',
    age: '8',
    needsTransport: 'Sí',
    ...overrides,
  }
}

async function fill(user: UserEvent, data: PersonData) {
  await user.type(screen.getByLabelText('Nombre'), data.firstName)
  await user.type(screen.getByLabelText('Apellido'), data.lastName)
  await user.type(screen.getByLabelText('RUT'), data.rut)
  await user.click(screen.getByRole('radio', { name: data.sex }))
  await user.type(screen.getByLabelText(/^Edad/), data.age)
  if (data.email) await user.type(screen.getByLabelText(/^Correo electrónico/), data.email)
  if (data.phone) await user.type(screen.getByLabelText(/^Teléfono/), data.phone)
  await user.click(screen.getByRole('radio', { name: data.needsTransport }))
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  vi.mocked(fetchSeatsTaken).mockResolvedValue(null)
  vi.stubEnv('VITE_MAKE_WEBHOOK_URL', 'https://hook.test/abc')
  vi.stubEnv('VITE_MAKE_API_KEY', 'clave-de-prueba')
})

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('RegistrationWizard', () => {
  describe('cupo del bus', () => {
    const busRadio = (name: 'Sí' | 'No') => screen.getByRole('radio', { name })

    it('U-45: con el bus lleno, un adulto no puede marcar "Sí"', async () => {
      vi.mocked(fetchSeatsTaken).mockResolvedValue(65)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await user.type(screen.getByLabelText(/^Edad/), '35')

      await waitFor(() => expect(busRadio('Sí')).toBeDisabled())
      expect(busRadio('No')).toBeEnabled()
      expect(screen.getByText(/ya completó sus 65 asientos/)).toBeInTheDocument()
    })

    it('U-46: con el bus lleno, un menor de 6 años puede marcar "Sí"', async () => {
      vi.mocked(fetchSeatsTaken).mockResolvedValue(65)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await fill(user, { ...PRINCIPAL, needsTransport: 'No' })
      await user.click(button('Agregar otro participante'))
      await user.type(screen.getByLabelText(/^Edad/), '4')

      expect(busRadio('Sí')).toBeEnabled()
      expect(screen.getByText(/viaja en el asiento de su apoderado/)).toBeInTheDocument()
    })

    it.each([64, null])('U-47: con %s asientos tomados, un adulto puede marcar "Sí"', async (seats) => {
      vi.mocked(fetchSeatsTaken).mockResolvedValue(seats)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await user.type(screen.getByLabelText(/^Edad/), '35')

      await waitFor(() => expect(fetchSeatsTaken).toHaveBeenCalled())
      expect(busRadio('Sí')).toBeEnabled()
      expect(screen.queryByText(/ya completó sus 65 asientos/)).not.toBeInTheDocument()
    })
  })

  it('U-02: al cargar, el input Nombre del step 1 tiene el foco', () => {
    render(<RegistrationWizard />)
    expect(screen.getByRole('heading', { name: 'Participante 1 de 1' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
  })

  it('marca correo y teléfono como obligatorios en el principal y opcionales en los adicionales', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)
    expect(screen.getByLabelText('Correo electrónico')).toBeRequired()
    expect(screen.getByLabelText('Teléfono')).toBeRequired()

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))
    expect(screen.getByLabelText('Correo electrónico (opcional)')).not.toBeRequired()
    expect(screen.getByLabelText('Teléfono (opcional)')).not.toBeRequired()
  })

  it('U-42: el step de un adicional avisa que sin correo o teléfono se usan los del principal', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)
    const notice = /Si los dejas vacíos, usaremos los del contacto principal\./
    expect(screen.queryByText(notice)).not.toBeInTheDocument()

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))
    expect(screen.getByText(notice)).toBeInTheDocument()
  })

  it('U-03: al agregar un participante, el step 2 enfoca Nombre', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))

    expect(screen.getByRole('heading', { name: 'Participante 2 de 2' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    expect(screen.getByLabelText('Nombre')).toHaveValue('')
  })

  it('no permite agregar ni continuar mientras el step sea inválido, y muestra los errores', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    expect(button('Agregar otro participante')).toBeDisabled()
    await user.click(button('Continuar al pago'))

    expect(screen.getByRole('heading', { name: 'Participante 1 de 1' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/revisa los campos/i)
    expect(screen.getByText('Ingresa el nombre')).toBeInTheDocument()
    expect(screen.getByText('Indica si viajará en el bus')).toBeInTheDocument()
  })

  it('U-04 / U-33: con 5 participantes ya no se puede agregar otro y se explica el máximo', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    for (let n = 1; n <= 4; n++) {
      await user.click(button('Agregar otro participante'))
      await fill(user, extra(n))
    }

    expect(screen.getByRole('heading', { name: 'Participante 5 de 5' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Agregar otro participante' })).not.toBeInTheDocument()
    expect(screen.getByText(/Máximo 5 personas por inscripción/)).toBeInTheDocument()
    expect(button('Continuar al pago')).toBeEnabled()
  }, 20_000)

  it('no muestra el mensaje de máximo mientras se pueda agregar', () => {
    render(<RegistrationWizard />)
    expect(screen.queryByText(/Máximo 5 personas por inscripción/)).not.toBeInTheDocument()
  })

  it('U-36: los radios miden al menos 24 px (size-6)', () => {
    render(<RegistrationWizard />)
    for (const radio of screen.getAllByRole('radio')) expect(radio).toHaveClass('size-6')
  })

  it('U-06: el step de pago muestra el total y no enfoca ningún input', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))
    await fill(user, extra(1))
    await user.click(button('Continuar al pago'))

    expect(screen.getByRole('heading', { name: 'Resumen y pago' })).toBeInTheDocument()
    expect(screen.getByText('Total a pagar').nextElementSibling).toHaveTextContent('$13.500')
    expect(document.body).toHaveFocus()
  })

  it('U-09: eliminar al participante 3 de 4 vuelve al 2 y conserva al 4', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    for (let n = 1; n <= 3; n++) {
      await user.click(button('Agregar otro participante'))
      await fill(user, extra(n))
    }
    await user.click(button('Anterior'))
    expect(screen.getByLabelText('Nombre')).toHaveValue('Hijo2')

    await user.click(button('Eliminar participante'))

    expect(screen.getByRole('heading', { name: 'Participante 2 de 3' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Hijo1')
    expect(screen.getByLabelText('Nombre')).toHaveFocus()

    await user.click(button('Siguiente participante'))
    expect(screen.getByRole('heading', { name: 'Participante 3 de 3' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Hijo3')
  }, 20_000)

  it('U-31: "Deshacer" devuelve al participante eliminado a su posición, con sus datos', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    for (let n = 1; n <= 3; n++) {
      await user.click(button('Agregar otro participante'))
      await fill(user, extra(n))
    }
    await user.click(button('Anterior'))
    await user.click(button('Eliminar participante'))

    expect(screen.getByRole('status')).toHaveTextContent('Eliminaste a Hijo2 Pérez.')
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    await user.click(button('Deshacer'))

    expect(screen.getByRole('heading', { name: 'Participante 3 de 4' })).toBeInTheDocument()
    expect(screen.getByLabelText('Nombre')).toHaveValue('Hijo2')
    expect(screen.getByLabelText('Nombre')).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument()

    await user.click(button('Siguiente participante'))
    expect(screen.getByLabelText('Nombre')).toHaveValue('Hijo3')
  }, 20_000)

  it('U-32: el aviso de "Deshacer" desaparece al navegar', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))
    await user.click(button('Eliminar participante'))
    expect(screen.getByRole('status')).toHaveTextContent('Eliminaste al participante 2.')

    await user.click(button('Continuar al pago'))

    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument()
  })

  it('el participante principal no se puede eliminar', () => {
    render(<RegistrationWizard />)
    expect(screen.queryByRole('button', { name: 'Eliminar participante' })).not.toBeInTheDocument()
  })

  it('U-10: al salir del teléfono se autocompleta el +56 con formato', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await user.type(screen.getByLabelText('Teléfono'), '912345678')
    await user.tab()

    expect(screen.getByLabelText('Teléfono')).toHaveValue('+56 9 1234 5678')
  })

  it('U-14: al salir del RUT se formatea con guion antes del dígito verificador', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await user.type(screen.getByLabelText('RUT'), '269054298')
    await user.tab()

    expect(screen.getByLabelText('RUT')).toHaveValue('26905429-8')
    expect(screen.queryByText('RUT inválido')).not.toBeInTheDocument()
  })

  it('U-11: un RUT repetido en el participante 2 bloquea el avance', async () => {
    const user = userEvent.setup()
    render(<RegistrationWizard />)

    await fill(user, PRINCIPAL)
    await user.click(button('Agregar otro participante'))
    await fill(user, extra(1, { rut: '12345678-5' }))
    await user.click(button('Continuar al pago'))

    expect(screen.getByText('Este RUT ya fue ingresado en este registro')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Participante 2 de 2' })).toBeInTheDocument()
  })

  describe('envío a Make', () => {
    async function goToPaymentAndFill(user: UserEvent) {
      await fill(user, PRINCIPAL)
      await user.click(button('Continuar al pago'))
      await user.type(screen.getByLabelText('Nombre de quien hizo la transferencia'), 'María Pérez')
      const voucher = new File([new Uint8Array([137, 80, 78, 71])], 'voucher.png', { type: 'image/png' })
      await user.upload(screen.getByLabelText('Comprobante de pago'), voucher)
      for (const box of screen.getAllByRole('checkbox')) await user.click(box)
    }

    it('U-07: envía el JSON a Make y muestra la confirmación', async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)

      await goToPaymentAndFill(user)
      await user.click(button('Finalizar inscripción'))

      expect(await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })).toBeInTheDocument()
      expect(screen.getByText(/maria@gmail\.com/)).toBeInTheDocument()

      expect(fetchMock).toHaveBeenCalledTimes(1)
      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
      expect(url).toBe('https://hook.test/abc')
      const body = JSON.parse(init.body as string)
      expect(init.headers).toEqual({
        'Content-Type': 'application/json',
        'x-make-apikey': 'clave-de-prueba',
        'Idempotency-Key': body.submissionId,
      })
      expect(body).toEqual({
        submissionId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        depositMadeBy: 'María Pérez',
        voucher: 'data:image/png;base64,iVBORw==',
        voucherMimeType: 'image/png',
        consent: {
          privacyVersion: privacyPolicy.version,
          termsVersion: termsAndConditions.version,
          acceptedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/),
          imagesAuthorized: true,
        },
        participants: [
          {
            nameAndLastName: 'María Pérez',
            rut: '12345678-5',
            age: 35,
            sex: 'femenino',
            phone: '+56912345678',
            email: 'maria@gmail.com',
            needsTransport: true,
            is_contact_principal: true,
          },
        ],
      })
    })

    it('U-15 / PV-18: sin aceptar nada no hace POST, y las casillas se conservan al volver atrás', async () => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)
      for (const box of screen.getAllByRole('checkbox')) await user.click(box) // desmarca las tres

      await user.click(button('Finalizar inscripción'))
      expect(fetchMock).not.toHaveBeenCalled()
      expect(screen.getByText('Debes aceptar la Política de Privacidad para continuar')).toBeInTheDocument()

      await user.click(screen.getByRole('checkbox', { name: /Política de Privacidad/ }))
      await user.click(button('Anterior'))
      await user.click(button('Continuar al pago'))
      expect(screen.getByRole('checkbox', { name: /Política de Privacidad/ })).toBeChecked()
    })

    it('U-08: ante un fallo de red muestra error, conserva los datos y permite reintentar', async () => {
      const fetchMock = vi
        .fn()
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)

      await goToPaymentAndFill(user)
      await user.click(button('Finalizar inscripción'))

      expect(await screen.findByRole('alert')).toHaveTextContent(/no pudimos confirmar el envío/i)
      expect(screen.getByLabelText('Nombre de quien hizo la transferencia')).toHaveValue('María Pérez')
      expect(screen.getByText('voucher.png')).toBeInTheDocument()

      await user.click(button('Finalizar inscripción'))
      expect(await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })).toBeInTheDocument()
      expect(fetchMock).toHaveBeenCalledTimes(2)
    })

    it('deshabilita el botón mientras se envía', async () => {
      let resolve: (value: unknown) => void = () => {}
      vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((r) => (resolve = r))))
      const user = userEvent.setup()
      render(<RegistrationWizard />)

      await goToPaymentAndFill(user)
      await user.click(button('Finalizar inscripción'))

      await waitFor(() => expect(button(/enviando/i)).toBeDisabled())
      resolve({ ok: true, status: 200 })
      expect(await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })).toBeInTheDocument()
    })

    function pendingFetch() {
      let resolve: (value: unknown) => void = () => {}
      const fetchMock = vi.fn().mockReturnValue(new Promise((r) => (resolve = r)))
      vi.stubGlobal('fetch', fetchMock)
      return { fetchMock, respond: (value: unknown) => resolve(value) }
    }

    const sentIds = (fetchMock: ReturnType<typeof vi.fn>) =>
      fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string).submissionId as string)

    it('U-27: un doble clic rápido hace un solo POST', async () => {
      const { fetchMock, respond } = pendingFetch()
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.dblClick(button('Finalizar inscripción'))
      await waitFor(() => expect(fetchMock).toHaveBeenCalled())
      respond({ ok: true, status: 200 })

      expect(await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })).toBeInTheDocument()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('U-28: reintentar sin cambiar datos reutiliza el submissionId', async () => {
      const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))
      await screen.findByRole('alert')
      await user.click(button('Finalizar inscripción'))
      await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })

      const [first, second] = sentIds(fetchMock)
      expect(second).toBe(first)
    })

    it('U-29: si cambian los datos tras un error, el reintento lleva otro submissionId', async () => {
      const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))
      await screen.findByRole('alert')
      await user.type(screen.getByLabelText('Nombre de quien hizo la transferencia'), ' Soto')
      await user.click(button('Finalizar inscripción'))
      await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })

      const [first, second] = sentIds(fetchMock)
      expect(second).not.toBe(first)
    })

    it('U-30: un error de conexión y un rechazo 401 muestran mensajes distintos', async () => {
      const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce({ ok: false, status: 401 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))
      expect(await screen.findByRole('alert')).toHaveTextContent(/no pudimos confirmar el envío/i)

      await user.click(button('Finalizar inscripción'))
      await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/la inscripción fue rechazada/i))
      expect(screen.getByRole('alert')).toHaveTextContent('tesoreriacymlaflorida@gmail.com')
      expect(screen.getByLabelText('Nombre de quien hizo la transferencia')).toHaveValue('María Pérez')
    })

    it('U-50: un 409 pide otro comprobante, conserva los datos y permite reenviar con uno nuevo', async () => {
      const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 409 }).mockResolvedValueOnce({ ok: true, status: 200 })
      vi.stubGlobal('fetch', fetchMock)
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))

      const alert = await screen.findByRole('alert')
      expect(alert).toHaveTextContent('Este comprobante ya se usó en otra inscripción.')
      expect(alert).toHaveTextContent('Sube el comprobante de tu propia transferencia. Tus datos siguen aquí.')
      expect(alert).not.toHaveTextContent(/rechazada/i)
      expect(screen.getByLabelText('Nombre de quien hizo la transferencia')).toHaveValue('María Pérez')

      const other = new File([new Uint8Array([137, 80, 78, 71, 1])], 'otro.png', { type: 'image/png' })
      await user.upload(screen.getByLabelText('Comprobante de pago'), other)
      await user.click(button('Finalizar inscripción'))

      expect(await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })).toBeInTheDocument()
      const ids = fetchMock.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string).submissionId)
      expect(ids[1]).not.toBe(ids[0])
    })

    it('U-37: mientras se espera la respuesta se abre una capa modal que bloquea la pantalla', async () => {
      const { respond } = pendingFetch()
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))

      const dialog = await screen.findByRole('dialog', { name: 'Enviando tu inscripción…' })
      expect(dialog).toHaveAttribute('open')
      respond({ ok: true, status: 200 })
      await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('U-40: si el envío falla, la capa se cierra y el foco va al error', async () => {
      vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))

      const alert = await screen.findByRole('alert')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      await waitFor(() => expect(alert).toHaveFocus())
      expect(screen.getByText('voucher.png')).toBeInTheDocument()
    })

    it('U-41: durante el envío pide confirmación antes de salir de la página', async () => {
      const { respond } = pendingFetch()
      const user = userEvent.setup()
      render(<RegistrationWizard />)
      await goToPaymentAndFill(user)

      await user.click(button('Finalizar inscripción'))
      await screen.findByRole('dialog')
      const during = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(during)
      expect(during.defaultPrevented).toBe(true)

      respond({ ok: true, status: 200 })
      await screen.findByRole('heading', { name: 'Recibimos tu inscripción' })
      const after = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(after)
      expect(after.defaultPrevented).toBe(false)
    })

    it('desde el pago, Anterior vuelve al último participante con sus datos', async () => {
      const user = userEvent.setup()
      render(<RegistrationWizard />)

      await fill(user, PRINCIPAL)
      await user.click(button('Continuar al pago'))
      await user.click(button('Anterior'))

      expect(screen.getByRole('heading', { name: 'Participante 1 de 1' })).toBeInTheDocument()
      expect(screen.getByLabelText('Nombre')).toHaveValue('María')
    })
  })
})
