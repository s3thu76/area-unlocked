/** Which kind of explorer are you? The first rule that fits wins. */
import { KINDS } from '../kinds.js';
import { percent } from '../lib/text.js';

/** How many areas to unlock before there's anything to say. */
export const FIRST_VERDICT = 3;

/** Used when you go to one kind of area clearly more than the city would suggest. */
const BY_KIND = {
  shopping: ['The Window Shopper', 'You always end up near a till.'],
  food: ['The Second Dinner', 'Your map is a menu.'],
  nightlife: ['The Last Train Home', 'You know these streets best after dark.'],
  culture: ['The Gallery Drifter', 'You read the little plaques.'],
  offices: ['The Office Escapee', 'Are you sure this was a day off?'],
  everyday: ['The Honorary Local', 'You go where people actually live.'],
  parks: ['The Bench Collector', 'You like somewhere to sit.'],
};

export function explorerType(city, analysis) {
  const { visited, total, coverage, strongest, touristScore, touristAreas } = analysis;

  if (!visited) {
    return {
      title: 'Nothing unlocked yet',
      line: "Pick every neighbourhood you've been to. Your explorer type shows up after three.",
    };
  }
  if (visited < FIRST_VERDICT) {
    const progress = visited === 1 ? 'One down. Two more' : 'Two down. One more';
    return { title: 'Just landed', line: `${progress} and you get your explorer type.` };
  }
  if (coverage >= 0.9) {
    return {
      title: 'Basically the Mayor',
      line: `You've been to ${visited} of ${total} neighbourhoods. There's nothing left to show you.`,
    };
  }
  if (coverage >= 0.6) {
    return {
      title: 'The Completionist',
      line: `${visited} of ${total} neighbourhoods. You're not visiting ${city.name}, you're finishing it.`,
    };
  }
  if (!city.hasCounts) {
    return {
      title: 'The Wanderer',
      line: `You've been to ${visited} of the ${total} neighbourhoods on this map.`,
    };
  }

  const mostlyTourist = touristScore >= 0.85 && touristAreas / visited >= 0.7;
  if (mostlyTourist && (!strongest || strongest.gap < 0.45)) {
    const which =
      touristAreas === visited ? `All ${visited} of your` : `${touristAreas} of your ${visited}`;
    return {
      title: 'The Postcard Collector',
      line: `${which} areas are in the most visitor-heavy fifth of ${city.name}. You've seen what's on the fridge magnets.`,
    };
  }
  if (!strongest) {
    return {
      title: 'The All-Rounder',
      line: `No strong pattern. Your areas look a lot like ${city.name} as a whole.`,
    };
  }

  const { id, areas } = KINDS[strongest.kind];
  const [title, quip] = BY_KIND[id];
  const count =
    strongest.count === visited ? `All ${visited}` : `${strongest.count} of your ${visited}`;
  return {
    title,
    kind: strongest.kind,
    line: `${count} areas are ${areas}, against ${percent(strongest.city)} across ${city.name}. ${quip}`,
  };
}
