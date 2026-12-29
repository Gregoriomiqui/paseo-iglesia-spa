import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Toast } from './Toast'

afterEach(() => {
  vi.useRealTimers()
})

describe('Toast', () => {
  it('BU-21: se anuncia como status y avisa a los 4 s', () => {
    vi.useFakeTimers()
    const onDone = vi.fn()
    render(<Toast message="Ingreso registrado" onDone={onDone} />)

    expect(screen.getByRole('status')).toHaveTextContent('Ingreso registrado')
    act(() => vi.advanceTimersByTime(3_999))
    expect(onDone).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(1))
    expect(onDone).toHaveBeenCalledTimes(1)
  })
})
