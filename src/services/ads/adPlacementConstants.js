/**
 * Centralized Placement IDs for LoanPilot Advertising Architecture.
 * Prevents string literal scattering across UI components.
 * Future real ad unit IDs (AdMob / AppLovin / Unity) map centrally to these placement IDs.
 */
export const AD_PLACEMENTS = {
  HOME_BANNER: 'home_banner',
  HOME_NATIVE: 'home_native',
  TAB_BOTTOM_BANNER: 'tab_bottom_banner',
  PAGE_BOTTOM_BANNER: 'page_bottom_banner',

  CALCULATOR_BANNER: 'calculator_banner',
  CALCULATOR_NATIVE: 'calculator_native',
  CALCULATOR_INTERSTITIAL: 'calculator_interstitial',

  MY_LOANS_BANNER: 'my_loans_banner',
  LOAN_DETAILS_NATIVE: 'loan_details_native',
  LOAN_INSIGHTS_BANNER: 'loan_insights_banner',
  LOAN_FORM_NATIVE: 'loan_form_native',
  LOAN_LIST_NATIVE: 'loan_list_native',
  LOAN_TOOLS_NATIVE: 'loan_tools_native',
  LOAN_TOOLS_BANNER: 'loan_tools_banner',

  PROFILE_BANNER: 'profile_banner',
  PROFILE_NATIVE: 'profile_native',
  PROFILE_REWARDED: 'profile_rewarded',

  PRIVACY_NATIVE: 'privacy_native',
  PRIVACY_BANNER: 'privacy_banner',

  REWARDS_BANNER: 'rewards_banner',
  REWARDS_NATIVE: 'rewards_native',
  REWARDS_REWARDED: 'rewards_rewarded',
};

export default AD_PLACEMENTS;
