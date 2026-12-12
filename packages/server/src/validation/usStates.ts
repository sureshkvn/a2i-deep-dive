export const US_STATES: { code: string; name: string }[] = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([code, name]) => ({ code: code!, name: name! }));

export const US_STATE_CODES = US_STATES.map((s) => s.code) as [string, ...string[]];

/**
 * First-three-digit ZIP ranges per state (simplified USPS table, enough for the demo).
 * States missing from the table are not checked.
 */
const ZIP3_RANGES: Record<string, [number, number][]> = {
  CA: [[900, 961]],
  CT: [[60, 69]],
  FL: [[320, 349]],
  GA: [[300, 319], [398, 399]],
  IL: [[600, 629]],
  MA: [[10, 27], [55, 55]],
  NJ: [[70, 89]],
  NY: [[5, 5], [100, 149]],
  PA: [[150, 196]],
  TX: [[750, 799], [885, 885]],
  WA: [[980, 994]],
};

/** `undefined` when the state is not in the table (cannot tell). */
export function zipMatchesState(postalCode: string, state: string): boolean | undefined {
  const ranges = ZIP3_RANGES[state];
  if (!ranges) return undefined;
  const zip3 = Number(postalCode.slice(0, 3));
  return ranges.some(([lo, hi]) => zip3 >= lo && zip3 <= hi);
}
