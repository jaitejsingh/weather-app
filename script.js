'use strict';

const API_KEY  = 'deb4993b8d2bb494132008b04a0fb924';
const BASE_URL = 'https://api.openweathermap.org/data/2.5';

const dom = {
  body:          document.getElementById('app-body'),
  themeToggle:   document.getElementById('themeToggle'),
  themeIcon:     document.getElementById('themeIcon'),
  cityInput:     document.getElementById('cityInput'),
  searchBtn:     document.getElementById('searchBtn'),
  locationBtn:   document.getElementById('locationBtn'),
  recentChips:   document.getElementById('recentChips'),
  recentSection: document.getElementById('recentSearches'),
  loading:       document.getElementById('loading'),
  errorCard:     document.getElementById('errorCard'),
  errorText:     document.getElementById('errorText'),
  weatherCard:   document.getElementById('weatherCard'),
  emptyState:    document.getElementById('emptyState'),
  particles:     document.getElementById('particles'),

  // Weather card inner elements
  cityName:      document.getElementById('cityName'),
  countryName:   document.getElementById('countryName'),
  currentDate:   document.getElementById('currentDate'),
  currentTime:   document.getElementById('currentTime'),
  weatherIcon:   document.getElementById('weatherIcon'),
  iconGlow:      document.getElementById('iconGlow'),
  tempValue:     document.getElementById('tempValue'),
  btnCelsius:    document.getElementById('btnCelsius'),
  btnFahrenheit: document.getElementById('btnFahrenheit'),
  conditionText: document.getElementById('conditionText'),
  feelsLike:     document.getElementById('feelsLike'),
  humidity:      document.getElementById('humidity'),
  windSpeed:     document.getElementById('windSpeed'),
  visibility:    document.getElementById('visibility'),
  pressure:      document.getElementById('pressure'),
  forecastRow:   document.getElementById('forecastRow'),
};

const state = {
  tempC:        null,   
  feelsLikeC:   null,   
  unit:         'C',    
  isLight:      false,  
  recentSearches: [],   
  forecastData:   [],   
};

/**
 * Convert Celsius to Fahrenheit.
 * @param {number} c - Temperature in Celsius.
 * @returns {number}
 */
const toFahrenheit = (c) => Math.round(c * 9 / 5 + 32);

/**
 * Format a JS Date object to "Mon, 28 Feb 2026" style.
 * @param {Date} date
 * @returns {string}
 */
const formatDate = (date) =>
  date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Format a JS Date to "14:35" (24h) or "2:35 PM".
 * @param {Date} date
 * @returns {string}
 */
const formatTime = (date) =>
  date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

/**
 * Build the OpenWeatherMap icon URL.
 * @param {string} iconCode - e.g. "01d"
 * @returns {string}
 */
const iconUrl = (iconCode) => `https://openweathermap.org/img/wn/${iconCode}@2x.png`;

/**
 * Map OWM condition code to CSS body class name.
 * Full list: https://openweathermap.org/weather-conditions
 * @param {string} main - OWM 'main' condition string (e.g. "Rain")
 * @param {boolean} isNight
 * @returns {string}
 */
const conditionToClass = (main, isNight = false) => {
  const map = {
    Clear:       isNight ? 'weather-night' : 'weather-clear',
    Clouds:      'weather-clouds',
    Rain:        'weather-rain',
    Drizzle:     'weather-rain',
    Thunderstorm:'weather-thunder',
    Snow:        'weather-snow',
    Mist:        'weather-mist',
    Smoke:       'weather-mist',
    Haze:        'weather-mist',
    Dust:        'weather-mist',
    Fog:         'weather-mist',
    Sand:        'weather-mist',
    Ash:         'weather-mist',
    Squall:      'weather-rain',
    Tornado:     'weather-thunder',
  };
  return map[main] || 'weather-clear';
};

/**
 * Get short 3-letter day name from a timestamp + timezone offset.
 * @param {number} dt  - Unix timestamp (seconds)
 * @param {number} tz  - Timezone offset (seconds)
 * @returns {string}   - e.g. "Mon"
 */
