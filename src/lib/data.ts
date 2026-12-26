/** Made-up businesses for the concept app. Any resemblance to a real business is accidental. */

export type CategoryId = 'hair' | 'barber' | 'nails' | 'spa' | 'clinic' | 'dental' | 'brows';
export type Category = { id: CategoryId; name: string; icon: string };
export type Service = { id: string; name: string; minutes: number; price: number; note?: string };
export type Staff = { id: string; name: string; role: string; color: string };
export type Review = { name: string; stars: number; text: string; when: string };
export type Business = {
  id: string;
  name: string;
  category: CategoryId;
  tagline: string;
  area: string;
  address: string;
  km: number;
  rating: number;
  reviewCount: number;
  price: 1 | 2 | 3;
  gradient: [string, string];
  icon: string;
  open: number; // hour
  close: number; // hour
  closedDays: number[]; // 0 = Sunday
  depositPct: number; // 0 = pay at venue allowed
  freeCancelHours: number;
  services: Service[];
  staff: Staff[];
  reviews: Review[];
};

export const categories: Category[] = [
  { id: 'hair', name: 'Hair', icon: 'cut' },
  { id: 'barber', name: 'Barber', icon: 'man' },
  { id: 'nails', name: 'Nails', icon: 'color-palette' },
  { id: 'spa', name: 'Spa', icon: 'water' },
  { id: 'brows', name: 'Brows', icon: 'eye' },
  { id: 'clinic', name: 'Physio', icon: 'fitness' },
  { id: 'dental', name: 'Dental', icon: 'medical' },
];

