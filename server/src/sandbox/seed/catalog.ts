/**
 * Static content the seed generator draws from. Everything time-related is computed at seed time;
 * nothing here contains a date.
 */

export interface CatalogItem {
  slug: string
  title: string
  category: string
  marketValue: number
  description: string
}

export const CATALOG: readonly CatalogItem[] = [
  {
    slug: 'noise-cancelling-headphones',
    title: 'Noise-Cancelling Headphones',
    category: 'Audio',
    marketValue: 450,
    description:
      'Over-ear wireless headphones with adaptive noise cancelling and 30-hour battery life. Perfect for focused study sessions in a busy library.',
  },
  {
    slug: 'mechanical-keyboard',
    title: 'Mechanical Keyboard (Tactile Switches)',
    category: 'Tech',
    marketValue: 220,
    description:
      'Hot-swappable 75% mechanical keyboard with tactile switches, PBT keycaps and per-key RGB. Includes a braided USB-C cable.',
  },
  {
    slug: 'espresso-machine',
    title: 'Compact Espresso Machine',
    category: 'Home',
    marketValue: 380,
    description:
      'A 15-bar pump espresso machine with a steam wand. Small enough for a residence kitchen, strong enough for exam season.',
  },
  {
    slug: 'portable-monitor',
    title: '15.6" Portable Monitor',
    category: 'Tech',
    marketValue: 260,
    description:
      'Slim 1080p USB-C monitor that doubles your screen space anywhere. Folding smart cover acts as a stand.',
  },
  {
    slug: 'gaming-console',
    title: 'Handheld Gaming Console',
    category: 'Gaming',
    marketValue: 520,
    description:
      'Portable gaming PC with a 7" display, 512 GB storage and a carrying case. Comes with two pre-installed indie titles.',
  },
  {
    slug: 'standing-desk-converter',
    title: 'Standing Desk Converter',
    category: 'Home',
    marketValue: 300,
    description:
      'Gas-spring desk riser with room for a laptop and a monitor. Switch from sitting to standing in two seconds.',
  },
  {
    slug: 'smartwatch',
    title: 'Fitness Smartwatch',
    category: 'Tech',
    marketValue: 340,
    description:
      'Water-resistant smartwatch with heart-rate, sleep tracking, GPS and a week of battery life.',
  },
  {
    slug: 'bluetooth-speaker',
    title: 'Waterproof Bluetooth Speaker',
    category: 'Audio',
    marketValue: 160,
    description:
      'Rugged speaker with 360° sound and 20-hour playtime. Survives drops, dust and the occasional pool party.',
  },
  {
    slug: 'e-reader',
    title: 'E-Reader with Warm Light',
    category: 'Tech',
    marketValue: 190,
    description:
      'Glare-free 7" e-ink display with adjustable warm light and weeks of battery. Holds thousands of textbooks.',
  },
  {
    slug: 'concert-tickets',
    title: 'Pair of Concert Tickets',
    category: 'Experiences',
    marketValue: 280,
    description:
      'Two floor tickets to a sold-out show at the downtown arena. Transferred digitally to the winner.',
  },
  {
    slug: 'drone',
    title: 'Mini Camera Drone',
    category: 'Tech',
    marketValue: 610,
    description:
      'Sub-250 g folding drone with a 4K gimbal camera, 30-minute flight time and obstacle sensing.',
  },
  {
    slug: 'vinyl-turntable',
    title: 'Belt-Drive Vinyl Turntable',
    category: 'Audio',
    marketValue: 330,
    description:
      'Two-speed turntable with a built-in preamp and Bluetooth output. Includes a starter record.',
  },
  {
    slug: 'instant-camera',
    title: 'Instant Film Camera',
    category: 'Experiences',
    marketValue: 140,
    description: 'Retro instant camera with selfie mirror and two packs of colour film.',
  },
  {
    slug: 'gift-card-bookstore',
    title: 'Campus Bookstore Gift Card',
    category: 'Campus',
    marketValue: 200,
    description: 'Store credit for textbooks, stationery or hoodies at the campus bookstore.',
  },
  {
    slug: 'parking-pass',
    title: 'One-Term Parking Pass',
    category: 'Campus',
    marketValue: 480,
    description:
      'Reserved spot in the main campus lot for a full term. Non-transferable after activation.',
  },
  {
    slug: 'board-game-bundle',
    title: 'Strategy Board Game Bundle',
    category: 'Gaming',
    marketValue: 170,
    description:
      'Three award-winning strategy games for two to six players. Great for team nights.',
  },
  {
    slug: 'ergonomic-chair',
    title: 'Ergonomic Office Chair',
    category: 'Home',
    marketValue: 650,
    description:
      'Mesh-back chair with adjustable lumbar support, 4D armrests and a 5-year warranty. Your back will thank you.',
  },
  {
    slug: 'tablet-stylus',
    title: 'Tablet with Stylus',
    category: 'Tech',
    marketValue: 720,
    description:
      '11" tablet with a pressure-sensitive stylus. Ideal for handwritten notes, sketching and annotating PDFs.',
  },
  {
    slug: 'cooking-class',
    title: 'Private Cooking Class for Four',
    category: 'Experiences',
    marketValue: 260,
    description: 'A three-hour hands-on pasta-making class with a local chef. Bring your team.',
  },
  {
    slug: 'air-fryer',
    title: 'Digital Air Fryer',
    category: 'Home',
    marketValue: 150,
    description: '5.5 L air fryer with eight presets. Crispy fries without the deep fryer.',
  },
  {
    slug: 'hoodie-limited',
    title: 'Limited-Edition Kognitive Hoodie',
    category: 'Campus',
    marketValue: 90,
    description: 'Heavyweight embroidered hoodie from the first Kognitive cohort. Only 50 made.',
  },
  {
    slug: 'mirrorless-camera',
    title: 'Mirrorless Camera Kit',
    category: 'Tech',
    marketValue: 980,
    description:
      '24 MP mirrorless camera with a 15–45 mm kit lens. Shoots 4K video and connects to your phone.',
  },
]