const getDayName = (dt, tz) => {
  const utcMs    = dt * 1000;
  const localMs  = utcMs + tz * 1000;
  const date     = new Date(localMs);
  return date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
};

/**
 * Load recent searches from localStorage.
 */
const loadRecent = () => {
  try {
    const raw = localStorage.getItem('atmosphereRecent');
    state.recentSearches = raw ? JSON.parse(raw) : [];
  } catch {
    state.recentSearches = [];
  }
};

/**
 * Save a city to the recent-searches list (max 5 unique entries).
 * @param {string} city
 */
const saveRecent = (city) => {
  const capitalised = city.trim()
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');

  // Remove duplicate then prepend
  state.recentSearches = [
    capitalised,
    ...state.recentSearches.filter(c => c.toLowerCase() !== capitalised.toLowerCase()),
  ].slice(0, 5);

  try { localStorage.setItem('atmosphereRecent', JSON.stringify(state.recentSearches)); }
  catch { /* quota exceeded — silently skip */ }

  renderRecentChips();
};

/**
 * Render chip buttons for each recent search.
 */
const renderRecentChips = () => {
  const chips = state.recentSearches;

  if (!chips.length) {
    dom.recentSection.style.display = 'none';
    return;
  }

  dom.recentSection.style.display = 'flex';
  dom.recentChips.innerHTML = chips
    .map(city => `<button class="chip" data-city="${city}">${city}</button>`)
    .join('');

  // Attach click handlers to each chip
  dom.recentChips.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      dom.cityInput.value = chip.dataset.city;
      fetchWeather(chip.dataset.city);
    });
  });
};

/**
 * Show or hide the loading spinner.
 * @param {boolean} show
 */
const setLoading = (show) => {
  dom.loading.hidden      = !show;
  dom.weatherCard.hidden  =  show ? true : dom.weatherCard.hidden;
  dom.errorCard.hidden    =  true;
  dom.emptyState.hidden   =  show ? true : dom.emptyState.hidden;
};

/**
 * Display an error message.
 * @param {string} msg
 */
const showError = (msg) => {
  dom.errorCard.hidden   = false;
  dom.weatherCard.hidden = true;
  dom.loading.hidden     = true;
  dom.emptyState.hidden  = true;
  dom.errorText.textContent = msg;
};

/**
 * Show the weather card, hide error/empty states.
 */
const showWeatherCard = () => {
  dom.weatherCard.hidden  = false;
  dom.errorCard.hidden    = true;
  dom.loading.hidden      = true;
  dom.emptyState.hidden   = true;
};

/**
 * Update the body's weather class for background transition.
 * @param {string} weatherMain  - OWM 'main' condition
 * @param {string} iconCode     - OWM icon code (e.g. "01d")
 */
const updateBackground = (weatherMain, iconCode) => {
  const isNight = iconCode.endsWith('n');
  const cls     = conditionToClass(weatherMain, isNight);

  // Remove all existing weather-* classes
  dom.body.className = dom.body.className
    .split(' ')
    .filter(c => !c.startsWith('weather-'))
    .join(' ');

  dom.body.classList.add(cls);
};


let particleInterval = null;

/**
 * Spawn ambient weather particles based on condition class.
 * @param {string} conditionClass - e.g. "weather-rain"
 */
const spawnParticles = (conditionClass) => {
  // Clear existing particles and interval
  if (particleInterval) { clearInterval(particleInterval); particleInterval = null; }
  dom.particles.innerHTML = '';

  const config = {
    'weather-rain':    { count: 60, intervalMs: 120, duration: [0.6, 1.1] },
    'weather-snow':    { count: 40, intervalMs: 200, duration: [3.0, 6.0] },
    'weather-clear':   { count: 20, intervalMs: 400, duration: [4.0, 8.0] },
    'weather-thunder': { count: 35, intervalMs: 150, duration: [0.5, 0.9] },
  };

  const cfg = config[conditionClass];
  if (!cfg) return; // No particles for cloudy / mist

  /**
   * Create a single particle element.
   */
  const spawn = () => {
    const p  = document.createElement('div');
    p.className = 'particle';

    const left     = Math.random() * 100;          // % from left
    const [mn, mx] = cfg.duration;
    const dur      = mn + Math.random() * (mx - mn);
    const delay    = Math.random() * dur * 0.8;

    p.style.cssText = `
      left: ${left}%;
      top: -20px;
      animation-duration: ${dur}s;
      animation-delay: ${delay}s;
    `;
    dom.particles.appendChild(p);

    // Remove from DOM after animation completes to prevent accumulation
    setTimeout(() => p.remove(), (dur + delay) * 1000 + 200);
  };

  // Initial burst
  for (let i = 0; i < Math.floor(cfg.count * 0.5); i++) spawn();

  // Continuous spawn
  particleInterval = setInterval(() => {
    if (dom.particles.children.length < cfg.count) spawn();
  }, cfg.intervalMs);
};


