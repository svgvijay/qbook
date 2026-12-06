import { Linking, Platform } from 'react-native';
import type { Group } from './types';

/** Calling codes assumed for numbers typed without one, by group currency. */
const CALLING_CODE: Record<string, string> = { INR: '91', USD: '1', GBP: '44', AED: '971', SGD: '65', AUD: '61', CAD: '1' };

/**
 * Turn what someone typed into a stored phone: digits with an optional leading +.
 * Returns null for empty input and undefined when it can't be a phone number.
 */
export function cleanPhone(input: string): string | null | undefined {
  const raw = input.trim();
  if (!raw) return null;
  const plus = raw.startsWith('+') || raw.startsWith('00');
  const digits = raw.replace(/\D/g, '').replace(/^00/, '');
  if (digits.length < 6 || digits.length > 15) return undefined;
  return (plus ? '+' : '') + digits;
}

/** Digits for a wa.me link: needs the country code, so add the group's when the number has none. */
export function whatsappNumber(phone: string, currency: string): string {
  if (phone.startsWith('+')) return phone.slice(1);
  const digits = phone.replace(/^0+/, '');
  const cc = CALLING_CODE[currency];
  return cc && digits.length <= 10 ? cc + digits : digits;
}

/** Web address of this app, for join links. Set EXPO_PUBLIC_APP_URL for native builds. */
function appUrl(): string | null {
  const env = process.env.EXPO_PUBLIC_APP_URL;
  if (env) return env.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.origin;
  return null;
}

export function joinLink(code: string): string | null {
  const base = appUrl();
  return base ? `${base}/join?code=${encodeURIComponent(code)}` : null;
}

export function inviteMessage(group: Group, name?: string): string {
  const code = group.inviteCode ?? '';
  const link = joinLink(code);
  return (
    `${name ? `Hi ${name}! ` : ''}Join "${group.name}" on QBook to split expenses together.\n\n` +
    (link ? `Tap to join: ${link}\n\n` : '') +
    `Invite code: ${code}`
  );
}

/** Open WhatsApp with the message; to a specific number when given, otherwise WhatsApp asks whom to send it to. */
export function openWhatsApp(message: string, number?: string): Promise<void> {
  const url = `https://wa.me/${number ?? ''}?text=${encodeURIComponent(message)}`;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
    return Promise.resolve();
  }
  return Linking.openURL(url);
}

// ---- join link opened while signed out: remember the code until sign-in finishes.

let pendingCode: string | null = null;
if (Platform.OS === 'web' && typeof window !== 'undefined') {
  const { pathname, search } = window.location;
  const code = new URLSearchParams(search).get('code');
  if (pathname.replace(/\/+$/, '').endsWith('/join') && code) pendingCode = code;
}

/** The invite code from the link this page was opened with, once. */
export function takePendingInvite(): string | null {
  const c = pendingCode;
  pendingCode = null;
  return c;
}
