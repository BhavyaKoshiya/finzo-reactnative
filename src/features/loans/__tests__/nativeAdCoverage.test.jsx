/* eslint-env jest */
import 'react-native-gesture-handler/jestSetup';
import React from 'react';
import ReactTestRenderer, { act } from 'react-test-renderer';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import rootReducer from '../../../store/rootReducer';
import * as loanScreens from '..';
import { LocalDataPrivacyScreen } from '../../privacy/screens/LocalDataPrivacyScreen';
import { PrivacyPolicyScreen } from '../../privacy/screens/PrivacyPolicyScreen';
import {
  getInlineAdType,
  hasInlineAdAfter,
  MONTHLY_SCHEDULE,
  YEARLY_SCHEDULE,
} from '../../../components/ads/inlineAdSlots';
import { AD_PLACEMENTS } from '../../../services/ads/adPlacementConstants';
import { isAdAllowedForPlacement } from '../../../config/realtimeConfigSelectors';
import { DEFAULT_REALTIME_CONFIG } from '../../../config/realtimeConfigDefaults';

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(() => Promise.resolve()),
  getItem: jest.fn(() => Promise.resolve(null)),
  removeItem: jest.fn(() => Promise.resolve()),
}));
jest.mock('react-native-keychain', () => ({
  getGenericPassword: jest.fn(() => Promise.resolve(false)),
  ACCESSIBLE: {},
}));
jest.mock('@notifee/react-native', () => ({ __esModule: true, default: {}, TriggerType: {}, AndroidImportance: {} }));
jest.mock('react-native-fast-shadow', () => ({ ShadowedView: 'ShadowedView' }));
jest.mock('@gorhom/bottom-sheet', () => ({
  __esModule: true,
  default: 'BottomSheet',
  BottomSheetModal: 'BottomSheetModal',
  BottomSheetView: 'BottomSheetView',
  BottomSheetScrollView: 'BottomSheetScrollView',
  BottomSheetBackdrop: 'BottomSheetBackdrop',
}));
jest.mock('../../../components/ads/AdPlacement', () => {
  const MockAdPlacement = () => null;
  return { __esModule: true, default: MockAdPlacement, AdPlacement: MockAdPlacement };
});
const AdPlacement = require('../../../components/ads/AdPlacement').default;

const LOAN_ID = 'loan-1';
const loan = {
  id: LOAN_ID,
  name: 'Home Loan',
  loanType: 'home',
  lenderName: 'Bank',
  status: 'active',
  originalPrincipal: 3500000,
  currentOutstandingPrincipal: 3000000,
  annualInterestRate: 8.5,
  emiAmount: 30373,
  tenureMonths: 240,
  startDate: '2025-01-01',
  emiDueDay: 5,
  nextEmiDate: '2027-01-05',
};
const payments = Array.from({ length: 12 }, (_, i) => ({
  id: `pay-${i}`,
  loanId: LOAN_ID,
  paymentType: 'EMI',
  amount: 30373,
  paymentDate: `2025-${String(i + 1).padStart(2, '0')}-05`,
  principalPaid: 9000,
  interestPaid: 21373,
}));
const goal = {
  id: 'goal-1',
  loanId: LOAN_ID,
  status: 'ACTIVE',
  name: 'Finish early',
  scenarioType: 'EXTRA_MONTHLY',
  createdAt: '2026-01-01',
  baselineSnapshot: {},
};
const revision = {
  id: 'rev-1',
  loanId: LOAN_ID,
  previousRate: 8.5,
  newRate: 8.75,
  effectiveDate: '2026-01-01',
  adjustmentStrategy: 'adjust_tenure',
};

const makeStore = () => {
  const base = rootReducer(undefined, { type: '@@init' });
  return configureStore({
    reducer: rootReducer,
    middleware: (getDefault) => getDefault({ serializableCheck: false, immutableCheck: false }),
    preloadedState: {
      ...base,
      loanProfiles: { ...base.loanProfiles, profiles: [loan] },
      loanPayments: { ...base.loanPayments, payments },
      loanGoals: { ...base.loanGoals, goals: [goal] },
      loanRateRevisions: { ...base.loanRateRevisions, revisions: [revision] },
    },
  });
};