let clockInterval = null;

/**
 * Start a live clock updating every second.
 */
const startClock = () => {
  if (clockInterval) clearInterval(clockInterval);
  const tick = () => {
    const now = new Date();
    dom.currentDate.textContent = formatDate(now);
    dom.currentTime.textContent = formatTime(now);
  };
  tick();
  clockInterval = setInterval(tick, 1000);
};

/**
 * Display temperature in the currently selected unit.
 */
const renderTemperature = () => {
  if (state.tempC === null) return;

  const displayTemp = state.unit === 'C' ? `${Math.round(state.tempC)}°` : `${toFahrenheit(state.tempC)}°`;
  const feelsDisplay = state.unit === 'C'
    ? `${Math.round(state.feelsLikeC)}°C`
    : `${toFahrenheit(state.feelsLikeC)}°F`;

  dom.tempValue.textContent  = displayTemp;
  dom.feelsLike.textContent  = `Feels like ${feelsDisplay}`;

  // Also update forecast temperatures if present
  document.querySelectorAll('.forecast-day').forEach((el) => {
    const rawHigh = parseFloat(el.dataset.highC);
    const rawLow  = parseFloat(el.dataset.lowC);
    const highEl  = el.querySelector('.forecast-day__high');
    const lowEl   = el.querySelector('.forecast-day__low');

    if (!isNaN(rawHigh)) {
      highEl.textContent = state.unit === 'C' ? `${Math.round(rawHigh)}°` : `${toFahrenheit(rawHigh)}°`;
    }
    if (!isNaN(rawLow)) {
      lowEl.textContent = state.unit === 'C' ? `${Math.round(rawLow)}°` : `${toFahrenheit(rawLow)}°`;
    }
  });
};

/**
 * Populate the weather card with data from the current-weather API.
 * @param {object} data - Parsed JSON from OWM /weather endpoint
 */
const renderCurrentWeather = (data) => {
  const { name, sys, weather, main, wind, visibility: vis } = data;
  const condition = weather[0];

  // Location
  dom.cityName.textContent    = name;
  dom.countryName.textContent = sys.country ? `${sys.country}` : '';

  // Icon
  dom.weatherIcon.src = iconUrl(condition.icon);
  dom.weatherIcon.alt = condition.description;

  // Update glow colour based on condition
  const glowMap = {
    Clear:        'rgba(255, 220, 100, 0.25)',
    Clouds:       'rgba(160, 175, 200, 0.20)',
    Rain:         'rgba(80, 140, 220, 0.25)',
    Drizzle:      'rgba(80, 140, 220, 0.20)',
    Thunderstorm: 'rgba(180, 100, 255, 0.25)',
    Snow:         'rgba(200, 220, 255, 0.25)',
  };
  const glowCol = glowMap[condition.main] || 'rgba(126, 184, 255, 0.18)';
  dom.iconGlow.style.background = `radial-gradient(circle, ${glowCol} 0%, transparent 70%)`;

  // Temperatures
  state.tempC      = main.temp;
  state.feelsLikeC = main.feels_like;

  // Condition description
  dom.conditionText.textContent = condition.description
    .split(' ')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  // Stats
  dom.humidity.textContent  = `${main.humidity}%`;
  dom.windSpeed.textContent = `${(wind.speed * 3.6).toFixed(1)} km/h`;  // m/s → km/h
  dom.visibility.textContent = vis ? `${(vis / 1000).toFixed(1)} km` : '—';
  dom.pressure.textContent   = `${main.pressure} hPa`;

  renderTemperature();
};

