const API_BASE_URL = 'https://api.openweathermap.org'
const API_KEY = (import.meta.env.VITE_OPENWEATHER_KEY || '').trim()
const IS_MOCK_MODE = API_KEY.length === 0

const MOCK_LOCATIONS = [
  {
    name: 'Bengaluru',
    state: 'Karnataka',
    country: 'IN',
    lat: 12.9716,
    lon: 77.5946
  },
  {
    name: 'San Francisco',
    state: 'California',
    country: 'US',
    lat: 37.7749,
    lon: -122.4194
  },
  {
    name: 'London',
    state: 'England',
    country: 'GB',
    lat: 51.5072,
    lon: -0.1276
  },
  {
    name: 'Singapore',
    state: '',
    country: 'SG',
    lat: 1.3521,
    lon: 103.8198
  },
  {
    name: 'Toronto',
    state: 'Ontario',
    country: 'CA',
    lat: 43.6532,
    lon: -79.3832
  }
]

const mockWeatherTemplate = (location) => {
  const now = Math.floor(Date.now() / 1000)
  const timezoneOffset = 19800 // UTC+5:30

  const current = {
    dt: now,
    temp: 27.3,
    feels_like: 29.1,
    humidity: 62,
    pressure: 1012,
    wind_speed: 3.8,
    sunrise: now - 6 * 3600,
    sunset: now + 6 * 3600,
    weather: [{ description: 'Partly cloudy', icon: '03d' }]
  }

  const hourly = Array.from({ length: 12 }, (_, index) => ({
    dt: now + index * 3600,
    temp: 27.3 - index * 0.3,
    feels_like: 28.1 - index * 0.25,
    humidity: Math.min(90, 60 + index * 2),
    pop: Math.min(1, 0.08 * index),
    wind_speed: 3.5 + index * 0.15,
    weather: [
      {
        description: index < 4 ? 'Partly cloudy' : index < 8 ? 'Broken clouds' : 'Evening showers',
        icon: index < 4 ? '03d' : index < 8 ? '04d' : '10n'
      }
    ]
  }))

  const daily = Array.from({ length: 7 }, (_, index) => ({
    dt: now + index * 86400,
    humidity: 62 + index,
    pop: Math.min(1, 0.12 * index),
    wind_speed: 3.8 + index * 0.2,
    pressure: 1012 + index,
    temp: {
      min: 21 + index * 0.3,
      max: 29 - index * 0.2
    },
    weather: [
      {
        description: index % 2 === 0 ? 'Sunny intervals' : 'Cloudy spells',
        icon: index % 2 === 0 ? '02d' : '04d'
      }
    ]
  }))

  return {
    location,
    timezoneOffset,
    current,
    hourly,
    daily,
    mock: true
  }
}

const extractWeatherMeta = (node) => {
  const primary = node?.weather?.[0] ?? {}
  return {
    icon: primary.icon ?? '01d',
    description: primary.description ?? 'Clear sky'
  }
}

const normaliseLocation = (location) => ({
  name: location.name,
  state: location.state ?? '',
  country: location.country ?? '',
  lat: Number(location.lat),
  lon: Number(location.lon)
})

const normaliseWeather = (bundle) => bundle

async function handleResponse(response) {
  if (!response.ok) {
    const text = await response.text()
    throw new Error(text || 'Failed to contact OpenWeather API')
  }
  return response.json()
}

export async function geocodeCity(query, { signal } = {}) {
  if (!query || query.trim().length === 0) return []
  if (IS_MOCK_MODE) {
    const lowercaseQuery = query.toLowerCase()
    return MOCK_LOCATIONS.filter((location) =>
      `${location.name}, ${location.state} ${location.country}`.toLowerCase().includes(lowercaseQuery)
    )
      .slice(0, 5)
      .map(normaliseLocation)
  }

  const params = new URLSearchParams({
    q: query,
    limit: '5',
    appid: API_KEY
  })

  const response = await fetch(`${API_BASE_URL}/geo/1.0/direct?${params.toString()}`, { signal })
  const payload = await handleResponse(response)
  return payload.map(normaliseLocation)
}

export async function fetchWeatherBundle(location, { signal } = {}) {
  if (!location) throw new Error('Location is required')

  if (IS_MOCK_MODE) {
    return normaliseWeather(mockWeatherTemplate(location))
  }

  const commonParams = {
    lat: location.lat,
    lon: location.lon,
    units: 'imperial',
    appid: API_KEY
  }

  const [currentResponse, forecastResponse] = await Promise.all([
    fetch(`${API_BASE_URL}/data/2.5/weather?${new URLSearchParams(commonParams)}`, { signal }),
    fetch(`${API_BASE_URL}/data/2.5/forecast?${new URLSearchParams(commonParams)}`, { signal })
  ])

  const current = await handleResponse(currentResponse)
  const forecast = await handleResponse(forecastResponse)

  const timezoneOffset = forecast.city?.timezone ?? current.timezone ?? 0

  const hourly = (forecast.list ?? []).slice(0, 12).map((item) => ({
    dt: item.dt,
    temperature: item.main?.temp,
    feelsLike: item.main?.feels_like,
    humidity: item.main?.humidity,
    windSpeed: item.wind?.speed,
    pop: item.pop ?? 0,
    ...extractWeatherMeta(item)
  }))

  const dailyMap = new Map()
  for (const entry of forecast.list ?? []) {
    const localTimestamp = entry.dt + timezoneOffset
    const dateKey = new Date(localTimestamp * 1000).toISOString().split('T')[0]
    if (!dailyMap.has(dateKey)) {
      dailyMap.set(dateKey, {
        dt: entry.dt,
        temperature: {
          min: entry.main?.temp ?? 0,
          max: entry.main?.temp ?? 0
        },
        humidity: entry.main?.humidity ?? 0,
        windSpeed: entry.wind?.speed ?? 0,
        pressure: entry.main?.pressure ?? 0,
        pop: entry.pop ?? 0,
        ...extractWeatherMeta(entry)
      })
    }
    const existing = dailyMap.get(dateKey)
    const temp = entry.main?.temp
    if (typeof temp === 'number') {
      existing.temperature.min = Math.min(existing.temperature.min, temp)
      existing.temperature.max = Math.max(existing.temperature.max, temp)
    }
    existing.humidity = entry.main?.humidity ?? existing.humidity
    existing.windSpeed = entry.wind?.speed ?? existing.windSpeed
    existing.pressure = entry.main?.pressure ?? existing.pressure
    existing.pop = Math.max(existing.pop, entry.pop ?? 0)
    dailyMap.set(dateKey, existing)
  }

  const daily = Array.from(dailyMap.values()).slice(0, 7)

  return normaliseWeather({
    location,
    timezoneOffset,
    current: {
      dt: current.dt,
      temperature: current.main?.temp,
      feelsLike: current.main?.feels_like,
      humidity: current.main?.humidity,
      pressure: current.main?.pressure,
      windSpeed: current.wind?.speed,
      sunrise: current.sys?.sunrise,
      sunset: current.sys?.sunset,
      ...extractWeatherMeta(current)
    },
    hourly,
    daily,
    mock: false
  })
}

export const isMockMode = IS_MOCK_MODE
export const defaultMockLocation = MOCK_LOCATIONS[0]

export function getIconUrl(iconCode) {
  if (!iconCode) return ''
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`
}
