/* ==========================================================================
   TripWise — Delegated Event Handling, Keyboard Shortcuts & Drag-and-Drop
   Zero inline HTML event handlers
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.events = (() => {
  const s = () => TripWise.state.data;
  const a = TripWise.actions;
  const r = TripWise.render;
  const u = TripWise.utils;

  let draggedActivityId = null;

  function findDestinationBySource(destId, source) {
    if (source === 'favourites') return s().favourites.find((d) => String(d.id) === String(destId));
    if (source === 'popular') return TripWise.config.POPULAR_DESTINATIONS.find((d) => String(d.id) === String(destId));
    return s().searchResults.find((d) => String(d.id) === String(destId));
  }

  function updateLiveOverlapWarning(formEl) {
    const box = formEl.querySelector('#activity-overlap-warning');
    const trip = TripWise.state.getActiveTrip();
    if (!box || !trip) return;

    const date = formEl.querySelector('[name="date"]')?.value;
    const startTime = formEl.querySelector('[name="startTime"]')?.value;
    const endTime = formEl.querySelector('[name="endTime"]')?.value;
    const excludeId = formEl.dataset.activityId || null;

    if (!date || !startTime || !endTime || u.timeToMinutes(endTime) <= u.timeToMinutes(startTime)) {
      box.hidden = true;
      return;
    }

    const conflicts = u.findOverlapsForCandidate(trip.activities, { date, startTime, endTime }, excludeId);
    if (!conflicts.length) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    box.className = 'alert alert-warning mt-3';
    box.innerHTML = `
      ${TripWise.icons.ui.alert(16)}
      <div class="alert-content text-xs">
        <div class="alert-title">Overlapping Activity Warning</div>
        <div>Conflicts with: ${conflicts.map((c) => `<strong>${u.escapeHtml(c.title)}</strong> (${u.escapeHtml(u.formatTime12h(c.startTime))}–${u.escapeHtml(u.formatTime12h(c.endTime))})`).join(', ')}. You can still save, or adjust the time.</div>
      </div>
    `;
  }

  function handleActionClick(btn) {
    const action = btn.dataset.action;
    const tripId = btn.dataset.tripId;
    const actId = btn.dataset.activityId;
    const destId = btn.dataset.destId;
    const source = btn.dataset.source;
    const slot = btn.dataset.slot;

    switch (action) {
      case 'close-modal':
        r.closeModal();
        break;
      case 'toggle-theme':
        a.toggleTheme();
        break;
      case 'select-header-destination': {
        const idx = Number(btn.dataset.index);
        const dest = s().headerSearchResults[idx];
        if (dest) a.selectDestination(dest);
        break;
      }
      case 'select-popular-dest': {
        const dest = TripWise.config.POPULAR_DESTINATIONS.find((d) => String(d.id) === String(destId));
        if (dest) a.selectDestination({ ...dest });
        break;
      }
      case 'select-saved-dest':
      case 'select-card-dest': {
        const dest = findDestinationBySource(destId, source);
        if (dest) a.selectDestination({ ...dest });
        break;
      }
      case 'toggle-favourite':
        a.toggleFavourite(s().selectedDestination);
        break;
      case 'toggle-favourite-card': {
        const dest = findDestinationBySource(destId, source);
        if (dest) a.toggleFavourite(dest);
        break;
      }
      case 'send-to-compare': {
        const dest = findDestinationBySource(destId, source);
        if (dest) {
          const targetSlot = !s().compare.a.destination ? 'a' : 'b';
          s().currentView = 'compare';
          a.setCompareSlotDestination(targetSlot, { ...dest });
        }
        break;
      }
      case 'compare-with-current': {
        const cur = s().selectedDestination;
        if (cur) {
          s().compare.a.destination = { ...cur };
          s().currentView = 'compare';
          a.loadCompareSlotWeather('a');
        }
        break;
      }
      case 'add-current-dest-to-trip':
        a.addDestinationToActiveTrip(s().selectedDestination);
        break;
      case 'add-card-dest-to-trip': {
        const dest = findDestinationBySource(destId, source);
        if (dest) a.addDestinationToActiveTrip({ ...dest });
        break;
      }
      case 'create-trip-for-dest':
        s().modal = { prefillDest: s().selectedDestination };
        r.renderTripModal(null, s().selectedDestination);
        break;
      case 'retry-weather':
        a.loadWeatherForSelected();
        break;
      case 'retry-currency':
        a.runCurrencyConversion();
        break;
      case 'swap-currencies':
        a.swapCurrencies();
        break;
      case 'retry-page-search':
        a.performPageSearch(s().searchQuery);
        break;
      case 'clear-search':
        s().searchQuery = '';
        s().searchResults = [];
        s().searchPerformed = false;
        s().searchValidationError = '';
        r.renderMain();
        break;
      case 'open-trip-modal':
        s().modal = {};
        r.renderTripModal();
        break;
      case 'edit-trip': {
        const trip = s().trips.find((t) => t.id === tripId);
        if (trip) r.renderTripModal(trip);
        break;
      }
      case 'open-trip': {
        s().activeTripId = tripId;
        s().itineraryFilters = { date: 'all', category: 'all' };
        TripWise.state.persist();
        a.navigate('itinerary');
        break;
      }
      case 'duplicate-trip':
        a.duplicateTrip(tripId);
        break;
      case 'export-trip':
        a.exportTrip(tripId);
        break;
      case 'delete-trip': {
        const trip = s().trips.find((t) => t.id === tripId);
        if (trip) {
          r.renderConfirmModal({
            title: 'Delete Trip?',
            message: `Permanently delete "${trip.name}" and all ${trip.activities.length} scheduled activities? This cannot be undone.`,
            confirmLabel: 'Delete Trip',
            confirmAction: 'confirm-delete-trip',
            dataAttr: `data-trip-id="${u.escapeHtml(trip.id)}"`,
          });
        }
        break;
      }
      case 'confirm-delete-trip':
        a.deleteTrip(tripId);
        break;
      case 'remove-trip-dest': {
        const trip = s().trips.find((t) => t.id === tripId);
        if (trip) {
          trip.destinations = trip.destinations.filter((d) => String(d.id) !== String(destId));
          TripWise.state.persist();
          r.renderMain();
        }
        break;
      }
      case 'load-sample-trip':
        a.loadSampleParisTrip();
        break;
      case 'open-budget-modal': {
        const trip = TripWise.state.getActiveTrip();
        if (trip) r.renderBudgetModal(trip);
        break;
      }
      case 'open-activity-modal':
        r.renderActivityModal();
        break;
      case 'add-activity-for-date':
        r.renderActivityModal(null, btn.dataset.date);
        break;
      case 'view-activity': {
        const trip = TripWise.state.getActiveTrip();
        const act = trip?.activities.find((item) => item.id === actId);
        if (act && trip) r.renderActivityDetailsModal(act, trip);
        break;
      }
      case 'edit-activity': {
        const trip = TripWise.state.getActiveTrip();
        const act = trip?.activities.find((item) => item.id === actId);
        if (act) {
          r.renderActivityModal(act);
          const formEl = document.getElementById('activity-form');
          if (formEl) updateLiveOverlapWarning(formEl);
        }
        break;
      }
      case 'delete-activity': {
        const trip = TripWise.state.getActiveTrip();
        const act = trip?.activities.find((item) => item.id === actId);
        if (act) {
          r.renderConfirmModal({
            title: 'Delete Activity?',
            message: `Remove "${act.title}" from your itinerary? Budget totals will update automatically.`,
            confirmLabel: 'Delete Activity',
            confirmAction: 'confirm-delete-activity',
            dataAttr: `data-activity-id="${u.escapeHtml(act.id)}"`,
          });
        }
        break;
      }
      case 'confirm-delete-activity':
        a.deleteActivity(actId);
        break;
      case 'reset-itinerary-filters':
        s().itineraryFilters = { date: 'all', category: 'all' };
        r.renderMain();
        break;
      case 'print-itinerary':
        window.print();
        break;
      case 'select-compare-result': {
        const idx = Number(btn.dataset.index);
        const dest = s().compare[slot]?.results[idx];
        if (dest) a.setCompareSlotDestination(slot, { ...dest });
        break;
      }
      case 'clear-compare-slot':
        s().compare[slot].destination = null;
        s().compare[slot].weather = null;
        s().compare[slot].error = null;
        s().compare[slot].query = '';
        s().compare[slot].results = [];
        s().compare.exchangeRate = null;
        r.renderMain();
        break;
      case 'retry-compare-slot':
        a.loadCompareSlotWeather(slot);
        break;
      case 'refresh-compare':
        a.refreshCompare();
        break;
      case 'quick-compare-paris-london':
        a.quickCompareParisLondon();
        break;
      case 'export-all-data':
        a.exportAllData();
        break;
      case 'confirm-clear-all':
        r.renderConfirmModal({
          title: 'Clear All Local Data?',
          message: 'This will permanently erase all saved trips, activities, favourite destinations, and custom settings from this browser.',
          confirmLabel: 'Clear Everything',
          confirmAction: 'execute-clear-all',
        });
        break;
      case 'execute-clear-all':
        a.clearAllData();
        break;
      default:
        break;
    }
  }

  function bindAll() {
    const debouncedHeaderSearch = u.debounce((val) => a.performHeaderSearch(val), TripWise.config.DEBOUNCE_MS);
    const debouncedCompareSearch = u.debounce((slot, val) => a.searchCompareSlot(slot, val), TripWise.config.DEBOUNCE_MS);

    // Header utility buttons
    document.getElementById('theme-toggle-btn')?.addEventListener('click', () => a.toggleTheme());
    document.getElementById('refresh-data-btn')?.addEventListener('click', () => a.refreshAllRemoteData());
    document.getElementById('modal-close-btn')?.addEventListener('click', () => r.closeModal());

    // Mobile drawer toggle
    document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
      const sb = document.getElementById('app-sidebar');
      const bd = document.getElementById('sidebar-backdrop');
      const btn = document.getElementById('mobile-menu-btn');
      const open = !sb.classList.contains('is-open');
      sb.classList.toggle('is-open', open);
      bd.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
    });
    document.getElementById('sidebar-backdrop')?.addEventListener('click', () => a.closeMobileSidebar());

    // Modal backdrop click closes modal
    document.getElementById('modal-root')?.addEventListener('click', (e) => {
      if (e.target.id === 'modal-root') r.closeModal();
    });

    // Global debounced search input
    const headerInput = document.getElementById('global-search-input');
    if (headerInput) {
      headerInput.addEventListener('input', (e) => {
        const val = e.target.value;
        s().headerSearchQuery = val;
        if (!val.trim()) {
          debouncedHeaderSearch.cancel();
          s().headerDropdownOpen = false;
          s().headerSearchResults = [];
          r.renderHeaderSearchDropdown();
          return;
        }
        s().headerDropdownOpen = true;
        s().loading.headerSearch = val.trim().length >= TripWise.config.MIN_SEARCH_LENGTH;
        r.renderHeaderSearchDropdown();
        debouncedHeaderSearch(val);
      });
      headerInput.addEventListener('focus', () => {
        if (s().headerSearchQuery.trim()) {
          s().headerDropdownOpen = true;
          r.renderHeaderSearchDropdown();
        }
      });
    }

    // Delegated click listener across entire document
    document.addEventListener('click', (e) => {
      // Close header search dropdown on outside click
      if (!e.target.closest('.header-search') && s().headerDropdownOpen) {
        s().headerDropdownOpen = false;
        r.renderHeaderSearchDropdown();
      }

      const navBtn = e.target.closest('[data-nav]');
      if (navBtn) {
        a.navigate(navBtn.dataset.nav);
        return;
      }

      const actionBtn = e.target.closest('[data-action]');
      if (actionBtn) {
        handleActionClick(actionBtn);
      }
    });

    // Delegated input listener (live currency state + compare search + overlap warning)
    document.addEventListener('input', (e) => {
      if (e.target.id === 'currency-amount-input') {
        s().currencyForm.amount = e.target.value;
        return;
      }
      if (e.target.dataset.compareSearch) {
        debouncedCompareSearch(e.target.dataset.compareSearch, e.target.value);
        return;
      }
      const actForm = e.target.closest('#activity-form');
      if (actForm && ['date', 'startTime', 'endTime'].includes(e.target.name)) {
        updateLiveOverlapWarning(actForm);
      }
    });

    // Delegated change listener (dropdowns, filters, settings, import)
    document.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'currency-from-select') {
        s().currencyForm.from = t.value;
      } else if (t.id === 'currency-to-select') {
        s().currencyForm.to = t.value;
      } else if (t.id === 'filter-date-select') {
        s().itineraryFilters.date = t.value;
        r.renderMain();
      } else if (t.id === 'filter-category-select') {
        s().itineraryFilters.category = t.value;
        r.renderMain();
      } else if (t.id === 'active-trip-switcher') {
        s().activeTripId = t.value;
        s().itineraryFilters = { date: 'all', category: 'all' };
        TripWise.state.persist();
        r.renderMain();
      } else if (t.id === 'setting-temp-unit') {
        s().settings.tempUnit = t.value;
        TripWise.state.persist();
        r.showToast(`Temperature unit set to °${t.value}.`, 'success', 2000);
      } else if (t.id === 'setting-from-currency') {
        s().settings.defaultFromCurrency = t.value;
        s().currencyForm.from = t.value;
        TripWise.state.persist();
        r.showToast(`Default source currency updated to ${t.value}.`, 'success', 2000);
      } else if (t.id === 'setting-to-currency') {
        s().settings.defaultToCurrency = t.value;
        s().currencyForm.to = t.value;
        TripWise.state.persist();
        r.showToast(`Default target currency updated to ${t.value}.`, 'success', 2000);
      } else if (t.id === 'import-backup-input') {
        a.importBackupFile(t.files?.[0]);
        t.value = '';
      }
      const actForm = t.closest('#activity-form');
      if (actForm && ['date', 'startTime', 'endTime'].includes(t.name)) {
        updateLiveOverlapWarning(actForm);
      }
    });

    // Delegated submit listener for all forms
    document.addEventListener('submit', (e) => {
      const form = e.target;
      if (form.id === 'currency-converter-form') {
        e.preventDefault();
        a.runCurrencyConversion();
      } else if (form.id === 'page-search-form') {
        e.preventDefault();
        const q = form.querySelector('#page-search-input')?.value || '';
        a.performPageSearch(q);
      } else if (form.id === 'trip-form') {
        e.preventDefault();
        a.saveTripFromForm(form);
      } else if (form.id === 'activity-form') {
        e.preventDefault();
        a.saveActivityFromForm(form);
      } else if (form.id === 'budget-form') {
        e.preventDefault();
        a.saveBudgetFromForm(form);
      }
    });

    // Keyboard shortcuts: Escape closes modal/dropdown/drawer; "/" or Ctrl/Cmd+K focuses search
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const modalRoot = document.getElementById('modal-root');
        if (modalRoot && !modalRoot.hidden) {
          r.closeModal();
        } else if (s().headerDropdownOpen) {
          s().headerDropdownOpen = false;
          r.renderHeaderSearchDropdown();
        } else {
          a.closeMobileSidebar();
        }
        return;
      }

      const tag = document.activeElement?.tagName;
      const isTyping = ['INPUT', 'TEXTAREA', 'SELECT'].includes(tag);
      if ((e.key === '/' && !isTyping) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        headerInput?.focus();
      }
    });

    // Drag-and-drop itinerary activity rescheduling across day groups
    document.addEventListener('dragstart', (e) => {
      const card = e.target.closest('.activity-card[draggable="true"]');
      if (!card) return;
      draggedActivityId = card.dataset.activityId;
      card.classList.add('is-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', draggedActivityId);
      }
    });

    document.addEventListener('dragend', () => {
      document.querySelectorAll('.is-dragging').forEach((el) => el.classList.remove('is-dragging'));
      document.querySelectorAll('.drag-over').forEach((el) => el.classList.remove('drag-over'));
      draggedActivityId = null;
    });

    document.addEventListener('dragover', (e) => {
      const group = e.target.closest('.day-group[data-day-group]');
      if (!group || !draggedActivityId) return;
      e.preventDefault();
      group.classList.add('drag-over');
    });

    document.addEventListener('dragleave', (e) => {
      const group = e.target.closest('.day-group[data-day-group]');
      if (!group) return;
      if (!group.contains(e.relatedTarget)) {
        group.classList.remove('drag-over');
      }
    });

    document.addEventListener('drop', (e) => {
      const group = e.target.closest('.day-group[data-day-group]');
      if (!group) return;
      e.preventDefault();
      group.classList.remove('drag-over');
      const id = draggedActivityId || e.dataTransfer?.getData('text/plain');
      if (id && group.dataset.dayGroup) {
        a.moveActivityToDate(id, group.dataset.dayGroup);
      }
    });
  }

  return { bindAll };
})();