export interface PersonSeed {
  handle: string
  displayName: string
  /** Server-driven simulated bidder; never offered as a persona. */
  isBot: boolean
}

export const ADMIN_PERSON = { handle: 'admin', displayName: 'Morgan Reyes' } as const

export const PEOPLE: readonly PersonSeed[] = [
  { handle: 'alice', displayName: 'Alice Martin', isBot: false },
  { handle: 'bruno', displayName: 'Bruno Costa', isBot: false },
  { handle: 'chloe', displayName: 'Chloé Dubois', isBot: false },
  { handle: 'dev', displayName: 'Dev Patel', isBot: false },
  { handle: 'emma', displayName: 'Emma Wilson', isBot: false },
  { handle: 'farah', displayName: 'Farah Haddad', isBot: false },
  { handle: 'gabe', displayName: 'Gabe Okafor', isBot: false },
  { handle: 'hana', displayName: 'Hana Sato', isBot: false },
  { handle: 'ivan', displayName: 'Ivan Petrov', isBot: true },
  { handle: 'jade', displayName: 'Jade Nguyen', isBot: true },
  { handle: 'kofi', displayName: 'Kofi Mensah', isBot: true },
  { handle: 'lena', displayName: 'Lena Fischer', isBot: true },
]

export const TEAMS = [
  { name: 'Neural Ninjas', color: 'violet' },
  { name: 'Byte Brigade', color: 'sky' },
  { name: 'Quantum Quokkas', color: 'amber' },
  { name: 'Logic Lions', color: 'emerald' },
] as const

export const AVATAR_COLORS = [
  'rose',
  'orange',
  'amber',
  'lime',
  'emerald',
  'teal',
  'sky',
  'indigo',
  'violet',
  'fuchsia',
] as const

export const DEMO_EMAIL_DOMAIN = 'kognitive.demo'

export const GLOBAL_CHAT_LINES: readonly string[] = [
  'Anyone else eyeing the headphones? 👀',
  'Bidding wars on the last minute are brutal, I love it',
  'Who just outbid me?? 😤',
  'GG to whoever won the espresso machine',
  'Is the courier option worth it or is pickup faster?',
  'New items just dropped, check the upcoming tab',
  "I'm saving my KogBucks for the camera kit",
  'That auction is ending in a few minutes, last chance!',
  'How do holds work again? Half my balance is held',
  'Your balance is held while you lead and released if someone outbids you',
  'Nice, got my KogBucks back after being outbid',
  'The drone went for way more than I expected',
  'Who is on Byte Brigade? Let’s coordinate',
  'Reminder: you can favourite items to keep track of them',
  'Does anyone know when the next allowance lands?',
  'That was a close one, outbid with seconds left',
  'Pickup for my order was super quick 👍',
  'The tablet is going to be a bidding war',
  'Logic Lions are cleaning up this week 🦁',
  'Good luck everyone!',
  'Just left a review for my keyboard, it’s great',
  'Anyone want to trade a board game for the speaker?',
  'Countdown timers make this so stressful 😅',
  'Quantum Quokkas, where are you at?',
  'Set myself a limit of 400 on the headphones, let’s see',
]

export const TEAM_CHAT_LINES: readonly string[] = [
  'Let’s not bid against each other on the same item',
  'I’ll go for the monitor, you take the speaker?',
  'Most of my balance is held on the camera right now',
  'Someone should grab the cooking class for the team',
  'Nice win! 🎉',
  'Who has the biggest balance right now?',
  'I got outbid, funds are back, ready to go again',
  'Let’s wait for the upcoming items, better value',
  'Team meeting after the auction ends?',
  'Good strategy today, everyone',
]

export const REVIEW_TEXTS: Record<number, readonly string[]> = {
  5: [
    'Exactly as described and picked up the same day. Would bid again!',
    'Fantastic item, worth every KogBuck.',
    'Arrived quickly by courier and works perfectly.',
  ],
  4: [
    'Great value, just a few scuffs on the box.',
    'Really happy with it. Pickup took a little longer than expected.',
  ],
  3: ['Does the job. A bit smaller than I imagined.'],
}

export const REJECTED_REVIEW_TEXT =
  'BUY CHEAP KOGBUCKS AT totally-legit-kogbucks.example !!! best rates'

export const ANNOUNCEMENTS = [
  {
    title: 'Welcome to Kognitive Auction',
    body: 'Bid as much as you like, up to your available KogBucks. While you lead, your bid is held. If you are outbid, it comes straight back to you. Good luck!',
  },
  {
    title: 'Allowance has landed',
    body: 'Everyone has received a fresh KogBucks allowance. Check your balance in the header.',
  },
  {
    title: 'New items tonight',
    body: 'A new batch of items goes live later today, including a mirrorless camera kit. Add them to your wishlist so you do not miss them.',
  },
] as const
