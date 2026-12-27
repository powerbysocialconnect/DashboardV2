"use client";

import { discountAmount } from '../../../../lib/discounts/discountAmount';
import React, { createContext, useContext, useState, useCallback, useMemo, useEffect, useRef } from 'react';

/**
 * PixeoCommerce V2 Cart System
 */

export interface CartItem {
  id: string;
  product_id: string;
  name: string;
  price: number;
  image: string;
  quantity: number;
  variant_id?: string;
  variant_name?: string;
  variant_selections?: any;
}

/** A price in the bag that changed since the shopper added it (shown once, then dismissed). */
export interface PriceNotice {
  id: string;
  name: string;
  from: number;
  to: number;
}

/** What the server said about the discount code for the current prices. */
export interface DiscountIssue {
  code: string;
  /** Set when the code needs a minimum spend the bag does not reach. */
  minOrderAmount: number | null;
  message: string | null;
}

/** A line the server cannot sell right now (shown by name, with a way to remove it). */
export interface LineProblem {
  code: 'UNAVAILABLE' | 'OUT_OF_STOCK' | 'OTHER';
  available?: number | null;
}

/** 'problem' = the check worked but one or more lines cannot be bought; 'error' = the check itself failed. */
export type PriceStatus = 'idle' | 'checking' | 'ok' | 'problem' | 'error';

/** Shape returned by /cart-prices and by the checkout route's PRICE_CHANGED error. */
export interface ServerPrices {
  lines: { productId: string; variantId: string | null; unitAmount: number | null; problem?: LineProblem }[];
  subtotal?: number;
  discount?: { code: string; valid: boolean; amount: number; minOrderAmount: number | null; message: string | null; type?: string | null; value?: number | null } | null;
}

/** The server accepts at most 99 of one line; keep the bag inside that so a check never fails on the number. */
export const MAX_LINE_QUANTITY = 99;
const PRICE_CHECK_FAILED = 'We could not check the latest prices. Your bag is kept. Try again.';
const PRICE_CHECK_SLOW = 'The price check is taking too long. Your bag is kept. Try again.';
/** A price check that has not answered by now counts as failed, so Try again appears. */
export const PRICE_CHECK_TIMEOUT_MS = 10000;

const toCheckoutItem = (i: any) => ({
  productId: i.product_id,
  variantId: i.variant_id || null,
  quantity: i.quantity,
  ...(Array.isArray(i.modifiers) && i.modifiers.length > 0
    ? { modifiers: i.modifiers.map((m: any) => ({ id: m.id, value: m.value })) }
    : {}),
});

const cents = (n: number) => Math.round(n * 100);

