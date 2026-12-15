/** A screen change this soon after a counted back press is that same back press. */
const SAME_NAVIGATION_WINDOW_MS = 1500;

let countedAt = null;

/** Call just before a navigation whose interstitial opportunity was already counted. */
export const markNavigationCounted = () => {
  countedAt = Date.now();
};

/**
 * Whether the current screen change was already counted. Applies to one screen change only.
 * @returns {boolean}
 */
export const consumeCountedNavigation = () => {
  const wasCounted = countedAt !== null && Date.now() - countedAt < SAME_NAVIGATION_WINDOW_MS;
  countedAt = null;
  return wasCounted;
};
