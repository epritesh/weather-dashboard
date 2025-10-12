import { useEffect, useMemo, useState } from 'react'
import {
  defaultMockLocation,
  fetchWeatherBundle,
  geocodeCity,
  getIconUrl,
  isMockMode
} from './api/weather'
import useDebouncedValue from './hooks/useDebouncedValue'
import useLocalStorage from './hooks/useLocalStorage'
import './index.css'

const SAVED_LOCATIONS_KEY = 'weather-dashboard.saved-locations'
const LAST_LOCATION_KEY = 'weather-dashboard.last-location'

const formatTemperature = (value) =>
  typeof value === 'number' ? `${Math.round(value)}°` : '—'

const formatPercent = (value) =>
  typeof value === 'number' ? `${Math.round(value * 100)}%` : '—'

const formatSpeed = (value) =>
  typeof value === 'number' ? `${Math.round(value)} km/h` : '—'

const formatPressure = (value) =>
  typeof value === 'number' ? `${Math.round(value)} hPa` : '—'

const locationKey = (location) =>
  location ? `${Number(location.lat).toFixed(3)},${Number(location.lon).toFixed(3)}` : ''

const formatDate = (timestamp, offset, options) => {
  if (!timestamp) return '—'
  const date = new Date((timestamp + offset) * 1000)
  return new Intl.DateTimeFormat(undefined, options).format(date)
}

const formatHour = (timestamp, offset) =>
  formatDate(timestamp, offset, { hour: 'numeric', minute: '2-digit' })

const formatWeekday = (timestamp, offset) =>
  formatDate(timestamp, offset, { weekday: 'short' })

const formatLongDate = (timestamp, offset) =>
  formatDate(timestamp, offset, { weekday: 'long', month: 'long', day: 'numeric' })

const formatLocationName = (location) => {
  if (!location) return ''
  const parts = [location.name]
  if (location.state) parts.push(location.state)
  if (location.country) parts.push(location.country)
  return parts.join(', ')
}

const Banner = ({ children }) => (
  <div className="rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">
    {children}
  </div>
)

const SkeletonCard = ({ className = '' }) => (
  <div className={`animate-pulse rounded-3xl border border-slate-800 bg-slate-900/40 ${className}`}>
    <div className="h-full w-full rounded-3xl bg-slate-800/30" />
  </div>
)

