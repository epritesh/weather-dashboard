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

const mockWeatherTemplate = () => {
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
    timezone_offset: timezoneOffset,
    current,
    hourly,
    daily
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

const normaliseWeather = (data, location) => {
  const timezoneOffset = data.timezone_offset ?? 0

  return {
    location,
    timezoneOffset,
    current: {
      dt: data.current.dt,
      temperature: data.current.temp,
      feelsLike: data.current.feels_like,
      humidity: data.current.humidity,
      pressure: data.current.pressure,
      windSpeed: data.current.wind_speed,
      sunrise: data.current.sunrise,
      sunset: data.current.sunset,
      ...extractWeatherMeta(data.current)
    },
    hourly: (data.hourly ?? []).slice(0, 12).map((hour) => ({
      dt: hour.dt,
      temperature: hour.temp,
      feelsLike: hour.feels_like,
      humidity: hour.humidity,
      windSpeed: hour.wind_speed,
      pop: hour.pop ?? 0,
      ...extractWeatherMeta(hour)
    })),
    daily: (data.daily ?? []).slice(0, 7).map((day) => ({
      dt: day.dt,
      temperature: {
        min: day.temp?.min,
        max: day.temp?.max
      },
      humidity: day.humidity,
      windSpeed: day.wind_speed,
      pressure: day.pressure,
      pop: day.pop ?? 0,
      ...extractWeatherMeta(day)
    })),
    mock: IS_MOCK_MODE
  }
}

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
    return normaliseWeather(mockWeatherTemplate(), location)
  }

  const params = new URLSearchParams({
    lat: location.lat,
    lon: location.lon,
    units: 'metric',
    exclude: 'minutely,alerts',
    appid: API_KEY
  })

  const response = await fetch(`${API_BASE_URL}/data/2.5/onecall?${params.toString()}`, { signal })
  const payload = await handleResponse(response)
  return normaliseWeather(payload, location)
}

export const isMockMode = IS_MOCK_MODE
export const defaultMockLocation = MOCK_LOCATIONS[0]

export function getIconUrl(iconCode) {
  if (!iconCode) return ''
  return `https://openweathermap.org/img/wn/${iconCode}@2x.png`
}