interface CartContextType {
  items: CartItem[];
  subtotal: number;
  discount: any | null;
  total: number;
  itemCount: number;
  orderNote: string;
  setOrderNote: (note: string) => void;
  addItem: (item: any) => void;
  removeItem: (id: string) => void;
  updateQuantity: (id: string, quantity: number) => void;
  clearCart: () => void;
  applyDiscount: (code: string, storeId: string) => Promise<{ success: boolean; message: string }>;
  removeDiscount: () => void;
  /** Where the bag is in its price check (always 'ok' when there is no store to ask). */
  priceStatus: PriceStatus;
  /** Every line has a price the server has confirmed; payment waits for this. */
  pricesConfirmed: boolean;
  priceError: string | null;
  priceNotices: PriceNotice[];
  /** Lines the server cannot sell right now, by line id. */
  lineProblems: Record<string, LineProblem>;
  /** Set when the owner changed the code's rate since the page was opened. */
  discountNotice: string | null;
  dismissDiscountNotice: () => void;
  dismissPriceNotice: (id: string) => void;
  /** Ask the server for current prices (one request); safe to call again for Try again. */
  refreshPrices: () => Promise<void>;
  /** Apply prices the server sent back (the checkout route's PRICE_CHANGED answer). */
  applyServerPrices: (sent: CartItem[], data: ServerPrices, opts?: { silentMessage?: string }) => void;
  /** False when the server says the code no longer applies to the bag as it is now. */
  discountApplies: boolean;
  discountIssue: DiscountIssue | null;
  isHydrated: boolean;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children, subdomain, storeId }: { children: React.ReactNode, subdomain?: string, storeId?: string | null }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [discount, setDiscount] = useState<any | null>(null);
  const [orderNote, setOrderNote] = useState<string>('');
  const [isHydrated, setIsHydrated] = useState(false);
  const [priceStatus, setPriceStatus] = useState<PriceStatus>('idle');
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceNotices, setPriceNotices] = useState<PriceNotice[]>([]);
  const [lineProblems, setLineProblems] = useState<Record<string, LineProblem>>({});
  const [discountNotice, setDiscountNotice] = useState<string | null>(null);
  const [serverDiscount, setServerDiscount] = useState<ServerPrices['discount']>(null);
  const [serverDiscountFor, setServerDiscountFor] = useState<{ code: string; cents: number; amount: number } | null>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(() => new Set());
  const itemsRef = useRef<CartItem[]>([]);
  const discountRef = useRef<any | null>(null);
  const inFlight = useRef(false);
  itemsRef.current = items;
  discountRef.current = discount;

  // Persistence Keys
  const storageKey = subdomain ? `cart_${subdomain}` : 'cart_default';
  const discountKey = subdomain ? `discount_${subdomain}` : 'discount_default';
  const noteKey = subdomain ? `cart_note_${subdomain}` : 'cart_note_default';

  // Load from persistence
  useEffect(() => {
    const savedCart = localStorage.getItem(storageKey);
    const savedDiscount = localStorage.getItem(discountKey);
    const savedNote = localStorage.getItem(noteKey);
    
    if (savedCart) {
      try { setItems(JSON.parse(savedCart)); } catch (e) { console.error("Failed to parse cart", e); }
    }
    if (savedDiscount) {
      try { setDiscount(JSON.parse(savedDiscount)); } catch (e) { console.error("Failed to parse discount", e); }
    }
    if (savedNote !== null) {
      setOrderNote(savedNote);
    }
    setIsHydrated(true);
  }, [storageKey, discountKey, noteKey]);

  // Sync to persistence
  useEffect(() => {
    if (isHydrated) {
      localStorage.setItem(storageKey, JSON.stringify(items));
      if (discount) {
        localStorage.setItem(discountKey, JSON.stringify(discount));
      } else {
        localStorage.removeItem(discountKey);
      }
      if (orderNote) {
        localStorage.setItem(noteKey, orderNote);
      } else {
        localStorage.removeItem(noteKey);
      }
    }
  }, [items, discount, orderNote, isHydrated, storageKey, discountKey, noteKey]);

  // Whole pennies, summed per line like the server, so 3 x 0.70 cannot drift.
  const subtotal = useMemo(() =>
    items.reduce((sum, item) => sum + cents(item.price) * item.quantity, 0) / 100
  , [items]);

  // The server decides whether the code still applies (active, dates, usage, minimum spend).
  // A minimum-spend miss is re-checked against the bag as it is now, so quantity changes count.
  const sd = serverDiscount && discount && serverDiscount.code.toUpperCase() === String(discount.code || '').toUpperCase() ? serverDiscount : null;
  const discountApplies = !discount
    ? false
    : !sd
      ? true
      : sd.minOrderAmount != null
        ? subtotal >= sd.minOrderAmount && (sd.valid || sd.message === 'Minimum spend not met')
        : sd.valid;
  const discountIssue: DiscountIssue | null =
    discount && sd && !discountApplies ? { code: sd.code, minOrderAmount: sd.minOrderAmount, message: sd.message } : null;

  const total = useMemo(() => {
    if (!discount || !discountApplies) return subtotal;
    // The store's own amount for this exact bag wins; otherwise the same calculation the server uses.
    const exact = sd && sd.valid && serverDiscountFor && serverDiscountFor.cents === cents(subtotal)
      && serverDiscountFor.code === String(discount.code || '').toUpperCase() ? serverDiscountFor.amount : null;
    const off = exact ?? discountAmount({ type: String(discount.type), value: discount.value ?? null }, subtotal);
    return Math.max(0, cents(subtotal - off) / 100);
  }, [subtotal, discount, discountApplies, sd, serverDiscountFor]);

  const itemCount = useMemo(() => 
    items.reduce((sum, item) => sum + item.quantity, 0)
  , [items]);

  const addItem = useCallback((item: any) => {
    setItems(prev => {
      const existing = prev.find(i => i.id === item.id);
      const qtyToAdd = item.quantity || 1;
      if (existing) {
        return prev.map(i => i.id === item.id ? { ...i, quantity: Math.min(MAX_LINE_QUANTITY, i.quantity + qtyToAdd) } : i);
      }
      return [...prev, { ...item, quantity: qtyToAdd }];
    });
  }, []);

  const removeItem = useCallback((id: string) => {
    setItems(prev => prev.filter(i => i.id !== id));
  }, []);

  const updateQuantity = useCallback((id: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(id);
      return;
    }
    const capped = Math.min(MAX_LINE_QUANTITY, Math.floor(quantity) || 1);
    setItems(prev => prev.map(i => i.id === id ? { ...i, quantity: capped } : i));
  }, [removeItem]);

  const applyDiscount = useCallback(async (code: string, storeId: string) => {
    try {
      const res = await fetch(`/api/store/${storeId}/validate-discount?code=${encodeURIComponent(code.trim().toUpperCase())}`);
      const data = await res.json();

      if (data.valid && data.discount) {
        setDiscount(data.discount);
        return { success: true, message: 'Discount applied!' };
      } else {
        return { success: false, message: (typeof data.error === 'string' && data.error) || 'Invalid discount code' };
      }
    } catch (err) {
      return { success: false, message: 'Failed to validate discount' };
    }
  }, []);

  const removeDiscount = useCallback(() => {
    setDiscount(null);
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
    setDiscount(null);
    setOrderNote('');
    setPriceNotices([]);
    setLineProblems({});
    setDiscountNotice(null);
    setPriceStatus('idle');
  }, []);

  const dismissDiscountNotice = useCallback(() => setDiscountNotice(null), []);

  const dismissPriceNotice = useCallback((id: string) => {
    setPriceNotices(prev => prev.filter(n => n.id !== id));
  }, []);

  // Take the server's prices as the bag's prices. `sent` is the bag as it was asked about,
  // so lines edited or added meanwhile are left alone.
  const applyServerPrices = useCallback((sent: CartItem[], data: ServerPrices, opts?: { silentMessage?: string }) => {
    let changed = false;
    const byId = new Map<string, number>();
    const problems: Record<string, LineProblem> = {};
    sent.forEach((s, idx) => {
      const line = data.lines?.[idx];
      if (!line) return;
      if (line.problem) problems[s.id] = line.problem;
      else if (typeof line.unitAmount === 'number' && Number.isFinite(line.unitAmount)) byId.set(s.id, line.unitAmount);
    });
    const notices: PriceNotice[] = [];
    for (const item of itemsRef.current) {
      const to = byId.get(item.id);
      if (to !== undefined && cents(to) !== cents(item.price)) {
        notices.push({ id: `${item.id}:${cents(item.price)}:${cents(to)}`, name: item.name, from: item.price, to });
      }
    }
    setItems(prev => prev.map(i => {
      const to = byId.get(i.id);
      return to !== undefined && cents(to) !== cents(i.price) ? { ...i, price: to } : i;
    }));
    if (notices.length > 0) {
      changed = true;
      setPriceNotices(prev => [...prev.filter(p => !notices.some(n => n.id === p.id)), ...notices]);
    }
    setCheckedIds(prev => {
      const next = new Set(prev);
      byId.forEach((_v, id) => next.add(id));
      return next;
    });
    setServerDiscount(data.discount ?? null);
    setServerDiscountFor(
      data.discount && data.discount.valid && typeof data.discount.amount === 'number' && typeof data.subtotal === 'number'
        ? { code: data.discount.code.toUpperCase(), cents: cents(data.subtotal), amount: data.discount.amount }
        : null
    );
    // The owner may have changed the code's rate; keep the current one so the total matches the server.
    const sd = data.discount;
    const stored = discountRef.current;
    if (sd && stored && sd.code.toUpperCase() === String(stored.code || '').toUpperCase() && sd.type && typeof sd.value === 'number'
        && (stored.type !== sd.type || Number(stored.value) !== sd.value)) {
      setDiscount({ ...stored, type: sd.type, value: sd.value });
      changed = true;
      setDiscountNotice(`The code ${stored.code} now takes ${sd.type === 'percentage' ? `${sd.value}%` : 'a different amount'} off.`);
    }
    if (Object.keys(problems).length > 0) changed = true;
    // A refused payment must never be silent: when no price or rate moved, still say the total was updated.
    if (!changed && opts?.silentMessage) setDiscountNotice(opts.silentMessage);
    setLineProblems(problems);
    setPriceError(null);
    setPriceStatus(Object.keys(problems).length > 0 ? 'problem' : 'ok');
  }, []);

  const refreshPrices = useCallback(async () => {
    if (!storeId || inFlight.current) return;
    const sent = itemsRef.current;
    if (sent.length === 0) {
      setPriceStatus('idle');
      return;
    }
    inFlight.current = true;
    setPriceStatus('checking');
    setPriceError(null);
    setCheckedIds(new Set());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PRICE_CHECK_TIMEOUT_MS);
    try {
      const res = await fetch(`/api/headless/stores/${storeId}/cart-prices`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: sent.map(toCheckoutItem), discount_code: discountRef.current?.code || null }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.ok && Array.isArray(data.lines)) {
        applyServerPrices(sent, data);
      } else {
        setPriceError(PRICE_CHECK_FAILED);
        setPriceStatus('error');
      }
    } catch {
      setPriceError(controller.signal.aborted ? PRICE_CHECK_SLOW : PRICE_CHECK_FAILED);
      setPriceStatus('error');
    } finally {
      clearTimeout(timer);
      inFlight.current = false;
    }
  }, [storeId, applyServerPrices]);

  const pricesConfirmed = !storeId || items.length === 0 || (priceStatus === 'ok' && items.every(i => checkedIds.has(i.id)));

  const value = useMemo(() => ({
    items,
    subtotal,
    discount,
    total,
    itemCount,
    orderNote,
    setOrderNote,
    addItem,
    removeItem,
    updateQuantity,
    clearCart,
    applyDiscount,
    removeDiscount,
    priceStatus,
    pricesConfirmed,
    priceError,
    priceNotices,
    lineProblems,
    discountNotice,
    dismissDiscountNotice,
    dismissPriceNotice,
    refreshPrices,
    applyServerPrices,
    discountApplies,
    discountIssue,
    isHydrated,
  }), [items, subtotal, discount, total, itemCount, orderNote, addItem, removeItem, updateQuantity, clearCart, applyDiscount, removeDiscount, priceStatus, pricesConfirmed, priceError, priceNotices, lineProblems, discountNotice, dismissDiscountNotice, dismissPriceNotice, refreshPrices, applyServerPrices, discountApplies, discountIssue, isHydrated]);

  return React.createElement(CartContext.Provider, { value }, children);
}

