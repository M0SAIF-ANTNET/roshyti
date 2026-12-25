'use client';

import { useEffect, useState } from 'react';

/**
 * The over-the-counter basket.
 *
 * It lives in localStorage because a patient can fill it before signing in and
 * the optimizer only needs the medicine ids when they ask for plans. Every write
 * announces itself so the nav count and any open basket screen agree without a
 * refetch.
 */
export interface BasketItem {
  medicineId: string;
  quantity: number;
  label: string;
  requiresPrescription: boolean;
}

export const BASKET_STORAGE_KEY = 'roshyti.basket';
const BASKET_EVENT = 'roshyti:basket';

export function readBasket(): BasketItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(BASKET_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is BasketItem =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as BasketItem).medicineId === 'string' &&
        typeof (item as BasketItem).quantity === 'number',
    );
  } catch {
    return [];
  }
}

function announce(): void {
  window.dispatchEvent(new Event(BASKET_EVENT));
}

export function writeBasket(items: BasketItem[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(BASKET_STORAGE_KEY, JSON.stringify(items));
  announce();
}

/** Adds one medicine, or raises the quantity when it is already in the basket. */
export function addToBasket(item: Omit<BasketItem, 'quantity'>, quantity = 1): BasketItem[] {
  const current = readBasket();
  const existing = current.find((entry) => entry.medicineId === item.medicineId);
  const next = existing
    ? current.map((entry) =>
        entry.medicineId === item.medicineId ? { ...entry, quantity: Math.min(99, entry.quantity + quantity) } : entry,
      )
    : [...current, { ...item, quantity }];
  writeBasket(next);
  return next;
}

export function removeFromBasket(medicineId: string): BasketItem[] {
  const next = readBasket().filter((entry) => entry.medicineId !== medicineId);
  writeBasket(next);
  return next;
}

export function clearBasket(): void {
  writeBasket([]);
}

/** Live basket contents for a component; stays in step with other tabs. */
export function useBasket(): BasketItem[] {
  const [items, setItems] = useState<BasketItem[]>([]);

  useEffect(() => {
    const sync = () => setItems(readBasket());
    sync();
    window.addEventListener(BASKET_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BASKET_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return items;
}

export function useBasketCount(): number {
  return useBasket().reduce((total, item) => total + item.quantity, 0);
}