export const businesses: Business[] = [
  {
    id: 'halcyon',
    name: 'Halcyon Hair Lounge',
    category: 'hair',
    tagline: 'Natural hair, colour and silk presses',
    area: 'New Kingston',
    address: '14 Seville Court, New Kingston',
    km: 1.2,
    rating: 4.9,
    reviewCount: 312,
    price: 2,
    gradient: ['#7B3F8C', '#D97AA6'],
    icon: 'cut',
    open: 9,
    close: 19,
    closedDays: [0],
    depositPct: 25,
    freeCancelHours: 24,
    services: [
      { id: 'silk', name: 'Silk press', minutes: 90, price: 6500 },
      { id: 'wash', name: 'Wash and blow-dry', minutes: 45, price: 3500 },
      { id: 'twist', name: 'Two-strand twists', minutes: 150, price: 9000 },
      { id: 'colour', name: 'Full colour', minutes: 120, price: 12000, note: 'Patch test needed 48 h before' },
      { id: 'trim', name: 'Trim', minutes: 30, price: 2500 },
    ],
    staff: [
      { id: 'nia', name: 'Nia', role: 'Senior stylist', color: '#B05C8E' },
      { id: 'kemar', name: 'Kemar', role: 'Colour specialist', color: '#5B7DB0' },
      { id: 'tash', name: 'Tasheka', role: 'Stylist', color: '#3E9C8C' },
    ],
    reviews: [
      {
        name: 'Shanice B.',
        stars: 5,
        text: 'Best silk press I have had. Nia took her time and it lasted two weeks.',
        when: '3 days ago',
      },
      { name: 'Andrea M.', stars: 5, text: 'On time, friendly, and the salon is spotless.', when: '1 week ago' },
      { name: 'Joelle K.', stars: 4, text: 'Great colour, ran 15 minutes late.', when: '2 weeks ago' },
    ],
  },
  {
    id: 'fade',
    name: 'Fade Factory Barbers',
    category: 'barber',
    tagline: 'Skin fades, beard sculpting, hot towel shaves',
    area: 'Half Way Tree',
    address: '3 Eastwood Lane, Half Way Tree',
    km: 2.4,
    rating: 4.8,
    reviewCount: 540,
    price: 1,
    gradient: ['#1F2937', '#4B5563'],
    icon: 'man',
    open: 8,
    close: 20,
    closedDays: [],
    depositPct: 0,
    freeCancelHours: 2,
    services: [
      { id: 'fade', name: 'Skin fade', minutes: 40, price: 2000 },
      { id: 'cut', name: 'Classic cut', minutes: 30, price: 1500 },
      { id: 'beard', name: 'Beard shape-up', minutes: 20, price: 1000 },
      { id: 'shave', name: 'Hot towel shave', minutes: 30, price: 1800 },
      { id: 'kids', name: 'Kids cut (under 12)', minutes: 25, price: 1200 },
    ],
    staff: [
      { id: 'dre', name: 'Dre', role: 'Master barber', color: '#2563EB' },
      { id: 'jah', name: 'Jahmari', role: 'Barber', color: '#059669' },
      { id: 'leo', name: 'Leon', role: 'Barber', color: '#D97706' },
    ],
    reviews: [
      {
        name: 'Marlon T.',
        stars: 5,
        text: 'Cleanest fade in town. Booking means no waiting on the bench.',
        when: 'Yesterday',
      },
      { name: 'Ricardo P.', stars: 5, text: 'Dre is the man. In and out in 40 minutes.', when: '5 days ago' },
    ],
  },
  {
    id: 'lacquer',
    name: 'Lacquer & Co. Nail Studio',
    category: 'nails',
    tagline: 'Gel, acrylic and nail art',
    area: 'Liguanea',
    address: '22 Barbican Road, Liguanea',
    km: 3.1,
    rating: 4.7,
    reviewCount: 198,
    price: 2,
    gradient: ['#E0607E', '#F4A6A0'],
    icon: 'color-palette',
    open: 10,
    close: 19,
    closedDays: [0, 1],
    depositPct: 20,
    freeCancelHours: 12,
    services: [
      { id: 'gel', name: 'Gel manicure', minutes: 45, price: 3800 },
      { id: 'acry', name: 'Acrylic full set', minutes: 90, price: 6500 },
      { id: 'pedi', name: 'Spa pedicure', minutes: 60, price: 4500 },
      { id: 'art', name: 'Nail art (per set)', minutes: 30, price: 2000 },
    ],
    staff: [
      { id: 'kay', name: 'Kay', role: 'Nail artist', color: '#DB2777' },
      { id: 'mel', name: 'Melissa', role: 'Nail tech', color: '#7C3AED' },
    ],
    reviews: [
      {
        name: 'Tia R.',
        stars: 5,
        text: 'Kay did the cutest art. Lasted three weeks with no chips.',
        when: '4 days ago',
      },
      { name: 'Danielle W.', stars: 4, text: 'Lovely pedicure, a bit busy on Saturdays.', when: '3 weeks ago' },
    ],
  },
  {
    id: 'driftwood',
    name: 'Driftwood Day Spa',
    category: 'spa',
    tagline: 'Massage, facials and quiet',
    area: 'Barbican',
    address: '9 Hope Crescent, Barbican',
    km: 4.0,
    rating: 4.9,
    reviewCount: 266,
    price: 3,
    gradient: ['#2F6F6A', '#8CC7B5'],
    icon: 'water',
    open: 9,
    close: 18,
    closedDays: [],
    depositPct: 50,
    freeCancelHours: 24,
    services: [
      { id: 'swed', name: 'Swedish massage', minutes: 60, price: 9500 },
      { id: 'deep', name: 'Deep tissue massage', minutes: 90, price: 13500 },
      { id: 'facial', name: 'Signature facial', minutes: 60, price: 8500 },
      { id: 'couple', name: 'Couples massage', minutes: 60, price: 18000, note: 'Price is for two people' },
    ],
    staff: [
      { id: 'grace', name: 'Grace', role: 'Massage therapist', color: '#0F766E' },
      { id: 'omar', name: 'Omar', role: 'Massage therapist', color: '#9A3412' },
      { id: 'sasha', name: 'Sasha', role: 'Aesthetician', color: '#7E22CE' },
    ],
    reviews: [
      { name: 'Kerry-Ann S.', stars: 5, text: 'Grace has magic hands. I fell asleep.', when: '2 days ago' },
      {
        name: 'Paul D.',
        stars: 5,
        text: 'Booked a couples massage for our anniversary. Perfect.',
        when: '2 weeks ago',
      },
    ],
  },
  {
    id: 'ember',
    name: 'Ember Brow Bar',
    category: 'brows',
    tagline: 'Threading, tinting and lamination',
    area: 'Half Way Tree',
    address: '41 Constant Spring Road',
    km: 2.1,
    rating: 4.6,
    reviewCount: 121,
    price: 1,
    gradient: ['#B45309', '#F59E0B'],
    icon: 'eye',
    open: 10,
    close: 18,
    closedDays: [0],
    depositPct: 0,
    freeCancelHours: 4,
    services: [
      { id: 'thread', name: 'Brow threading', minutes: 15, price: 1200 },
      { id: 'tint', name: 'Brow tint', minutes: 20, price: 1800 },
      { id: 'lam', name: 'Brow lamination', minutes: 45, price: 5000 },
      { id: 'lash', name: 'Lash lift', minutes: 45, price: 5500 },
    ],
    staff: [
      { id: 'priya', name: 'Priya', role: 'Brow artist', color: '#C2410C' },
      { id: 'jade', name: 'Jade', role: 'Lash and brow tech', color: '#4D7C0F' },
    ],
    reviews: [
      { name: 'Simone G.', stars: 5, text: 'Quick, precise and painless. Priya is great.', when: '6 days ago' },
    ],
  },
  {
    id: 'palisade',
    name: 'Palisade Physio & Sports',
    category: 'clinic',
    tagline: 'Sports injuries, back pain, rehab',
    area: 'Constant Spring',
    address: '7 Manor Park Plaza, Constant Spring',
    km: 5.6,
    rating: 4.8,
    reviewCount: 154,
    price: 2,
    gradient: ['#1D4E89', '#4FA3D9'],
    icon: 'fitness',
    open: 8,
    close: 17,
    closedDays: [0, 6],
    depositPct: 0,
    freeCancelHours: 24,
    services: [
      { id: 'assess', name: 'First assessment', minutes: 60, price: 8000, note: 'Bring any scans or referral letters' },
      { id: 'follow', name: 'Follow-up session', minutes: 45, price: 6000 },
      { id: 'sport', name: 'Sports massage', minutes: 45, price: 5500 },
    ],
    staff: [
      { id: 'drbrown', name: 'Dr. Alicia Brown', role: 'Physiotherapist', color: '#1E40AF' },
      { id: 'drchin', name: 'Dr. Marcus Chin', role: 'Sports physio', color: '#0E7490' },
    ],
    reviews: [
      {
        name: 'Everton L.',
        stars: 5,
        text: 'Back on the field in three weeks. Clear plan and exercises.',
        when: '1 week ago',
      },
    ],
  },
  {
    id: 'brightarch',
    name: 'Bright Arch Dental',
    category: 'dental',
    tagline: 'Check-ups, cleaning and whitening',
    area: 'New Kingston',
    address: '60 Knutsford Boulevard',
    km: 1.5,
    rating: 4.7,
    reviewCount: 203,
    price: 3,
    gradient: ['#0E7490', '#67E8F9'],
    icon: 'medical',
    open: 8,
    close: 17,
    closedDays: [0],
    depositPct: 0,
    freeCancelHours: 24,
    services: [
      { id: 'check', name: 'Check-up and clean', minutes: 45, price: 7500 },
      { id: 'whiten', name: 'Teeth whitening', minutes: 75, price: 25000 },
      { id: 'consult', name: 'Consultation', minutes: 30, price: 4000 },
    ],
    staff: [
      { id: 'drreid', name: 'Dr. Natalie Reid', role: 'Dentist', color: '#0369A1' },
      { id: 'drking', name: 'Dr. Owen King', role: 'Dentist', color: '#047857' },
    ],
    reviews: [
      {
        name: 'Camille F.',
        stars: 5,
        text: 'Gentle and explained everything. Reminder texts were handy.',
        when: '2 weeks ago',
      },
    ],
  },
];

export const byId = (id: string) => businesses.find((b) => b.id === id);
