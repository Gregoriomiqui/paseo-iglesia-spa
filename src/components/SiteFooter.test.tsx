import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SiteFooter } from './SiteFooter'

describe('SiteFooter', () => {
  it('PV-08 / PV-24: muestra enlaces reales a la Política y a los Términos', () => {
    render(<SiteFooter />)

    expect(screen.getByRole('link', { name: 'Política de Privacidad' })).toHaveAttribute('href', '/privacidad')
    expect(screen.getByRole('link', { name: 'Términos y Condiciones' })).toHaveAttribute('href', '/terminos')
  })

  it('en el formulario abre en otra pestaña para no perder los datos', () => {
    render(<SiteFooter openInNewTab />)

    const link = screen.getByRole('link', { name: 'Política de Privacidad' })
    expect(link).toHaveAttribute('target', '_blank')
    expect(link.getAttribute('rel')).toContain('noopener')
  })
})
