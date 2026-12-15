const FIRST_SLOT_INDEX = 2;
const ITEMS_BETWEEN_SLOTS = 8;

/**
 * Whether a native ad follows this list item: after the 3rd item, then every 8 items, so
 * longer lists get more ads. Never after the last item, where the list's footer ad goes.
 * @param {number} index
 * @param {number} itemCount
 * @returns {boolean}
 */
export const hasInlineAdAfter = (index, itemCount) =>
  index >= FIRST_SLOT_INDEX &&
  index < itemCount - 1 &&
  (index - FIRST_SLOT_INDEX) % ITEMS_BETWEEN_SLOTS === 0;