/**
 * Render the 5-day forecast strip.
 * @param {object} forecastData - Parsed JSON from OWM /forecast endpoint
 * @param {number} timezone     - City timezone offset in seconds
 */
const renderForecast = (forecastData, timezone) => {
  dom.forecastRow.innerHTML = '';

  /**
   * OWM /forecast returns data every 3 hours. We pick the midday entry
   * (or closest to 12:00 local time) for each of the next 5 days.
   */
  const today = new Date();
  const todayStr = today.toDateString();

  // Group entries by local day
  const byDay = {};
  forecastData.list.forEach((item) => {
    const localMs  = item.dt * 1000 + timezone * 1000;
    const localDate = new Date(localMs);
    const dayKey    = localDate.toDateString(); // unique string per day

    // Skip today
    if (dayKey === todayStr) return;

    if (!byDay[dayKey]) byDay[dayKey] = [];
    byDay[dayKey].push(item);
  });

  // Take first 5 days
  const days = Object.entries(byDay).slice(0, 5);

  days.forEach(([dayStr, items]) => {
    // Pick midday entry (or first available)
    const midday = items.find(i => {
      const localMs = i.dt * 1000 + timezone * 1000;
      return new Date(localMs).getUTCHours() === 12;
    }) || items[0];

    const highC = Math.max(...items.map(i => i.main.temp_max));
    const lowC  = Math.min(...items.map(i => i.main.temp_min));
    const icon  = midday.weather[0].icon;
    const name  = getDayName(midday.dt, timezone);

    const displayHigh = state.unit === 'C' ? `${Math.round(highC)}°` : `${toFahrenheit(highC)}°`;
    const displayLow  = state.unit === 'C' ? `${Math.round(lowC)}°` : `${toFahrenheit(lowC)}°`;

    const el = document.createElement('div');
    el.className        = 'forecast-day';
    el.dataset.highC    = highC;
    el.dataset.lowC     = lowC;
    el.innerHTML = `
      <span class="forecast-day__name">${name}</span>
      <img class="forecast-day__icon" src="${iconUrl(icon)}" alt="${midday.weather[0].description}" />
      <span class="forecast-day__high">${displayHigh}</span>
      <span class="forecast-day__low">${displayLow}</span>
    `;
    dom.forecastRow.appendChild(el);
  });
};

/**
 * Fetch current weather + 5-day forecast for a city.
 * @param {string} city - City name (e.g. "London")
 */
const fetchWeather = async (city) => {
  if (!city.trim()) return;

  setLoading(true);

  try {
    // Parallel fetch of current weather + forecast
    const [weatherRes, forecastRes] = await Promise.all([
      fetch(`${BASE_URL}/weather?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`),
      fetch(`${BASE_URL}/forecast?q=${encodeURIComponent(city)}&units=metric&appid=${API_KEY}`),
    ]);

    // Handle HTTP errors (e.g. 404 city not found, 401 invalid key)
    if (!weatherRes.ok) {
      if (weatherRes.status === 404) throw new Error('City not found. Please check the spelling and try again.');
      if (weatherRes.status === 401) throw new Error('Invalid API key. Please add your OpenWeatherMap key in script.js.');
      throw new Error(`Error ${weatherRes.status}: Unable to fetch weather data.`);
    }

    const weatherData  = await weatherRes.json();
    const forecastData = forecastRes.ok ? await forecastRes.json() : null;

    // Update background + particles
    const condClass = conditionToClass(weatherData.weather[0].main, weatherData.weather[0].icon.endsWith('n'));
    updateBackground(weatherData.weather[0].main, weatherData.weather[0].icon);
    spawnParticles(condClass);

    // Render UI
    renderCurrentWeather(weatherData);
    if (forecastData) renderForecast(forecastData, weatherData.timezone);

    startClock();
    showWeatherCard();
    saveRecent(city);

  } catch (err) {
    showError(err.message || 'Something went wrong. Please try again.');
  }
};

