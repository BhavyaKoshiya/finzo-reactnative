import { selectPlacementAdConfig, isAdAllowedForPlacement } from '../../config/realtimeConfigSelectors';
import { DEFAULT_REALTIME_CONFIG } from '../../config/realtimeConfigDefaults';
import { interstitialFrequencyService } from '../../services/ads/interstitialFrequencyService';

describe('Navigation Interstitial & Placement Architecture', () => {
  test('1. selectPlacementAdConfig maps calculator route names to calculators placement', () => {
    const config = DEFAULT_REALTIME_CONFIG;
    const calcScreens = [
      'SIPCalculator',
      'FDCalculator',
      'RDCalculator',
      'ROICalculator',
      'CAGRCalculator',
      'GSTCalculator',
      'SimpleInterestCalculator',
      'CompoundInterestCalculator',
      'PercentageCalculator',
      'EMICalculator',
      'HomeLoanEMI',
      'PersonalLoanEMI',
    ];

    calcScreens.forEach((screen) => {
      const placement = selectPlacementAdConfig(config, screen);
      expect(placement.interstitial).toBe(true);
      expect(isAdAllowedForPlacement(config, screen, 'interstitial')).toBe(true);
    });
  });

  test('2. selectPlacementAdConfig maps navigation route to navigation placement with interstitial enabled', () => {
    const config = DEFAULT_REALTIME_CONFIG;
    const navPlacement = selectPlacementAdConfig(config, 'navigation');
    expect(navPlacement.interstitial).toBe(true);
    expect(isAdAllowedForPlacement(config, 'navigation', 'interstitial')).toBe(true);
  });

  test('3. interstitialFrequencyService recognizes navigation and tab changes as eligible', () => {
    expect(interstitialFrequencyService.isActionEligible('navigation')).toBe(true);
    expect(interstitialFrequencyService.isActionEligible('navigation_change')).toBe(true);
    expect(interstitialFrequencyService.isActionEligible('tab_change')).toBe(true);
    expect(interstitialFrequencyService.isActionEligible('calculators')).toBe(true);
  });
});
