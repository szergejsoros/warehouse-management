/** Reference data for the seed generator (PRD §4 "Data sources"). */

export const FIRST_NAMES = [
  "Oliver", "Amelia", "Harry", "Isla", "George", "Ava", "Noah", "Mia", "Jack", "Ivy",
  "Charlie", "Freya", "Leo", "Lily", "Oscar", "Florence", "Arthur", "Grace", "Henry", "Sophie",
  "Thomas", "Emily", "James", "Poppy", "William", "Evie", "Alfie", "Ella", "Theo", "Rosie",
  "Samuel", "Chloe", "Joshua", "Hannah", "Daniel", "Lucy", "Matthew", "Charlotte", "Ben", "Zara",
];

export const SURNAMES = [
  "Smith", "Jones", "Taylor", "Brown", "Williams", "Wilson", "Johnson", "Davies", "Robinson", "Wright",
  "Thompson", "Evans", "Walker", "White", "Roberts", "Green", "Hall", "Wood", "Jackson", "Clarke",
  "Harris", "Edwards", "Turner", "Martin", "Cooper", "Hill", "Ward", "Hughes", "Moore", "Clark",
  "King", "Harrison", "Lewis", "Baker", "Lee", "Allen", "Morris", "Khan", "Scott", "Watson",
  "Davis", "Parker", "James", "Bennett", "Young", "Phillips", "Richardson", "Mitchell", "Bailey", "Carter",
  "Cook", "Singh", "Shaw", "Bell", "Collins", "Morgan", "Kelly", "Begum", "Miller", "Cox",
  "Hussain", "Marshall", "Simpson", "Price", "Anderson", "Adams", "Wilkinson", "Ali", "Ahmed", "Foster",
  "Ellis", "Murphy", "Chapman", "Mason", "Gray", "Richards", "Webb", "Griffiths", "Hunt", "Palmer",
];

export const LONDON_STREETS = [
  "Elm Road", "Victoria Avenue", "Church Lane", "The Grove", "Park Road", "Station Road", "Kings Avenue",
  "Queens Road", "Mill Lane", "Manor Way", "Highfield Road", "Albert Street", "Grange Road", "Oakwood Drive",
  "Chestnut Close", "St Mary's Road", "Windsor Gardens", "Cedar Crescent", "Belmont Avenue", "Lansdowne Road",
];

/** Real London suburbs with a matching postcode district. */
export const LONDON_SUBURBS: { suburb: string; district: string }[] = [
  { suburb: "Ealing", district: "W5" },
  { suburb: "Acton", district: "W3" },
  { suburb: "Chiswick", district: "W4" },
  { suburb: "Hammersmith", district: "W6" },
  { suburb: "Fulham", district: "SW6" },
  { suburb: "Putney", district: "SW15" },
  { suburb: "Wimbledon", district: "SW19" },
  { suburb: "Clapham", district: "SW4" },
  { suburb: "Battersea", district: "SW11" },
  { suburb: "Brixton", district: "SW2" },
  { suburb: "Dulwich", district: "SE21" },
  { suburb: "Greenwich", district: "SE10" },
  { suburb: "Blackheath", district: "SE3" },
  { suburb: "Islington", district: "N1" },
  { suburb: "Highgate", district: "N6" },
  { suburb: "Muswell Hill", district: "N10" },
  { suburb: "Crouch End", district: "N8" },
  { suburb: "Hampstead", district: "NW3" },
  { suburb: "Kilburn", district: "NW6" },
  { suburb: "Willesden", district: "NW10" },
  { suburb: "Hackney", district: "E8" },
  { suburb: "Stratford", district: "E15" },
  { suburb: "Walthamstow", district: "E17" },
  { suburb: "Wanstead", district: "E11" },
  { suburb: "Richmond", district: "TW9" },
  { suburb: "Twickenham", district: "TW1" },
  { suburb: "Wembley", district: "HA9" },
  { suburb: "Harrow", district: "HA1" },
];

export const SYDNEY_SUBURBS = [
  "Bondi", "Manly", "Surry Hills", "Newtown", "Paddington", "Balmain", "Mosman", "Chatswood",
  "Parramatta", "Coogee", "Cronulla", "Randwick", "Glebe", "Neutral Bay", "Ryde", "Epping",
  "Marrickville", "Leichhardt", "Dee Why", "Castle Hill", "Hornsby", "Bronte", "Kirribilli", "Lane Cove",
];

/** Fictional vessel names (PRD §3). */
export const VESSELS = [
  "Aurelia Star", "Coral Meridian", "Southern Crest", "Ocean Kestrel", "Tasman Pioneer",
  "Botany Trader", "Pacific Lyra", "Endeavour Bay", "Thames Navigator",
];
