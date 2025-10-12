import { useCallback, useEffect, useRef, useState } from 'react'

function safeParse(value, fallback) {
  try {
    return value === null ? fallback : JSON.parse(value)
  } catch (error) {
    console.warn('Failed to parse localStorage value', error)
    return fallback
  }
}

export default function useLocalStorage(key, defaultValue) {
  const initialRef = useRef(defaultValue)

  useEffect(() => {
    initialRef.current = defaultValue
  }, [defaultValue])

  const readValue = useCallback(() => {
    const fallback = initialRef.current
    if (typeof window === 'undefined') return fallback
    const stored = window.localStorage.getItem(key)
    return stored === null ? fallback : safeParse(stored, fallback)
  }, [key])

  const [value, setValue] = useState(readValue)

  useEffect(() => {
    setValue(readValue())
  }, [readValue])

  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch (error) {
      console.warn('Unable to write to localStorage', error)
    }
  }, [key, value])

  return [value, setValue]
}
