import { createSlice, createSelector } from '@reduxjs/toolkit';
import { isValidLoanProfile, toReminderDays } from '../../features/loans/types/loanProfileTypes';

const initialState = {
  profiles: [],
  schemaVersion: 1,
};

const loanProfilesSlice = createSlice({
  name: 'loanProfiles',
  initialState,
  reducers: {
    addLoanProfile: (state, action) => {
      const newProfile = action.payload;
      if (!newProfile || !newProfile.id) return;

      const isFirstLoan = state.profiles.filter((p) => p.status === 'active').length === 0;
      const shouldBePrimary = newProfile.isPrimary || isFirstLoan;

      if (shouldBePrimary) {
        state.profiles.forEach((p) => {
          p.isPrimary = false;
        });
      }

      state.profiles.push({
        ...newProfile,
        isPrimary: shouldBePrimary,
        ledgerVersion: Number(newProfile.ledgerVersion) || 1,
        balanceSource: newProfile.balanceSource || 'bank_confirmed',
        userConfirmedBalance: newProfile.currentOutstandingPrincipal,
        lastBalanceConfirmationDate: newProfile.lastBalanceConfirmationDate || newProfile.loanStartDate || null,
      });
    },

    updateLoanProfile: (state, action) => {
      const updated = action.payload;
      if (!updated || !updated.id) return;

      const index = state.profiles.findIndex((p) => p.id === updated.id);
      if (index === -1) return;

      const current = state.profiles[index];
      const wasPrimary = current.isPrimary;
      const isNowPrimary = Boolean(updated.isPrimary);

      if (isNowPrimary && !wasPrimary) {
        state.profiles.forEach((p) => {
          p.isPrimary = false;
        });
      }

      state.profiles[index] = {
        ...current,
        ...updated,
        isPrimary: isNowPrimary || (wasPrimary && !state.profiles.some((p) => p.id !== updated.id && p.isPrimary)),
        ledgerVersion: (current.ledgerVersion || 1) + 1,
        updatedAt: new Date().toISOString(),
      };
    },

    correctLoanBalance: (state, action) => {
      const { id, actualBankBalance } = typeof action.payload === 'object' ? action.payload : {};
      if (!id || actualBankBalance === undefined || actualBankBalance === null) return;

      const target = state.profiles.find((p) => p.id === id);
      if (!target) return;

      const numBank = Math.max(0, Number(actualBankBalance) || 0);
      target.currentOutstandingPrincipal = numBank;
      target.userConfirmedBalance = numBank;
      target.balanceSource = 'bank_confirmed';
      target.lastBalanceConfirmationDate = new Date().toISOString();
      target.ledgerVersion = (target.ledgerVersion || 1) + 1;
      target.updatedAt = new Date().toISOString();
    },

    deleteLoanProfile: (state, action) => {
      const idToDelete = action.payload;
      const target = state.profiles.find((p) => p.id === idToDelete);
      if (!target) return;

      const wasPrimary = target.isPrimary;
      state.profiles = state.profiles.filter((p) => p.id !== idToDelete);

      if (wasPrimary && state.profiles.length > 0) {
        const firstActive = state.profiles.find((p) => p.status === 'active') || state.profiles[0];
        if (firstActive) {
          firstActive.isPrimary = true;
        }
      }
    },

    archiveLoanProfile: (state, action) => {
      const { id, archive = true } = typeof action.payload === 'object' ? action.payload : { id: action.payload, archive: true };
      const target = state.profiles.find((p) => p.id === id);
      if (!target) return;

      const newStatus = archive ? 'archived' : 'active';
      target.status = newStatus;
      target.updatedAt = new Date().toISOString();

      if (archive && target.isPrimary) {
        target.isPrimary = false;
        const firstActive = state.profiles.find((p) => p.id !== id && p.status === 'active');
        if (firstActive) {
          firstActive.isPrimary = true;
        }
      }
    },

    setPrimaryLoan: (state, action) => {
      const targetId = action.payload;
      state.profiles.forEach((p) => {
        p.isPrimary = p.id === targetId && p.status === 'active';
      });
    },

    incrementLedgerVersion: (state, action) => {
      const loanId = action.payload;
      const target = state.profiles.find((p) => p.id === loanId);
      if (target) {
        target.ledgerVersion = (target.ledgerVersion || 1) + 1;
        target.updatedAt = new Date().toISOString();
      }
    },

    updateLoanReminderSettings: (state, action) => {
      const { id, dueDay, remindersEnabled, reminderDaysBefore, reminderTime, nextPaymentDate } = action.payload || {};
      if (!id) return;
      const target = state.profiles.find((p) => p.id === id);
      if (!target) return;

      if (dueDay !== undefined) target.dueDay = Number(dueDay) || 5;
      if (remindersEnabled !== undefined) target.remindersEnabled = Boolean(remindersEnabled);
      if (reminderDaysBefore !== undefined) target.reminderDaysBefore = toReminderDays(reminderDaysBefore);
      if (reminderTime !== undefined) target.reminderTime = String(reminderTime || '09:00');
      if (nextPaymentDate !== undefined) target.nextPaymentDate = nextPaymentDate;

      target.updatedAt = new Date().toISOString();
    },
  },
});