function App() {
  const [savedLocations, setSavedLocations] = useLocalStorage(
    SAVED_LOCATIONS_KEY,
    defaultMockLocation ? [defaultMockLocation] : []
  )
  const [storedLastLocation, setStoredLastLocation] = useLocalStorage(
    LAST_LOCATION_KEY,
    defaultMockLocation ?? null
  )

  const [selectedLocation, setSelectedLocation] = useState(
    storedLastLocation ?? savedLocations[0] ?? defaultMockLocation ?? null
  )

  const [query, setQuery] = useState('')
  const debouncedQuery = useDebouncedValue(query, 400)
  const [searchResults, setSearchResults] = useState([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState(null)

  const [weatherData, setWeatherData] = useState(null)
  const [weatherLoading, setWeatherLoading] = useState(false)
  const [weatherError, setWeatherError] = useState(null)
  const [usingMockData, setUsingMockData] = useState(isMockMode)

  useEffect(() => {
    if (!selectedLocation && savedLocations.length > 0) {
      setSelectedLocation(savedLocations[0])
    }
  }, [selectedLocation, savedLocations])

  useEffect(() => {
    if (!selectedLocation) return
    setStoredLastLocation(selectedLocation)
  }, [selectedLocation, setStoredLastLocation])

  useEffect(() => {
    if (!debouncedQuery || debouncedQuery.trim().length < 2) {
      setSearchResults([])
      setSearchError(null)
      return
    }

    let cancelled = false
    const controller = new AbortController()
    setSearchLoading(true)
    setSearchError(null)

    geocodeCity(debouncedQuery, { signal: controller.signal })
      .then((results) => {
        if (cancelled) return
        setSearchResults(results)
        if (results.length === 0) {
          setSearchError('No matching cities found. Try another search term.')
        }
      })
      .catch((error) => {
        if (cancelled || error.name === 'AbortError') return
        setSearchError(error.message || 'Unable to search for that location right now.')
      })
      .finally(() => {
        if (!cancelled) setSearchLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [debouncedQuery])

  useEffect(() => {
    if (!selectedLocation) return

    let cancelled = false
    const controller = new AbortController()
    setWeatherLoading(true)
    setWeatherError(null)

    fetchWeatherBundle(selectedLocation, { signal: controller.signal })
      .then((payload) => {
        if (cancelled) return
        setWeatherData(payload)
        setUsingMockData(payload.mock ?? false)
      })
      .catch((error) => {
        if (cancelled || error.name === 'AbortError') return
        setWeatherError(error.message || 'Unable to load forecast data right now.')
      })
      .finally(() => {
        if (!cancelled) setWeatherLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [selectedLocation])

  const isCurrentSaved = useMemo(() => {
    if (!selectedLocation) return false
    return savedLocations.some((location) => locationKey(location) === locationKey(selectedLocation))
  }, [selectedLocation, savedLocations])

  const handleSaveLocation = (location) => {
    if (!location) return
    setSavedLocations((prev) => {
      const exists = prev.some((item) => locationKey(item) === locationKey(location))
      if (exists) return prev
      return [location, ...prev].slice(0, 8)
    })
  }

  const handleRemoveLocation = (location) => {
    setSavedLocations((prev) =>
      prev.filter((item) => locationKey(item) !== locationKey(location))
    )
  }

  const handleSelectResult = (location) => {
    setSelectedLocation(location)
    setQuery('')
    setSearchResults([])
    handleSaveLocation(location)
  }

  const handleToggleSave = () => {
    if (!selectedLocation) return
    if (isCurrentSaved) {
      handleRemoveLocation(selectedLocation)
    } else {
      handleSaveLocation(selectedLocation)
    }
  }

  const activeWeather = weatherData
  const timezoneOffset = activeWeather?.timezoneOffset ?? 0

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-12 px-6 py-16">
      <header className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex max-w-fit items-center gap-2 rounded-full bg-sky-400/10 px-4 py-1 text-sm font-medium text-sky-300 ring-1 ring-sky-400/40">
            Weather Dashboard
          </span>
          {usingMockData && (
            <Banner>
              Demo mode: add an OpenWeather API key in <code>.env</code> to fetch real data.
            </Banner>
          )}
        </div>
        <h1 className="text-4xl font-semibold text-white sm:text-5xl">
          Check live conditions, hourly trends, and week-ahead forecasts by city.
        </h1>
        <p className="text-lg text-slate-300 sm:max-w-3xl">
          Search for a city, pin favourites, and quickly scan the weather story with responsive
          cards built on the OpenWeather API.
        </p>
      </header>

      <section className="grid gap-6 rounded-3xl border border-slate-800 bg-slate-900/60 p-6 shadow-xl backdrop-blur">
        <div className="grid gap-3 sm:grid-cols-[2fr,1fr] sm:items-end">
          <label className="grid gap-2 text-sm">
            <span className="text-slate-300">Search for a city</span>
            <div className="relative">
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. Bengaluru, London, Singapore"
                className="w-full rounded-2xl border border-slate-800 bg-slate-950/80 px-4 py-3 text-base text-slate-100 outline-none ring-sky-500/40 transition focus:border-sky-500/60 focus:ring"
              />
              {searchLoading && (
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                  Searching…
                </span>
              )}
              {searchResults.length > 0 && (
                <ul className="absolute z-10 mt-2 w-full overflow-hidden rounded-2xl border border-slate-800 bg-slate-950/90 backdrop-blur">
                  {searchResults.map((result) => (
                    <li key={locationKey(result)}>
                      <button
                        type="button"
                        onClick={() => handleSelectResult(result)}
                        className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left text-sm text-slate-200 transition hover:bg-slate-900"
                      >
                        <span>{formatLocationName(result)}</span>
                        <span className="text-xs text-slate-500">
                          {Number(result.lat).toFixed(2)}, {Number(result.lon).toFixed(2)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {searchError && <p className="text-xs text-amber-300">{searchError}</p>}
          </label>

          <div className="flex flex-col gap-2 text-sm text-slate-300">
            <span>Saved locations</span>
            {savedLocations.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/60 px-4 py-3 text-xs text-slate-400">
                Pin a city to access its forecast faster.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {savedLocations.map((location) => {
                  const isActive = locationKey(location) === locationKey(selectedLocation)
                  return (
                    <button
                      key={locationKey(location)}
                      type="button"
                      onClick={() => setSelectedLocation(location)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        isActive
                          ? 'bg-sky-400 text-slate-900'
                          : 'border border-slate-700 bg-slate-900/60 text-slate-300 hover:border-sky-400/60 hover:text-white'
                      }`}
                    >
                      {location.name}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-6">
        {weatherError && (
          <Banner>
            {weatherError}{' '}
            <span className="ml-2 text-xs text-amber-200/70">
              Try another city or check your network connection.
            </span>
          </Banner>
        )}

        {weatherLoading && (
          <div className="grid gap-6 lg:grid-cols-[1.4fr,1fr]">
            <SkeletonCard className="h-[320px]" />
            <SkeletonCard className="h-[320px]" />
            <SkeletonCard className="h-[220px] lg:col-span-2" />
          </div>
        )}

        {!weatherLoading && !activeWeather && !weatherError && (
          <div className="rounded-3xl border border-dashed border-slate-800 bg-slate-900/50 px-8 py-12 text-center text-slate-300">
            <p className="text-lg font-medium text-slate-200">
              Search for a city to see current conditions and forecasts.
            </p>
            <p className="mt-2 text-sm text-slate-400">
              We will keep your recent locations handy for quick access later.
            </p>
          </div>
        )}

        {activeWeather && !weatherLoading && (
          <div className="grid gap-6">
            <div className="grid gap-6 lg:grid-cols-[1.4fr,1fr]">
              <article className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur">
                <div className="flex flex-col gap-6">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <h2 className="text-3xl font-semibold text-white">
                        {formatLocationName(selectedLocation)}
                      </h2>
                      <p className="text-sm text-slate-400">
                        {formatLongDate(activeWeather.current.dt, timezoneOffset)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleSave}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        isCurrentSaved
                          ? 'border-emerald-400/70 bg-emerald-400/10 text-emerald-200'
                          : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:border-emerald-400/60 hover:text-white'
                      }`}
                    >
                      {isCurrentSaved ? 'Pinned' : 'Pin location'}
                    </button>
                  </div>

                  <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-sm uppercase tracking-wide text-slate-400">
                        Current conditions
                      </p>
                      <div className="mt-2 flex items-end gap-3">
                        <span className="text-6xl font-semibold text-white">
                          {formatTemperature(activeWeather.current.temperature)}
                        </span>
                        <span className="text-sm text-slate-400">
                          feels like {formatTemperature(activeWeather.current.feelsLike)}
                        </span>
                      </div>
                      <p className="mt-3 text-lg capitalize text-slate-200">
                        {activeWeather.current.description}
                      </p>
                    </div>
                    <img
                      src={getIconUrl(activeWeather.current.icon)}
                      alt={activeWeather.current.description}
                      className="h-24 w-24 flex-shrink-0"
                    />
                  </div>

                  <dl className="grid gap-4 rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-4 text-sm text-slate-200 sm:grid-cols-3">
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Humidity</dt>
                      <dd className="text-lg font-medium text-white">
                        {activeWeather.current.humidity}%
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Wind</dt>
                      <dd className="text-lg font-medium text-white">
                        {formatSpeed(activeWeather.current.windSpeed)}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Pressure</dt>
                      <dd className="text-lg font-medium text-white">
                        {formatPressure(activeWeather.current.pressure)}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Sunrise</dt>
                      <dd className="text-lg font-medium text-white">
                        {formatHour(activeWeather.current.sunrise, timezoneOffset)}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Sunset</dt>
                      <dd className="text-lg font-medium text-white">
                        {formatHour(activeWeather.current.sunset, timezoneOffset)}
                      </dd>
                    </div>
                    <div className="flex flex-col">
                      <dt className="text-xs uppercase tracking-wide text-slate-400">Updated</dt>
                      <dd className="text-lg font-medium text-white">
                        {formatHour(activeWeather.current.dt, timezoneOffset)}
                      </dd>
                    </div>
                  </dl>
                </div>
              </article>

              <aside className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur">
                <h3 className="text-lg font-semibold text-white">Today at a glance</h3>
                <div className="mt-4 space-y-4 text-sm text-slate-200">
                  <div className="flex items-center justify-between gap-3">
                    <span>Chance of rain</span>
                    <span>{formatPercent(activeWeather.hourly?.[0]?.pop ?? 0)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Humidity next hour</span>
                    <span>{Math.round(activeWeather.hourly?.[0]?.humidity ?? 0)}%</span>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <span>Wind next hour</span>
                    <span>{formatSpeed(activeWeather.hourly?.[0]?.windSpeed ?? 0)}</span>
                  </div>
                  <div className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-3 text-xs text-slate-400">
                    Hourly forecast below highlights the next 12 hours, including precipitation
                    chances and trend indicators.
                  </div>
                </div>
              </aside>
            </div>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur">
              <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-white">Next 12 hours</h3>
                  <p className="text-xs text-slate-400">
                    Local time for {selectedLocation?.name ?? 'selected city'}
                  </p>
                </div>
              </header>
              <div className="mt-4 flex gap-4 overflow-x-auto pb-2">
                {activeWeather.hourly.map((hour) => (
                  <div
                    key={hour.dt}
                    className="min-w-[140px] rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-4 text-sm text-slate-200"
                  >
                    <p className="text-xs text-slate-400">{formatHour(hour.dt, timezoneOffset)}</p>
                    <img
                      src={getIconUrl(hour.icon)}
                      alt={hour.description}
                      className="mx-auto my-2 h-12 w-12"
                    />
                    <p className="text-lg font-semibold text-white">
                      {formatTemperature(hour.temperature)}
                    </p>
                    <p className="text-xs text-slate-400">Feels {formatTemperature(hour.feelsLike)}</p>
                    <div className="mt-3 grid gap-1 text-xs text-slate-400">
                      <p>
                        Rain <span className="text-slate-200">{formatPercent(hour.pop)}</span>
                      </p>
                      <p>
                        Wind <span className="text-slate-200">{formatSpeed(hour.windSpeed)}</span>
                      </p>
                      <p>
                        Humidity <span className="text-slate-200">{hour.humidity}%</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-3xl border border-slate-800 bg-slate-900/70 p-6 shadow-xl backdrop-blur">
              <header className="flex items-center justify-between gap-3">
                <h3 className="text-lg font-semibold text-white">7-day outlook</h3>
                <span className="text-xs text-slate-400">Temperatures in °C</span>
              </header>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {activeWeather.daily.map((day) => (
                  <div
                    key={day.dt}
                    className="rounded-2xl border border-slate-800 bg-slate-950/60 px-4 py-4 text-sm text-slate-200"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {formatWeekday(day.dt, timezoneOffset)}
                        </p>
                        <p className="text-xs text-slate-400">
                          {formatDate(day.dt, timezoneOffset, { month: 'short', day: 'numeric' })}
                        </p>
                      </div>
                      <img
                        src={getIconUrl(day.icon)}
                        alt={day.description}
                        className="h-10 w-10"
                      />
                    </div>
                    <p className="mt-3 capitalize text-slate-300">{day.description}</p>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>
                        High{' '}
                        <span className="text-slate-200">
                          {formatTemperature(day.temperature.max)}
                        </span>
                      </span>
                      <span>
                        Low{' '}
                        <span className="text-slate-200">
                          {formatTemperature(day.temperature.min)}
                        </span>
                      </span>
                    </div>
                    <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                      <span>
                        Rain{' '}
                        <span className="text-slate-200">{formatPercent(day.pop ?? 0)}</span>
                      </span>
                      <span>
                        Wind{' '}
                        <span className="text-slate-200">{formatSpeed(day.windSpeed ?? 0)}</span>
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}
      </section>
    </main>
  )
}

export default App
