/* ==========================================================================
   TripWise — Safe LocalStorage Persistence with Corruption Recovery
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.storage = (() => {
  const { STORAGE_KEY } = TripWise.config;

  function getDefaults() {
    return {
      trips: [],
      favourites: [],
      activeTripId: null,
      selectedDestination: null,
      theme: 'light',
      settings: {
        tempUnit: 'C',
        defaultFromCurrency: 'INR',
        defaultToCurrency: 'EUR',
      },
    };
  }

  function sanitizeTrip(trip) {
    if (!trip || typeof trip !== 'object') return null;
    if (!trip.id || !trip.name) return null;
    return {
      id: String(trip.id),
      name: String(trip.name),
      destinations: Array.isArray(trip.destinations)
        ? trip.destinations.filter((d) => d && typeof d === 'object' && d.name)
        : [],
      startDate: typeof trip.startDate === 'string' ? trip.startDate : TripWise.utils.getTodayIso(),
      endDate: typeof trip.endDate === 'string' ? trip.endDate : TripWise.utils.getTodayIso(),
      budget: Number.isFinite(Number(trip.budget)) && Number(trip.budget) >= 0 ? Number(trip.budget) : 0,
      budgetCurrency: typeof trip.budgetCurrency === 'string' ? trip.budgetCurrency : 'EUR',
      notes: typeof trip.notes === 'string' ? trip.notes : '',
      createdAt: typeof trip.createdAt === 'string' ? trip.createdAt : new Date().toISOString(),
      activities: Array.isArray(trip.activities)
        ? trip.activities.filter((a) => a && typeof a === 'object' && a.id && a.title).map((a) => ({
            id: String(a.id),
            date: String(a.date || trip.startDate || TripWise.utils.getTodayIso()),
            startTime: String(a.startTime || '09:00'),
            endTime: String(a.endTime || '10:00'),
            title: String(a.title),
            location: String(a.location || ''),
            category: String(a.category || 'Other'),
            cost: Number.isFinite(Number(a.cost)) && Number(a.cost) >= 0 ? Number(a.cost) : 0,
            notes: typeof a.notes === 'string' ? a.notes : '',
          }))
        : [],
    };
  }

  function load() {
    const defaults = getDefaults();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return { data: defaults, recovered: false };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('Stored data is not an object');
      }
      const trips = Array.isArray(parsed.trips) ? parsed.trips.map(sanitizeTrip).filter(Boolean) : [];
      const favourites = Array.isArray(parsed.favourites)
        ? parsed.favourites.filter((f) => f && typeof f === 'object' && f.id && f.name)
        : [];
      const selectedDestination =
        parsed.selectedDestination &&
        typeof parsed.selectedDestination === 'object' &&
        parsed.selectedDestination.name &&
        Number.isFinite(Number(parsed.selectedDestination.latitude)) &&
        Number.isFinite(Number(parsed.selectedDestination.longitude))
          ? parsed.selectedDestination
          : null;
      const activeTripId =
        parsed.activeTripId && trips.some((t) => t.id === parsed.activeTripId)
          ? parsed.activeTripId
          : trips[0]?.id || null;
      const theme = parsed.theme === 'dark' ? 'dark' : 'light';
      const settings = {
        tempUnit: parsed.settings?.tempUnit === 'F' ? 'F' : 'C',
        defaultFromCurrency: typeof parsed.settings?.defaultFromCurrency === 'string' ? parsed.settings.defaultFromCurrency : 'INR',
        defaultToCurrency: typeof parsed.settings?.defaultToCurrency === 'string' ? parsed.settings.defaultToCurrency : 'EUR',
      };
      return {
        data: { trips, favourites, activeTripId, selectedDestination, theme, settings },
        recovered: false,
      };
    } catch (err) {
      console.warn('TripWise: Recovered from invalid LocalStorage data:', err);
      return { data: defaults, recovered: true };
    }
  }

  function save(snapshot) {
    try {
      const payload = {
        trips: snapshot.trips,
        favourites: snapshot.favourites,
        activeTripId: snapshot.activeTripId,
        selectedDestination: snapshot.selectedDestination,
        theme: snapshot.theme,
        settings: snapshot.settings,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      return true;
    } catch (err) {
      console.error('TripWise: Failed to write to LocalStorage:', err);
      return false;
    }
  }

  function clear() {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
      return true;
    } catch {
      return false;
    }
  }

  function getUsageBytes() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY) || '';
      return new Blob([raw]).size;
    } catch {
      return 0;
    }
  }

  return { load, save, clear, getUsageBytes, getDefaults, sanitizeTrip };
})();
