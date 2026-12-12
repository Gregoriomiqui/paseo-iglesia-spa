import { useState, type KeyboardEvent } from 'react'
import { getEmailSuggestions, getEmailTypoSuggestion } from '../domain/emailSuggestions'
import { inputClass } from '../ui/styles'

interface EmailAutocompleteInputProps {
  id: string
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  required?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}

export function EmailAutocompleteInput({ id, value, onChange, onBlur, required, ...aria }: EmailAutocompleteInputProps) {
  const [dismissed, setDismissed] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  /** La sugerencia de typo se muestra solo después de salir del campo. */
  const [checkTypo, setCheckTypo] = useState(false)

  const listId = `${id}-suggestions`
  const suggestions = getEmailSuggestions(value)
  const expanded = !dismissed && suggestions.length > 0
  const typoSuggestion = checkTypo ? getEmailTypoSuggestion(value.trim()) : null

  function select(suggestion: string) {
    onChange(suggestion)
    setDismissed(true)
    setActiveIndex(-1)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!expanded) return
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setActiveIndex((i) => (i + 1) % suggestions.length)
        break
      case 'ArrowUp':
        event.preventDefault()
        setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1))
        break
      case 'Enter':
        if (activeIndex >= 0) {
          event.preventDefault()
          select(suggestions[activeIndex])
        }
        break
      case 'Escape':
        event.preventDefault()
        setDismissed(true)
        setActiveIndex(-1)
        break
    }
  }

  return (
    <div className="relative">
      <input
        id={id}
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        required={required}
        value={value}
        placeholder="nombre@correo.com"
        className={inputClass}
        onChange={(event) => {
          onChange(event.target.value)
          setDismissed(false)
          setActiveIndex(-1)
          setCheckTypo(false)
        }}
        onFocus={() => setDismissed(false)}
        onBlur={() => {
          setDismissed(true)
          setCheckTypo(true)
          onBlur?.()
        }}
        onKeyDown={handleKeyDown}
        {...aria}
      />
      {expanded && (
        <ul
          id={listId}
          role="listbox"
          className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-auto rounded-lg border border-field bg-white py-1 shadow-lg"
        >
          {suggestions.map((suggestion, index) => {
            const at = suggestion.indexOf('@')
            return (
              <li
                key={suggestion}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                className="cursor-pointer px-3.5 py-2.5 hover:bg-mist aria-selected:bg-brand/10"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => select(suggestion)}
              >
                <span className="text-muted">{suggestion.slice(0, at + 1)}</span>
                <span className="font-bold">{suggestion.slice(at + 1)}</span>
              </li>
            )
          })}
        </ul>
      )}
      <div aria-live="polite">
        {typoSuggestion && (
          <button
            type="button"
            className={
              'mt-1.5 inline-flex min-h-11 items-center rounded text-left text-sm text-brand underline underline-offset-4 ' +
              'hover:text-brand-dark focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand'
            }
            onClick={() => {
              onChange(typoSuggestion)
              setCheckTypo(false)
            }}
          >
            <span>
              ¿Quisiste decir <strong className="[overflow-wrap:anywhere]">{typoSuggestion}</strong>?
            </span>
          </button>
        )}
      </div>
    </div>
  )
}