export function useCart() {
  const context = useContext(CartContext);
  if (context === undefined) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return context;
}

/**
 * Checks the bag's prices with the server once each time the bag, cart page or checkout opens
 * (pass `open` for a drawer; a page passes nothing). A line added while it is open is checked
 * too. A failed check stays failed until the shopper presses Try again. After a line problem
 * (deleted product, not enough stock) the bag is checked once more when the shopper changes it,
 * so removing the line clears the message; a network failure never retries by itself.
 */
export function usePriceCheckOnOpen(open: boolean = true) {
  const { refreshPrices, isHydrated, items, pricesConfirmed, priceStatus } = useCart();
  const openedRef = useRef(false);
  const checkedSig = useRef('');
  const count = items.length;
  const sig = items.map(i => `${i.id}:${i.quantity}`).join('|');
  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      return;
    }
    if (!isHydrated || count === 0) return;
    if (!openedRef.current) {
      openedRef.current = true;
      checkedSig.current = sig;
      void refreshPrices();
      return;
    }
    if (priceStatus === 'ok' && !pricesConfirmed) {
      checkedSig.current = sig;
      void refreshPrices();
      return;
    }
    if (priceStatus === 'problem' && sig !== checkedSig.current) {
      checkedSig.current = sig;
      void refreshPrices();
    }
  }, [open, isHydrated, count, sig, pricesConfirmed, priceStatus, refreshPrices]);
}
