/* ==========================================================================
   TripWise — Application Actions & Async Workflows
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.actions = (() => {
  const s = () => TripWise.state.data;
  const r = TripWise.render;
  const api = TripWise.api;
  const u = TripWise.utils;
  const v = TripWise.validation;

  // AbortControllers for request cancellation so stale responses never overwrite newer ones
  const controllers = {
    headerSearch: null,
    pageSearch: null,
    weather: null,
    currency: null,
    compareSearchA: null,
    compareSearchB: null,
    compareWeatherA: null,
    compareWeatherB: null,
    compareExchange: null,
  };

  function abortAndRenew(key) {
    if (controllers[key]) {
      controllers[key].abort();
    }
    controllers[key] = new AbortController();
    return controllers[key].signal;
  }

  function isAbortError(err) {
    return err && (err.name === 'AbortError' || String(err.message).toLowerCase().includes('abort'));
  }

  /* ------------------------------------------------------------------------
     Navigation & Theme
     ------------------------------------------------------------------------ */
  function navigate(view) {
    s().currentView = view;
    closeMobileSidebar();
    r.renderMain();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeMobileSidebar() {
    const sb = document.getElementById('app-sidebar');
    const bd = document.getElementById('sidebar-backdrop');
    const btn = document.getElementById('mobile-menu-btn');
    if (sb) sb.classList.remove('is-open');
    if (bd) bd.hidden = true;
    if (btn) btn.setAttribute('aria-expanded', 'false');
  }

  function toggleTheme() {
    s().theme = s().theme === 'dark' ? 'light' : 'dark';
    TripWise.state.persist();
    r.updateThemeUI();
    if (s().currentView === 'settings') r.renderMain();
    r.showToast(`Switched to ${s().theme} mode.`, 'info', 2200);
  }

  /* ------------------------------------------------------------------------
     Currencies List Initialization
     ------------------------------------------------------------------------ */
  async function loadSupportedCurrencies() {
    s().loading.currenciesList = true;
    try {
      const map = await api.fetchCurrencies();
      if (map && typeof map === 'object' && Object.keys(map).length > 0) {
        s().currencies = map;
        if (['dashboard', 'settings'].includes(s().currentView)) r.renderMain();
      }
    } catch {
      // Silently keep fallback currency list
    } finally {
      s().loading.currenciesList = false;
    }
  }

  /* ------------------------------------------------------------------------
     Search (Header Quick Search + Dedicated Search View)
     ------------------------------------------------------------------------ */
  async function performHeaderSearch(query) {
    const trimmed = String(query || '').trim();
    s().headerSearchQuery = query;
    s().headerDropdownOpen = trimmed.length > 0;
    s().errors.headerSearch = null;

    if (trimmed.length < TripWise.config.MIN_SEARCH_LENGTH) {
      if (controllers.headerSearch) controllers.headerSearch.abort();
      s().loading.headerSearch = false;
      s().headerSearchResults = [];
      r.renderHeaderSearchDropdown();
      r.updateHeaderAndSidebar();
      return;
    }

    const signal = abortAndRenew('headerSearch');
    s().loading.headerSearch = true;
    r.renderHeaderSearchDropdown();
    r.updateHeaderAndSidebar();

    try {
      const results = await api.searchDestinations(trimmed, signal);
      s().headerSearchResults = results;
    } catch (err) {
      if (isAbortError(err)) return;
      s().errors.headerSearch = err.message || 'Unable to search destinations right now.';
      s().headerSearchResults = [];
    } finally {
      if (!signal.aborted) {
        s().loading.headerSearch = false;
        r.renderHeaderSearchDropdown();
        r.updateHeaderAndSidebar();
      }
    }
  }

  async function performPageSearch(query) {
    const check = v.validateSearch(query);
    s().searchQuery = query;
    if (!check.valid) {
      s().searchValidationError = check.error;
      r.renderMain();
      return;
    }
    s().searchValidationError = '';
    s().errors.pageSearch = null;
    s().loading.pageSearch = true;
    s().searchPerformed = true;

    const signal = abortAndRenew('pageSearch');
    r.renderMain();

    try {
      const results = await api.searchDestinations(check.value, signal);
      s().searchResults = results;
    } catch (err) {
      if (isAbortError(err)) return;
      s().errors.pageSearch = err.message || 'Destination service could not be reached. Please retry.';
      s().searchResults = [];
    } finally {
      if (!signal.aborted) {
        s().loading.pageSearch = false;
        r.renderMain();
      }
    }
  }

  /* ------------------------------------------------------------------------
     Destination Selection & Weather Fetching
     ------------------------------------------------------------------------ */
  async function selectDestination(dest, options = { navigateDashboard: true }) {
    if (!dest) return;
    s().selectedDestination = dest;
    s().headerDropdownOpen = false;
    s().headerSearchQuery = '';
    const headerInput = document.getElementById('global-search-input');
    if (headerInput) headerInput.value = '';

    // Smartly update target currency to match destination country
    const localCur = u.getCurrencyForCountry(dest.countryCode);
    if (localCur && s().currencies[localCur] && localCur !== s().currencyForm.from) {
      s().currencyForm.to = localCur;
    } else if (localCur === s().currencyForm.from) {
      s().currencyForm.to = localCur === 'USD' ? 'EUR' : 'USD';
    }

    TripWise.state.persist();
    if (options.navigateDashboard) {
      s().currentView = 'dashboard';
    }

    r.renderMain();
    // Fetch weather & currency conversion concurrently
    await Promise.allSettled([
      loadWeatherForSelected(),
      runCurrencyConversion({ silentOnInvalid: true }),
    ]);
  }

  async function loadWeatherForSelected() {
    const dest = s().selectedDestination;
    if (!dest) return;

    const signal = abortAndRenew('weather');
    s().loading.weather = true;
    s().errors.weather = null;
    r.renderMain();

    try {
      const data = await api.fetchWeather(dest.latitude, dest.longitude, signal);
      s().weather = data;
      if (data.timezone && data.timezone !== 'UTC') {
        s().selectedDestination.timezone = data.timezone;
        TripWise.state.persist();
      }
    } catch (err) {
      if (isAbortError(err)) return;
      s().errors.weather = err.message || 'Weather information could not be loaded.';
      s().weather = null;
    } finally {
      if (!signal.aborted) {
        s().loading.weather = false;
        r.renderMain();
      }
    }
  }

  async function refreshAllRemoteData() {
    const btn = document.getElementById('refresh-data-btn');
    if (btn) btn.classList.add('is-spinning');
    const tasks = [];
    if (s().selectedDestination) tasks.push(loadWeatherForSelected());
    if (s().currencyForm.from && s().currencyForm.to && s().currencyForm.from !== s().currencyForm.to) {
      tasks.push(runCurrencyConversion({ silentOnInvalid: true }));
    }
    if (s().currentView === 'compare') {
      tasks.push(refreshCompare());
    }
    if (!tasks.length) {
      r.showToast('Select a destination to fetch live weather and rates.', 'info');
    } else {
      await Promise.allSettled(tasks);
      r.showToast('Live remote data refreshed.', 'success', 2400);
    }
    if (btn) setTimeout(() => btn.classList.remove('is-spinning'), 350);
  }

  /* ------------------------------------------------------------------------
     Currency Converter
     ------------------------------------------------------------------------ */
  async function runCurrencyConversion({ silentOnInvalid = false } = {}) {
    const check = v.validateCurrencyForm(s().currencyForm);
    if (!check.valid) {
      if (!silentOnInvalid) {
        s().currencyErrors = check.errors;
        r.renderMain();
      }
      return;
    }
    s().currencyErrors = {};
    s().errors.currency = null;
    s().loading.currency = true;
    const signal = abortAndRenew('currency');
    r.renderMain();

    try {
      const result = await api.convertCurrency(check.value.amount, check.value.from, check.value.to, signal);
      s().currencyResult = result;
    } catch (err) {
      if (isAbortError(err)) return;
      s().errors.currency = err.message || 'Unable to reach Frankfurter currency service.';
      s().currencyResult = null;
    } finally {
      if (!signal.aborted) {
        s().loading.currency = false;
        r.renderMain();
      }
    }
  }

  function swapCurrencies() {
    const { from, to } = s().currencyForm;
    s().currencyForm.from = to;
    s().currencyForm.to = from;
    s().currencyErrors = {};
    if (s().currencyForm.from && s().currencyForm.to) {
      runCurrencyConversion({ silentOnInvalid: true });
    } else {
      r.renderMain();
    }
  }

  /* ------------------------------------------------------------------------
     Favourites
     ------------------------------------------------------------------------ */
  function toggleFavourite(dest) {
    if (!dest) return;
    const idx = s().favourites.findIndex((f) => String(f.id) === String(dest.id));
    if (idx !== -1) {
      s().favourites.splice(idx, 1);
      r.showToast(`Removed ${dest.name} from favourites.`, 'info');
    } else {
      s().favourites.unshift(dest);
      r.showToast(`Saved ${dest.name} to favourites!`, 'success');
    }
    TripWise.state.persist();
    r.renderMain();
  }

  /* ------------------------------------------------------------------------
     Compare Destinations (Parallel Requests + Independent Error Handling)
     ------------------------------------------------------------------------ */
  async function searchCompareSlot(slotKey, query) {
    const slot = s().compare[slotKey];
    slot.query = query;
    const trimmed = String(query || '').trim();
    const ctrlKey = slotKey === 'a' ? 'compareSearchA' : 'compareSearchB';

    if (trimmed.length < TripWise.config.MIN_SEARCH_LENGTH) {
      if (controllers[ctrlKey]) controllers[ctrlKey].abort();
      slot.results = [];
      r.renderMain();
      return;
    }

    const signal = abortAndRenew(ctrlKey);
    try {
      const results = await api.searchDestinations(trimmed, signal);
      slot.results = results.slice(0, 6);
      r.renderMain();
      // Keep focus in search input after rerender
      const el = document.querySelector(`[data-compare-search="${slotKey}"]`);
      if (el) {
        el.focus();
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    } catch (err) {
      if (!isAbortError(err)) {
        slot.results = [];
      }
    }
  }

  async function loadCompareSlotWeather(slotKey) {
    const slot = s().compare[slotKey];
    if (!slot.destination) return;
    const ctrlKey = slotKey === 'a' ? 'compareWeatherA' : 'compareWeatherB';
    const signal = abortAndRenew(ctrlKey);

    slot.loading = true;
    slot.error = null;
    r.renderMain();

    try {
      const weather = await api.fetchWeather(slot.destination.latitude, slot.destination.longitude, signal);
      slot.weather = weather;
    } catch (err) {
      if (isAbortError(err)) return;
      slot.error = err.message || 'Weather data could not be loaded.';
      slot.weather = null;
    } finally {
      if (!signal.aborted) {
        slot.loading = false;
        r.renderMain();
      }
    }
  }

  async function loadCompareExchange() {
    const { a, b } = s().compare;
    if (!a.destination || !b.destination) {
      s().compare.exchangeRate = null;
      s().compare.exchangeError = null;
      return;
    }
    const curA = u.getCurrencyForCountry(a.destination.countryCode);
    const curB = u.getCurrencyForCountry(b.destination.countryCode);
    if (curA === curB) {
      s().compare.exchangeRate = { rate: 1, from: curA, to: curB };
      s().compare.exchangeError = null;
      return;
    }

    const signal = abortAndRenew('compareExchange');
    s().compare.exchangeLoading = true;
    s().compare.exchangeError = null;
    r.updateHeaderAndSidebar();

    try {
      const res = await api.convertCurrency(1, curA, curB, signal);
      s().compare.exchangeRate = res;
    } catch (err) {
      if (isAbortError(err)) return;
      s().compare.exchangeError = err.message || 'Rate unavailable';
      s().compare.exchangeRate = null;
    } finally {
      if (!signal.aborted) {
        s().compare.exchangeLoading = false;
        r.renderMain();
      }
    }
  }

  async function setCompareSlotDestination(slotKey, dest) {
    const slot = s().compare[slotKey];
    slot.destination = dest;
    slot.query = '';
    slot.results = [];
    await Promise.allSettled([loadCompareSlotWeather(slotKey), loadCompareExchange()]);
  }

  async function refreshCompare() {
    const tasks = [];
    if (s().compare.a.destination) tasks.push(loadCompareSlotWeather('a'));
    if (s().compare.b.destination) tasks.push(loadCompareSlotWeather('b'));
    tasks.push(loadCompareExchange());
    await Promise.allSettled(tasks);
  }

  async function quickCompareParisLondon() {
    const paris = TripWise.config.POPULAR_DESTINATIONS[0];
    const london = TripWise.config.POPULAR_DESTINATIONS[1];
    s().compare.a.destination = { ...paris };
    s().compare.a.query = '';
    s().compare.a.results = [];
    s().compare.b.destination = { ...london };
    s().compare.b.query = '';
    s().compare.b.results = [];
    s().currentView = 'compare';
    await refreshCompare();
  }

  /* ------------------------------------------------------------------------
     Trip CRUD
     ------------------------------------------------------------------------ */
  function saveTripFromForm(formEl) {
    const fd = new FormData(formEl);
    const check = v.validateTripForm({
      name: fd.get('name'),
      startDate: fd.get('startDate'),
      endDate: fd.get('endDate'),
      budget: fd.get('budget'),
      budgetCurrency: fd.get('budgetCurrency'),
      notes: fd.get('notes'),
    });

    formEl.querySelectorAll('[data-err-for]').forEach((el) => { el.textContent = ''; });
    formEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

    if (!check.valid) {
      Object.entries(check.errors).forEach(([field, msg]) => {
        const errSpan = formEl.querySelector(`[data-err-for="${field}"]`);
        const input = formEl.querySelector(`[name="${field}"]`);
        if (errSpan) errSpan.textContent = msg;
        if (input) input.classList.add('is-invalid');
      });
      return;
    }

    const existingId = formEl.dataset.tripId;
    if (existingId) {
      const trip = s().trips.find((t) => t.id === existingId);
      if (trip) {
        Object.assign(trip, check.value);
        r.showToast(`Updated trip "${trip.name}".`, 'success');
      }
    } else {
      const prefillDest = s().modal?.prefillDest || null;
      const newTrip = {
        id: u.generateId('trip'),
        ...check.value,
        destinations: prefillDest ? [prefillDest] : [],
        activities: [],
        createdAt: new Date().toISOString(),
      };
      s().trips.unshift(newTrip);
      s().activeTripId = newTrip.id;
      s().itineraryFilters = { date: 'all', category: 'all' };
      r.showToast(`Created trip "${newTrip.name}".`, 'success');
    }

    TripWise.state.persist();
    r.closeModal();
    r.renderMain();
  }

  function addDestinationToActiveTrip(dest) {
    if (!dest) return;
    const trip = TripWise.state.getActiveTrip();
    if (!trip) {
      s().modal = { prefillDest: dest };
      r.renderTripModal(null, dest);
      return;
    }
    if (trip.destinations.some((d) => String(d.id) === String(dest.id))) {
      r.showToast(`${dest.name} is already linked to "${trip.name}".`, 'info');
      return;
    }
    trip.destinations.push(dest);
    TripWise.state.persist();
    r.showToast(`Added ${dest.name} to "${trip.name}".`, 'success');
    r.renderMain();
  }

  function duplicateTrip(tripId) {
    const orig = s().trips.find((t) => t.id === tripId);
    if (!orig) return;
    const copy = {
      ...JSON.parse(JSON.stringify(orig)),
      id: u.generateId('trip'),
      name: `${orig.name} (Copy)`,
      createdAt: new Date().toISOString(),
      activities: orig.activities.map((a) => ({ ...a, id: u.generateId('act') })),
    };
    s().trips.unshift(copy);
    s().activeTripId = copy.id;
    TripWise.state.persist();
    r.showToast(`Duplicated "${orig.name}".`, 'success');
    r.renderMain();
  }

  function deleteTrip(tripId) {
    const idx = s().trips.findIndex((t) => t.id === tripId);
    if (idx === -1) return;
    const [removed] = s().trips.splice(idx, 1);
    if (s().activeTripId === tripId) {
      s().activeTripId = s().trips[0]?.id || null;
    }
    TripWise.state.persist();
    r.closeModal();
    r.showToast(`Deleted trip "${removed.name}".`, 'info');
    r.renderMain();
  }

  function loadSampleParisTrip() {
    const sample = u.createSampleParisTrip();
    s().trips.unshift(sample);
    s().activeTripId = sample.id;
    s().itineraryFilters = { date: 'all', category: 'all' };
    TripWise.state.persist();
    selectDestination({ ...TripWise.config.POPULAR_DESTINATIONS[0] }, { navigateDashboard: false });
    s().currentView = 'itinerary';
    r.showToast('Loaded sample "Paris 5-Day Getaway" trip!', 'success');
    r.renderMain();
  }

  /* ------------------------------------------------------------------------
     Budget & Activity CRUD
     ------------------------------------------------------------------------ */
  function saveBudgetFromForm(formEl) {
    const trip = TripWise.state.getActiveTrip();
    if (!trip) return;
    const fd = new FormData(formEl);
    const check = v.validateBudgetForm({
      budget: fd.get('budget'),
      budgetCurrency: fd.get('budgetCurrency'),
    });

    formEl.querySelectorAll('[data-err-for]').forEach((el) => { el.textContent = ''; });
    formEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

    if (!check.valid) {
      Object.entries(check.errors).forEach(([field, msg]) => {
        const errSpan = formEl.querySelector(`[data-err-for="${field}"]`);
        const input = formEl.querySelector(`[name="${field}"]`);
        if (errSpan) errSpan.textContent = msg;
        if (input) input.classList.add('is-invalid');
      });
      return;
    }

    trip.budget = check.value.budget;
    trip.budgetCurrency = check.value.budgetCurrency;
    TripWise.state.persist();
    r.closeModal();
    r.showToast('Trip budget updated.', 'success');
    r.renderMain();
  }

  function saveActivityFromForm(formEl) {
    const trip = TripWise.state.getActiveTrip();
    if (!trip) return;
    const fd = new FormData(formEl);
    const check = v.validateActivityForm({
      title: fd.get('title'),
      date: fd.get('date'),
      startTime: fd.get('startTime'),
      endTime: fd.get('endTime'),
      location: fd.get('location'),
      category: fd.get('category'),
      cost: fd.get('cost'),
      notes: fd.get('notes'),
    });

    formEl.querySelectorAll('[data-err-for]').forEach((el) => { el.textContent = ''; });
    formEl.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));

    if (!check.valid) {
      Object.entries(check.errors).forEach(([field, msg]) => {
        const errSpan = formEl.querySelector(`[data-err-for="${field}"]`);
        const input = formEl.querySelector(`[name="${field}"]`);
        if (errSpan) errSpan.textContent = msg;
        if (input) input.classList.add('is-invalid');
      });
      return;
    }

    const existingId = formEl.dataset.activityId || null;
    const overlaps = u.findOverlapsForCandidate(trip.activities, check.value, existingId);

    if (existingId) {
      const act = trip.activities.find((a) => a.id === existingId);
      if (act) Object.assign(act, check.value);
    } else {
      trip.activities.push({
        id: u.generateId('act'),
        ...check.value,
      });
    }

    TripWise.state.persist();
    r.closeModal();

    if (overlaps.length > 0) {
      r.showToast(
        `Saved with overlap warning: conflicts with "${overlaps[0].title}" (${u.formatTime12h(overlaps[0].startTime)}–${u.formatTime12h(overlaps[0].endTime)}).`,
        'warning',
        5500
      );
    } else {
      r.showToast(existingId ? 'Activity updated.' : 'Activity added to itinerary.', 'success');
    }
    r.renderMain();
  }

  function deleteActivity(actId) {
    const trip = TripWise.state.getActiveTrip();
    if (!trip) return;
    const idx = trip.activities.findIndex((a) => a.id === actId);
    if (idx === -1) return;
    const [removed] = trip.activities.splice(idx, 1);
    TripWise.state.persist();
    r.closeModal();
    r.showToast(`Removed "${removed.title}".`, 'info');
    r.renderMain();
  }

  function moveActivityToDate(actId, newDate) {
    const trip = TripWise.state.getActiveTrip();
    if (!trip) return;
    const act = trip.activities.find((a) => a.id === actId);
    if (!act || act.date === newDate) return;
    act.date = newDate;
    const overlaps = u.findOverlapsForCandidate(trip.activities, act, act.id);
    TripWise.state.persist();
    r.renderMain();
    if (overlaps.length) {
      r.showToast(`Moved "${act.title}" to ${u.formatShortDate(newDate)} (overlaps with "${overlaps[0].title}").`, 'warning', 4500);
    } else {
      r.showToast(`Moved "${act.title}" to ${u.formatShortDate(newDate)}.`, 'success', 2600);
    }
  }

  /* ------------------------------------------------------------------------
     Export / Import / Reset
     ------------------------------------------------------------------------ */
  function exportTrip(tripId) {
    const trip = s().trips.find((t) => t.id === tripId);
    if (!trip) return;
    const slug = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'trip';
    u.downloadJson(trip, `tripwise-${slug}.json`);
    r.showToast(`Exported "${trip.name}" as JSON.`, 'success');
  }

  function exportAllData() {
    u.downloadJson(
      {
        exportedAt: new Date().toISOString(),
        app: 'TripWise',
        trips: s().trips,
        favourites: s().favourites,
        settings: s().settings,
        theme: s().theme,
      },
      `tripwise-backup-${u.getTodayIso()}.json`
    );
    r.showToast('Exported complete TripWise backup.', 'success');
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.trips && Array.isArray(parsed.trips)) {
          const validTrips = parsed.trips.map(TripWise.storage.sanitizeTrip).filter(Boolean);
          s().trips = [...validTrips, ...s().trips];
          if (validTrips[0]) s().activeTripId = validTrips[0].id;
          if (Array.isArray(parsed.favourites)) {
            parsed.favourites.forEach((f) => {
              if (f && f.id && !s().favourites.some((e) => e.id === f.id)) s().favourites.push(f);
            });
          }
          TripWise.state.persist();
          r.showToast(`Imported ${validTrips.length} trip(s).`, 'success');
          r.renderMain();
        } else if (parsed.id && parsed.name) {
          const single = TripWise.storage.sanitizeTrip(parsed);
          if (!single) throw new Error('Invalid trip format');
          single.id = u.generateId('trip');
          s().trips.unshift(single);
          s().activeTripId = single.id;
          TripWise.state.persist();
          r.showToast(`Imported trip "${single.name}".`, 'success');
          r.renderMain();
        } else {
          throw new Error('Unrecognized TripWise JSON backup format.');
        }
      } catch (err) {
        r.showToast(`Import failed: ${err.message}`, 'error', 5000);
      }
    };
    reader.readAsText(file);
  }

  function clearAllData() {
    TripWise.storage.clear();
    const fresh = TripWise.storage.getDefaults();
    s().trips = fresh.trips;
    s().favourites = fresh.favourites;
    s().activeTripId = null;
    s().selectedDestination = null;
    s().weather = null;
    s().currencyResult = null;
    s().theme = fresh.theme;
    s().settings = fresh.settings;
    r.closeModal();
    r.showToast('All local TripWise data has been cleared.', 'info');
    r.renderMain();
  }

  return {
    navigate,
    closeMobileSidebar,
    toggleTheme,
    loadSupportedCurrencies,
    performHeaderSearch,
    performPageSearch,
    selectDestination,
    loadWeatherForSelected,
    refreshAllRemoteData,
    runCurrencyConversion,
    swapCurrencies,
    toggleFavourite,
    searchCompareSlot,
    loadCompareSlotWeather,
    setCompareSlotDestination,
    refreshCompare,
    quickCompareParisLondon,
    saveTripFromForm,
    addDestinationToActiveTrip,
    duplicateTrip,
    deleteTrip,
    loadSampleParisTrip,
    saveBudgetFromForm,
    saveActivityFromForm,
    deleteActivity,
    moveActivityToDate,
    exportTrip,
    exportAllData,
    importBackupFile,
    clearAllData,
  };
})();
