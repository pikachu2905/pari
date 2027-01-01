/* ==========================================================================
   TripWise — Dynamic DOM Rendering Module
   All views, cards, skeletons, empty/error states, modals, and toasts
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.render = (() => {
  const {
    escapeHtml,
    getWeatherInfo,
    getCurrencyForCountry,
    formatTemp,
    formatCurrency,
    formatNumber,
    formatCoords,
    formatLocalTime,
    formatDayName,
    formatShortDate,
    formatSunTime,
    formatTime12h,
    timeToMinutes,
    detectAllOverlaps,
    computeBudgetStats,
    getWeatherSuggestions,
    getTodayIso,
  } = TripWise.utils;

  const { ui, weather: weatherIcon } = TripWise.icons;
  const {
    ACTIVITY_CATEGORIES,
    BUDGET_GROUPS,
    BUDGET_GROUP_COLORS,
    POPULAR_DESTINATIONS,
  } = TripWise.config;

  function stateObj() {
    return TripWise.state.data;
  }

  /* ------------------------------------------------------------------------
     Shared Helpers
     ------------------------------------------------------------------------ */
  function buildCurrencyOptions(selectedCode) {
    const currencies = stateObj().currencies;
    return Object.keys(currencies)
      .sort()
      .map((code) => {
        const sel = code === selectedCode ? ' selected' : '';
        return `<option value="${escapeHtml(code)}"${sel}>${escapeHtml(code)} — ${escapeHtml(currencies[code])}</option>`;
      })
      .join('');
  }

  function renderEmptyState({ icon = 'compass', title, desc, actionsHtml = '' }) {
    return `
      <div class="state-panel">
        <div class="state-icon">${ui[icon] ? ui[icon](22) : ui.compass(22)}</div>
        <div class="state-title">${escapeHtml(title)}</div>
        <p class="state-desc">${escapeHtml(desc)}</p>
        ${actionsHtml ? `<div class="flex-row mt-2" style="justify-content:center;">${actionsHtml}</div>` : ''}
      </div>
    `;
  }

  function renderErrorState({ title = 'Something went wrong', desc, retryAction = '', retryAttr = '' }) {
    return `
      <div class="state-panel is-error" role="alert">
        <div class="state-icon">${ui.alert(22)}</div>
        <div class="state-title">${escapeHtml(title)}</div>
        <p class="state-desc">${escapeHtml(desc)}</p>
        ${
          retryAction
            ? `<button type="button" class="btn btn-secondary btn-sm mt-2" data-action="${escapeHtml(retryAction)}" ${retryAttr}>${ui.refresh(14)} Retry</button>`
            : ''
        }
      </div>
    `;
  }

  function renderWeatherSkeleton() {
    return `
      <div class="card">
        <div class="skel-title skeleton"></div>
        <div class="skel-box skeleton mb-3"></div>
        <div class="grid-3">
          <div class="skel-line skeleton" style="height:48px;"></div>
          <div class="skel-line skeleton" style="height:48px;"></div>
          <div class="skel-line skeleton" style="height:48px;"></div>
        </div>
        <p class="text-sm text-muted mt-3">Loading weather information...</p>
      </div>
    `;
  }

  function renderForecastSkeleton() {
    return `
      <div class="forecast-strip">
        ${Array.from({ length: 7 })
          .map(() => `<div class="forecast-card"><div class="skeleton" style="width:60px;height:14px;"></div><div class="skeleton" style="width:32px;height:32px;border-radius:50%;"></div><div class="skeleton" style="width:48px;height:14px;"></div></div>`)
          .join('')}
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Chrome: Header, Sidebar, Theme
     ------------------------------------------------------------------------ */
  function updateThemeUI() {
    const theme = stateObj().theme;
    document.documentElement.setAttribute('data-theme', theme);
    const moon = document.getElementById('theme-icon-moon');
    const sun = document.getElementById('theme-icon-sun');
    if (moon && sun) {
      moon.toggleAttribute('hidden', theme === 'dark');
      sun.toggleAttribute('hidden', theme !== 'dark');
    }
  }

  function updateHeaderAndSidebar() {
    const s = stateObj();
    const tripCount = s.trips.length;

    const headerCount = document.getElementById('header-trips-count');
    const sidebarCount = document.getElementById('sidebar-trips-count');
    if (headerCount) headerCount.textContent = String(tripCount);
    if (sidebarCount) sidebarCount.textContent = String(tripCount);

    // Selected destination pill
    const destPill = document.getElementById('selected-dest-pill');
    if (destPill) {
      if (s.selectedDestination) {
        destPill.hidden = false;
        destPill.innerHTML = `${ui.pin(13)} <span>${escapeHtml(s.selectedDestination.name)}</span>`;
      } else {
        destPill.hidden = true;
      }
    }

    // Global loading indicator
    const loadingPill = document.getElementById('global-loading-pill');
    const loadingText = document.getElementById('global-loading-text');
    const isLoading = TripWise.state.isGlobalLoading();
    if (loadingPill) {
      loadingPill.hidden = !isLoading;
      if (isLoading && loadingText) {
        if (s.loading.weather) loadingText.textContent = 'Loading weather...';
        else if (s.loading.currency || s.compare.exchangeLoading) loadingText.textContent = 'Calculating rate...';
        else if (s.loading.headerSearch || s.loading.pageSearch) loadingText.textContent = 'Searching...';
        else loadingText.textContent = 'Syncing...';
      }
    }

    // Active nav highlight across sidebar + bottom nav
    document.querySelectorAll('[data-nav]').forEach((el) => {
      if (el.classList.contains('brand')) return;
      const isActive = el.dataset.nav === s.currentView;
      el.classList.toggle('active', isActive);
      if (isActive) el.setAttribute('aria-current', 'page');
      else el.removeAttribute('aria-current');
    });

    // Sidebar active trip mini card
    const miniCard = document.getElementById('sidebar-active-trip-card');
    if (miniCard) {
      const trip = TripWise.state.getActiveTrip();
      if (trip) {
        const stats = computeBudgetStats(trip);
        miniCard.innerHTML = `
          <div class="active-trip-mini">
            <span class="active-trip-mini-label">Active Trip</span>
            <div class="active-trip-mini-title">${escapeHtml(trip.name)}</div>
            <div class="active-trip-mini-meta">${escapeHtml(formatShortDate(trip.startDate))} · ${trip.activities.length} activities</div>
            <div class="progress-track" style="height:6px;">
              <div class="progress-fill ${stats.percentUsed > 100 ? 'over' : stats.percentUsed >= 80 ? 'warn' : ''}" style="width:${Math.min(100, stats.percentUsed)}%;"></div>
            </div>
            <div class="flex-between text-xs text-muted tabular">
              <span>${escapeHtml(formatCurrency(stats.spent, trip.budgetCurrency))}</span>
              <span>of ${escapeHtml(formatCurrency(stats.totalBudget, trip.budgetCurrency))}</span>
            </div>
            <button type="button" class="btn btn-soft btn-sm mt-2" data-nav="itinerary">Open Itinerary</button>
          </div>
        `;
      } else {
        miniCard.innerHTML = `
          <div class="active-trip-mini">
            <span class="active-trip-mini-label">No Active Trip</span>
            <p class="text-xs text-muted">Start planning your itinerary and tracking expenses.</p>
            <button type="button" class="btn btn-primary btn-sm mt-2" data-action="open-trip-modal">${ui.plus(14)} New Trip</button>
          </div>
        `;
      }
    }
  }

  function renderHeaderSearchDropdown() {
    const s = stateObj();
    const dropdown = document.getElementById('header-search-dropdown');
    const input = document.getElementById('global-search-input');
    if (!dropdown || !input) return;

    const shouldShow = s.headerDropdownOpen && s.headerSearchQuery.trim().length > 0;
    dropdown.hidden = !shouldShow;
    input.setAttribute('aria-expanded', String(shouldShow));
    if (!shouldShow) return;

    if (s.loading.headerSearch) {
      dropdown.innerHTML = `<div class="search-dropdown-item" style="justify-content:center;color:var(--text-muted);"><span class="spinner"></span> Searching destinations...</div>`;
      return;
    }
    if (s.errors.headerSearch) {
      dropdown.innerHTML = `<div class="alert alert-danger" style="margin:4px;">${ui.alert(15)}<div class="alert-content">${escapeHtml(s.errors.headerSearch)}</div></div>`;
      return;
    }
    if (s.headerSearchQuery.trim().length < TripWise.config.MIN_SEARCH_LENGTH) {
      dropdown.innerHTML = `<div class="search-dropdown-item" style="color:var(--text-muted);">Type at least 2 characters to search cities...</div>`;
      return;
    }
    if (!s.headerSearchResults.length) {
      dropdown.innerHTML = `<div class="search-dropdown-item" style="color:var(--text-muted);">No destinations found for "${escapeHtml(s.headerSearchQuery.trim())}".</div>`;
      return;
    }

    dropdown.innerHTML = s.headerSearchResults
      .map(
        (d, idx) => `
          <button
            type="button"
            class="search-dropdown-item"
            role="option"
            data-action="select-header-destination"
            data-index="${idx}"
            data-dest-id="${escapeHtml(d.id)}"
          >
            <div>
              <div class="search-dropdown-title">${escapeHtml(d.name)}</div>
              <div class="search-dropdown-meta">${escapeHtml([d.region, d.country].filter(Boolean).join(', '))}</div>
            </div>
            <span class="search-dropdown-badge">${escapeHtml(d.countryCode || d.timezone.split('/')[0])}</span>
          </button>
        `
      )
      .join('');
  }

  /* ------------------------------------------------------------------------
     Shared Widget: Currency Converter
     ------------------------------------------------------------------------ */
  function renderCurrencyWidget(compact = false) {
    const s = stateObj();
    const { amount, from, to } = s.currencyForm;
    const errs = s.currencyErrors || {};
    const res = s.currencyResult;

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${ui.wallet(17)} Currency Converter</h3>
            <p class="card-subtitle">Live rates powered by Frankfurter API</p>
          </div>
          ${res ? `<span class="badge badge-success">Updated ${escapeHtml(res.date)}</span>` : ''}
        </div>

        <form id="currency-converter-form" novalidate>
          <div class="form-group mb-3">
            <label for="currency-amount-input" class="form-label">Travel Budget Amount</label>
            <input
              type="number"
              step="any"
              min="0"
              id="currency-amount-input"
              name="amount"
              class="form-control tabular ${errs.amount ? 'is-invalid' : ''}"
              placeholder="e.g., 100000"
              value="${escapeHtml(amount)}"
            >
            ${errs.amount ? `<span class="form-error">${escapeHtml(errs.amount)}</span>` : ''}
          </div>

          <div class="currency-row">
            <div class="form-group">
              <label for="currency-from-select" class="form-label">From</label>
              <select id="currency-from-select" name="from" class="form-control ${errs.from ? 'is-invalid' : ''}">
                <option value="">Select currency</option>
                ${buildCurrencyOptions(from)}
              </select>
              ${errs.from ? `<span class="form-error">${escapeHtml(errs.from)}</span>` : ''}
            </div>

            <button type="button" class="icon-btn currency-swap-btn" data-action="swap-currencies" title="Swap currencies" aria-label="Swap source and target currencies" style="margin-bottom:2px;border:1px solid var(--border);">
              ${ui.swap(15)}
            </button>

            <div class="form-group">
              <label for="currency-to-select" class="form-label">To</label>
              <select id="currency-to-select" name="to" class="form-control ${errs.to ? 'is-invalid' : ''}">
                <option value="">Select currency</option>
                ${buildCurrencyOptions(to)}
              </select>
              ${errs.to ? `<span class="form-error">${escapeHtml(errs.to)}</span>` : ''}
            </div>
          </div>

          <div class="flex-row mt-3">
            <button type="submit" class="btn btn-primary" ${s.loading.currency ? 'disabled' : ''}>
              ${s.loading.currency ? '<span class="spinner"></span> Calculating exchange rate...' : 'Convert Currency'}
            </button>
          </div>
        </form>

        ${
          s.errors.currency
            ? `<div class="alert alert-danger mt-3" role="alert">
                ${ui.alert(16)}
                <div class="alert-content">
                  <div class="alert-title">Currency conversion failed</div>
                  <div>${escapeHtml(s.errors.currency)}</div>
                  <button type="button" class="btn btn-secondary btn-sm mt-2" data-action="retry-currency">${ui.refresh(13)} Retry</button>
                </div>
              </div>`
            : ''
        }

        ${
          res && !s.errors.currency
            ? `<div class="currency-result-box">
                <div class="text-xs text-muted fw-bold">${escapeHtml(formatCurrency(res.amount, res.from))} equals</div>
                <div class="currency-converted-value">${escapeHtml(formatCurrency(res.converted, res.to))}</div>
                <div class="currency-rate-meta tabular">
                  1 ${escapeHtml(res.from)} = ${res.rate.toFixed(4)} ${escapeHtml(res.to)}
                  · 1 ${escapeHtml(res.to)} = ${(1 / res.rate).toFixed(4)} ${escapeHtml(res.from)}
                </div>
                ${
                  !compact
                    ? `<div class="text-xs text-muted mt-2">Rate date: ${escapeHtml(res.date)} · Fetched ${escapeHtml(new Date(res.fetchedAt).toLocaleTimeString())}</div>`
                    : ''
                }
              </div>`
            : ''
        }
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     View 1: Dashboard
     ------------------------------------------------------------------------ */
  function renderDashboard() {
    const s = stateObj();
    const dest = s.selectedDestination;
    const trip = TripWise.state.getActiveTrip();

    // No destination selected yet -> Welcome Hero + Quick Picks + Saved Overview
    if (!dest) {
      const favHtml = s.favourites.length
        ? `<div class="card mt-3">
            <div class="card-header"><h3 class="card-title">${ui.heart(16, true)} Favourite Destinations</h3></div>
            <div class="popular-chips">
              ${s.favourites
                .map(
                  (f) => `<button type="button" class="chip-btn" data-action="select-saved-dest" data-dest-id="${escapeHtml(f.id)}" data-source="favourites">${escapeHtml(f.name)} <span class="chip-meta">${escapeHtml(f.country)}</span></button>`
                )
                .join('')}
            </div>
          </div>`
        : '';

      return `
        <section class="welcome-hero">
          <h1>Plan smarter trips with live weather, currency & day-wise itineraries.</h1>
          <p>Search any city in the world to check real-time forecasts, convert your travel budget, compare destinations side by side, and organize conflict-free itineraries — saved automatically in your browser.</p>
          <div class="welcome-hero-actions">
            <button type="button" class="btn btn-lg btn-hero-primary" data-nav="search">${ui.search(16)} Explore Destinations</button>
            <button type="button" class="btn btn-lg btn-hero-ghost" data-action="load-sample-trip">${ui.spark(16)} Load Sample Paris Trip</button>
            <button type="button" class="btn btn-lg btn-hero-ghost" data-action="open-trip-modal">${ui.plus(16)} Create New Trip</button>
          </div>
        </section>

        <div class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">${ui.compass(18)} Popular Destinations</h2>
              <p class="card-subtitle">Click a city to load live Open-Meteo weather, local time & currency defaults</p>
            </div>
          </div>
          <div class="popular-chips">
            ${POPULAR_DESTINATIONS.map(
              (d) => `<button type="button" class="chip-btn" data-action="select-popular-dest" data-dest-id="${escapeHtml(d.id)}">${ui.pin(14)} ${escapeHtml(d.name)} <span class="chip-meta">${escapeHtml(d.country)}</span></button>`
            ).join('')}
          </div>
        </div>

        ${favHtml}

        <div class="grid-2 mt-4">
          ${renderCurrencyWidget(true)}
          <div class="card">
            <div class="card-header">
              <h3 class="card-title">${ui.calendar(17)} Saved Trips Snapshot</h3>
              <button type="button" class="btn btn-ghost btn-sm" data-nav="trips">View All</button>
            </div>
            ${
              s.trips.length
                ? `<div class="stack-sm">
                    ${s.trips
                      .slice(0, 3)
                      .map((t) => {
                        const stats = computeBudgetStats(t);
                        return `
                          <div class="meta-tile flex-between">
                            <div>
                              <div class="fw-bold">${escapeHtml(t.name)}</div>
                              <div class="text-xs text-muted">${escapeHtml(formatShortDate(t.startDate))} – ${escapeHtml(formatShortDate(t.endDate))} · ${t.activities.length} activities</div>
                            </div>
                            <button type="button" class="btn btn-soft btn-sm" data-action="open-trip" data-trip-id="${escapeHtml(t.id)}">Open</button>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>`
                : renderEmptyState({
                    icon: 'calendar',
                    title: 'You have not created any trips yet',
                    desc: 'Create a custom trip or load the sample Paris 5-day getaway to explore itineraries and budgets.',
                    actionsHtml: `<button type="button" class="btn btn-primary btn-sm" data-action="open-trip-modal">${ui.plus(14)} New Trip</button>`,
                  })
            }
          </div>
        </div>
      `;
    }

    // Selected Destination Dashboard
    const isFav = TripWise.state.isFavourite(dest.id);
    const local = formatLocalTime(dest.timezone);
    const unit = s.settings.tempUnit;
    const w = s.weather;

    let weatherCardHtml = '';
    let forecastHtml = '';
    let suggestionsHtml = '';

    if (s.loading.weather) {
      weatherCardHtml = renderWeatherSkeleton();
      forecastHtml = renderForecastSkeleton();
    } else if (s.errors.weather) {
      weatherCardHtml = renderErrorState({
        title: 'Weather information could not be loaded',
        desc: s.errors.weather,
        retryAction: 'retry-weather',
      });
      forecastHtml = renderErrorState({
        title: 'Forecast unavailable',
        desc: 'Retry loading weather data to view the 7-day forecast.',
        retryAction: 'retry-weather',
      });
    } else if (w) {
      const info = getWeatherInfo(w.current.weatherCode, w.current.isDay);
      const tips = getWeatherSuggestions(w);
      weatherCardHtml = `
        <div class="weather-hero weather-${info.condition}">
          <div class="weather-hero-top">
            <div>
              <div class="weather-temp-block">
                <span class="weather-temp">${escapeHtml(formatTemp(w.current.temperature, unit))}</span>
              </div>
              <div class="weather-cond">${escapeHtml(info.label)}</div>
              <div class="weather-sub">Today: High ${escapeHtml(formatTemp(w.daily[0]?.tempMax, unit))} · Low ${escapeHtml(formatTemp(w.daily[0]?.tempMin, unit))}</div>
            </div>
            <div class="weather-hero-icon">${weatherIcon(info.icon, 58)}</div>
          </div>

          <div class="weather-metrics-grid">
            <div class="weather-metric">
              <div class="weather-metric-label">Wind Speed</div>
              <div class="weather-metric-value">${escapeHtml(w.current.windSpeed)} km/h</div>
            </div>
            <div class="weather-metric">
              <div class="weather-metric-label">Humidity</div>
              <div class="weather-metric-value">${escapeHtml(w.current.humidity)}%</div>
            </div>
            <div class="weather-metric">
              <div class="weather-metric-label">Rain Chance</div>
              <div class="weather-metric-value">${escapeHtml(w.current.rainProbability)}%</div>
            </div>
            <div class="weather-metric">
              <div class="weather-metric-label">Sunrise</div>
              <div class="weather-metric-value">${escapeHtml(formatSunTime(w.current.sunrise))}</div>
            </div>
            <div class="weather-metric">
              <div class="weather-metric-label">Sunset</div>
              <div class="weather-metric-value">${escapeHtml(formatSunTime(w.current.sunset))}</div>
            </div>
            <div class="weather-metric">
              <div class="weather-metric-label">Local Currency</div>
              <div class="weather-metric-value">${escapeHtml(getCurrencyForCountry(dest.countryCode))}</div>
            </div>
          </div>
        </div>
      `;

      forecastHtml = `
        <div class="forecast-strip">
          ${w.daily
            .map((day, idx) => {
              const dInfo = getWeatherInfo(day.weatherCode, 1);
              return `
                <article class="forecast-card ${idx === 0 ? 'is-today' : ''}">
                  <div class="forecast-day">${idx === 0 ? 'Today' : escapeHtml(formatDayName(day.date).slice(0, 3))}</div>
                  <div class="forecast-date">${escapeHtml(formatShortDate(day.date).split(',').slice(1).join('').trim() || day.date.slice(5))}</div>
                  <div class="forecast-icon">${weatherIcon(dInfo.icon, 30)}</div>
                  <div class="forecast-cond">${escapeHtml(dInfo.label)}</div>
                  <div class="forecast-temps">
                    <span class="forecast-max">${escapeHtml(formatTemp(day.tempMax, unit, false))}</span>
                    <span class="forecast-min">${escapeHtml(formatTemp(day.tempMin, unit, false))}</span>
                  </div>
                  <div class="forecast-rain">${ui.droplet(11)} ${escapeHtml(day.rainProbability)}%</div>
                </article>
              `;
            })
            .join('')}
        </div>
      `;

      suggestionsHtml = `
        <div class="card mt-3">
          <div class="card-header" style="margin-bottom:10px;">
            <h3 class="card-title">${ui.spark(16)} Weather-Based Travel Tips</h3>
          </div>
          <div class="suggestion-list">
            ${tips.map((t) => `<div class="suggestion-item"><span class="suggestion-dot"></span><span>${escapeHtml(t)}</span></div>`).join('')}
          </div>
        </div>
      `;
    }

    // Active trip itinerary preview
    const upcomingHtml = trip
      ? (() => {
          const stats = computeBudgetStats(trip);
          const sorted = [...trip.activities]
            .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
            .slice(0, 4);
          return `
            <div class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">${ui.calendar(17)} Upcoming Itinerary & Budget</h3>
                  <p class="card-subtitle">${escapeHtml(trip.name)} · ${escapeHtml(formatShortDate(trip.startDate))} – ${escapeHtml(formatShortDate(trip.endDate))}</p>
                </div>
                <button type="button" class="btn btn-soft btn-sm" data-nav="itinerary">Manage</button>
              </div>
              <div class="grid-2 mb-3">
                <div class="stat-card">
                  <div class="stat-label">Spent / Total Budget</div>
                  <div class="stat-value ${stats.remaining < 0 ? 'is-over' : ''}" style="font-size:1.1rem;">${escapeHtml(formatCurrency(stats.spent, trip.budgetCurrency))} <span class="text-muted text-xs">/ ${escapeHtml(formatCurrency(stats.totalBudget, trip.budgetCurrency))}</span></div>
                </div>
                <div class="stat-card">
                  <div class="stat-label">Remaining</div>
                  <div class="stat-value ${stats.remaining < 0 ? 'is-over' : 'is-good'}" style="font-size:1.1rem;">${escapeHtml(formatCurrency(stats.remaining, trip.budgetCurrency))}</div>
                </div>
              </div>
              <div class="progress-track mb-3">
                <div class="progress-fill ${stats.percentUsed > 100 ? 'over' : stats.percentUsed >= 80 ? 'warn' : ''}" style="width:${Math.min(100, stats.percentUsed)}%;"></div>
              </div>
              ${
                sorted.length
                  ? `<div class="stack-sm">
                      ${sorted
                        .map(
                          (a) => `
                            <div class="meta-tile flex-between">
                              <div>
                                <div class="fw-bold text-sm">${escapeHtml(a.title)}</div>
                                <div class="text-xs text-muted">${escapeHtml(formatShortDate(a.date))} · ${escapeHtml(formatTime12h(a.startTime))} · ${escapeHtml(a.category)}</div>
                              </div>
                              <span class="fw-bold text-sm tabular">${escapeHtml(formatCurrency(a.cost, trip.budgetCurrency))}</span>
                            </div>
                          `
                        )
                        .join('')}
                    </div>`
                  : `<p class="text-sm text-muted">No activities added yet. Click Manage to start building your day-wise schedule.</p>`
              }
            </div>
          `;
        })()
      : `<div class="card">
          <div class="card-header"><h3 class="card-title">${ui.calendar(17)} Start a Trip for ${escapeHtml(dest.name)}</h3></div>
          ${renderEmptyState({
            icon: 'calendar',
            title: 'No active trip selected',
            desc: `Save ${dest.name} into a new trip to build a day-wise itinerary and track your travel budget.`,
            actionsHtml: `
              <button type="button" class="btn btn-primary btn-sm" data-action="create-trip-for-dest">${ui.plus(14)} Create Trip for ${escapeHtml(dest.name)}</button>
              <button type="button" class="btn btn-secondary btn-sm" data-action="load-sample-trip">Load Sample Paris Trip</button>
            `,
          })}
        </div>`;

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(dest.name)}${dest.country ? `, ${escapeHtml(dest.country)}` : ''}</h1>
          <p class="page-subtitle">${escapeHtml([dest.region, dest.timezone].filter(Boolean).join(' · '))}</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary btn-sm ${isFav ? 'fav-active' : ''}" data-action="toggle-favourite" data-dest-id="${escapeHtml(dest.id)}" aria-pressed="${isFav}">
            ${ui.heart(15, isFav)} ${isFav ? 'Saved' : 'Favourite'}
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="compare-with-current">
            ${ui.compare(15)} Compare
          </button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="add-current-dest-to-trip">
            ${ui.plus(15)} ${trip ? 'Add to Active Trip' : 'Create Trip'}
          </button>
          <button type="button" class="btn btn-soft btn-sm" data-action="retry-weather">
            ${ui.refresh(14)} Refresh Weather
          </button>
        </div>
      </div>

      <div class="dashboard-main-grid">
        <div>
          ${weatherCardHtml}
        </div>
        <div>
          <div class="card">
            <div class="card-header" style="margin-bottom:10px;">
              <h3 class="card-title">${ui.globe(17)} Destination Details</h3>
            </div>
            <div class="live-clock-banner">
              <div>
                <div class="live-clock-label">Local Time (${escapeHtml(dest.timezone)})</div>
                <div class="text-xs text-muted" data-live-date="${escapeHtml(dest.timezone)}">${escapeHtml(local.date)}</div>
              </div>
              <div class="live-clock-time" data-live-clock="${escapeHtml(dest.timezone)}">${escapeHtml(local.time)}</div>
            </div>
            <div class="dest-meta-grid">
              <div class="meta-tile">
                <div class="meta-label">Country</div>
                <div class="meta-value">${escapeHtml(dest.country || '—')}</div>
              </div>
              <div class="meta-tile">
                <div class="meta-label">Region</div>
                <div class="meta-value">${escapeHtml(dest.region || '—')}</div>
              </div>
              <div class="meta-tile">
                <div class="meta-label">Coordinates</div>
                <div class="meta-value tabular">${escapeHtml(formatCoords(dest.latitude, dest.longitude))}</div>
              </div>
              <div class="meta-tile">
                <div class="meta-label">Population</div>
                <div class="meta-value tabular">${escapeHtml(dest.population ? formatNumber(dest.population) : 'N/A')}</div>
              </div>
            </div>
          </div>
          ${suggestionsHtml}
        </div>
      </div>

      <section class="card mb-3">
        <div class="card-header">
          <div>
            <h2 class="card-title">Seven-Day Weather Forecast</h2>
            <p class="card-subtitle">Daily highs, lows, conditions, and precipitation probabilities</p>
          </div>
          ${w ? `<span class="text-xs text-muted">Updated ${escapeHtml(new Date(w.fetchedAt).toLocaleTimeString())}</span>` : ''}
        </div>
        ${forecastHtml}
      </section>

      <div class="grid-2 mt-4">
        ${renderCurrencyWidget(false)}
        ${upcomingHtml}
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     View 2: Search Destinations
     ------------------------------------------------------------------------ */
  function renderDestinationCard(d, source = 'search') {
    const isFav = TripWise.state.isFavourite(d.id);
    return `
      <article class="result-card" data-dest-id="${escapeHtml(d.id)}">
        <div>
          <div class="flex-between" style="align-items:flex-start;">
            <div>
              <h3 class="card-title-lg">${escapeHtml(d.name)}</h3>
              <p class="text-sm text-muted">${escapeHtml([d.region, d.country].filter(Boolean).join(', ') || 'Location')}</p>
            </div>
            <button type="button" class="icon-btn ${isFav ? 'fav-active' : ''}" data-action="toggle-favourite-card" data-dest-id="${escapeHtml(d.id)}" data-source="${escapeHtml(source)}" title="${isFav ? 'Remove favourite' : 'Save to favourites'}" aria-label="Toggle favourite for ${escapeHtml(d.name)}">
              ${ui.heart(16, isFav)}
            </button>
          </div>
          <div class="dest-meta-grid mt-3">
            <div class="meta-tile">
              <div class="meta-label">Timezone</div>
              <div class="meta-value text-xs">${escapeHtml(d.timezone)}</div>
            </div>
            <div class="meta-tile">
              <div class="meta-label">Population</div>
              <div class="meta-value text-xs tabular">${escapeHtml(d.population ? formatNumber(d.population) : 'N/A')}</div>
            </div>
          </div>
          <div class="text-xs text-muted mt-2 tabular">Coords: ${escapeHtml(formatCoords(d.latitude, d.longitude))}</div>
        </div>

        <div class="card-actions-row">
          <button type="button" class="btn btn-primary btn-sm" data-action="select-card-dest" data-dest-id="${escapeHtml(d.id)}" data-source="${escapeHtml(source)}">Open Dashboard</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="send-to-compare" data-dest-id="${escapeHtml(d.id)}" data-source="${escapeHtml(source)}">${ui.compare(14)} Compare</button>
          <button type="button" class="btn btn-ghost btn-sm" data-action="add-card-dest-to-trip" data-dest-id="${escapeHtml(d.id)}" data-source="${escapeHtml(source)}">${ui.plus(14)} Trip</button>
        </div>
      </article>
    `;
  }

  function renderSearchView() {
    const s = stateObj();
    let resultsContent = '';

    if (s.loading.pageSearch) {
      resultsContent = `
        <div class="grid-3">
          ${Array.from({ length: 6 })
            .map(() => `<div class="card"><div class="skel-title skeleton"></div><div class="skel-line skeleton"></div><div class="skel-line skeleton" style="width:70%;"></div></div>`)
            .join('')}
        </div>
        <p class="text-sm text-muted mt-2">Searching destinations...</p>
      `;
    } else if (s.errors.pageSearch) {
      resultsContent = renderErrorState({
        title: 'No response received from the destination service',
        desc: s.errors.pageSearch,
        retryAction: 'retry-page-search',
      });
    } else if (s.searchPerformed && !s.searchResults.length) {
      resultsContent = renderEmptyState({
        icon: 'search',
        title: 'No destinations found',
        desc: `We could not find any cities matching "${s.searchQuery}". Try checking the spelling or searching a broader city name.`,
      });
    } else if (s.searchResults.length) {
      resultsContent = `
        <div class="flex-between mb-3">
          <h2 class="card-title">Search Results <span class="badge badge-accent">${s.searchResults.length}</span></h2>
          <button type="button" class="btn btn-ghost btn-sm" data-action="clear-search">Clear</button>
        </div>
        <div class="grid-3">
          ${s.searchResults.map((d) => renderDestinationCard(d, 'search')).join('')}
        </div>
      `;
    } else {
      resultsContent = renderEmptyState({
        icon: 'compass',
        title: 'Discover your next destination',
        desc: 'Type a city name above (at least 2 characters) to search global locations using Open-Meteo Geocoding.',
      });
    }

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Search Destinations</h1>
          <p class="page-subtitle">Find cities worldwide, inspect coordinates & timezones, save favourites, or launch comparisons.</p>
        </div>
      </div>

      <div class="card mb-3">
        <form id="page-search-form" novalidate>
          <div class="flex-row" style="align-items:stretch;">
            <div style="flex:1;min-width:220px;">
              <label for="page-search-input" class="sr-only">City or destination name</label>
              <input
                type="search"
                id="page-search-input"
                name="query"
                class="form-control ${s.searchValidationError ? 'is-invalid' : ''}"
                placeholder="Search city (e.g., Paris, London, Kyoto, Mumbai)..."
                value="${escapeHtml(s.searchQuery)}"
                style="height:42px;"
              >
            </div>
            <button type="submit" class="btn btn-primary" style="height:42px;" ${s.loading.pageSearch ? 'disabled' : ''}>
              ${s.loading.pageSearch ? '<span class="spinner"></span> Searching...' : `${ui.search(15)} Search`}
            </button>
          </div>
          ${s.searchValidationError ? `<div class="form-error mt-2">${escapeHtml(s.searchValidationError)}</div>` : ''}
        </form>

        <div class="mt-3">
          <div class="text-xs fw-bold text-muted" style="text-transform:uppercase;letter-spacing:0.05em;">Quick Picks</div>
          <div class="popular-chips" style="margin-top:8px;">
            ${POPULAR_DESTINATIONS.map(
              (d) => `<button type="button" class="chip-btn" data-action="select-popular-dest" data-dest-id="${escapeHtml(d.id)}">${ui.pin(13)} ${escapeHtml(d.name)} <span class="chip-meta">${escapeHtml(d.country)}</span></button>`
            ).join('')}
          </div>
        </div>
      </div>

      <div class="mb-3">${resultsContent}</div>

      ${
        s.favourites.length
          ? `<section class="mt-4">
              <h2 class="card-title mb-3">${ui.heart(17, true)} Favourite Destinations <span class="badge badge-neutral">${s.favourites.length}</span></h2>
              <div class="grid-3">
                ${s.favourites.map((d) => renderDestinationCard(d, 'favourites')).join('')}
              </div>
            </section>`
          : ''
      }
    `;
  }

  /* ------------------------------------------------------------------------
     View 3: Saved Trips
     ------------------------------------------------------------------------ */
  function renderTripsView() {
    const s = stateObj();
    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Saved Trips</h1>
          <p class="page-subtitle">Manage multi-destination trips, budgets, itineraries, duplicates, and backups — persisted in LocalStorage.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="load-sample-trip">${ui.spark(14)} Load Sample Paris Trip</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-trip-modal">${ui.plus(15)} Create Trip</button>
        </div>
      </div>

      ${
        s.trips.length
          ? `<div class="grid-2">
              ${s.trips
                .map((trip) => {
                  const isActive = trip.id === s.activeTripId;
                  const stats = computeBudgetStats(trip);
                  const overlapCount = detectAllOverlaps(trip.activities).size;
                  return `
                    <article class="trip-card ${isActive ? 'is-active' : ''}" data-trip-id="${escapeHtml(trip.id)}">
                      <div>
                        <div class="flex-between" style="align-items:flex-start;">
                          <div>
                            <h2 class="card-title-lg">${escapeHtml(trip.name)}</h2>
                            <p class="text-xs text-muted mt-2">${ui.calendar(12)} ${escapeHtml(formatShortDate(trip.startDate))} – ${escapeHtml(formatShortDate(trip.endDate))} (${stats.dayCount} ${stats.dayCount === 1 ? 'day' : 'days'})</p>
                          </div>
                          ${isActive ? '<span class="badge badge-accent">Active</span>' : ''}
                        </div>

                        <div class="dest-tags mt-3">
                          ${
                            trip.destinations.length
                              ? trip.destinations
                                  .map(
                                    (d) => `<span class="dest-tag">${ui.pin(11)} ${escapeHtml(d.name)} <button type="button" data-action="remove-trip-dest" data-trip-id="${escapeHtml(trip.id)}" data-dest-id="${escapeHtml(d.id)}" title="Remove destination" aria-label="Remove ${escapeHtml(d.name)}">${ui.x(11)}</button></span>`
                                  )
                                  .join('')
                              : `<span class="text-xs text-muted">No destinations linked yet</span>`
                          }
                        </div>

                        ${trip.notes ? `<p class="text-sm text-muted mt-2">${escapeHtml(trip.notes)}</p>` : ''}

                        <div class="mt-3">
                          <div class="flex-between text-xs mb-3" style="margin-bottom:5px;">
                            <span><strong>${escapeHtml(formatCurrency(stats.spent, trip.budgetCurrency))}</strong> spent of ${escapeHtml(formatCurrency(stats.totalBudget, trip.budgetCurrency))}</span>
                            <span class="tabular fw-bold">${Math.round(stats.percentUsed)}%</span>
                          </div>
                          <div class="progress-track" style="height:7px;">
                            <div class="progress-fill ${stats.percentUsed > 100 ? 'over' : stats.percentUsed >= 80 ? 'warn' : ''}" style="width:${Math.min(100, stats.percentUsed)}%;"></div>
                          </div>
                        </div>

                        <div class="flex-row mt-3">
                          <span class="badge badge-neutral">${trip.activities.length} activities</span>
                          ${overlapCount > 0 ? `<span class="badge badge-amber">${ui.alert(11)} ${overlapCount} overlap conflict${overlapCount > 1 ? 's' : ''}</span>` : ''}
                        </div>
                      </div>

                      <div class="card-actions-row">
                        <button type="button" class="btn btn-primary btn-sm" data-action="open-trip" data-trip-id="${escapeHtml(trip.id)}">Open Itinerary</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="edit-trip" data-trip-id="${escapeHtml(trip.id)}">${ui.edit(13)} Edit</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="duplicate-trip" data-trip-id="${escapeHtml(trip.id)}" title="Duplicate trip">${ui.copy(13)}</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="export-trip" data-trip-id="${escapeHtml(trip.id)}" title="Export JSON">${ui.download(13)}</button>
                        <button type="button" class="btn btn-danger-soft btn-sm" data-action="delete-trip" data-trip-id="${escapeHtml(trip.id)}" title="Delete trip">${ui.trash(13)}</button>
                      </div>
                    </article>
                  `;
                })
                .join('')}
            </div>`
          : renderEmptyState({
              icon: 'calendar',
              title: 'You have not created any trips yet',
              desc: 'Save complete multi-day trips with budgets, notes, and destinations — everything persists right in your browser.',
              actionsHtml: `
                <button type="button" class="btn btn-primary" data-action="open-trip-modal">${ui.plus(15)} Create Your First Trip</button>
                <button type="button" class="btn btn-secondary" data-action="load-sample-trip">${ui.spark(15)} Try Sample Paris Trip</button>
              `,
            })
      }
    `;
  }

  /* ------------------------------------------------------------------------
     View 4: Compare Destinations (Parallel Requests + Independent States)
     ------------------------------------------------------------------------ */
  function renderCompareSlotCard(slotKey) {
    const s = stateObj();
    const slot = s.compare[slotKey];
    const unit = s.settings.tempUnit;
    const label = slotKey === 'a' ? 'Destination A' : 'Destination B';

    let bodyHtml = '';
    if (!slot.destination) {
      bodyHtml = renderEmptyState({
        icon: 'pin',
        title: `Choose ${label}`,
        desc: `Search above to pick ${label.toLowerCase()} (e.g., ${slotKey === 'a' ? 'Paris' : 'London'}) and load live weather data.`,
      });
    } else if (slot.loading) {
      bodyHtml = renderWeatherSkeleton();
    } else if (slot.error) {
      bodyHtml = renderErrorState({
        title: `Could not load weather for ${slot.destination.name}`,
        desc: slot.error,
        retryAction: 'retry-compare-slot',
        retryAttr: `data-slot="${slotKey}"`,
      });
    } else if (slot.weather) {
      const info = getWeatherInfo(slot.weather.current.weatherCode, slot.weather.current.isDay);
      const local = formatLocalTime(slot.destination.timezone);
      const cur = getCurrencyForCountry(slot.destination.countryCode);
      bodyHtml = `
        <div class="weather-hero weather-${info.condition}" style="padding:18px;">
          <div class="weather-hero-top">
            <div>
              <div class="text-xs" style="opacity:0.85;">${escapeHtml(slot.destination.country)} · ${escapeHtml(cur)}</div>
              <h3 style="font-size:1.35rem;font-weight:800;">${escapeHtml(slot.destination.name)}</h3>
              <div class="weather-temp" style="font-size:2.4rem;margin-top:4px;">${escapeHtml(formatTemp(slot.weather.current.temperature, unit))}</div>
              <div class="weather-cond text-sm">${escapeHtml(info.label)}</div>
            </div>
            <div>${weatherIcon(info.icon, 44)}</div>
          </div>
          <div class="weather-metrics-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
            <div class="weather-metric"><div class="weather-metric-label">Rain</div><div class="weather-metric-value">${escapeHtml(slot.weather.current.rainProbability)}%</div></div>
            <div class="weather-metric"><div class="weather-metric-label">Humidity</div><div class="weather-metric-value">${escapeHtml(slot.weather.current.humidity)}%</div></div>
            <div class="weather-metric"><div class="weather-metric-label">Local Time</div><div class="weather-metric-value text-xs" data-live-clock="${escapeHtml(slot.destination.timezone)}">${escapeHtml(local.time)}</div></div>
          </div>
        </div>
      `;
    }

    return `
      <div class="card">
        <div class="compare-slot-header">
          <div class="flex-between">
            <span class="badge badge-accent">${label}</span>
            ${
              slot.destination
                ? `<button type="button" class="btn btn-ghost btn-sm" data-action="clear-compare-slot" data-slot="${slotKey}">Clear</button>`
                : ''
            }
          </div>
          <div class="compare-search-wrap">
            <input
              type="search"
              class="form-control"
              placeholder="Search city for ${label}..."
              data-compare-search="${slotKey}"
              value="${escapeHtml(slot.query)}"
              autocomplete="off"
            >
            ${
              slot.results.length
                ? `<div class="search-dropdown" style="position:absolute;">
                    ${slot.results
                      .map(
                        (d, idx) => `<button type="button" class="search-dropdown-item" data-action="select-compare-result" data-slot="${slotKey}" data-index="${idx}">
                          <div><div class="search-dropdown-title">${escapeHtml(d.name)}</div><div class="search-dropdown-meta">${escapeHtml([d.region, d.country].filter(Boolean).join(', '))}</div></div>
                          <span class="search-dropdown-badge">${escapeHtml(d.countryCode || '')}</span>
                        </button>`
                      )
                      .join('')}
                  </div>`
                : ''
            }
          </div>
        </div>
        ${bodyHtml}
      </div>
    `;
  }

  function renderCompareView() {
    const s = stateObj();
    const { a, b, exchangeRate, exchangeLoading, exchangeError } = s.compare;
    const unit = s.settings.tempUnit;

    let comparisonTableHtml = '';
    if (a.destination && b.destination) {
      const curA = getCurrencyForCountry(a.destination.countryCode);
      const curB = getCurrencyForCountry(b.destination.countryCode);
      const localA = formatLocalTime(a.destination.timezone);
      const localB = formatLocalTime(b.destination.timezone);
      const allDaily = [
        ...(a.weather?.daily || []),
        ...(b.weather?.daily || []),
      ];
      const globalMin = allDaily.length ? Math.min(...allDaily.map((d) => d.tempMin ?? 0)) : 0;
      const globalMax = allDaily.length ? Math.max(...allDaily.map((d) => d.tempMax ?? 30)) : 30;
      const span = Math.max(1, globalMax - globalMin);

      const avgSummary = (w) => {
        if (!w || !w.daily?.length) return '—';
        const hi = Math.max(...w.daily.map((d) => d.tempMax ?? 0));
        const lo = Math.min(...w.daily.map((d) => d.tempMin ?? 0));
        return `${formatTemp(lo, unit)} – ${formatTemp(hi, unit)}`;
      };

      const currencyRow = exchangeLoading
        ? '<span class="spinner"></span> Fetching rate...'
        : exchangeError
        ? `<span class="text-sm" style="color:var(--danger);">${escapeHtml(exchangeError)}</span>`
        : curA === curB
        ? `Same currency (${escapeHtml(curA)})`
        : exchangeRate
        ? `1 ${escapeHtml(curA)} = ${exchangeRate.rate.toFixed(4)} ${escapeHtml(curB)}`
        : '—';

      comparisonTableHtml = `
        <section class="card mt-4">
          <div class="card-header">
            <h2 class="card-title">Side-by-Side Comparison</h2>
            <button type="button" class="btn btn-soft btn-sm" data-action="refresh-compare">${ui.refresh(13)} Refresh Both</button>
          </div>
          <table class="compare-table">
            <thead>
              <tr>
                <th>Metric</th>
                <th>${escapeHtml(a.destination.name)}</th>
                <th>${escapeHtml(b.destination.name)}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Current Temperature</td>
                <td class="compare-val">${a.weather ? escapeHtml(formatTemp(a.weather.current.temperature, unit)) : '—'}</td>
                <td class="compare-val">${b.weather ? escapeHtml(formatTemp(b.weather.current.temperature, unit)) : '—'}</td>
              </tr>
              <tr>
                <td>Weather Condition</td>
                <td class="compare-val">${a.weather ? escapeHtml(getWeatherInfo(a.weather.current.weatherCode, a.weather.current.isDay).label) : '—'}</td>
                <td class="compare-val">${b.weather ? escapeHtml(getWeatherInfo(b.weather.current.weatherCode, b.weather.current.isDay).label) : '—'}</td>
              </tr>
              <tr>
                <td>Rain Probability</td>
                <td class="compare-val">${a.weather ? `${escapeHtml(a.weather.current.rainProbability)}%` : '—'}</td>
                <td class="compare-val">${b.weather ? `${escapeHtml(b.weather.current.rainProbability)}%` : '—'}</td>
              </tr>
              <tr>
                <td>Wind Speed</td>
                <td class="compare-val">${a.weather ? `${escapeHtml(a.weather.current.windSpeed)} km/h` : '—'}</td>
                <td class="compare-val">${b.weather ? `${escapeHtml(b.weather.current.windSpeed)} km/h` : '—'}</td>
              </tr>
              <tr>
                <td>Timezone</td>
                <td class="compare-val">${escapeHtml(a.destination.timezone)}</td>
                <td class="compare-val">${escapeHtml(b.destination.timezone)}</td>
              </tr>
              <tr>
                <td>Local Time</td>
                <td class="compare-val" data-live-clock="${escapeHtml(a.destination.timezone)}">${escapeHtml(localA.time)}</td>
                <td class="compare-val" data-live-clock="${escapeHtml(b.destination.timezone)}">${escapeHtml(localB.time)}</td>
              </tr>
              <tr>
                <td>Coordinates</td>
                <td class="compare-val">${escapeHtml(formatCoords(a.destination.latitude, a.destination.longitude))}</td>
                <td class="compare-val">${escapeHtml(formatCoords(b.destination.latitude, b.destination.longitude))}</td>
              </tr>
              <tr>
                <td>Population</td>
                <td class="compare-val">${escapeHtml(a.destination.population ? formatNumber(a.destination.population) : 'N/A')}</td>
                <td class="compare-val">${escapeHtml(b.destination.population ? formatNumber(b.destination.population) : 'N/A')}</td>
              </tr>
              <tr>
                <td>Local Currency</td>
                <td class="compare-val">${escapeHtml(curA)}</td>
                <td class="compare-val">${escapeHtml(curB)}</td>
              </tr>
              <tr>
                <td>Exchange Rate</td>
                <td colspan="2" class="compare-val">${currencyRow}</td>
              </tr>
              <tr>
                <td>7-Day Temperature Range</td>
                <td class="compare-val">${escapeHtml(avgSummary(a.weather))}</td>
                <td class="compare-val">${escapeHtml(avgSummary(b.weather))}</td>
              </tr>
            </tbody>
          </table>

          ${
            a.weather?.daily?.length && b.weather?.daily?.length
              ? `<div class="mt-4">
                  <h3 class="card-title text-sm mb-3">7-Day Temperature Trend Comparison</h3>
                  <div class="stack-sm">
                    ${a.weather.daily
                      .map((da, i) => {
                        const db = b.weather.daily[i];
                        if (!db) return '';
                        const aLeft = ((da.tempMin - globalMin) / span) * 100;
                        const aWidth = Math.max(4, ((da.tempMax - da.tempMin) / span) * 100);
                        const bLeft = ((db.tempMin - globalMin) / span) * 100;
                        const bWidth = Math.max(4, ((db.tempMax - db.tempMin) / span) * 100);
                        return `
                          <div class="meta-tile" style="display:grid;grid-template-columns:80px minmax(0,1fr) minmax(0,1fr);gap:12px;align-items:center;">
                            <div class="text-xs fw-bold">${i === 0 ? 'Today' : escapeHtml(formatDayName(da.date).slice(0, 3))}</div>
                            <div>
                              <div class="flex-between text-xs"><span>${escapeHtml(a.destination.name)}</span><span class="tabular">${escapeHtml(formatTemp(da.tempMin, unit, false))} / ${escapeHtml(formatTemp(da.tempMax, unit, false))}</span></div>
                              <div class="temp-range-bar mt-2" style="margin-top:4px;"><div class="temp-range-fill" style="left:${aLeft}%;width:${aWidth}%;"></div></div>
                            </div>
                            <div>
                              <div class="flex-between text-xs"><span>${escapeHtml(b.destination.name)}</span><span class="tabular">${escapeHtml(formatTemp(db.tempMin, unit, false))} / ${escapeHtml(formatTemp(db.tempMax, unit, false))}</span></div>
                              <div class="temp-range-bar mt-2" style="margin-top:4px;"><div class="temp-range-fill" style="left:${bLeft}%;width:${bWidth}%;"></div></div>
                            </div>
                          </div>
                        `;
                      })
                      .join('')}
                  </div>
                </div>`
              : ''
          }
        </section>
      `;
    }

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Compare Destinations</h1>
          <p class="page-subtitle">Compare weather, local time, coordinates, currencies, and 7-day forecasts in parallel.</p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-secondary btn-sm" data-action="quick-compare-paris-london">Try Paris vs London</button>
        </div>
      </div>

      <div class="compare-grid">
        ${renderCompareSlotCard('a')}
        ${renderCompareSlotCard('b')}
      </div>

      ${comparisonTableHtml}
    `;
  }

  /* ------------------------------------------------------------------------
     View 5: Itinerary & Budget Builder
     ------------------------------------------------------------------------ */
  function renderItineraryView() {
    const s = stateObj();
    const trip = TripWise.state.getActiveTrip();

    if (!trip) {
      return `
        <div class="page-header">
          <div>
            <h1 class="page-title">Itinerary Builder</h1>
            <p class="page-subtitle">Organize day-wise activities, detect time overlaps, and manage your travel budget.</p>
          </div>
        </div>
        ${renderEmptyState({
          icon: 'calendar',
          title: 'You have not created any trips yet',
          desc: 'Create a trip first or load the sample Paris 5-day getaway to plan day-wise activities and track your spending.',
          actionsHtml: `
            <button type="button" class="btn btn-primary" data-action="open-trip-modal">${ui.plus(15)} Create New Trip</button>
            <button type="button" class="btn btn-secondary" data-action="load-sample-trip">${ui.spark(15)} Load Sample Paris Trip</button>
          `,
        })}
      `;
    }

    const stats = computeBudgetStats(trip);
    const overlapsMap = detectAllOverlaps(trip.activities);
    const totalOverlappingIds = overlapsMap.size;

    // Gather unique dates (sorted)
    const uniqueDates = [...new Set(trip.activities.map((a) => a.date))].sort();
    const { date: filterDate, category: filterCat } = s.itineraryFilters;

    const filtered = trip.activities
      .filter((a) => (filterDate === 'all' ? true : a.date === filterDate))
      .filter((a) => (filterCat === 'all' ? true : a.category === filterCat))
      .sort((a, b) => (a.date === b.date ? timeToMinutes(a.startTime) - timeToMinutes(b.startTime) : a.date.localeCompare(b.date)));

    // Group by date
    const grouped = {};
    filtered.forEach((a) => {
      if (!grouped[a.date]) grouped[a.date] = [];
      grouped[a.date].push(a);
    });
    const groupedDates = Object.keys(grouped).sort();

    // Max category spend for relative bar scaling
    const maxCatSpend = Math.max(1, ...Object.values(stats.byGroup));

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">${escapeHtml(trip.name)}</h1>
          <p class="page-subtitle">
            ${escapeHtml(formatShortDate(trip.startDate))} – ${escapeHtml(formatShortDate(trip.endDate))}
            · ${stats.dayCount} ${stats.dayCount === 1 ? 'day' : 'days'}
            ${trip.destinations.length ? `· ${escapeHtml(trip.destinations.map((d) => d.name).join(', '))}` : ''}
          </p>
        </div>
        <div class="page-actions">
          ${
            s.trips.length > 1
              ? `<select class="form-control" id="active-trip-switcher" aria-label="Switch active trip" style="width:auto;height:32px;font-size:0.82rem;">
                  ${s.trips.map((t) => `<option value="${escapeHtml(t.id)}"${t.id === trip.id ? ' selected' : ''}>${escapeHtml(t.name)}</option>`).join('')}
                </select>`
              : ''
          }
          <button type="button" class="btn btn-secondary btn-sm" data-action="edit-trip" data-trip-id="${escapeHtml(trip.id)}">${ui.edit(13)} Trip Details</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="export-trip" data-trip-id="${escapeHtml(trip.id)}">${ui.download(13)} Export</button>
          <button type="button" class="btn btn-secondary btn-sm" data-action="print-itinerary">${ui.printer(13)} Print</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="open-activity-modal">${ui.plus(14)} Add Activity</button>
        </div>
      </div>

      <!-- Budget Management & Analytics Panel -->
      <section class="card mb-3">
        <div class="card-header">
          <div>
            <h2 class="card-title">${ui.wallet(17)} Budget Summary & Analytics</h2>
            <p class="card-subtitle">Updates automatically whenever an activity is added, edited, or deleted</p>
          </div>
          <button type="button" class="btn btn-soft btn-sm no-print" data-action="open-budget-modal">${ui.edit(13)} Edit Budget</button>
        </div>

        <div class="grid-4 mb-3">
          <div class="stat-card">
            <div class="stat-label">Total Budget</div>
            <div class="stat-value">${escapeHtml(formatCurrency(stats.totalBudget, trip.budgetCurrency))}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Amount Spent</div>
            <div class="stat-value">${escapeHtml(formatCurrency(stats.spent, trip.budgetCurrency))}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Remaining</div>
            <div class="stat-value ${stats.remaining < 0 ? 'is-over' : 'is-good'}">${escapeHtml(formatCurrency(stats.remaining, trip.budgetCurrency))}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">Daily Average</div>
            <div class="stat-value">${escapeHtml(formatCurrency(stats.dailyAverage, trip.budgetCurrency))}</div>
          </div>
        </div>

        <div class="flex-between text-sm mb-3" style="margin-bottom:6px;">
          <span class="fw-bold">Budget Used</span>
          <span class="tabular fw-bold ${stats.percentUsed > 100 ? 'is-over' : ''}">${stats.percentUsed.toFixed(1)}%${stats.percentUsed > 100 ? ' (Over budget!)' : ''}</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${stats.percentUsed > 100 ? 'over' : stats.percentUsed >= 80 ? 'warn' : ''}" style="width:${Math.min(100, stats.percentUsed)}%;"></div>
        </div>

        <div class="category-bars grid-2" style="margin-top:16px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px;">
          ${BUDGET_GROUPS.map((grp) => {
            const val = stats.byGroup[grp] || 0;
            const pct = stats.totalBudget > 0 ? (val / stats.totalBudget) * 100 : (val / maxCatSpend) * 100;
            return `
              <div class="cat-bar-row">
                <div class="cat-bar-head">
                  <span>${escapeHtml(grp)}</span>
                  <span class="tabular fw-bold">${escapeHtml(formatCurrency(val, trip.budgetCurrency))}</span>
                </div>
                <div class="cat-bar-track">
                  <div class="cat-bar-fill" style="width:${Math.min(100, pct)}%;background:${BUDGET_GROUP_COLORS[grp]};"></div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      ${
        totalOverlappingIds > 0
          ? `<div class="alert alert-warning mb-3" role="alert">
              ${ui.alert(18)}
              <div class="alert-content">
                <div class="alert-title">Schedule Conflict Detected</div>
                <div>${totalOverlappingIds} ${totalOverlappingIds === 1 ? 'activity overlaps' : 'activities overlap'} in time on the same date. Highlighted cards show conflicting times so you can adjust them.</div>
              </div>
            </div>`
          : ''
      }

      <!-- Filters Bar -->
      <div class="card card-compact mb-3 filter-bar">
        <select class="form-control" id="filter-date-select" aria-label="Filter activities by date">
          <option value="all"${filterDate === 'all' ? ' selected' : ''}>All Dates (${trip.activities.length})</option>
          ${uniqueDates
            .map(
              (d) => `<option value="${escapeHtml(d)}"${filterDate === d ? ' selected' : ''}>${escapeHtml(formatShortDate(d))}</option>`
            )
            .join('')}
        </select>

        <select class="form-control" id="filter-category-select" aria-label="Filter activities by category">
          <option value="all"${filterCat === 'all' ? ' selected' : ''}>All Categories</option>
          ${ACTIVITY_CATEGORIES.map(
            (c) => `<option value="${escapeHtml(c)}"${filterCat === c ? ' selected' : ''}>${escapeHtml(c)}</option>`
          ).join('')}
        </select>

        ${
          filterDate !== 'all' || filterCat !== 'all'
            ? `<button type="button" class="btn btn-ghost btn-sm" data-action="reset-itinerary-filters">Clear Filters</button>`
            : ''
        }

        <span class="text-xs text-muted" style="margin-left:auto;">
          Showing <strong>${filtered.length}</strong> of ${trip.activities.length} activities · Drag cards to move between dates
        </span>
      </div>

      <!-- Day-Wise Grouped Activity List -->
      <div class="stack-md">
        ${
          groupedDates.length
            ? groupedDates
                .map((date) => {
                  const list = grouped[date];
                  const dayTotal = list.reduce((sum, a) => sum + (Number(a.cost) || 0), 0);
                  return `
                    <section class="day-group" data-day-group="${escapeHtml(date)}">
                      <div class="day-group-header">
                        <div class="day-group-title">${escapeHtml(formatDayName(date))}, ${escapeHtml(formatShortDate(date).split(',').slice(1).join('').trim() || date)}</div>
                        <div class="day-group-meta">
                          <span class="badge badge-neutral">${list.length} ${list.length === 1 ? 'activity' : 'activities'}</span>
                          <span class="fw-bold tabular">Day Total: ${escapeHtml(formatCurrency(dayTotal, trip.budgetCurrency))}</span>
                          <button type="button" class="btn btn-ghost btn-sm no-print" data-action="add-activity-for-date" data-date="${escapeHtml(date)}">${ui.plus(13)} Add</button>
                        </div>
                      </div>
                      <div class="day-activities">
                        ${list
                          .map((act) => {
                            const conflicts = overlapsMap.get(act.id) || [];
                            const hasOverlap = conflicts.length > 0;
                            return `
                              <article
                                class="activity-card ${hasOverlap ? 'has-overlap' : ''}"
                                data-activity-id="${escapeHtml(act.id)}"
                                data-category="${escapeHtml(act.category)}"
                                draggable="true"
                              >
                                <div class="activity-time">
                                  <span class="activity-time-start">${escapeHtml(formatTime12h(act.startTime))}</span>
                                  <span class="activity-time-end">to ${escapeHtml(formatTime12h(act.endTime))}</span>
                                </div>

                                <div class="activity-main">
                                  <div class="activity-title-row">
                                    <span class="activity-title">${escapeHtml(act.title)}</span>
                                    <span class="badge badge-neutral">${escapeHtml(act.category)}</span>
                                    ${
                                      hasOverlap
                                        ? `<span class="badge badge-amber" title="Overlaps with ${escapeHtml(conflicts.map((c) => c.title).join(', '))}">${ui.alert(11)} Overlaps with ${escapeHtml(conflicts[0].title)}</span>`
                                        : ''
                                    }
                                  </div>
                                  <div class="activity-meta">
                                    <span>${ui.pin(12)} ${escapeHtml(act.location)}</span>
                                  </div>
                                  ${act.notes ? `<p class="activity-notes">${escapeHtml(act.notes)}</p>` : ''}
                                </div>

                                <div class="activity-side">
                                  <div class="activity-cost">${escapeHtml(formatCurrency(act.cost, trip.budgetCurrency))}</div>
                                  <div class="activity-actions">
                                    <button type="button" class="icon-btn" data-action="view-activity" data-activity-id="${escapeHtml(act.id)}" title="View details" aria-label="View ${escapeHtml(act.title)}">${ui.eye(14)}</button>
                                    <button type="button" class="icon-btn" data-action="edit-activity" data-activity-id="${escapeHtml(act.id)}" title="Edit activity" aria-label="Edit ${escapeHtml(act.title)}">${ui.edit(14)}</button>
                                    <button type="button" class="icon-btn" data-action="delete-activity" data-activity-id="${escapeHtml(act.id)}" title="Delete activity" aria-label="Delete ${escapeHtml(act.title)}">${ui.trash(14)}</button>
                                  </div>
                                </div>
                              </article>
                            `;
                          })
                          .join('')}
                      </div>
                    </section>
                  `;
                })
                .join('')
            : renderEmptyState({
                icon: 'calendar',
                title:
                  filterDate !== 'all' || filterCat !== 'all'
                    ? 'No activities match your current filters'
                    : 'No activities have been added for this trip yet',
                desc:
                  filterDate !== 'all' || filterCat !== 'all'
                    ? 'Try resetting the date or category filters to view all scheduled activities.'
                    : 'Add sightseeing stops, restaurants, transport, and hotels to build your day-wise schedule.',
                actionsHtml: `<button type="button" class="btn btn-primary btn-sm" data-action="open-activity-modal">${ui.plus(14)} Add First Activity</button>`,
              })
        }
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     View 6: Settings & Data Management
     ------------------------------------------------------------------------ */
  function renderSettingsView() {
    const s = stateObj();
    const bytes = TripWise.storage.getUsageBytes();
    const kb = (bytes / 1024).toFixed(2);

    return `
      <div class="page-header">
        <div>
          <h1 class="page-title">Settings</h1>
          <p class="page-subtitle">Customize display preferences, default currencies, and manage LocalStorage backups.</p>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header"><h2 class="card-title">Preferences</h2></div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Color Theme</h4>
              <p>Switch between light and dark interface modes.</p>
            </div>
            <button type="button" class="btn btn-secondary btn-sm" data-action="toggle-theme">
              ${s.theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            </button>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Temperature Unit</h4>
              <p>Displayed across dashboard weather, forecasts, and comparisons.</p>
            </div>
            <select class="form-control" id="setting-temp-unit" style="width:auto;">
              <option value="C"${s.settings.tempUnit === 'C' ? ' selected' : ''}>Celsius (°C)</option>
              <option value="F"${s.settings.tempUnit === 'F' ? ' selected' : ''}>Fahrenheit (°F)</option>
            </select>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Default Source Currency</h4>
              <p>Pre-selected home currency in the converter.</p>
            </div>
            <select class="form-control" id="setting-from-currency" style="width:auto;max-width:200px;">
              ${buildCurrencyOptions(s.settings.defaultFromCurrency)}
            </select>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Default Target Currency</h4>
              <p>Pre-selected foreign currency in the converter.</p>
            </div>
            <select class="form-control" id="setting-to-currency" style="width:auto;max-width:200px;">
              ${buildCurrencyOptions(s.settings.defaultToCurrency)}
            </select>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h2 class="card-title">Local Data & Attribution</h2></div>

          <div class="dest-meta-grid mb-3">
            <div class="meta-tile">
              <div class="meta-label">Saved Trips</div>
              <div class="meta-value tabular">${s.trips.length}</div>
            </div>
            <div class="meta-tile">
              <div class="meta-label">Favourites</div>
              <div class="meta-value tabular">${s.favourites.length}</div>
            </div>
            <div class="meta-tile">
              <div class="meta-label">Storage Used</div>
              <div class="meta-value tabular">${kb} KB</div>
            </div>
            <div class="meta-tile">
              <div class="meta-label">Storage Mode</div>
              <div class="meta-value">Browser LocalStorage</div>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Backup & Restore</h4>
              <p>Download all trips and favourites as JSON, or import a backup.</p>
            </div>
            <div class="flex-row">
              <button type="button" class="btn btn-secondary btn-sm" data-action="export-all-data">${ui.download(13)} Export</button>
              <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
                ${ui.upload(13)} Import
                <input type="file" id="import-backup-input" accept="application/json" hidden>
              </label>
            </div>
          </div>

          <div class="settings-row">
            <div class="settings-row-info">
              <h4>Clear All Local Data</h4>
              <p>Permanently remove saved trips, activities, and favourites from this browser.</p>
            </div>
            <button type="button" class="btn btn-danger-soft btn-sm" data-action="confirm-clear-all">${ui.trash(13)} Reset Data</button>
          </div>

          <div class="alert alert-info mt-3">
            <div class="alert-content text-xs">
              <strong>Data Attribution:</strong> Geocoding &amp; weather data by <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>. Currency exchange rates by <a href="https://www.frankfurter.dev/" target="_blank" rel="noopener noreferrer">Frankfurter API</a>.
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /* ------------------------------------------------------------------------
     Main Workspace Switch
     ------------------------------------------------------------------------ */
  function renderMain() {
    updateThemeUI();
    updateHeaderAndSidebar();
    renderHeaderSearchDropdown();

    const workspace = document.getElementById('main-workspace');
    if (!workspace) return;

    const view = stateObj().currentView;
    switch (view) {
      case 'dashboard':
        workspace.innerHTML = renderDashboard();
        break;
      case 'search':
        workspace.innerHTML = renderSearchView();
        break;
      case 'trips':
        workspace.innerHTML = renderTripsView();
        break;
      case 'compare':
        workspace.innerHTML = renderCompareView();
        break;
      case 'itinerary':
        workspace.innerHTML = renderItineraryView();
        break;
      case 'settings':
        workspace.innerHTML = renderSettingsView();
        break;
      default:
        workspace.innerHTML = renderDashboard();
    }
  }

  /* ------------------------------------------------------------------------
     Modals
     ------------------------------------------------------------------------ */
  function openModal(title, bodyHtml) {
    const root = document.getElementById('modal-root');
    const titleEl = document.getElementById('modal-title');
    const bodyEl = document.getElementById('modal-body');
    if (!root || !titleEl || !bodyEl) return;
    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    root.hidden = false;
    const firstInput = bodyEl.querySelector('input, select, textarea, button');
    if (firstInput) setTimeout(() => firstInput.focus(), 30);
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    if (root) root.hidden = true;
    stateObj().modal = null;
  }

  function renderTripModal(existingTrip = null, prefillDest = null) {
    const s = stateObj();
    const isEdit = Boolean(existingTrip);
    const startDefault = existingTrip?.startDate || getTodayIso();
    const endDefault = existingTrip?.endDate || TripWise.utils.addDaysIso(startDefault, 4);
    const defaultName = existingTrip?.name || (prefillDest ? `${prefillDest.name} Trip` : '');
    const defaultCur =
      existingTrip?.budgetCurrency ||
      (prefillDest ? getCurrencyForCountry(prefillDest.countryCode) : s.settings.defaultToCurrency);

    openModal(
      isEdit ? 'Edit Trip Details' : 'Create New Trip',
      `
        <form id="trip-form" data-trip-id="${isEdit ? escapeHtml(existingTrip.id) : ''}" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label for="trip-name" class="form-label">Trip Name <span class="required-star">*</span></label>
              <input type="text" id="trip-name" name="name" class="form-control" placeholder="e.g., Paris Summer Escape" value="${escapeHtml(defaultName)}">
              <span class="form-error" data-err-for="name"></span>
            </div>

            <div class="form-group">
              <label for="trip-start" class="form-label">Start Date <span class="required-star">*</span></label>
              <input type="date" id="trip-start" name="startDate" class="form-control" value="${escapeHtml(startDefault)}">
              <span class="form-error" data-err-for="startDate"></span>
            </div>

            <div class="form-group">
              <label for="trip-end" class="form-label">End Date <span class="required-star">*</span></label>
              <input type="date" id="trip-end" name="endDate" class="form-control" value="${escapeHtml(endDefault)}">
              <span class="form-error" data-err-for="endDate"></span>
            </div>

            <div class="form-group">
              <label for="trip-budget" class="form-label">Total Budget</label>
              <input type="number" step="any" min="0" id="trip-budget" name="budget" class="form-control tabular" value="${escapeHtml(existingTrip ? existingTrip.budget : 1500)}">
              <span class="form-error" data-err-for="budget"></span>
            </div>

            <div class="form-group">
              <label for="trip-currency" class="form-label">Budget Currency <span class="required-star">*</span></label>
              <select id="trip-currency" name="budgetCurrency" class="form-control">
                ${buildCurrencyOptions(defaultCur)}
              </select>
              <span class="form-error" data-err-for="budgetCurrency"></span>
            </div>

            <div class="form-group full">
              <label for="trip-notes" class="form-label">Notes</label>
              <textarea id="trip-notes" name="notes" class="form-control" placeholder="Flight references, packing reminders, or trip goals...">${escapeHtml(existingTrip?.notes || '')}</textarea>
            </div>
          </div>

          ${
            !isEdit && prefillDest
              ? `<div class="alert alert-info mt-3">${ui.pin(15)}<div class="alert-content text-xs"><strong>${escapeHtml(prefillDest.name)}, ${escapeHtml(prefillDest.country)}</strong> will be linked to this trip automatically.</div></div>`
              : ''
          }

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Create Trip'}</button>
          </div>
        </form>
      `
    );
  }

  function renderActivityModal(existingActivity = null, defaultDate = null) {
    const trip = TripWise.state.getActiveTrip();
    if (!trip) return;
    const isEdit = Boolean(existingActivity);
    const dateVal = existingActivity?.date || defaultDate || trip.startDate || getTodayIso();

    openModal(
      isEdit ? 'Edit Activity' : 'Add Itinerary Activity',
      `
        <form id="activity-form" data-activity-id="${isEdit ? escapeHtml(existingActivity.id) : ''}" novalidate>
          <div class="form-grid">
            <div class="form-group full">
              <label for="act-title" class="form-label">Activity Title <span class="required-star">*</span></label>
              <input type="text" id="act-title" name="title" class="form-control" placeholder="e.g., Visit Eiffel Tower" value="${escapeHtml(existingActivity?.title || '')}">
              <span class="form-error" data-err-for="title"></span>
            </div>

            <div class="form-group">
              <label for="act-date" class="form-label">Date <span class="required-star">*</span></label>
              <input type="date" id="act-date" name="date" class="form-control" value="${escapeHtml(dateVal)}">
              <span class="form-error" data-err-for="date"></span>
            </div>

            <div class="form-group">
              <label for="act-category" class="form-label">Category</label>
              <select id="act-category" name="category" class="form-control">
                ${ACTIVITY_CATEGORIES.map(
                  (c) => `<option value="${escapeHtml(c)}"${(existingActivity?.category || 'Sightseeing') === c ? ' selected' : ''}>${escapeHtml(c)}</option>`
                ).join('')}
              </select>
            </div>

            <div class="form-group">
              <label for="act-start" class="form-label">Start Time <span class="required-star">*</span></label>
              <input type="time" id="act-start" name="startTime" class="form-control" value="${escapeHtml(existingActivity?.startTime || '10:00')}">
              <span class="form-error" data-err-for="startTime"></span>
            </div>

            <div class="form-group">
              <label for="act-end" class="form-label">End Time <span class="required-star">*</span></label>
              <input type="time" id="act-end" name="endTime" class="form-control" value="${escapeHtml(existingActivity?.endTime || '12:00')}">
              <span class="form-error" data-err-for="endTime"></span>
            </div>

            <div class="form-group">
              <label for="act-location" class="form-label">Location <span class="required-star">*</span></label>
              <input type="text" id="act-location" name="location" class="form-control" placeholder="e.g., Champ de Mars, Paris" value="${escapeHtml(existingActivity?.location || '')}">
              <span class="form-error" data-err-for="location"></span>
            </div>

            <div class="form-group">
              <label for="act-cost" class="form-label">Estimated Cost (${escapeHtml(trip.budgetCurrency)})</label>
              <input type="number" step="any" min="0" id="act-cost" name="cost" class="form-control tabular" value="${escapeHtml(existingActivity ? existingActivity.cost : 0)}">
              <span class="form-error" data-err-for="cost"></span>
            </div>

            <div class="form-group full">
              <label for="act-notes" class="form-label">Notes</label>
              <textarea id="act-notes" name="notes" class="form-control" placeholder="Ticket confirmation, tips, reservations...">${escapeHtml(existingActivity?.notes || '')}</textarea>
            </div>
          </div>

          <div id="activity-overlap-warning" class="mt-3" hidden></div>

          <div class="form-actions">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Save Activity' : 'Add Activity'}</button>
          </div>
        </form>
      `
    );
  }

  function renderActivityDetailsModal(act, trip) {
    openModal(
      'Activity Details',
      `
        <div class="stack-md">
          <div class="flex-between">
            <span class="badge badge-accent">${escapeHtml(act.category)}</span>
            <span class="fw-bold tabular" style="font-size:1.1rem;">${escapeHtml(formatCurrency(act.cost, trip.budgetCurrency))}</span>
          </div>
          <h3 style="font-size:1.25rem;font-weight:800;">${escapeHtml(act.title)}</h3>
          <div class="dest-meta-grid">
            <div class="meta-tile">
              <div class="meta-label">Date</div>
              <div class="meta-value">${escapeHtml(formatShortDate(act.date))}</div>
            </div>
            <div class="meta-tile">
              <div class="meta-label">Time</div>
              <div class="meta-value tabular">${escapeHtml(formatTime12h(act.startTime))} – ${escapeHtml(formatTime12h(act.endTime))}</div>
            </div>
            <div class="meta-tile" style="grid-column:1 / -1;">
              <div class="meta-label">Location</div>
              <div class="meta-value">${escapeHtml(act.location)}</div>
            </div>
          </div>
          ${act.notes ? `<div class="meta-tile"><div class="meta-label">Notes</div><div class="text-sm mt-2">${escapeHtml(act.notes)}</div></div>` : ''}
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Close</button>
            <button type="button" class="btn btn-primary" data-action="edit-activity" data-activity-id="${escapeHtml(act.id)}">${ui.edit(14)} Edit Activity</button>
          </div>
        </div>
      `
    );
  }

  function renderBudgetModal(trip) {
    openModal(
      'Update Trip Budget',
      `
        <form id="budget-form" novalidate>
          <div class="form-grid">
            <div class="form-group">
              <label for="budget-amount" class="form-label">Total Budget Amount <span class="required-star">*</span></label>
              <input type="number" step="any" min="0.01" id="budget-amount" name="budget" class="form-control tabular" value="${escapeHtml(trip.budget)}">
              <span class="form-error" data-err-for="budget"></span>
            </div>
            <div class="form-group">
              <label for="budget-currency" class="form-label">Currency <span class="required-star">*</span></label>
              <select id="budget-currency" name="budgetCurrency" class="form-control">
                ${buildCurrencyOptions(trip.budgetCurrency)}
              </select>
              <span class="form-error" data-err-for="budgetCurrency"></span>
            </div>
          </div>
          <div class="form-actions">
            <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Budget</button>
          </div>
        </form>
      `
    );
  }

  function renderConfirmModal({ title, message, confirmLabel = 'Delete', confirmAction, dataAttr = '' }) {
    openModal(
      title,
      `
        <p class="text-sm" style="color:var(--text-secondary);">${escapeHtml(message)}</p>
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" data-action="close-modal">Cancel</button>
          <button type="button" class="btn btn-danger" data-action="${escapeHtml(confirmAction)}" ${dataAttr}>${escapeHtml(confirmLabel)}</button>
        </div>
      `
    );
  }

  /* ------------------------------------------------------------------------
     Toast Notifications
     ------------------------------------------------------------------------ */
  function showToast(message, type = 'info', duration = 3800) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.setAttribute('role', 'status');
    toast.innerHTML = `
      <span class="toast-msg">${escapeHtml(message)}</span>
      <button type="button" class="toast-close" aria-label="Dismiss notification">&times;</button>
    `;
    toast.querySelector('.toast-close').addEventListener('click', () => toast.remove());
    container.appendChild(toast);
    if (duration > 0) {
      setTimeout(() => {
        if (toast.parentNode) toast.remove();
      }, duration);
    }
  }

  return {
    renderMain,
    updateThemeUI,
    updateHeaderAndSidebar,
    renderHeaderSearchDropdown,
    openModal,
    closeModal,
    renderTripModal,
    renderActivityModal,
    renderActivityDetailsModal,
    renderBudgetModal,
    renderConfirmModal,
    showToast,
  };
})();
