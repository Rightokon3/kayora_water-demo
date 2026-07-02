/**
 * Local storage service (demo persistence layer).
 *
 * Wraps AsyncStorage with typed read/write helpers for the data this
 * demo needs to survive app restarts: the signed-up user's profile,
 * their saved delivery addresses, and whether they've completed route
 * setup. No backend involved — this is intentionally swappable for a
 * real API client later without touching the screens that call it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { ADDRESS_STORAGE_KEY, SavedAddress } from "@/types/location";

const USER_PROFILE_KEY = "kayora_user_profile";
const ROUTE_SETUP_COMPLETE_KEY = "kayora_route_setup_complete";

export type UserProfile = {
  username: string;
  email: string;
  phone: string;
  /** Local file URI of the picked profile photo, or null if none selected. */
  profileImageUri: string | null;
  createdAt: number;
};

export async function saveUserProfile(profile: UserProfile): Promise<void> {
  await AsyncStorage.setItem(USER_PROFILE_KEY, JSON.stringify(profile));
}

export async function getUserProfile(): Promise<UserProfile | null> {
  const raw = await AsyncStorage.getItem(USER_PROFILE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as UserProfile;
  } catch {
    return null;
  }
}

export async function setRouteSetupComplete(complete: boolean): Promise<void> {
  await AsyncStorage.setItem(ROUTE_SETUP_COMPLETE_KEY, complete ? "true" : "false");
}

export async function isRouteSetupComplete(): Promise<boolean> {
  const value = await AsyncStorage.getItem(ROUTE_SETUP_COMPLETE_KEY);
  return value === "true";
}

export async function getSavedAddresses(): Promise<SavedAddress[]> {
  const raw = await AsyncStorage.getItem(ADDRESS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedAddress[]) : [];
  } catch {
    return [];
  }
}

export async function saveAddresses(addresses: SavedAddress[]): Promise<void> {
  await AsyncStorage.setItem(ADDRESS_STORAGE_KEY, JSON.stringify(addresses));
}

export async function addAddress(address: SavedAddress): Promise<SavedAddress[]> {
  const existing = await getSavedAddresses();
  const updated = [...existing, address];
  await saveAddresses(updated);
  return updated;
}