const navigation = { navigate: jest.fn(), goBack: jest.fn(), addListener: jest.fn(() => jest.fn()), setOptions: jest.fn() };
const params = { loanId: LOAN_ID, paymentId: 'pay-0', goalId: 'goal-1', revisionId: 'rev-1' };
const metrics = { frame: { x: 0, y: 0, width: 400, height: 800 }, insets: { top: 0, bottom: 0, left: 0, right: 0 } };

const renderAds = async (Screen) => {
  let tree;
  await act(async () => {
    tree = ReactTestRenderer.create(
      <Provider store={makeStore()}>
        <SafeAreaProvider initialMetrics={metrics}>
          <Screen navigation={navigation} route={{ params }} />
        </SafeAreaProvider>
      </Provider>
    );
  });
  const ads = tree.root.findAllByType(AdPlacement).map((node) => node.props);
  await act(async () => tree.unmount());
  return ads;
};

const isBottomStrip = ({ placementId }) => placementId === AD_PLACEMENTS.PAGE_BOTTOM_BANNER;

describe('Ads on loan and privacy screens', () => {
  test.each([
    ['AddLoanScreen', 3],
    ['EditLoanScreen', 3],
    ['LoanDetailsScreen', 5],
    ['LoanInsightsScreen', 6],
    ['LoanPrepaymentSimulatorScreen', 5],
    ['LoanPayoffPlannerScreen', 4],
    ['AddPaymentScreen', 2],
    ['EditPaymentScreen', 2],
    ['AddRateRevisionScreen', 2],
    ['EditRateRevisionScreen', 2],
    ['LoanPrivateDetailsScreen', 3],
    ['LoanGoalDetailsScreen', 2],
    ['LoanGoalsScreen', 1],
    ['LoanNotesScreen', 1],
    ['LoanRateRevisionsScreen', 1],
    ['LoanDashboardScreen', 1],
  ])('%s has %i in the page and one fixed below it', async (name, count) => {
    const ads = await renderAds(loanScreens[name]);
    expect(ads).toHaveLength(count + 1);
    expect(ads.filter(isBottomStrip)).toHaveLength(1);
    ads.forEach(({ screen, adType, placementId }) => {
      expect(placementId).toBeTruthy();
      expect(isAdAllowedForPlacement(DEFAULT_REALTIME_CONFIG, screen, adType)).toBe(true);
    });
  });

  test('longer payment history shows more than one', async () => {
    expect((await renderAds(loanScreens.LoanPaymentHistoryScreen)).length).toBeGreaterThan(1);
  });

  test('privacy screens', async () => {
    expect(await renderAds(LocalDataPrivacyScreen)).toHaveLength(3);
    expect(await renderAds(PrivacyPolicyScreen)).toHaveLength(9);
  });

  test('inline list slots grow with the list and never follow the last item', () => {
    const slots = (count) => Array.from({ length: count }, (_, i) => i).filter((i) => hasInlineAdAfter(i, count));
    expect(slots(3)).toEqual([]);
    expect(slots(4)).toEqual([2]);
    expect(slots(14)).toEqual([2, 7, 12]);
  });

  test('the payment schedule has an ad after every year, in alternating layouts', () => {
    const slots = (count, spacing) =>
      Array.from({ length: count }, (_, i) => i).filter((i) => hasInlineAdAfter(i, count, spacing));
    expect(slots(12, MONTHLY_SCHEDULE)).toEqual([]);
    expect(slots(48, MONTHLY_SCHEDULE)).toEqual([11, 23, 35]);
    expect(slots(20, YEARLY_SCHEDULE)).toEqual([5, 11, 17]);
    expect([11, 23, 35].map((i) => getInlineAdType(i, MONTHLY_SCHEDULE))).toEqual(['banner', 'native', 'banner']);
  });
});
