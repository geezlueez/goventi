// Which object stands for a list item on the main page, picked from its words.
// Shared by the browser (to draw it) and the worker (to store it).
// Order matters: the first rule that matches wins.

const RULES = [
  ['wings', /\b(pilot|learn to fly|fly myself|my own plane|own a plane|cessna|cirrus|aerobatic|instrument rating|type rating|solo flight)\b/],
  ['carkey', /\b(race car|track day|supercar)\b/],
  ['aurora', /\b(northern lights|aurora|milky way|eclipse|night sky|stargaz\w*)\b/],
  ['golf', /\b(golf|tee time|augusta|pebble beach|st andrews|the masters|ryder cup)\b/],
  ['lanyard', /\b(grand prix|f1|formula 1|race|races|super bowl|world cup|olympics?|wimbledon|finals?|courtside|season tickets?|full season|concert|festival|backstage|front row|vip|playoffs?|derby|world series|game \d|stanley cup|us open)\b/],
  ['porthole', /\b(cruise|cruises|cruising|ocean liner|voyage|queen mary|alaska|antarctica?|galapagos|fjords?)\b/],
  ['helm', /\b(yacht|yachts|sailboat|sailing|sail|boat|catamaran|regatta|charter)\b/],
  ['label', /\b(train|rail|railway|express|sleeper car|orient)\b/],
  ['window', /\b(fly|flight|flights|plane|jet|seat 1a|first class|business class|polaris|airline|concorde|lie-flat)\b/],
  ['housekey', /\b(house|home|cabin|ranch|farm|chalet|property|condo|penthouse|estate|cottage|land)\b/],
  ['summit', /\b(ski|skiing|heli-ski|mountain|mountains|everest|kilimanjaro|climb|hike|trek|alps|aspen|whistler|patagonia|summit|base camp|machu picchu)\b/],
  ['compass', /\b(safari|expedition|explore|adventure|serengeti|africa|jungle|desert|road trip|route 66|outback)\b/],
  ['glass', /\b(wine|wines|champagne|vineyard|napa|bordeaux|burgundy|tuscany|michelin|dinner|chef|tasting|sommelier|whisky|whiskey|bourbon|scotch|cellar|restaurant|omakase|caviar)\b/],
  ['watch', /\b(watch|rolex|patek|omega|audemars|cartier|breitling|tourbillon|daytona|submariner)\b/],
  ['alarm', /\b(alarm|retire|retirement|quit my job|sleep in|no more mondays|clock)\b/],
  ['hanger', /\b(suit|tailor|tailored|savile|bespoke|tuxedo|dress|gown|couture|wardrobe|hermes|birkin|shoes|handbag)\b/],
  ['club', /\b(club|member|membership|society|soho house)\b/],
  ['carkey', /\b(car|cars|porsche|911|ferrari|lamborghini|aston|bentley|rolls|royce|mclaren|corvette|tesla|drive|truck|motorcycle|harley|land rover|defender|mercedes|bmw|convertible)\b/],
  ['hotelkey', /\b(hotel|suite|villa|resort|ritz|four seasons|aman|overwater|bungalow|spa)\b/],
  ['vinyl', /\b(music|guitar|piano|record|opera|symphony|band|sing|jazz|album|drums|vinyl|saxophone)\b/],
  ['pen', /\b(write|writing|book|novel|memoir|publish|author|poem|poetry|learn|language|degree|course|study)\b/],
  ['gift', /\b(gift|give|donate|charity|kids|family|parents|mom|dad|grandkids|surprise|scholarship)\b/],
  ['passport', /\b(countries|country|passport|every continent|world|abroad|stamps)\b/],
  ['postcard', /\b(trip|travel|visit|summer|winter|lake|beach|island|coast|riviera|bora bora|maldives|tahiti|santorini|amalfi|como|capri|bali|hawaii|caribbean|tropical|paris|rome|london|italy|france|greece|spain|japan|tokyo|kyoto|iceland|scotland|ireland|weekend in|month in|week in|honeymoon)\b/]
];

// When the words say nothing, the item's tag can.
const BY_TAG = {
  travel: 'postcard', wear: 'hanger', drive: 'carkey', stay: 'hotelkey', live: 'housekey',
  golf: 'golf', clubs: 'club', 'on the water': 'helm', experience: 'lanyard'
};

export const KINDS = [...new Set([...RULES.map((r) => r[0]), 'ticket', 'envelope'])];

// Small stable number from text, so the same item always looks the same.
export function hashOf(text) {
  let h = 2166136261;
  for (const ch of String(text || '')) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

export function pickKind(title, tag) {
  const t = String(title || '').toLowerCase();
  for (const [kind, re] of RULES) if (re.test(t)) return kind;
  const byTag = BY_TAG[String(tag || '').toLowerCase()];
  if (byTag) return byTag;
  // Nothing matched: one of two quiet keepsakes, the same one every time for this title.
  return hashOf(t) % 2 ? 'envelope' : 'ticket';
}
