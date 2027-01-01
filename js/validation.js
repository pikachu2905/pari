/* ==========================================================================
   TripWise — Form & Business-Rule Validation
   ========================================================================== */
window.TripWise = window.TripWise || {};

TripWise.validation = (() => {
  const { MIN_SEARCH_LENGTH } = TripWise.config;
  const { timeToMinutes } = TripWise.utils;

  function validateSearch(query) {
    const trimmed = String(query || '').trim();
    if (!trimmed) return { valid: false, error: 'Please enter a city or destination name.' };
    if (trimmed.length < MIN_SEARCH_LENGTH) {
      return { valid: false, error: `Please enter at least ${MIN_SEARCH_LENGTH} characters.` };
    }
    return { valid: true, value: trimmed };
  }

  function validateCurrencyForm({ amount, from, to }) {
    const errors = {};
    const trimmedAmount = String(amount ?? '').trim();
    const num = Number(trimmedAmount);
    if (!trimmedAmount) {
      errors.amount = 'Amount is required.';
    } else if (Number.isNaN(num)) {
      errors.amount = 'Amount must be a valid number.';
    } else if (num <= 0) {
      errors.amount = 'Amount must be greater than zero.';
    }
    if (!from) errors.from = 'Source currency must be selected.';
    if (!to) errors.to = 'Destination currency must be selected.';
    if (from && to && from === to) {
      errors.to = 'Source and destination currencies must be different.';
    }
    return { valid: Object.keys(errors).length === 0, errors, value: { amount: num, from, to } };
  }

  function validateBudgetForm({ budget, budgetCurrency }) {
    const errors = {};
    const raw = String(budget ?? '').trim();
    const num = Number(raw);
    if (!raw) {
      errors.budget = 'Budget amount is required.';
    } else if (Number.isNaN(num)) {
      errors.budget = 'Budget amount must be numeric.';
    } else if (num <= 0) {
      errors.budget = 'Budget amount must be greater than zero.';
    }
    if (!budgetCurrency) {
      errors.budgetCurrency = 'Currency must be selected.';
    }
    return { valid: Object.keys(errors).length === 0, errors, value: { budget: num, budgetCurrency } };
  }

  function validateActivityForm(data) {
    const errors = {};
    const title = String(data.title || '').trim();
    const location = String(data.location || '').trim();
    const date = String(data.date || '').trim();
    const startTime = String(data.startTime || '').trim();
    const endTime = String(data.endTime || '').trim();
    const costRaw = String(data.cost ?? '0').trim();
    const cost = costRaw === '' ? 0 : Number(costRaw);

    if (!title) errors.title = 'Activity title is required.';
    if (!date) errors.date = 'Date is required.';
    if (!startTime) errors.startTime = 'Start time is required.';
    if (!endTime) errors.endTime = 'End time is required.';
    if (startTime && endTime) {
      const s = timeToMinutes(startTime);
      const e = timeToMinutes(endTime);
      if (Number.isNaN(s) || Number.isNaN(e) || e <= s) {
        errors.endTime = 'End time must be after start time.';
      }
    }
    if (Number.isNaN(cost) || cost < 0) {
      errors.cost = 'Estimated cost cannot be negative.';
    }
    if (!location) errors.location = 'Location cannot be empty.';

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      value: {
        title,
        date,
        startTime,
        endTime,
        location,
        category: data.category || 'Sightseeing',
        cost,
        notes: String(data.notes || '').trim(),
      },
    };
  }

  function validateTripForm(data) {
    const errors = {};
    const name = String(data.name || '').trim();
    const startDate = String(data.startDate || '').trim();
    const endDate = String(data.endDate || '').trim();
    const budgetRaw = String(data.budget ?? '0').trim();
    const budget = budgetRaw === '' ? 0 : Number(budgetRaw);

    if (!name) errors.name = 'Trip name is required.';
    if (!startDate) errors.startDate = 'Start date is required.';
    if (!endDate) errors.endDate = 'End date is required.';
    if (startDate && endDate && endDate < startDate) {
      errors.endDate = 'End date cannot be before the start date.';
    }
    if (Number.isNaN(budget) || budget < 0) {
      errors.budget = 'Budget cannot be negative.';
    }
    if (!data.budgetCurrency) {
      errors.budgetCurrency = 'Currency must be selected.';
    }

    return {
      valid: Object.keys(errors).length === 0,
      errors,
      value: {
        name,
        startDate,
        endDate,
        budget,
        budgetCurrency: data.budgetCurrency || 'EUR',
        notes: String(data.notes || '').trim(),
      },
    };
  }

  return {
    validateSearch,
    validateCurrencyForm,
    validateBudgetForm,
    validateActivityForm,
    validateTripForm,
  };
})();
