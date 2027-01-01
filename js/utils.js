/* ==========================================================================
   TripWise — Reusable Utilities & Helpers
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.utils = (() => {
  const { WMO_CODES, COUNTRY_CURRENCY_MAP, CATEGORY_TO_BUDGET_GROUP, BUDGET_GROUPS } = TripWise.config;

  function escapeHtml(value) {
    if (value === null || value === undefined) return '';
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function generateId(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function debounce(fn, delay) {
    let timer = null;
    const debounced = function (...args) {
      clearTimeout(timer);
      timer = setTimeout(() => fn.apply(this, args), delay);
    };
    debounced.cancel = () => clearTimeout(timer);
    return debounced;
  }

  function getWeatherInfo(code, isDay = 1) {
    const entry = WMO_CODES[Number(code)] || { label: 'Unknown', condition: 'cloudy', icon: 'cloud' };
    const isNightClear = isDay === 0 && (Number(code) === 0 || Number(code) === 1);
    return {
      label: entry.label,
      condition: isNightClear ? 'night' : entry.condition,
      icon: isNightClear ? 'moon' : entry.icon,
    };
  }

  function getCurrencyForCountry(countryCode) {
    if (!countryCode) return 'USD';
    return COUNTRY_CURRENCY_MAP[String(countryCode).toUpperCase()] || 'USD';
  }

  function formatTemp(celsius, unit = 'C', includeUnit = true) {
    if (celsius === null || celsius === undefined || Number.isNaN(Number(celsius))) return '—';
    const val = unit === 'F' ? (Number(celsius) * 9) / 5 + 32 : Number(celsius);
    const rounded = Math.round(val);
    return includeUnit ? `${rounded}°${unit}` : `${rounded}°`;
  }

  function formatCurrency(amount, currencyCode = 'INR') {
    const num = Number(amount) || 0;
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currencyCode,
        maximumFractionDigits: Math.abs(num) >= 1000 ? 0 : 2,
      }).format(num);
    } catch {
      return `${currencyCode} ${num.toFixed(2)}`;
    }
  }

  function formatNumber(val) {
    if (val === null || val === undefined || Number.isNaN(Number(val))) return 'N/A';
    return new Intl.NumberFormat().format(Number(val));
  }

  function formatCoords(lat, lon) {
    if (lat === undefined || lon === undefined) return '—';
    const latDir = lat >= 0 ? 'N' : 'S';
    const lonDir = lon >= 0 ? 'E' : 'W';
    return `${Math.abs(Number(lat)).toFixed(3)}° ${latDir}, ${Math.abs(Number(lon)).toFixed(3)}° ${lonDir}`;
  }

  function formatLocalTime(timezone) {
    if (!timezone) return { time: '—', date: '—' };
    try {
      const now = new Date();
      const time = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
      }).format(now);
      const date = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      }).format(now);
      return { time, date };
    } catch {
      return { time: 'Unavailable', date: timezone };
    }
  }

  function formatDayName(isoDate) {
    if (!isoDate) return '—';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (Number.isNaN(dt.getTime())) return isoDate;
    return dt.toLocaleDateString('en-US', { weekday: 'long' });
  }

  function formatShortDate(isoDate) {
    if (!isoDate) return '—';
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (Number.isNaN(dt.getTime())) return isoDate;
    return dt.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  function formatSunTime(isoDateTime) {
    if (!isoDateTime || !isoDateTime.includes('T')) return '—';
    const [, timePart] = isoDateTime.split('T');
    return formatTime12h(timePart.slice(0, 5));
  }

  function formatTime12h(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return hhmm || '—';
    const [hStr, mStr] = hhmm.split(':');
    let h = Number(hStr);
    const m = Number(mStr);
    if (Number.isNaN(h) || Number.isNaN(m)) return hhmm;
    const suffix = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    return `${h}:${String(m).padStart(2, '0')} ${suffix}`;
  }

  function timeToMinutes(hhmm) {
    if (!hhmm || !hhmm.includes(':')) return NaN;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + m;
  }

  function getTodayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function addDaysIso(isoDate, days) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function getTripDayCount(startDate, endDate) {
    if (!startDate || !endDate) return 1;
    const [y1, m1, d1] = startDate.split('-').map(Number);
    const [y2, m2, d2] = endDate.split('-').map(Number);
    const a = new Date(y1, m1 - 1, d1);
    const b = new Date(y2, m2 - 1, d2);
    const diff = Math.round((b - a) / 86400000) + 1;
    return Math.max(1, diff);
  }

  /**
   * Overlapping Activity Detection
   * Finds all activities on the same date whose time ranges overlap.
   * Returns a Map<activityId, Array<conflictingActivity>>
   */
  function detectAllOverlaps(activities) {
    const map = new Map();
    const byDate = {};
    activities.forEach((act) => {
      if (!byDate[act.date]) byDate[act.date] = [];
      byDate[act.date].push(act);
    });

    Object.values(byDate).forEach((list) => {
      const sorted = [...list].sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));
      for (let i = 0; i < sorted.length; i++) {
        for (let j = i + 1; j < sorted.length; j++) {
          const a = sorted[i];
          const b = sorted[j];
          const aStart = timeToMinutes(a.startTime);
          const aEnd = timeToMinutes(a.endTime);
          const bStart = timeToMinutes(b.startTime);
          const bEnd = timeToMinutes(b.endTime);
          if (aStart < bEnd && bStart < aEnd) {
            if (!map.has(a.id)) map.set(a.id, []);
            if (!map.has(b.id)) map.set(b.id, []);
            map.get(a.id).push(b);
            map.get(b.id).push(a);
          }
        }
      }
    });
    return map;
  }

  function findOverlapsForCandidate(activities, candidate, excludeId = null) {
    const cStart = timeToMinutes(candidate.startTime);
    const cEnd = timeToMinutes(candidate.endTime);
    if (Number.isNaN(cStart) || Number.isNaN(cEnd)) return [];
    return activities.filter((act) => {
      if (act.id === excludeId) return false;
      if (act.date !== candidate.date) return false;
      const aStart = timeToMinutes(act.startTime);
      const aEnd = timeToMinutes(act.endTime);
      return cStart < aEnd && aStart < cEnd;
    });
  }

  function computeBudgetStats(trip) {
    if (!trip) {
      return { totalBudget: 0, spent: 0, remaining: 0, percentUsed: 0, dailyAverage: 0, dayCount: 1, byGroup: {} };
    }
    const activities = Array.isArray(trip.activities) ? trip.activities : [];
    const totalBudget = Number(trip.budget) || 0;
    const spent = activities.reduce((sum, a) => sum + (Number(a.cost) || 0), 0);
    const remaining = totalBudget - spent;
    const percentUsed = totalBudget > 0 ? (spent / totalBudget) * 100 : 0;
    const dayCount = getTripDayCount(trip.startDate, trip.endDate);
    const dailyAverage = spent / dayCount;

    const byGroup = {};
    BUDGET_GROUPS.forEach((g) => { byGroup[g] = 0; });
    activities.forEach((a) => {
      const grp = CATEGORY_TO_BUDGET_GROUP[a.category] || 'Other';
      byGroup[grp] = (byGroup[grp] || 0) + (Number(a.cost) || 0);
    });

    return { totalBudget, spent, remaining, percentUsed, dailyAverage, dayCount, byGroup };
  }

  function getWeatherSuggestions(weather) {
    if (!weather || !weather.current) return [];
    const tips = [];
    const temp = Number(weather.current.temperature);
    const rain = Number(weather.current.rainProbability || 0);
    const wind = Number(weather.current.windSpeed || 0);
    const code = Number(weather.current.weatherCode);

    if (rain >= 50 || [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) {
      tips.push('Pack a compact umbrella or rain jacket and consider indoor attractions like museums and cafés.');
    } else if (rain >= 25) {
      tips.push('Moderate chance of light showers — keep flexible indoor backup stops handy.');
    }
    if ([95, 96, 99].includes(code)) {
      tips.push('Thunderstorm conditions expected — prioritize indoor activities and check transit updates.');
    }
    if (temp >= 30) {
      tips.push('Warm temperatures ahead — carry water, sunscreen, and plan outdoor sightseeing for morning or evening.');
    } else if (temp <= 8) {
      tips.push('Chilly weather — layer up with a warm jacket, scarf, and comfortable insulated footwear.');
    } else if (temp >= 16 && temp <= 26 && rain < 30) {
      tips.push('Ideal sightseeing weather — great window for walking tours, parks, and open-air viewpoints.');
    }
    if (wind >= 30) {
      tips.push('Breezy to windy conditions — wear wind-resistant layers and be cautious at elevated viewpoints.');
    }
    if (!tips.length) {
      tips.push('Check the 7-day forecast before finalizing outdoor activities to pick your sunniest days.');
    }
    return tips;
  }

  function downloadJson(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function normalizeDestination(raw) {
    return {
      id: String(raw.id || `${raw.name}_${raw.latitude}_${raw.longitude}`),
      name: String(raw.name || 'Unknown'),
      country: String(raw.country || ''),
      countryCode: String(raw.country_code || raw.countryCode || '').toUpperCase(),
      region: String(raw.admin1 || raw.region || ''),
      latitude: Number(raw.latitude),
      longitude: Number(raw.longitude),
      timezone: String(raw.timezone || 'UTC'),
      population: raw.population !== undefined && raw.population !== null ? Number(raw.population) : null,
    };
  }

  function createSampleParisTrip() {
    const start = addDaysIso(getTodayIso(), 7);
    const end = addDaysIso(start, 4);
    const paris = { ...TripWise.config.POPULAR_DESTINATIONS[0] };
    return {
      id: generateId('trip'),
      name: 'Paris 5-Day Getaway',
      destinations: [paris],
      startDate: start,
      endDate: end,
      budget: 1800,
      budgetCurrency: 'EUR',
      notes: 'Classic first-time Paris itinerary combining iconic landmarks, local bistros, and art museums.',
      createdAt: new Date().toISOString(),
      activities: [
        { id: generateId('act'), date: start, startTime: '09:30', endTime: '11:30', title: 'Eiffel Tower & Champ de Mars', location: 'Champ de Mars, 7th Arr.', category: 'Sightseeing', cost: 45, notes: 'Book summit tickets online ahead of time.' },
        { id: generateId('act'), date: start, startTime: '12:30', endTime: '14:00', title: 'Bistro Lunch near Rue Cler', location: 'Rue Cler Market Street', category: 'Food', cost: 55, notes: 'Try French onion soup and fresh pastries.' },
        { id: generateId('act'), date: start, startTime: '16:00', endTime: '18:00', title: 'Seine River Cruise', location: 'Port de la Bourdonnais', category: 'Adventure', cost: 28, notes: 'Golden hour boat ride past Notre-Dame.' },
        { id: generateId('act'), date: addDaysIso(start, 1), startTime: '09:00', endTime: '12:30', title: 'Louvre Museum', location: 'Rue de Rivoli, 1st Arr.', category: 'Sightseeing', cost: 44, notes: 'Start early to see Mona Lisa and Denon Wing.' },
        { id: generateId('act'), date: addDaysIso(start, 1), startTime: '14:00', endTime: '15:30', title: 'Metro Day Pass & Transit', location: 'Central Paris Zone 1-2', category: 'Transport', cost: 16, notes: 'Navigo Easy card reload.' },
        { id: generateId('act'), date: addDaysIso(start, 1), startTime: '16:00', endTime: '18:30', title: 'Boutique Shopping in Le Marais', location: 'Le Marais, 3rd Arr.', category: 'Shopping', cost: 120, notes: 'Vintage shops and Place des Vosges.' },
        { id: generateId('act'), date: addDaysIso(start, 2), startTime: '10:00', endTime: '13:00', title: 'Montmartre & Sacré-Cœur', location: 'Montmartre Hill, 18th Arr.', category: 'Sightseeing', cost: 20, notes: 'Explore Place du Tertre artists square.' },
        { id: generateId('act'), date: addDaysIso(start, 2), startTime: '19:30', endTime: '21:30', title: 'Dinner in Latin Quarter', location: 'Saint-Germain-des-Prés', category: 'Food', cost: 85, notes: 'Reserve corner table in advance.' },
        { id: generateId('act'), date: addDaysIso(start, 3), startTime: '09:00', endTime: '11:00', title: 'Boutique Hotel Stay (4 nights avg)', location: 'Hôtel Le Petit Paris', category: 'Hotel', cost: 720, notes: 'Check-in / accommodation budget allocation.' },
        { id: generateId('act'), date: addDaysIso(start, 4), startTime: '10:00', endTime: '12:00', title: 'Orsay Museum & Souvenirs', location: 'Rue de la Légion d\'Honneur', category: 'Sightseeing', cost: 36, notes: 'Impressionist gallery before departure.' },
      ],
    };
  }

  return {
    escapeHtml,
    generateId,
    debounce,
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
    getTodayIso,
    addDaysIso,
    getTripDayCount,
    detectAllOverlaps,
    findOverlapsForCandidate,
    computeBudgetStats,
    getWeatherSuggestions,
    downloadJson,
    normalizeDestination,
    createSampleParisTrip,
  };
})();
