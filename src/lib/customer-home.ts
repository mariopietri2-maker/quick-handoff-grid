import { Capacitor } from '@capacitor/core';

/**
 * Where a customer "goes home" to.
 * - Native app binary: the in-app store list at /order.
 * - Browser (fresh2go.gr): the website home, scrolled to the store list.
 *   The old /order web shell is no longer the website's front door.
 */
export function customerHomePath(): string {
  try {
    if (Capacitor.isNativePlatform()) return '/order';
  } catch {
    /* not native */
  }
  return '/#stores';
}
