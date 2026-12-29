// The checkout's payment choices and what its one main button says in each state.
import type { Ionicons } from '@expo/vector-icons';
import type { PayMethod } from './bookingModel';
import { usdText } from './paypal';
import { money } from './theme';

type Icon = keyof typeof Ionicons.glyphMap;

export const METHODS: { id: PayMethod; label: string; sub: string; icon: Icon }[] = [
  { id: 'visa', label: 'Visa •••• 4242', sub: 'Demo card', icon: 'card' },
  { id: 'mc', label: 'Mastercard •••• 5454', sub: 'Demo card', icon: 'card-outline' },
  { id: 'venue', label: 'Pay at the venue', sub: 'Nothing charged now', icon: 'storefront-outline' },
];
export const PAYPAL: (typeof METHODS)[number] = {
  id: 'paypal',
  label: 'Pay with PayPal (test sandbox)',
  sub: 'Sandbox test account only · no real money',
  icon: 'logo-paypal',
};

/** Title and icon of the checkout button. */
export function payButton(s: {
  needsAccount: boolean;
  held: boolean;
  busy: boolean;
  resched: boolean;
  payingPaypal: boolean;
  due: number;
  usd: number;
}): { title: string; icon?: Icon } {
  if (s.needsAccount) return { title: 'Sign in to book', icon: 'person-circle-outline' };
  if (s.held) return { title: 'Book this time', icon: 'checkmark-circle-outline' };
  if (s.busy) return { title: s.resched ? 'Moving…' : 'Processing…' };
  if (s.resched) return { title: 'Confirm new time', icon: 'checkmark-circle-outline' };
  if (s.payingPaypal) return { title: `Pay ${usdText(s.usd)} with PayPal (test)`, icon: 'logo-paypal' };
  return s.due
    ? { title: `Pay ${money(s.due)} and book`, icon: 'lock-closed' }
    : { title: 'Book now', icon: 'checkmark-circle-outline' };
}
