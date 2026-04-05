import React, { createContext, useState, ReactNode } from 'react';

export interface CartProduct {
  id: string;
  name: string;
  price: number;
  image: string;
  restaurant_id: string;
  restaurant_name: string;
  customization_key?: string;
  customizations?: string;
}

export interface CartItem {
  product: CartProduct;
  quantity: number;
}

interface CartContextType {
  items: CartItem[];
  restaurantId: string | null;
  restaurantName: string | null;
  deliveryFee: number;
  totalItems: number;
  subtotal: number;
  addItem: (product: CartProduct) => void;
  removeItem: (key: string) => void;
  updateQuantity: (key: string, quantity: number) => void;
  clearCart: () => void;
  setDeliveryFee: (fee: number) => void;
}

export const CartContext = createContext<CartContextType | undefined>(undefined);

function itemKey(p: CartProduct) {
  return p.id + (p.customization_key ? `::${p.customization_key}` : '');
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [restaurantId, setRestaurantId] = useState<string | null>(null);
  const [restaurantName, setRestaurantName] = useState<string | null>(null);
  const [deliveryFee, setDeliveryFeeState] = useState<number>(0);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal   = items.reduce((sum, i) => sum + i.product.price * i.quantity, 0);

  const setDeliveryFee = (fee: number) => setDeliveryFeeState(fee);

  const addItem = (product: CartProduct) => {
    if (restaurantId && restaurantId !== product.restaurant_id) {
      setItems([{ product, quantity: 1 }]);
      setRestaurantId(product.restaurant_id);
      setRestaurantName(product.restaurant_name);
      return;
    }
    if (!restaurantId) {
      setRestaurantId(product.restaurant_id);
      setRestaurantName(product.restaurant_name);
    }
    const key = itemKey(product);
    setItems((prev) => {
      const existing = prev.find((i) => itemKey(i.product) === key);
      if (existing) {
        return prev.map((i) =>
          itemKey(i.product) === key ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const removeItem = (key: string) => {
    setItems((prev) => {
      const updated = prev.filter((i) => itemKey(i.product) !== key);
      if (updated.length === 0) {
        setRestaurantId(null);
        setRestaurantName(null);
        setDeliveryFeeState(0);
      }
      return updated;
    });
  };

  const updateQuantity = (key: string, quantity: number) => {
    if (quantity <= 0) { removeItem(key); return; }
    setItems((prev) =>
      prev.map((i) => (itemKey(i.product) === key ? { ...i, quantity } : i))
    );
  };

  const clearCart = () => {
    setItems([]);
    setRestaurantId(null);
    setRestaurantName(null);
    setDeliveryFeeState(0);
  };

  return (
    <CartContext.Provider
      value={{
        items, restaurantId, restaurantName, deliveryFee,
        totalItems, subtotal,
        addItem, removeItem, updateQuantity, clearCart, setDeliveryFee,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}
