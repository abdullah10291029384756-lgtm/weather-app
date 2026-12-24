// ============================================
// 1. STATE
// ============================================
let unit = 'C';           // 'C' or 'F'
let weatherData = null;   // stores last fetched data

// ============================================
// 2. THEME
// ============================================
const html = document.documentElement;
const body = document.body;

const savedTheme = localStorage.getItem('weather_theme') || 'dark';
html.setAttribute('data-theme', savedTheme);

document.querySelector('.js-theme-toggle').addEventListener('click', () => {
  const next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  html.setAttribute('data-theme', next);
  localStorage.setItem('weather_theme', next);
});

// ============================================
// 3. DOM ELEMENTS
// ============================================
const form = document.querySelector('.js-search-form');
const input = document.querySelector('.js-search-input');
const geoBtn = document.querySelector('.js-geo-btn');
const unitToggle = document.querySelector('.js-unit-toggle');
const unitLabel = document.querySelector('.js-unit-label');
const errorBox = document.querySelector('.js-error');
const skeleton = document.querySelector('.js-skeleton');
const content = document.querySelector('.js-content');

const els = {
  city: document.querySelector('.js-city'),
  date: document.querySelector('.js-date'),
  icon: document.querySelector('.js-current-icon'),
  temp: document.querySelector('.js-current-temp'),
  desc: document.querySelector('.js-current-desc'),
  feelsLike: document.querySelector('.js-feels-like'),
  humidity: document.querySelector('.js-humidity'),
  wind: document.querySelector('.js-wind'),
  forecastGrid: document.querySelector('.js-forecast-grid')
};

// ============================================
// 4. WMO WEATHER CODE MAP
// ============================================
// Open-Meteo returns a numeric "weather_code" (WMO standard).
// We map each code to an emoji + description + background theme.
const weatherMap = {
  0:  { icon: '☀️', desc: 'Clear sky', bg: 'clear' },
  1:  { icon: '🌤️', desc: 'Mainly clear', bg: 'clear' },
  2:  { icon: '⛅', desc: 'Partly cloudy', bg: 'clouds' },
  3:  { icon: '☁️', desc: 'Overcast', bg: 'clouds' },
  45: { icon: '🌫️', desc: 'Fog', bg: 'clouds' },
  48: { icon: '🌫️', desc: 'Rime fog', bg: 'clouds' },
  51: { icon: '🌦️', desc: 'Light drizzle', bg: 'rain' },
  53: { icon: '🌦️', desc: 'Drizzle', bg: 'rain' },
  55: { icon: '🌧️', desc: 'Dense drizzle', bg: 'rain' },
  61: { icon: '🌦️', desc: 'Slight rain', bg: 'rain' },
  63: { icon: '🌧️', desc: 'Moderate rain', bg: 'rain' },
  65: { icon: '🌧️', desc: 'Heavy rain', bg: 'rain' },
  71: { icon: '🌨️', desc: 'Slight snow', bg: 'snow' },
  73: { icon: '❄️', desc: 'Moderate snow', bg: 'snow' },
  75: { icon: '❄️', desc: 'Heavy snow', bg: 'snow' },
  80: { icon: '🌦️', desc: 'Rain showers', bg: 'rain' },
  81: { icon: '🌧️', desc: 'Rain showers', bg: 'rain' },
  82: { icon: '⛈️', desc: 'Violent rain showers', bg: 'rain' },
  95: { icon: '⛈️', desc: 'Thunderstorm', bg: 'thunder' },
  96: { icon: '⛈️', desc: 'Thunderstorm with hail', bg: 'thunder' },
  99: { icon: '⛈️', desc: 'Thunderstorm with hail', bg: 'thunder' }
};

function getWeatherInfo(code) {
  return weatherMap[code] || { icon: '🌡️', desc: 'Unknown', bg: 'default' };
}

function convertTemp(celsius) {
  return unit === 'F' ? Math.round((celsius * 9) / 5 + 32) : Math.round(celsius);
}

function setBackground(type) {
  body.className = `weather-bg weather-bg--${type}`;
}

function showError(msg) {
  errorBox.textContent = msg;
  errorBox.classList.add('is-visible');
}

function hideError() {
  errorBox.classList.remove('is-visible');
}

function setLoading(isLoading) {
  skeleton.hidden = !isLoading;
  content.hidden = isLoading;
}

// ============================================
// 5. API: GEOCODING (City name → lat/lon)
// ============================================
// Endpoint: https://geocoding-api.open-meteo.com/v1/search
// Query params:
//   name     → city name to search
//   count    → number of results (we only need 1)
//   language → result language (en)
//   format   → response format (json)
//
// Response shape:
//   { results: [ { name, country, latitude, longitude, ... } ] }
//
// Docs: https://open-meteo.com/en/docs/geocoding-api
// ============================================
async function getCoordinates(city) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Geocoding failed');

  const data = await res.json();

  if (!data.results || data.results.length === 0) {
    throw new Error('City not found');
  }

  const { latitude, longitude, name, country } = data.results[0];
  return { lat: latitude, lon: longitude, name: `${name}, ${country}` };
}

