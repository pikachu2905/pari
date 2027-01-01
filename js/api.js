/* ==========================================================================
   TripWise — External API Layer (Open-Meteo Geocoding, Weather & Frankfurter)
   Includes AbortController request cancellation support
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.api = (() => {
  const {
    GEOCODING_API,
    WEATHER_API,
    FRANKFURTER_LATEST_API,
    FRANKFURTER_CURRENCIES_API,
  } = TripWise.config;
  const { normalizeDestination } = TripWise.utils;

  async function fetchJson(url, options = {}) {
    const response = await fetch(url, options);
    if (!response.ok) {
      throw new Error(`Request failed (${response.status} ${response.statusText || 'Error'})`);
    }
    return response.json();
  }

  /**
   * Search cities via Open-Meteo Geocoding API
   * Supports AbortSignal to cancel stale in-flight requests
   */
  async function searchDestinations(query, signal) {
    const url = `${GEOCODING_API}?name=${encodeURIComponent(query)}&count=10&language=en&format=json`;
    const json = await fetchJson(url, { signal });
    const results = Array.isArray(json.results) ? json.results : [];
    return results.map(normalizeDestination);
  }

  /**
   * Fetch current weather + 7-day forecast via Open-Meteo Weather API
   */
  async function fetchWeather(latitude, longitude, signal) {
    const params = new URLSearchParams({
      latitude: String(latitude),
      longitude: String(longitude),
      current: 'temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,is_day',
      hourly: 'precipitation_probability',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max',
      timezone: 'auto',
      forecast_days: '7',
    });
    const url = `${WEATHER_API}?${params.toString()}`;
    const json = await fetchJson(url, { signal });

    // Match current hour rain probability from hourly array
    let currentRainProb = null;
    if (json.current?.time && Array.isArray(json.hourly?.time) && Array.isArray(json.hourly?.precipitation_probability)) {
      const hourPrefix = json.current.time.slice(0, 13);
      const idx = json.hourly.time.findIndex((t) => String(t).startsWith(hourPrefix));
      if (idx !== -1 && json.hourly.precipitation_probability[idx] !== null) {
        currentRainProb = Number(json.hourly.precipitation_probability[idx]);
      }
    }
    if (currentRainProb === null && Array.isArray(json.daily?.precipitation_probability_max)) {
      currentRainProb = Number(json.daily.precipitation_probability_max[0] ?? 0);
    }

    const daily = [];
    const dates = json.daily?.time || [];
    for (let i = 0; i < dates.length; i++) {
      daily.push({
        date: dates[i],
        weatherCode: json.daily.weather_code?.[i] ?? 0,
        tempMax: json.daily.temperature_2m_max?.[i] ?? null,
        tempMin: json.daily.temperature_2m_min?.[i] ?? null,
        sunrise: json.daily.sunrise?.[i] ?? null,
        sunset: json.daily.sunset?.[i] ?? null,
        rainProbability: json.daily.precipitation_probability_max?.[i] ?? 0,
      });
    }

    return {
      timezone: json.timezone || 'UTC',
      fetchedAt: new Date().toISOString(),
      current: {
        temperature: json.current?.temperature_2m ?? null,
        humidity: json.current?.relative_humidity_2m ?? null,
        windSpeed: json.current?.wind_speed_10m ?? null,
        weatherCode: json.current?.weather_code ?? 0,
        isDay: json.current?.is_day ?? 1,
        rainProbability: currentRainProb ?? 0,
        sunrise: daily[0]?.sunrise || null,
        sunset: daily[0]?.sunset || null,
      },
      daily,
    };
  }

  /**
   * Fetch supported currency map from Frankfurter API
   */
  async function fetchCurrencies(signal) {
    return fetchJson(FRANKFURTER_CURRENCIES_API, { signal });
  }

  /**
   * Fetch exchange rate & convert amount via Frankfurter API
   */
  async function convertCurrency(amount, from, to, signal) {
    if (from === to) {
      return {
        amount: Number(amount),
        from,
        to,
        rate: 1,
        converted: Number(amount),
        date: TripWise.utils.getTodayIso(),
        fetchedAt: new Date().toISOString(),
      };
    }
    const url = `${FRANKFURTER_LATEST_API}?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(to)}`;
    const json = await fetchJson(url, { signal });
    const rate = json.rates?.[to];
    if (typeof rate !== 'number') {
      throw new Error(`Exchange rate unavailable for ${from} to ${to}.`);
    }
    return {
      amount: Number(amount),
      from,
      to,
      rate,
      converted: Number(amount) * rate,
      date: json.date || TripWise.utils.getTodayIso(),
      fetchedAt: new Date().toISOString(),
    };
  }

  return {
    searchDestinations,
    fetchWeather,
    fetchCurrencies,
    convertCurrency,
  };
})();