export async function removeAddress(id: string): Promise<SavedAddress[]> {
  const existing = await getSavedAddresses();
  const updated = existing.filter((item) => item.id !== id);
  await saveAddresses(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Cart
// ---------------------------------------------------------------------------

const CART_STORAGE_KEY = "kayora_cart";

export type CartItem = {
  productId: number;
  quantity: number;
};

export async function getCart(): Promise<CartItem[]> {
  const raw = await AsyncStorage.getItem(CART_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export async function saveCart(items: CartItem[]): Promise<void> {
  await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
}

/**
 * Adds a product to the cart, or increments its quantity by one if
 * it's already present. Returns the updated cart so the caller can
 * update local UI state (e.g. a cart badge count) without a second
 * read.
 */
export async function addToCart(productId: number): Promise<CartItem[]> {
  const existing = await getCart();
  const existingItem = existing.find((item) => item.productId === productId);

  const updated = existingItem
    ? existing.map((item) =>
        item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item
      )
    : [...existing, { productId, quantity: 1 }];

  await saveCart(updated);
  return updated;
}

export async function getCartItemCount(): Promise<number> {
  const items = await getCart();
  return items.reduce((sum, item) => sum + item.quantity, 0);
}

/**
 * Sets a product's quantity directly (used by the +/- steppers).
 * Setting quantity to 0 or below removes the item entirely — this is
 * a deliberate convenience so callers don't need a separate branch
 * for "decrement to zero" vs "remove"; my-cart.tsx still shows its
 * own confirmation UI before calling this with 0, this function just
 * doesn't need to know about that UI decision.
 */
export async function updateCartQuantity(productId: number, quantity: number): Promise<CartItem[]> {
  const existing = await getCart();

  if (quantity <= 0) {
    const updated = existing.filter((item) => item.productId !== productId);
    await saveCart(updated);
    return updated;
  }

  const updated = existing.map((item) =>
    item.productId === productId ? { ...item, quantity } : item
  );
  await saveCart(updated);
  return updated;
}

export async function removeFromCart(productId: number): Promise<CartItem[]> {
  const existing = await getCart();
  const updated = existing.filter((item) => item.productId !== productId);
  await saveCart(updated);
  return updated;
}

export async function clearCart(): Promise<void> {
  await saveCart([]);
}

// ---------------------------------------------------------------------------
// Orders (demo admin-panel simulation)
// ---------------------------------------------------------------------------

const ORDERS_STORAGE_KEY = "demo_orders";

/**
 * "Active" and "Out for Delivery" are both treated as the live,
 * trackable state in my-orders.tsx — Track Order shows for either.
 * Kept as two distinct literals (rather than collapsing to one)
 * since a real backend may legitimately distinguish "rider assigned,
 * en route to pickup" (Active) from "en route to customer" (Out for
 * Delivery), even though this demo's UI treats them identically for
 * the purposes of which buttons to show.
 */
export type OrderStatus =
  | "Pending"
  | "Preparing"
  | "Active"
  | "Out for Delivery"
  | "Completed"
  | "Cancelled";

export type PaymentMethod = "cash" | "card";

export type DeliveryTiming = "asap" | "scheduled";

export type OrderTimelineStepKey =
  | "placed"
  | "payment_confirmed"
  | "preparing"
  | "rider_assigned"
  | "out_for_delivery"
  | "delivered";

export type OrderTimelineStep = {
  key: OrderTimelineStepKey;
  label: string;
  /** ISO string once reached, null if not yet reached. */
  completedAt: string | null;
};

export type Rider = {
  id: string;
  fullName: string;
  phone: string;
  vehicleType: string;
  motorcycleRegNumber: string;
  profileImageUri: string | null;
  /** Current live position, only meaningful while status is Active/Out for Delivery. */
  currentLatitude: number;
  currentLongitude: number;
};

export type Order = {
  id: string;
  customer: {
    username: string;
    email: string;
    phone: string;
  };
  products: Array<{
    productId: number;
    name: string;
    size: string;
    price: number;
    quantity: number;
  }>;
  deliveryAddress: {
    label: string;
    address: string;
    latitude: number;
    longitude: number;
  };
  deliveryTiming: DeliveryTiming;
  /** ISO string. For "asap" orders this is simply the order creation time. */
  deliveryDateTime: string;
  /** Set only once status reaches Completed. */
  deliveryCompletedAt: string | null;
  paymentMethod: PaymentMethod;
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
  /** null until a rider is assigned (i.e. while status is Pending). */
  rider: Rider | null;
  timeline: OrderTimelineStep[];
  createdAt: number;
};

export async function getOrders(): Promise<Order[]> {
  const raw = await AsyncStorage.getItem(ORDERS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Order[]) : [];
  } catch {
    return [];
  }
}

export async function saveOrders(orders: Order[]): Promise<void> {
  await AsyncStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
}

export async function getOrderById(id: string): Promise<Order | undefined> {
  const orders = await getOrders();
  return orders.find((order) => order.id === id);
}

/**
 * Appends a new order to the demo_orders store and clears the cart.
 * This is the function that, in a real backend, would become a
 * single POST /orders API call — every field on Order is already
 * shaped like a plain JSON payload, so swapping AsyncStorage for a
 * real request later only touches this one function.
 */
export async function placeOrder(order: Order): Promise<Order[]> {
  const existing = await getOrders();
  const updated = [order, ...existing];
  await saveOrders(updated);
  await clearCart();
  return updated;
}

/**
 * Updates a single order in place (used by my-orders.tsx's simulated
 * rider-movement ticking, and by demo seed data). Returns the full
 * updated list so callers can refresh local state in one read.
 */
export async function updateOrder(orderId: string, updates: Partial<Order>): Promise<Order[]> {
  const existing = await getOrders();
  const updated = existing.map((order) =>
    order.id === orderId ? { ...order, ...updates } : order
  );
  await saveOrders(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Demo order progression simulation
//
// There is no real backend pushing status updates in this demo, but
// my-orders.tsx needs orders that are genuinely Pending, Active, and
// Completed to populate its three tabs meaningfully. Rather than
// require manual seeding, every order deterministically "ages" based
// on elapsed real time since it was placed: a freshly placed order is
// Pending, after ~20s it's Preparing, after ~45s a rider is assigned
// and it becomes Active, and after ~90s it's Completed. This is
// purely a demo convenience — a real backend would push these
// transitions via its own events, and this whole function would be
// deleted at that point without touching any UI screen, since every
// screen only ever reads `order.status`/`order.rider` and has no idea
// this simulation exists.
// ---------------------------------------------------------------------------

const DEMO_RIDERS: Rider[] = [
  {
    id: "rider_1",
    fullName: "Emmanuel Okon",
    phone: "+2348012345678",
    vehicleType: "Motorcycle",
    motorcycleRegNumber: "AKW-452-XY",
    profileImageUri: null,
    currentLatitude: 5.0377,
    currentLongitude: 7.9128,
  },
  {
    id: "rider_2",
    fullName: "Blessing Udo",
    phone: "+2348098765432",
    vehicleType: "Motorcycle",
    motorcycleRegNumber: "AKW-118-QT",
    profileImageUri: null,
    currentLatitude: 5.0410,
    currentLongitude: 7.9180,
  },
];

function pickDemoRider(orderId: string): Rider {
  // Deterministic per-order pick (not random) so re-opening the same
  // order always shows the same rider instead of reassigning one on
  // every read.
  const hash = orderId.split("").reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return DEMO_RIDERS[hash % DEMO_RIDERS.length];
}

const PREPARING_AFTER_MS = 20_000;
const ACTIVE_AFTER_MS = 45_000;
const COMPLETED_AFTER_MS = 90_000;

/**
 * Computes what an order's status/rider/timeline should be right now
 * based on elapsed time, WITHOUT mutating anything. Cancelled orders
 * are never auto-progressed (cancellation is terminal and would only
 * ever be set explicitly, e.g. by a future "Cancel Order" action).
 */
function simulateOrderProgress(order: Order): Order {
  if (order.status === "Cancelled" || order.status === "Completed") {
    return order;
  }

  const elapsedMs = Date.now() - order.createdAt;
  const nowIso = new Date().toISOString();

  if (elapsedMs >= COMPLETED_AFTER_MS) {
    return {
      ...order,
      status: "Completed",
      deliveryCompletedAt: order.deliveryCompletedAt ?? nowIso,
      rider: order.rider ?? pickDemoRider(order.id),
      timeline: order.timeline.map((step) => ({
        ...step,
        completedAt: step.completedAt ?? nowIso,
      })),
    };
  }

  if (elapsedMs >= ACTIVE_AFTER_MS) {
    const rider = order.rider ?? pickDemoRider(order.id);
    return {
      ...order,
      status: "Active",
      rider,
      timeline: order.timeline.map((step) => {
        if (step.completedAt) return step;
        if (step.key === "preparing" || step.key === "rider_assigned" || step.key === "out_for_delivery") {
          return { ...step, completedAt: nowIso };
        }
        return step;
      }),
    };
  }

  if (elapsedMs >= PREPARING_AFTER_MS) {
    return {
      ...order,
      status: "Preparing",
      timeline: order.timeline.map((step) =>
        step.key === "preparing" && !step.completedAt ? { ...step, completedAt: nowIso } : step
      ),
    };
  }

  return order;
}

/**
 * Reads orders and applies simulateOrderProgress to each, persisting
 * any changes back to storage so the "aging" is stable across reads
 * (not recomputed slightly differently every call) and so timeline
 * timestamps don't drift each time the screen re-renders.
 */
export async function getOrdersWithSimulatedProgress(): Promise<Order[]> {
  const existing = await getOrders();
  const simulated = existing.map(simulateOrderProgress);

  const hasChanges = simulated.some((order, index) => order.status !== existing[index].status);
  if (hasChanges) {
    await saveOrders(simulated);
  }

  return simulated;
}

/**
 * Advances a rider's simulated position one step closer to the
 * delivery address. Used by my-orders.tsx's Track Order map to
 * animate movement every few seconds. Movement is linear
 * interpolation toward the destination — simple, but enough to
 * visibly animate a marker along a route polyline.
 */
export async function advanceRiderPosition(orderId: string): Promise<Order[]> {
  const existing = await getOrders();
  const order = existing.find((item) => item.id === orderId);
  if (!order || !order.rider) return existing;

  const stepFraction = 0.08;
  const nextLat = order.rider.currentLatitude + (order.deliveryAddress.latitude - order.rider.currentLatitude) * stepFraction;
  const nextLng = order.rider.currentLongitude + (order.deliveryAddress.longitude - order.rider.currentLongitude) * stepFraction;

  return updateOrder(orderId, {
    rider: { ...order.rider, currentLatitude: nextLat, currentLongitude: nextLng },
  });
}



// ---------------------------------------------------------------------------
// Distributor Applications
// ---------------------------------------------------------------------------

const DISTRIBUTOR_APPLICATIONS_KEY = "kayora_distributor_applications";

export type BusinessType =
  | "Retail Shop"
  | "Wholesale"
  | "Supermarket"
  | "Distributor"
  | "Mini Distributor"
  | "Hotel"
  | "Restaurant"
  | "School"
  | "Office"
  | "Other";

export type DistributorApplication = {
  id: string;
  fullName: string;
  businessName: string;
  businessType: BusinessType;
  city: string;
  lga: string;
  state: string;
  phone: string;
  whatsapp?: string;
  email: string;
  estimatedMonthlyVolume: string;
  yearsInBusiness?: string;
  additionalInfo?: string;
  submittedAt: number;
};

export async function saveDistributorApplication(
  application: DistributorApplication
): Promise<void> {
  const raw = await AsyncStorage.getItem(DISTRIBUTOR_APPLICATIONS_KEY);
  const existing: DistributorApplication[] = raw ? JSON.parse(raw) : [];
  await AsyncStorage.setItem(
    DISTRIBUTOR_APPLICATIONS_KEY,
    JSON.stringify([application, ...existing])
  );
}

export async function getDistributorApplications(): Promise<DistributorApplication[]> {
  const raw = await AsyncStorage.getItem(DISTRIBUTOR_APPLICATIONS_KEY);
  if (!raw) return [];
  try {
    return JSON.parse(raw) as DistributorApplication[];
  } catch {
    return [];
  }
}
const SAVED_CARDS_KEY = "kayora_saved_cards";

export type SavedCard = {
  id: string;
  bankName: string;
  maskedNumber: string;
  expiryDate: string;
  cardType: "Visa" | "Mastercard" | "Verve" | "Other";
  isDefault: boolean;
};

export async function getSavedCards(): Promise<SavedCard[]> {
  const raw = await AsyncStorage.getItem(SAVED_CARDS_KEY);
  if (!raw) return [];
  try { return JSON.parse(raw) as SavedCard[]; } catch { return []; }
}

export async function saveSavedCards(cards: SavedCard[]): Promise<void> {
  await AsyncStorage.setItem(SAVED_CARDS_KEY, JSON.stringify(cards));
}

export async function addSavedCard(card: SavedCard): Promise<SavedCard[]> {
  const existing = await getSavedCards();
  const updated = card.isDefault
    ? [...existing.map((c) => ({ ...c, isDefault: false })), card]
    : [...existing, card];
  await saveSavedCards(updated);
  return updated;
}

export async function deleteSavedCard(id: string): Promise<SavedCard[]> {
  const existing = await getSavedCards();
  const updated = existing.filter((c) => c.id !== id);
  await saveSavedCards(updated);
  return updated;
}

export async function setDefaultCard(id: string): Promise<SavedCard[]> {
  const existing = await getSavedCards();
  const updated = existing.map((c) => ({ ...c, isDefault: c.id === id }));
  await saveSavedCards(updated);
  return updated;
}

// ---------------------------------------------------------------------------
// Theme Preference
// ---------------------------------------------------------------------------

const THEME_PREF_KEY = "kayora_theme_preference";

export async function saveThemePreference(mode: "light" | "dark" | "system"): Promise<void> {
  await AsyncStorage.setItem(THEME_PREF_KEY, mode);
}

export async function getThemePreference(): Promise<"light" | "dark" | "system"> {
  const value = await AsyncStorage.getItem(THEME_PREF_KEY);
  if (value === "light" || value === "dark" || value === "system") return value;
  return "system";
}

// ---------------------------------------------------------------------------
// Notification Preferences
// ---------------------------------------------------------------------------

const NOTIF_PREFS_KEY = "kayora_notification_preferences";

export type NotificationPreferences = {
  orderNotifications: boolean;
  promotions: boolean;
  newProducts: boolean;
  locationServices: boolean;
};

const DEFAULT_NOTIF_PREFS: NotificationPreferences = {
  orderNotifications: true,
  promotions: true,
  newProducts: false,
  locationServices: false,
};

export async function getNotificationPreferences(): Promise<NotificationPreferences> {
  const raw = await AsyncStorage.getItem(NOTIF_PREFS_KEY);
  if (!raw) return DEFAULT_NOTIF_PREFS;
  try { return { ...DEFAULT_NOTIF_PREFS, ...JSON.parse(raw) }; } catch { return DEFAULT_NOTIF_PREFS; }
}

export async function saveNotificationPreferences(prefs: NotificationPreferences): Promise<void> {
  await AsyncStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(prefs));
}

// ---------------------------------------------------------------------------
// Account Deletion (demo)
// ---------------------------------------------------------------------------

export async function deleteAllUserData(): Promise<void> {
  const keys = [
    "kayora_user_profile",
    "kayora_route_setup_complete",
    "kayora_saved_addresses",
    "kayora_cart",
    "demo_orders",
    "kayora_saved_cards",
    "kayora_theme_preference",
    "kayora_notification_preferences",
    "kayora_distributor_applications",
  ];
  await AsyncStorage.multiRemove(keys);
}