/**
 * Fetch weather by geographic coordinates (latitude / longitude).
 * @param {number} lat
 * @param {number} lon
 */
const fetchWeatherByCoords = async (lat, lon) => {
  setLoading(true);

  try {
    const [weatherRes, forecastRes] = await Promise.all([
      fetch(`${BASE_URL}/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`),
      fetch(`${BASE_URL}/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`),
    ]);

    if (!weatherRes.ok) {
      if (weatherRes.status === 401) throw new Error('Invalid API key. Please add your OpenWeatherMap key in script.js.');
      throw new Error('Unable to fetch weather for your location.');
    }

    const weatherData  = await weatherRes.json();
    const forecastData = forecastRes.ok ? await forecastRes.json() : null;

    // Update search input to reflect detected city
    dom.cityInput.value = weatherData.name;

    const condClass = conditionToClass(weatherData.weather[0].main, weatherData.weather[0].icon.endsWith('n'));
    updateBackground(weatherData.weather[0].main, weatherData.weather[0].icon);
    spawnParticles(condClass);

    renderCurrentWeather(weatherData);
    if (forecastData) renderForecast(forecastData, weatherData.timezone);

    startClock();
    showWeatherCard();
    saveRecent(weatherData.name);

  } catch (err) {
    showError(err.message || 'Could not detect location. Please search manually.');
  }
};

/**
 * Prompt the browser for the user's geolocation.
 */
const detectLocation = () => {
  if (!navigator.geolocation) {
    showError('Geolocation is not supported by your browser.');
    return;
  }

  setLoading(true);

  navigator.geolocation.getCurrentPosition(
    (pos) => fetchWeatherByCoords(pos.coords.latitude, pos.coords.longitude),
    () => {
      setLoading(false);
      showError('Location access denied. Please search for a city manually.');
    },
    { timeout: 10000 }
  );
};

/**
 * Load saved theme from localStorage (default: dark).
 */
const loadTheme = () => {
  try {
    state.isLight = localStorage.getItem('atmosphereTheme') === 'light';
  } catch { state.isLight = false; }
  applyTheme();
};

/**
 * Apply the current theme state to the DOM.
 */
const applyTheme = () => {
  if (state.isLight) {
    dom.body.classList.add('light-mode');
    dom.themeIcon.textContent = '🌙';
  } else {
    dom.body.classList.remove('light-mode');
    dom.themeIcon.textContent = '☀️';
  }
};

/**
 * Toggle between dark and light modes.
 */
const toggleTheme = () => {
  state.isLight = !state.isLight;
  applyTheme();
  try { localStorage.setItem('atmosphereTheme', state.isLight ? 'light' : 'dark'); }
  catch { /* ignore */ }
};

// Search button click
dom.searchBtn.addEventListener('click', () => fetchWeather(dom.cityInput.value));

// Enter key in input
dom.cityInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') fetchWeather(dom.cityInput.value);
});

// Location detection button
dom.locationBtn.addEventListener('click', detectLocation);

// Theme toggle
dom.themeToggle.addEventListener('click', toggleTheme);

// Temperature unit buttons
dom.btnCelsius.addEventListener('click', () => {
  if (state.unit === 'C') return;
  state.unit = 'C';
  dom.btnCelsius.classList.add('active');
  dom.btnFahrenheit.classList.remove('active');
  renderTemperature();
});

dom.btnFahrenheit.addEventListener('click', () => {
  if (state.unit === 'F') return;
  state.unit = 'F';
  dom.btnFahrenheit.classList.add('active');
  dom.btnCelsius.classList.remove('active');
  renderTemperature();
});

/**
 * Boot sequence: load persisted prefs, render recent chips.
 */
const init = () => {
  loadTheme();
  loadRecent();
  renderRecentChips();

  // Show empty state on start
  dom.emptyState.hidden  = false;
  dom.weatherCard.hidden = true;
  dom.errorCard.hidden   = true;
  dom.loading.hidden     = true;
};

// Kick off the app
init();