export const {
  addLoanProfile,
  updateLoanProfile,
  correctLoanBalance,
  deleteLoanProfile,
  archiveLoanProfile,
  setPrimaryLoan,
  incrementLedgerVersion,
  updateLoanReminderSettings,
} = loanProfilesSlice.actions;

// Base Input Selectors
const selectRawProfiles = (state) => state?.loanProfiles?.profiles;

export const selectLoanProfiles = createSelector(
  [selectRawProfiles],
  (profiles) => (Array.isArray(profiles) ? profiles : []).filter(isValidLoanProfile)
);

export const selectAllLoanProfiles = selectLoanProfiles;

export const selectActiveLoanProfiles = createSelector(
  [selectLoanProfiles],
  (profiles) => profiles.filter((p) => p.status === 'active')
);

export const selectArchivedLoanProfiles = createSelector(
  [selectLoanProfiles],
  (profiles) => profiles.filter((p) => p.status === 'archived')
);

export const selectPrimaryLoan = createSelector(
  [selectActiveLoanProfiles],
  (activeProfiles) => activeProfiles.find((p) => p.isPrimary) || activeProfiles[0] || null
);

export const selectLoanProfileById = (state, id) => {
  const profiles = selectLoanProfiles(state);
  return profiles.find((p) => p.id === id) || null;
};

export const selectLoanCount = createSelector(
  [selectLoanProfiles],
  (profiles) => profiles.length
);

export const selectActiveLoanCount = createSelector(
  [selectActiveLoanProfiles],
  (activeProfiles) => activeProfiles.length
);

export const selectTotalOriginalLoanAmount = createSelector(
  [selectActiveLoanProfiles],
  (activeProfiles) => activeProfiles.reduce((sum, p) => sum + (Number(p.originalPrincipal) || 0), 0)
);

export const selectTotalOutstandingPrincipal = createSelector(
  [selectActiveLoanProfiles],
  (activeProfiles) => activeProfiles.reduce((sum, p) => sum + (Number(p.currentOutstandingPrincipal) || 0), 0)
);

export const selectTotalOutstanding = selectTotalOutstandingPrincipal;

export const selectTotalPrincipalPaid = createSelector(
  [selectTotalOriginalLoanAmount, selectTotalOutstandingPrincipal],
  (totalOriginal, totalOutstanding) => Math.max(0, totalOriginal - totalOutstanding)
);

export const selectTotalMonthlyEMI = createSelector(
  [selectActiveLoanProfiles],
  (activeProfiles) => activeProfiles.reduce((sum, p) => sum + (Number(p.emiAmount) || 0), 0)
);

export default loanProfilesSlice.reducer;
