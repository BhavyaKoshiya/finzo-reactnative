/** Lists of cards: an ad after the 3rd card, then every 5 cards. */
const CARD_LIST = { first: 2, every: 5 };

/** Payment schedule rows: an ad after each year of months, or every 6 yearly rows. */
export const MONTHLY_SCHEDULE = { first: 11, every: 12 };
export const YEARLY_SCHEDULE = { first: 5, every: 6 };

/**
 * Whether a native ad follows this list item, so longer lists get more ads. Never after the
 * last item, where the list's footer ad goes.
 * @param {number} index
 * @param {number} itemCount
 * @param {{ first: number, every: number }} [spacing]
 * @returns {boolean}
 */
export const hasInlineAdAfter = (index, itemCount, { first, every } = CARD_LIST) =>
  index >= first && index < itemCount - 1 && (index - first) % every === 0;

/** Alternates the slim strip and the large card, starting with the strip. */
export const getInlineAdType = (index, { first, every } = CARD_LIST) =>
  ((index - first) / every) % 2 === 0 ? 'banner' : 'native';