// ============================================
// 6. API: FORECAST (lat/lon → weather data)
// ============================================
// Endpoint: https://api.open-meteo.com/v1/forecast
// Query params:
//   latitude/longitude → coords from geocoding
//   current            → comma-separated current fields
//   daily              → comma-separated daily fields (for forecast)
//   timezone           → auto (uses coords' timezone)
//
// Response shape:
//   {
//     current: { temperature_2m, relative_humidity_2m, apparent_temperature, weather_code, wind_speed_10m },
//     daily: { time: [...], weather_code: [...], temperature_2m_max: [...], temperature_2m_min: [...] }
//   }
//
// Docs: https://open-meteo.com/en/docs
// ============================================
async function getWeatherByCoords(lat, lon, cityName) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
    `&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Weather fetch failed');

  const data = await res.json();

  weatherData = {
    city: cityName || 'Your Location',
    current: data.current,
    daily: data.daily
  };

  render();
}

// ============================================
// 7. RENDER
// ============================================
function render() {
  if (!weatherData) return;
    content.hidden = false;   // ⬅️ السطر الجديد: أظهر المحتوى
    skeleton.hidden = true;   // ⬅️ السطر الجديد: أخفي الـ Skeleton

  const { city, current, daily } = weatherData;
  const info = getWeatherInfo(current.weather_code);

  setBackground(info.bg);

  els.city.textContent = city;
  els.date.textContent = new Date().toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric'
  });
  els.icon.textContent = info.icon;
  els.temp.textContent = `${convertTemp(current.temperature_2m)}°${unit}`;
  els.desc.textContent = info.desc;
  els.feelsLike.textContent = `${convertTemp(current.apparent_temperature)}°${unit}`;
  els.humidity.textContent = `${current.relative_humidity_2m}%`;
  els.wind.textContent = `${Math.round(current.wind_speed_10m)} km/h`;

  // 5-day forecast (skip today → indices 1..5)
  els.forecastGrid.innerHTML = '';

  daily.time.slice(1, 6).forEach((dateStr, i) => {
    const index = i + 1;
    const dayInfo = getWeatherInfo(daily.weather_code[index]);
    const max = convertTemp(daily.temperature_2m_max[index]);
    const min = convertTemp(daily.temperature_2m_min[index]);

    const dayName = new Date(dateStr).toLocaleDateString('en-US', { weekday: 'short' });

    const card = document.createElement('div');
    card.className = 'forecast-card';
    card.innerHTML = `
      <div class="forecast-card__day">${dayName}</div>
      <div class="forecast-card__icon">${dayInfo.icon}</div>
      <div class="forecast-card__temps">${max}° <span>${min}°</span></div>
    `;

    els.forecastGrid.appendChild(card);
  });
}

// ============================================
// 8. SEARCH
// ============================================
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const city = input.value.trim();
  if (!city) return;

  hideError();
  setLoading(true);

  try {
    const { lat, lon, name } = await getCoordinates(city);
    await getWeatherByCoords(lat, lon, name);
  } catch (err) {
    showError(
      err.message === 'City not found'
        ? '❌ City not found. Try another name.'
        : '❌ Failed to fetch weather. Check your connection.'
    );
    content.hidden = true;
  } finally {
    skeleton.hidden = true;
  }
});

// ============================================
// 9. GEOLOCATION (📍 button)
// ============================================
// 1. navigator.geolocation.getCurrentPosition → lat/lon
// 2. Reverse geocode → city name via BigDataCloud (free, no key)
// 3. Fetch weather for those coords
// ============================================
geoBtn.addEventListener('click', () => {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }

  hideError();
  setLoading(true);

  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      try {
        const { latitude, longitude } = pos.coords;

        // Reverse geocode (city name from coordinates)
        let cityName = 'Your Location';
        try {
          const r = await fetch(
            `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=en`
          );
          const d = await r.json();
          if (d.city || d.locality) {
            cityName = `${d.city || d.locality}, ${d.countryName || ''}`.trim();
          }
        } catch { /* ignore reverse geocode failures */ }

        await getWeatherByCoords(latitude, longitude, cityName);
      } catch {
        showError('❌ Failed to fetch weather for your location.');
      } finally {
        skeleton.hidden = true;
      }
    },
    () => {
      showError('❌ Location access denied. Please allow location or search manually.');
      skeleton.hidden = true;
      content.hidden = true;
    }
  );
});

// ============================================
// 10. UNIT TOGGLE
// ============================================
unitToggle.addEventListener('click', () => {
  unit = unit === 'C' ? 'F' : 'C';
  unitLabel.textContent = `°${unit}`;
  if (weatherData) render();
});

// ============================================
// 11. INIT (default: Cairo)
// ============================================
(async function init() {
  setLoading(true);
  try {
    const { lat, lon, name } = await getCoordinates('Cairo');
    await getWeatherByCoords(lat, lon, name);
  } catch {
    showError('❌ Could not load initial weather.');
  } finally {
    skeleton.hidden = true;
  }
})();