/* ==========================================================================
   TripWise — Application Entry Point & Bootstrap
   ========================================================================== */
(() => {
  function startLiveClockTicker() {
    setInterval(() => {
      document.querySelectorAll('[data-live-clock]').forEach((el) => {
        const tz = el.getAttribute('data-live-clock');
        const info = TripWise.utils.formatLocalTime(tz);
        el.textContent = info.time;
      });
      document.querySelectorAll('[data-live-date]').forEach((el) => {
        const tz = el.getAttribute('data-live-date');
        const info = TripWise.utils.formatLocalTime(tz);
        el.textContent = info.date;
      });
    }, 1000);
  }

  function init() {
    TripWise.events.bindAll();
    TripWise.render.renderMain();
    startLiveClockTicker();

    if (TripWise.state.data.recoveredFromStorageError) {
      TripWise.render.showToast(
        'Saved browser data appeared invalid and was safely reset.',
        'warning',
        5500
      );
    }

    // Fetch live currency list in background
    TripWise.actions.loadSupportedCurrencies();

    // If user previously had a selected destination, refresh live weather automatically
    if (TripWise.state.data.selectedDestination) {
      TripWise.actions.loadWeatherForSelected();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
