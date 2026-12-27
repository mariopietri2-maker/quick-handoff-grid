import { createContext, useContext, useState, ReactNode, useCallback } from 'react';

export interface CartModifier {
  groupName: string;
  optionName: string;
  priceDelta: number;
}

export interface CartItem {
  menuItemId: string;
  name: string;
  /** Dish name without the chosen options (order notes and receipts use it) */
  baseName?: string;
  price: number;
  quantity: number;
  /** Selected modifiers (custom crepe, extras, etc.) */
  modifiers?: CartModifier[];
  /** Unique line key when same item has different modifiers */
  lineKey?: string;
}

interface CartContextType {
  items: CartItem[];
  storeId: string | null;
  storeName: string | null;
  addItem: (storeId: string, storeName: string, item: Omit<CartItem, 'quantity'>) => void;
  removeItem: (menuItemId: string, lineKey?: string) => void;
  updateQuantity: (menuItemId: string, quantity: number, lineKey?: string) => void;
  clearCart: () => void;
  /** Replaces the whole basket (order again). */
  replaceCart: (storeId: string, storeName: string, items: CartItem[]) => void;
  total: number;
  itemCount: number;
}

/** Basket line key: the same dish with other options is another line. The group is part of it,
 *  because "mozzarella" on the 1st pizza is not "mozzarella" on the 2nd. */
export function cartLineKey(menuItemId: string, modifiers: { groupName: string; optionName: string }[]): string {
  if (modifiers.length === 0) return menuItemId;
  return `${menuItemId}::${modifiers.map((m) => `${m.groupName}:${m.optionName}`).join('|')}`;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [storeName, setStoreName] = useState<string | null>(null);

  const addItem = useCallback((newStoreId: string, newStoreName: string, item: Omit<CartItem, 'quantity'>) => {
    // If switching stores, clear cart
    if (storeId && storeId !== newStoreId) {
      setItems([{ ...item, quantity: 1 }]);
      setStoreId(newStoreId);
      setStoreName(newStoreName);
      return;
    }

    setStoreId(newStoreId);
    setStoreName(newStoreName);
    setItems(prev => {
      const key = item.lineKey ?? item.menuItemId;
      const existing = prev.find(i => (i.lineKey ?? i.menuItemId) === key);
      if (existing) {
        return prev.map(i =>
          (i.lineKey ?? i.menuItemId) === key ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { ...item, quantity: 1, lineKey: key }];
    });
  }, [storeId]);

  const removeItem = useCallback((menuItemId: string, lineKey?: string) => {
    setItems(prev => {
      const next = prev.filter(i => {
        if (lineKey) return (i.lineKey ?? i.menuItemId) !== lineKey;
        return i.menuItemId !== menuItemId;
      });
      if (next.length === 0) {
        setStoreId(null);
        setStoreName(null);
      }
      return next;
    });
  }, []);

  const updateQuantity = useCallback((menuItemId: string, quantity: number, lineKey?: string) => {
    const key = lineKey ?? menuItemId;
    if (quantity <= 0) {
      removeItem(menuItemId, lineKey);
      return;
    }
    setItems(prev =>
      prev.map(i =>
        (i.lineKey ?? i.menuItemId) === key ? { ...i, quantity } : i,
      ),
    );
  }, [removeItem]);

  const clearCart = useCallback(() => {
    setItems([]);
    setStoreId(null);
    setStoreName(null);
  }, []);

  const replaceCart = useCallback((newStoreId: string, newStoreName: string, newItems: CartItem[]) => {
    setItems(newItems.map((i) => ({ ...i, lineKey: i.lineKey ?? i.menuItemId })));
    setStoreId(newItems.length ? newStoreId : null);
    setStoreName(newItems.length ? newStoreName : null);
  }, []);

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <CartContext.Provider value={{ items, storeId, storeName, addItem, removeItem, updateQuantity, clearCart, replaceCart, total, itemCount }}>
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart must be used within CartProvider');
  return context;
}
