// The shared collection behind the "Add to my world" box. Every member picks
// from the same list; nobody sees what anyone else picked.
// object: which piece of art stands for the item on the main page.
// steps: [text, note]. "Put it on paper" is added and ticked for every item.
export const CATALOG = [
  { id: 'seat-1a-tokyo', title: 'Seat 1A to Tokyo', tag: 'Travel', object: 'pass', meta: { from: 'RDU', fromCity: 'Raleigh', to: 'NRT', toCity: 'Tokyo', seat: '1A', cls: 'J' }, reach: 'within', price: '$9,800',
    note: 'Lie flat, eat well, act like you do this every week.',
    steps: [['Pick the week', 'Cherry blossom peak, early April'], ['Set aside the fare', '$9,800 round trip'], ['Book seat 1A', 'Opens 330 days out'], ['Pack light', 'One bag. You can buy the rest.']] },
  { id: 'the-watch', title: 'The watch', tag: 'Wear', object: 'watch', meta: {}, reach: 'within', price: '$38,000',
    note: 'Not that one. The other one.',
    steps: [['Try it on', 'At the boutique, not online'], ['Set aside the money', ''], ['Get on the list', 'The wait can run a year']] },
  { id: 'pebble-beach', title: 'Tee time at Pebble Beach', tag: 'Golf', object: 'golf', meta: { course: 'Pebble Beach', club: 'Golf Links', tee: '7:40' }, reach: 'within', price: '$4,500',
    note: 'Bring extra balls. The ocean keeps a few.',
    steps: [['Get the handicap under 20', 'Range on Saturdays'], ['Book the stay', 'Tee times come with a night at the lodge'], ['Play hole 7', 'Take the photo']] },
  { id: 'the-club', title: 'Member of the club', tag: 'Clubs', object: 'club', meta: { club: 'The Club' }, reach: 'toward', price: '$85,000 to join',
    note: 'The doorman nods. That is the whole point.',
    steps: [['Find two sponsors', 'Members who know you well'], ['Set aside the fee', 'Plus yearly dues'], ['Interview', 'Wear the good suit'], ['First dinner as a member', '']] },
  { id: 'the-suite', title: 'A week in the suite', tag: 'Stay', object: 'key', meta: { hotel: 'The Grand', room: '1801' }, reach: 'within', price: '$14,000',
    note: 'Room service, every morning.',
    steps: [['Pick the city', 'Paris or Rome'], ['Book the suite', '7 nights'], ['Leave the laptop at home', 'The hard part']] },
  { id: '911-turbo-s', title: '911 Turbo S', tag: 'Drive', object: 'car', meta: {}, reach: 'toward', price: '$230,000',
    note: 'The poster on the wall in 1986.',
    steps: [['Test drive', 'Ask for the long route'], ['Pick the color', ''], ['Set aside the money', ''], ['Pick it up', 'Drive home the long way']] },
  { id: '30-countries', title: 'Stamps from 30 countries', tag: 'Travel', object: 'passport', meta: { stamp: 'NRT' }, reach: 'toward', price: 'Varies',
    note: 'A full passport is a good story.',
    steps: [['10 countries', ''], ['20 countries', ''], ['30 countries', ''], ['Frame the old passport', '']] },
  { id: 'monaco', title: 'Monaco Grand Prix from a yacht in the harbor', tag: 'On the water', object: 'ticket', meta: { kicker: 'Race weekend', big: 'Monaco' }, reach: 'toward', price: '$65,000',
    note: 'Earplugs not included.',
    steps: [['Pick the year', ''], ['Find the boat', 'Book a year ahead'], ['Go', '']] },
  { id: 'courtside', title: 'Courtside, a full season', tag: 'Experience', object: 'ticket', meta: { kicker: 'Season ticket', big: 'Courtside' }, reach: 'toward', price: '$120,000',
    note: 'Close enough to get yelled at by the coach.',
    steps: [['Pick the team', ''], ['Get on the season list', ''], ['First home game', '']] },
  { id: 'orient-express', title: 'The Orient Express, Venice to Paris', tag: 'Travel', object: 'pass', meta: { from: 'VCE', fromCity: 'Venice', to: 'PAR', toCity: 'Paris', seat: 'Cabin 7', cls: 'Rail', head: 'Sleeper' }, reach: 'within', price: '$18,000',
    note: 'Black tie. Pack a mystery novel.',
    steps: [['Pick the date', ''], ['Book the cabin', ''], ['Pack the black tie', '']] },
  { id: 'savile-row', title: 'A suit from Savile Row', tag: 'Wear', object: 'ticket', meta: { kicker: 'Bespoke', big: 'Savile Row' }, reach: 'within', price: '$7,500',
    note: 'Three fittings. They will remember your shoulders.',
    steps: [['Pick the tailor', ''], ['First fitting', ''], ['Last fitting', ''], ['Wear it out', '']] },
  { id: 'lake-como', title: 'A summer on Lake Como', tag: 'Live', object: 'key', meta: { hotel: 'Villa on the lake', room: 'Como' }, reach: 'toward', price: '$90,000',
    note: 'Wave at the neighbors. One of them is famous.',
    steps: [['Pick the villa', ''], ['Clear the summer', ''], ['Go', '']] },
  { id: 'heli-ski', title: 'Heli-ski in British Columbia', tag: 'Experience', object: 'ticket', meta: { kicker: 'Lift', big: 'Heli-ski' }, reach: 'toward', price: '$22,000',
    note: 'Before the knees vote no.',
    steps: [['Get the legs ready', ''], ['Book the lodge', ''], ['First run', '']] },
  { id: 'business-class-anywhere', title: 'Business class, anywhere', tag: 'Travel', object: 'pass', meta: { from: 'RDU', fromCity: 'Home', to: 'ANY', toCity: 'Anywhere', seat: '2A', cls: 'J' }, reach: 'within', price: 'Varies',
    note: 'Turn left when you board.',
    steps: [['Pick the city', ''], ['Book it', '']] },
  { id: 'northern-lights', title: 'Northern lights from a glass cabin', tag: 'Travel', object: 'key', meta: { hotel: 'Glass cabin', room: 'North' }, reach: 'within', price: '$6,000',
    note: 'Stay up till 3. Worth it.',
    steps: [['Pick the season', 'Winter, clear skies'], ['Book the cabin', ''], ['Stay up', '']] },
  { id: 'retire-the-alarm', title: 'Retire the alarm clock', tag: 'Live', object: 'watch', meta: {}, reach: 'toward', price: 'Priceless',
    note: 'The big one.',
    steps: [['Pick the date', ''], ['Tell the team', ''], ['Sleep in', '']] }
];

export const OBJECTS = ['pass', 'watch', 'golf', 'club', 'key', 'car', 'passport', 'ticket'];

// For something a member types in, pick art from the words.
export function objectFor(title) {
  const t = title.toLowerCase();
  if (/(fly|flight|plane|jet|seat|first class|business class|polaris|lounge|train|express|cruise)/.test(t)) return 'pass';
  if (/(watch|rolex|patek|omega|clock)/.test(t)) return 'watch';
  if (/(golf|tee|augusta|pebble|st andrews|masters)/.test(t)) return 'golf';
  if (/(club|member|membership)/.test(t)) return 'club';
  if (/(hotel|suite|villa|stay|resort|cabin|house|home)/.test(t)) return 'key';
  if (/(car|porsche|911|ferrari|drive|truck|bike|motorcycle|boat|yacht)/.test(t)) return 'car';
  if (/(countr|passport|world|travel|trip|visit)/.test(t)) return 'passport';
  return 'ticket';
}
