/* ==========================================================================
   TripWise — Central Application State Management
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.state = (() => {
  const initial = TripWise.storage.load();
  const data = initial.data;

  const state = {
    recoveredFromStorageError: initial.recovered,
    currentView: 'dashboard',
    selectedDestination: data.selectedDestination,
    weather: null,
    currencies: { ...TripWise.config.FALLBACK_CURRENCIES },
    currencyForm: {
      amount: '100000',
      from: data.settings.defaultFromCurrency || 'INR',
      to: data.settings.defaultToCurrency || 'EUR',
    },
    currencyResult: null,
    currencyErrors: {},

    trips: data.trips,
    activeTripId: data.activeTripId,
    favourites: data.favourites,
    theme: data.theme,
    settings: data.settings,

    // Dedicated search view state
    searchQuery: '',
    searchResults: [],
    searchPerformed: false,
    searchValidationError: '',

    // Header quick search state
    headerSearchQuery: '',
    headerSearchResults: [],
    headerDropdownOpen: false,

    // Itinerary filters
    itineraryFilters: {
      date: 'all',
      category: 'all',
    },

    // Destination comparison slots
    compare: {
      a: {
        destination: null,
        weather: null,
        loading: false,
        error: null,
        query: '',
        results: [],
      },
      b: {
        destination: null,
        weather: null,
        loading: false,
        error: null,
        query: '',
        results: [],
      },
      exchangeRate: null,
      exchangeLoading: false,
      exchangeError: null,
    },

    // Modal state
    modal: null,

    // Async loading flags
    loading: {
      headerSearch: false,
      pageSearch: false,
      weather: false,
      currency: false,
      currenciesList: false,
    },

    // Async error messages
    errors: {
      headerSearch: null,
      pageSearch: null,
      weather: null,
      currency: null,
    },
  };

  function persist() {
    TripWise.storage.save({
      trips: state.trips,
      favourites: state.favourites,
      activeTripId: state.activeTripId,
      selectedDestination: state.selectedDestination,
      theme: state.theme,
      settings: state.settings,
    });
  }

  function getActiveTrip() {
    if (!state.activeTripId) return null;
    return state.trips.find((t) => t.id === state.activeTripId) || null;
  }

  function isFavourite(destId) {
    return state.favourites.some((f) => String(f.id) === String(destId));
  }

  function isGlobalLoading() {
    return (
      state.loading.weather ||
      state.loading.currency ||
      state.loading.pageSearch ||
      state.loading.headerSearch ||
      state.compare.a.loading ||
      state.compare.b.loading ||
      state.compare.exchangeLoading
    );
  }

  return {
    data: state,
    persist,
    getActiveTrip,
    isFavourite,
    isGlobalLoading,
  };
})();
