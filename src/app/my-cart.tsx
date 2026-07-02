
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import DateTimePicker, { DateTimePickerEvent } from "@react-native-community/datetimepicker";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  withSequence,
  Easing as ReanimatedEasing,
} from "react-native-reanimated";

import { useTheme } from "@/hooks/useTheme";
import { BottomTabBar } from "@/components/BottomTabBar";
import { AnimatedToast, AnimatedToastRef } from "@/components/AnimatedToast";
import { PRODUCTS, Product, getProductById } from "@/constants/products";
import { SavedAddress } from "@/types/location";
import {
  CartItem,
  Order,
  PaymentMethod,
  UserProfile,
  getCart,
  getSavedAddresses,
  getUserProfile,
  placeOrder,
  removeFromCart,
  updateCartQuantity,
} from "@/services/storage";

// ---------------------------------------------------------------------------
// Pricing constants - demo-only fixed fees, easy to later compute
// server-side (e.g. delivery fee based on distance) without this
// screen's layout changing.
// ---------------------------------------------------------------------------

const DELIVERY_FEE = 500;
const SERVICE_FEE = 100;
const DISCOUNT = 0;

type CartLine = {
  product: Product;
  quantity: number;
};

type DeliveryTimingOption = "asap" | "scheduled";

function formatNaira(amount: number): string {
  return "\u20A6" + amount.toLocaleString();
}

function formatDateTime(date: Date): string {
  const dateLabel = date.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
  const timeLabel = date.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  return dateLabel + ", " + timeLabel;
}

export default function MyCartScreen() {
  const { colors } = useTheme();
  const toastRef = useRef<AnimatedToastRef>(null);

  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [deliveryTiming, setDeliveryTiming] = useState<DeliveryTimingOption>("asap");
  const [scheduledDate, setScheduledDate] = useState<Date>(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(10, 30, 0, 0);
    return tomorrow;
  });
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardHolder, setCardHolder] = useState("");

  const [removeTarget, setRemoveTarget] = useState<Product | null>(null);
  const [isPlacingOrder, setIsPlacingOrder] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [lastOrder, setLastOrder] = useState<Order | null>(null);

  // ---------------------------------------------------------------------
  // Initial load
  // ---------------------------------------------------------------------

  const loadData = useCallback(async () => {
    const [cart, savedAddresses, userProfile] = await Promise.all([
      getCart(),
      getSavedAddresses(),
      getUserProfile(),
    ]);
    setCartItems(cart);
    setAddresses(savedAddresses);
    setProfile(userProfile);
    setIsLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ---------------------------------------------------------------------
  // Derived cart lines (joins CartItem against the product catalog)
  // ---------------------------------------------------------------------

  const cartLines = useMemo<CartLine[]>(() => {
    return cartItems
      .map((item) => {
        const product = getProductById(item.productId);
        return product ? { product, quantity: item.quantity } : null;
      })
      .filter((line): line is CartLine => line !== null);
  }, [cartItems]);

  const subtotal = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.product.price * line.quantity, 0),
    [cartLines]
  );

  const total = useMemo(
    () => subtotal + (cartLines.length > 0 ? DELIVERY_FEE + SERVICE_FEE - DISCOUNT : 0),
    [subtotal, cartLines.length]
  );

  // ---------------------------------------------------------------------
  // Quantity / remove handlers
  // ---------------------------------------------------------------------

  const handleIncrement = useCallback(async (productId: number, currentQuantity: number) => {
    const updated = await updateCartQuantity(productId, currentQuantity + 1);
    setCartItems(updated);
  }, []);

  const handleDecrement = useCallback(
    async (product: Product, currentQuantity: number) => {
      if (currentQuantity <= 1) {
        setRemoveTarget(product);
        return;
      }
      const updated = await updateCartQuantity(product.id, currentQuantity - 1);
      setCartItems(updated);
    },
    []
  );

  const handleConfirmRemove = useCallback(async () => {
    if (!removeTarget) return;
    const updated = await removeFromCart(removeTarget.id);
    setCartItems(updated);
    setRemoveTarget(null);
  }, [removeTarget]);

  const handleCancelRemove = useCallback(() => {
    setRemoveTarget(null);
  }, []);

  const handleTrashPress = useCallback((product: Product) => {
    setRemoveTarget(product);
  }, []);

  // ---------------------------------------------------------------------
  // Delivery date/time picker handlers
  // ---------------------------------------------------------------------

  const handleDateChange = useCallback((event: DateTimePickerEvent, date?: Date) => {
    setShowDatePicker(Platform.OS === "ios");
    if (event.type === "dismissed" || !date) return;
    setScheduledDate((current) => {
      const updated = new Date(current);
      updated.setFullYear(date.getFullYear(), date.getMonth(), date.getDate());
      return updated;
    });
  }, []);

  const handleTimeChange = useCallback((event: DateTimePickerEvent, date?: Date) => {
    setShowTimePicker(Platform.OS === "ios");
    if (event.type === "dismissed" || !date) return;
    setScheduledDate((current) => {
      const updated = new Date(current);
      updated.setHours(date.getHours(), date.getMinutes(), 0, 0);
      return updated;
    });
  }, []);

  // ---------------------------------------------------------------------
  // Place order
  // ---------------------------------------------------------------------

  const validateOrder = useCallback((): string | null => {
    if (cartLines.length === 0) {
      return "Your cart is empty.";
    }
    if (!selectedAddressId) {
      return "Please choose a delivery address.";
    }
    if (!paymentMethod) {
      return "Please choose a payment method.";
    }
    if (paymentMethod === "card") {
      if (cardNumber.replace(/\s/g, "").length < 16) {
        return "Enter a valid 16-digit card number.";
      }
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) {
        return "Enter a valid expiry date (MM/YY).";
      }
      if (cardCvv.length < 3) {
        return "Enter a valid CVV.";
      }
      if (!cardHolder.trim()) {
        return "Enter the card holder's name.";
      }
    }
    return null;
  }, [cartLines.length, selectedAddressId, paymentMethod, cardNumber, cardExpiry, cardCvv, cardHolder]);

  const handlePlaceOrder = useCallback(async () => {
    const validationError = validateOrder();
    if (validationError) {
      toastRef.current?.show({ message: validationError, type: "error" });
      return;
    }

    const selectedAddress = addresses.find((address) => address.id === selectedAddressId);
    if (!selectedAddress || !paymentMethod) return;

    setIsPlacingOrder(true);
    try {
      const now = new Date().toISOString();

      const order: Order = {
        id: "order_" + Date.now(),
        customer: {
          username: profile?.username ?? "Guest",
          email: profile?.email ?? "",
          phone: profile?.phone ?? "",
        },
        products: cartLines.map((line) => ({
          productId: line.product.id,
          name: line.product.name,
          size: line.product.size,
          price: line.product.price,
          quantity: line.quantity,
        })),
        deliveryAddress: {
          label:
            selectedAddress.label === "Custom" && selectedAddress.customLabel
              ? selectedAddress.customLabel
              : selectedAddress.label,
          address: selectedAddress.address,
          latitude: selectedAddress.latitude,
          longitude: selectedAddress.longitude,
        },
        deliveryTiming,
        deliveryDateTime: (deliveryTiming === "asap" ? new Date() : scheduledDate).toISOString(),
        deliveryCompletedAt: null,
        paymentMethod,
        subtotal,
        deliveryFee: DELIVERY_FEE,
        serviceFee: SERVICE_FEE,
        discount: DISCOUNT,
        total,
        status: "Pending",
        rider: null,
        timeline: [
          { key: "placed", label: "Order Placed", completedAt: now },
          { key: "payment_confirmed", label: "Payment Confirmed", completedAt: now },
          { key: "preparing", label: "Preparing Order", completedAt: null },
          { key: "rider_assigned", label: "Rider Assigned", completedAt: null },
          { key: "out_for_delivery", label: "Out For Delivery", completedAt: null },
          { key: "delivered", label: "Delivered", completedAt: null },
        ],
        createdAt: Date.now(),
      };

      await placeOrder(order);
      setLastOrder(order);
      setCartItems([]);
      setShowSuccessModal(true);
    } finally {
      setIsPlacingOrder(false);
    }
  }, [
    validateOrder,
    addresses,
    selectedAddressId,
    paymentMethod,
    cartLines,
    profile,
    deliveryTiming,
    scheduledDate,
    subtotal,
    total,
  ]);

  const handleContinueShopping = useCallback(() => {
    setShowSuccessModal(false);
    router.replace("/dashboard");
  }, []);

  const handleViewOrders = useCallback(() => {
    setShowSuccessModal(false);
    router.push("/my-orders");
  }, []);

  const handleBack = useCallback(() => {
    router.back();
  }, []);

  const handleAddAddress = useCallback(() => {
    router.push("/routeSetup");
  }, []);

  const handleStartShopping = useCallback(() => {
    router.replace("/dashboard");
  }, []);

  const cartCount = useMemo(
    () => cartLines.reduce((sum, line) => sum + line.quantity, 0),
    [cartLines]
  );

  // ---------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.white }]} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={handleBack} style={styles.backButton} accessibilityLabel="Back to dashboard">
          <Ionicons name="chevron-back" size={22} color={colors.darkText} />
          <Text style={[styles.backLabel, { color: colors.darkText }]}>Back</Text>
        </Pressable>

        <Text style={[styles.headerTitle, { color: colors.darkText }]}>My Cart</Text>

        <View style={styles.cartIconWrapper}>
          <Ionicons name="cart-outline" size={20} color={colors.darkText} />
          {cartCount > 0 && (
            <View style={[styles.cartBadge, { backgroundColor: colors.goldAccent }]}>
              <Text style={styles.cartBadgeText}>{cartCount > 99 ? "99+" : cartCount}</Text>
            </View>
          )}
        </View>
      </View>

      {!isLoading && cartLines.length === 0 ? (
        <EmptyCart colors={colors} onStartShopping={handleStartShopping} />
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
          <View style={styles.section}>
            {cartLines.map((line, index) => (
              <CartLineCard
                key={line.product.id}
                line={line}
                index={index}
                colors={colors}
                onIncrement={() => handleIncrement(line.product.id, line.quantity)}
                onDecrement={() => handleDecrement(line.product, line.quantity)}
                onTrashPress={() => handleTrashPress(line.product)}
              />
            ))}
          </View>

          <OrderSummaryCard
            colors={colors}
            subtotal={subtotal}
            deliveryFee={cartLines.length > 0 ? DELIVERY_FEE : 0}
            serviceFee={cartLines.length > 0 ? SERVICE_FEE : 0}
            discount={DISCOUNT}
            total={total}
          />

          <DeliveryTimingCard
            colors={colors}
            timing={deliveryTiming}
            onSelectTiming={setDeliveryTiming}
            scheduledDate={scheduledDate}
            onPressDate={() => setShowDatePicker(true)}
            onPressTime={() => setShowTimePicker(true)}
          />

          <DeliveryAddressCard
            colors={colors}
            addresses={addresses}
            selectedAddressId={selectedAddressId}
            onSelectAddress={setSelectedAddressId}
            onAddAddress={handleAddAddress}
          />

          <PaymentMethodCard
            colors={colors}
            paymentMethod={paymentMethod}
            onSelectPaymentMethod={setPaymentMethod}
            cardNumber={cardNumber}
            onChangeCardNumber={setCardNumber}
            cardExpiry={cardExpiry}
            onChangeCardExpiry={setCardExpiry}
            cardCvv={cardCvv}
            onChangeCardCvv={setCardCvv}
            cardHolder={cardHolder}
            onChangeCardHolder={setCardHolder}
          />

          <PlaceOrderButton colors={colors} loading={isPlacingOrder} onPress={handlePlaceOrder} />
        </ScrollView>
      )}

      <BottomTabBar activeTab="cart" colors={colors} />

      {/*
        @react-native-community/datetimepicker ships no web
        implementation at all - rendering it unconditionally would
        crash the web bundle the same way react-native-pager-view did
        elsewhere in this app. Native picker only renders on iOS/Android;
        web gets a simple manual-entry fallback below instead.
      */}
      {Platform.OS !== "web" && showDatePicker && (
        <DateTimePicker
          value={scheduledDate}
          mode="date"
          minimumDate={new Date()}
          onChange={handleDateChange}
        />
      )}
      {Platform.OS !== "web" && showTimePicker && (
        <DateTimePicker value={scheduledDate} mode="time" onChange={handleTimeChange} />
      )}

      {Platform.OS === "web" && (
        <WebDateTimeFallback
          visible={showDatePicker || showTimePicker}
          mode={showDatePicker ? "date" : "time"}
          colors={colors}
          initialDate={scheduledDate}
          onClose={() => {
            setShowDatePicker(false);
            setShowTimePicker(false);
          }}
          onConfirm={(date) => {
            setScheduledDate(date);
            setShowDatePicker(false);
            setShowTimePicker(false);
          }}
        />
      )}

      <RemoveConfirmationModal
        product={removeTarget}
        colors={colors}
        onCancel={handleCancelRemove}
        onConfirm={handleConfirmRemove}
      />

      <SuccessModal
        visible={showSuccessModal}
        colors={colors}
        onContinueShopping={handleContinueShopping}
        onViewOrders={handleViewOrders}
      />

      <AnimatedToast ref={toastRef} />
    </SafeAreaView>
  );
}

// ---------------------------------------------------------------------------
// Shared theme-colors type for sub-components
// ---------------------------------------------------------------------------

type ThemeColors = ReturnType<typeof useTheme>["colors"];

// ---------------------------------------------------------------------------
// CartLineCard
// ---------------------------------------------------------------------------

type CartLineCardProps = {
  line: CartLine;
  index: number;
  colors: ThemeColors;
  onIncrement: () => void;
  onDecrement: () => void;
  onTrashPress: () => void;
};

const CartLineCard = React.memo(function CartLineCard({
  line,
  index,
  colors,
  onIncrement,
  onDecrement,
  onTrashPress,
}: CartLineCardProps) {
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(14);
  const quantityScale = useSharedValue(1);

  useEffect(() => {
    const easing = ReanimatedEasing.out(ReanimatedEasing.cubic);
    const delay = index * 60;
    opacity.value = withTiming(1, { duration: 360 });
    translateY.value = withTiming(0, { duration: 360, easing });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    quantityScale.value = withSequence(
      withTiming(1.18, { duration: 100 }),
      withTiming(1, { duration: 140 })
    );
  }, [line.quantity]);

  const cardStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value }],
  }));
  const quantityStyle = useAnimatedStyle(() => ({
    transform: [{ scale: quantityScale.value }],
  }));

  const lineSubtotal = line.product.price * line.quantity;

  return (
    <Animated.View
      style={[styles.cartLineCard, { backgroundColor: colors.cardBackground, borderColor: colors.border }, cardStyle]}
    >
      <View style={styles.cartLineImageWrapper}>
        {line.product.image ? (
          <Animated.Image source={{ uri: line.product.image }} style={styles.cartLineImage} />
        ) : (
          <LinearGradient
            colors={["#0B2545", "#0D4A8C", "#1E5FAF"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={styles.cartLineImage}
          >
            <Ionicons name="water" size={22} color="rgba(255,255,255,0.55)" />
          </LinearGradient>
        )}
      </View>

      <View style={styles.cartLineBody}>
        <View style={styles.cartLineTitleRow}>
          <View style={styles.cartLineTitleColumn}>
            <Text style={[styles.cartLineSize, { color: colors.goldAccent }]}>{line.product.size}</Text>
            <Text style={[styles.cartLineName, { color: colors.darkText }]} numberOfLines={1}>
              {line.product.name}
            </Text>
            <Text style={[styles.cartLineTagline, { color: colors.grayText }]} numberOfLines={1}>
              {line.product.tagline}
            </Text>
          </View>

          <Pressable onPress={onTrashPress} hitSlop={8} accessibilityLabel={"Remove " + line.product.name}>
            <Ionicons name="trash-outline" size={18} color={colors.error} />
          </Pressable>
        </View>

        <View style={styles.cartLineFooterRow}>
          <View style={styles.quantityStepper}>
            <Pressable
              onPress={onDecrement}
              style={[styles.stepperButton, { borderColor: colors.border }]}
              accessibilityLabel="Decrease quantity"
            >
              <Ionicons name="remove" size={16} color={colors.darkText} />
            </Pressable>

            <Animated.Text style={[styles.stepperValue, { color: colors.darkText }, quantityStyle]}>
              {line.quantity}
            </Animated.Text>

            <Pressable
              onPress={onIncrement}
              style={[styles.stepperButton, { borderColor: colors.border }]}
              accessibilityLabel="Increase quantity"
            >
              <Ionicons name="add" size={16} color={colors.darkText} />
            </Pressable>
          </View>

          <Text style={[styles.cartLineSubtotal, { color: colors.darkText }]}>
            {formatNaira(lineSubtotal)}
          </Text>
        </View>
      </View>
    </Animated.View>
  );
});

// ---------------------------------------------------------------------------
// OrderSummaryCard
// ---------------------------------------------------------------------------

type OrderSummaryCardProps = {
  colors: ThemeColors;
  subtotal: number;
  deliveryFee: number;
  serviceFee: number;
  discount: number;
  total: number;
};

function OrderSummaryCard({ colors, subtotal, deliveryFee, serviceFee, discount, total }: OrderSummaryCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
      <Text style={[styles.cardSectionTitle, { color: colors.darkText }]}>Order Summary</Text>

      <SummaryRow label="Subtotal" value={formatNaira(subtotal)} colors={colors} />
      <SummaryRow label="Delivery Fee" value={formatNaira(deliveryFee)} colors={colors} />
      <SummaryRow label="Service Fee" value={formatNaira(serviceFee)} colors={colors} />
      <SummaryRow label="Discount" value={"-" + formatNaira(discount)} colors={colors} />

      <View style={[styles.summaryDivider, { backgroundColor: colors.border }]} />

      <SummaryRow label="Total" value={formatNaira(total)} colors={colors} isTotal />
    </View>
  );
}

function SummaryRow({
  label,
  value,
  colors,
  isTotal,
}: {
  label: string;
  value: string;
  colors: ThemeColors;
  isTotal?: boolean;
}) {
  return (
    <View style={styles.summaryRow}>
      <Text
        style={[
          styles.summaryLabel,
          { color: isTotal ? colors.darkText : colors.grayText },
          isTotal && styles.summaryLabelTotal,
        ]}
      >
        {label}
      </Text>
      <Text
        style={[
          styles.summaryValue,
          { color: isTotal ? colors.primaryBlue : colors.darkText },
          isTotal && styles.summaryValueTotal,
        ]}
      >
        {value}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// DeliveryTimingCard
// ---------------------------------------------------------------------------

type DeliveryTimingCardProps = {
  colors: ThemeColors;
  timing: DeliveryTimingOption;
  onSelectTiming: (timing: DeliveryTimingOption) => void;
  scheduledDate: Date;
  onPressDate: () => void;
  onPressTime: () => void;
};

function DeliveryTimingCard({
  colors,
  timing,
  onSelectTiming,
  scheduledDate,
  onPressDate,
  onPressTime,
}: DeliveryTimingCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
      <Text style={[styles.cardSectionTitle, { color: colors.darkText }]}>Delivery</Text>

      <RadioRow
        label="ASAP"
        isSelected={timing === "asap"}
        colors={colors}
        onPress={() => onSelectTiming("asap")}
      />
      <RadioRow
        label="Schedule Delivery"
        isSelected={timing === "scheduled"}
        colors={colors}
        onPress={() => onSelectTiming("scheduled")}
      />

      {timing === "scheduled" && (
        <View style={styles.scheduleRow}>
          <Pressable
            onPress={onPressDate}
            style={[styles.scheduleButton, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.primaryBlue} />
            <Text style={[styles.scheduleButtonText, { color: colors.darkText }]}>
              {scheduledDate.toLocaleDateString(undefined, { month: "short", day: "numeric" })}
            </Text>
          </Pressable>

          <Pressable
            onPress={onPressTime}
            style={[styles.scheduleButton, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}
          >
            <Ionicons name="time-outline" size={16} color={colors.primaryBlue} />
            <Text style={[styles.scheduleButtonText, { color: colors.darkText }]}>
              {scheduledDate.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}
            </Text>
          </Pressable>
        </View>
      )}

      {timing === "scheduled" && (
        <Text style={[styles.scheduleSummary, { color: colors.grayText }]}>
          Arriving {formatDateTime(scheduledDate)}
        </Text>
      )}
    </View>
  );
}

function RadioRow({
  label,
  isSelected,
  colors,
  onPress,
}: {
  label: string;
  isSelected: boolean;
  colors: ThemeColors;
  onPress: () => void;
}) {
  const innerScale = useSharedValue(isSelected ? 1 : 0);

  useEffect(() => {
    innerScale.value = withSpring(isSelected ? 1 : 0, { damping: 14, stiffness: 240 });
  }, [isSelected]);

  const innerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: innerScale.value }],
  }));

  return (
    <Pressable onPress={onPress} style={styles.radioRow}>
      <View
        style={[
          styles.radioOuter,
          { borderColor: isSelected ? colors.primaryBlue : colors.border },
        ]}
      >
        <Animated.View style={[styles.radioInner, { backgroundColor: colors.primaryBlue }, innerStyle]} />
      </View>
      <Text style={[styles.radioLabel, { color: colors.darkText }]}>{label}</Text>
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// DeliveryAddressCard
// ---------------------------------------------------------------------------

type DeliveryAddressCardProps = {
  colors: ThemeColors;
  addresses: SavedAddress[];
  selectedAddressId: string | null;
  onSelectAddress: (id: string) => void;
  onAddAddress: () => void;
};

const ADDRESS_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  Home: "home",
  Work: "briefcase",
  School: "school",
  Parents: "people",
  Shop: "storefront",
  Custom: "location",
};

function DeliveryAddressCard({
  colors,
  addresses,
  selectedAddressId,
  onSelectAddress,
  onAddAddress,
}: DeliveryAddressCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
      <Text style={[styles.cardSectionTitle, { color: colors.darkText }]}>Delivery Address</Text>

      {addresses.map((address) => {
        const isSelected = address.id === selectedAddressId;
        const label =
          address.label === "Custom" && address.customLabel ? address.customLabel : address.label;

        return (
          <Pressable
            key={address.id}
            onPress={() => onSelectAddress(address.id)}
            style={[
              styles.addressRow,
              {
                backgroundColor: isSelected ? colors.inputBackground : "transparent",
                borderColor: isSelected ? colors.primaryBlue : colors.border,
              },
            ]}
          >
            <Ionicons
              name={ADDRESS_ICONS[address.label] ?? "location"}
              size={18}
              color={isSelected ? colors.primaryBlue : colors.grayText}
            />
            <View style={styles.addressTextColumn}>
              <Text style={[styles.addressLabel, { color: colors.darkText }]}>{label}</Text>
              <Text style={[styles.addressDetail, { color: colors.grayText }]} numberOfLines={1}>
                {address.address}
              </Text>
            </View>
            {isSelected && <Ionicons name="checkmark-circle" size={18} color={colors.primaryBlue} />}
          </Pressable>
        );
      })}

      <Pressable onPress={onAddAddress} style={styles.addAddressRow}>
        <Ionicons name="add-circle-outline" size={18} color={colors.primaryBlue} />
        <Text style={[styles.addAddressText, { color: colors.primaryBlue }]}>Add New Address</Text>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------------
// PaymentMethodCard
// ---------------------------------------------------------------------------

type PaymentMethodCardProps = {
  colors: ThemeColors;
  paymentMethod: PaymentMethod | null;
  onSelectPaymentMethod: (method: PaymentMethod) => void;
  cardNumber: string;
  onChangeCardNumber: (value: string) => void;
  cardExpiry: string;
  onChangeCardExpiry: (value: string) => void;
  cardCvv: string;
  onChangeCardCvv: (value: string) => void;
  cardHolder: string;
  onChangeCardHolder: (value: string) => void;
};

function PaymentMethodCard({
  colors,
  paymentMethod,
  onSelectPaymentMethod,
  cardNumber,
  onChangeCardNumber,
  cardExpiry,
  onChangeCardExpiry,
  cardCvv,
  onChangeCardCvv,
  cardHolder,
  onChangeCardHolder,
}: PaymentMethodCardProps) {
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBackground, borderColor: colors.border }]}>
      <Text style={[styles.cardSectionTitle, { color: colors.darkText }]}>Payment Method</Text>

      <View style={styles.paymentOptionsRow}>
        <PaymentOption
          icon="cash-outline"
          label="Cash On Delivery"
          isSelected={paymentMethod === "cash"}
          colors={colors}
          onPress={() => onSelectPaymentMethod("cash")}
        />
        <PaymentOption
          icon="card-outline"
          label="Card Payment"
          isSelected={paymentMethod === "card"}
          colors={colors}
          onPress={() => onSelectPaymentMethod("card")}
        />
      </View>

      {paymentMethod === "card" && (
        <DemoCardForm
          colors={colors}
          cardNumber={cardNumber}
          onChangeCardNumber={onChangeCardNumber}
          cardExpiry={cardExpiry}
          onChangeCardExpiry={onChangeCardExpiry}
          cardCvv={cardCvv}
          onChangeCardCvv={onChangeCardCvv}
          cardHolder={cardHolder}
          onChangeCardHolder={onChangeCardHolder}
        />
      )}
    </View>
  );
}

function PaymentOption({
  icon,
  label,
  isSelected,
  colors,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isSelected: boolean;
  colors: ThemeColors;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);

  useEffect(() => {
    scale.value = withSpring(isSelected ? 1.03 : 1, { damping: 16, stiffness: 220 });
  }, [isSelected]);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[styles.paymentOptionWrapper, animatedStyle]}>
      <Pressable
        onPress={onPress}
        style={[
          styles.paymentOption,
          {
            backgroundColor: isSelected ? colors.inputBackground : "transparent",
            borderColor: isSelected ? colors.primaryBlue : colors.border,
          },
        ]}
      >
        <Ionicons name={icon} size={22} color={isSelected ? colors.primaryBlue : colors.grayText} />
        <Text
          style={[
            styles.paymentOptionLabel,
            { color: isSelected ? colors.primaryBlue : colors.darkText },
          ]}
        >
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function DemoCardForm({
  colors,
  cardNumber,
  onChangeCardNumber,
  cardExpiry,
  onChangeCardExpiry,
  cardCvv,
  onChangeCardCvv,
  cardHolder,
  onChangeCardHolder,
}: {
  colors: ThemeColors;
  cardNumber: string;
  onChangeCardNumber: (value: string) => void;
  cardExpiry: string;
  onChangeCardExpiry: (value: string) => void;
  cardCvv: string;
  onChangeCardCvv: (value: string) => void;
  cardHolder: string;
  onChangeCardHolder: (value: string) => void;
}) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 300 });
  }, []);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const handleCardNumberChange = (text: string) => {
    const digitsOnly = text.replace(/\D/g, "").slice(0, 16);
    const grouped = digitsOnly.replace(/(\d{4})(?=\d)/g, "$1 ");
    onChangeCardNumber(grouped);
  };

  const handleExpiryChange = (text: string) => {
    const digitsOnly = text.replace(/\D/g, "").slice(0, 4);
    const formatted =
      digitsOnly.length > 2 ? digitsOnly.slice(0, 2) + "/" + digitsOnly.slice(2) : digitsOnly;
    onChangeCardExpiry(formatted);
  };

  return (
    <Animated.View style={[styles.cardForm, animatedStyle]}>
      <Text style={[styles.inputLabel, { color: colors.grayText }]}>Card Number</Text>
      <TextInput
        value={cardNumber}
        onChangeText={handleCardNumberChange}
        placeholder="1234 5678 9012 3456"
        placeholderTextColor={colors.placeholder}
        keyboardType="number-pad"
        style={[styles.cardInput, { backgroundColor: colors.inputBackground, color: colors.darkText, borderColor: colors.border }]}
      />

      <View style={styles.cardFormRow}>
        <View style={styles.cardFormHalf}>
          <Text style={[styles.inputLabel, { color: colors.grayText }]}>Expiry</Text>
          <TextInput
            value={cardExpiry}
            onChangeText={handleExpiryChange}
            placeholder="MM/YY"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            style={[styles.cardInput, { backgroundColor: colors.inputBackground, color: colors.darkText, borderColor: colors.border }]}
          />
        </View>
        <View style={styles.cardFormHalf}>
          <Text style={[styles.inputLabel, { color: colors.grayText }]}>CVV</Text>
          <TextInput
            value={cardCvv}
            onChangeText={(text) => onChangeCardCvv(text.replace(/\D/g, "").slice(0, 4))}
            placeholder="123"
            placeholderTextColor={colors.placeholder}
            keyboardType="number-pad"
            secureTextEntry
            style={[styles.cardInput, { backgroundColor: colors.inputBackground, color: colors.darkText, borderColor: colors.border }]}
          />
        </View>
      </View>

      <Text style={[styles.inputLabel, { color: colors.grayText }]}>Card Holder</Text>
      <TextInput
        value={cardHolder}
        onChangeText={onChangeCardHolder}
        placeholder="Name on card"
        placeholderTextColor={colors.placeholder}
        autoCapitalize="words"
        style={[styles.cardInput, { backgroundColor: colors.inputBackground, color: colors.darkText, borderColor: colors.border }]}
      />
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// PlaceOrderButton
// ---------------------------------------------------------------------------

function PlaceOrderButton({
  colors,
  loading,
  onPress,
}: {
  colors: ThemeColors;
  loading: boolean;
  onPress: () => void;
}) {
  const scale = useSharedValue(1);

  const handlePressIn = useCallback(() => {
    scale.value = withTiming(0.97, { duration: 120 });
  }, []);
  const handlePressOut = useCallback(() => {
    scale.value = withTiming(1, { duration: 160 });
  }, []);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        disabled={loading}
        style={[styles.placeOrderButton, { backgroundColor: colors.primaryBlue, opacity: loading ? 0.7 : 1 }]}
      >
        <Ionicons name="cart" size={18} color="#FFFFFF" />
        <Text style={styles.placeOrderText}>{loading ? "Placing Order..." : "Place Order"}</Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// RemoveConfirmationModal
// ---------------------------------------------------------------------------

function RemoveConfirmationModal({
  product,
  colors,
  onCancel,
  onConfirm,
}: {
  product: Product | null;
  colors: ThemeColors;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Modal visible={product !== null} transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.confirmModalCard, { backgroundColor: colors.white }]}>
          <View style={[styles.confirmIconCircle, { backgroundColor: colors.error + "1A" }]}>
            <Ionicons name="trash-outline" size={26} color={colors.error} />
          </View>
          <Text style={[styles.confirmTitle, { color: colors.darkText }]}>
            Remove {product?.name} from your cart?
          </Text>
          <Text style={[styles.confirmSubtitle, { color: colors.grayText }]}>
            You can always add it back later.
          </Text>

          <View style={styles.confirmButtonsRow}>
            <Pressable
              onPress={onCancel}
              style={[styles.confirmCancelButton, { borderColor: colors.border }]}
            >
              <Text style={[styles.confirmCancelText, { color: colors.darkText }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={onConfirm}
              style={[styles.confirmRemoveButton, { backgroundColor: colors.error }]}
            >
              <Text style={styles.confirmRemoveText}>Remove</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// SuccessModal
// ---------------------------------------------------------------------------

function SuccessModal({
  visible,
  colors,
  onContinueShopping,
  onViewOrders,
}: {
  visible: boolean;
  colors: ThemeColors;
  onContinueShopping: () => void;
  onViewOrders: () => void;
}) {
  const scale = useSharedValue(0.85);
  const checkScale = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = withSpring(1, { damping: 14, stiffness: 180 });
      checkScale.value = withSequence(
        withTiming(0, { duration: 0 }),
        withSpring(1, { damping: 10, stiffness: 160 })
      );
    } else {
      scale.value = 0.85;
      checkScale.value = 0;
    }
  }, [visible]);

  const modalStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  const checkStyle = useAnimatedStyle(() => ({
    transform: [{ scale: checkScale.value }],
  }));

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <Animated.View style={[styles.successModalCard, { backgroundColor: colors.white }, modalStyle]}>
          <Animated.View style={[styles.successIconCircle, { backgroundColor: colors.success + "1A" }, checkStyle]}>
            <Ionicons name="checkmark-circle" size={56} color={colors.success} />
          </Animated.View>

          <Text style={[styles.successTitle, { color: colors.darkText }]}>Order Successfully Placed</Text>
          <Text style={[styles.successSubtitle, { color: colors.grayText }]}>
            Your Kayora Premium Water order has been received.{"\n"}
            We&apos;ll notify you once your order is confirmed.
          </Text>

          <Pressable
            onPress={onContinueShopping}
            style={[styles.successPrimaryButton, { backgroundColor: colors.primaryBlue }]}
          >
            <Text style={styles.successPrimaryText}>Continue Shopping</Text>
          </Pressable>

          <Pressable onPress={onViewOrders} style={styles.successSecondaryButton}>
            <Text style={[styles.successSecondaryText, { color: colors.primaryBlue }]}>View Orders</Text>
          </Pressable>
        </Animated.View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// WebDateTimeFallback
//
// Manual date/time entry used only on web, where the native picker
// library has no implementation to fall back to. Kept intentionally
// simple (plain numeric text inputs) rather than building a full
// calendar widget, since this is a stand-in for a native control that
// will be used on the vast majority of real installs (iOS/Android).
// ---------------------------------------------------------------------------

function WebDateTimeFallback({
  visible,
  mode,
  colors,
  initialDate,
  onClose,
  onConfirm,
}: {
  visible: boolean;
  mode: "date" | "time";
  colors: ThemeColors;
  initialDate: Date;
  onClose: () => void;
  onConfirm: (date: Date) => void;
}) {
  const [day, setDay] = useState(String(initialDate.getDate()));
  const [month, setMonth] = useState(String(initialDate.getMonth() + 1));
  const [year, setYear] = useState(String(initialDate.getFullYear()));
  const [hour, setHour] = useState(String(initialDate.getHours()));
  const [minute, setMinute] = useState(String(initialDate.getMinutes()).padStart(2, "0"));

  const handleConfirm = () => {
    const next = new Date(initialDate);
    if (mode === "date") {
      const parsedDay = parseInt(day, 10);
      const parsedMonth = parseInt(month, 10);
      const parsedYear = parseInt(year, 10);
      if (!parsedDay || !parsedMonth || !parsedYear) return;
      next.setFullYear(parsedYear, parsedMonth - 1, parsedDay);
    } else {
      const parsedHour = parseInt(hour, 10);
      const parsedMinute = parseInt(minute, 10);
      if (Number.isNaN(parsedHour) || Number.isNaN(parsedMinute)) return;
      next.setHours(parsedHour, parsedMinute, 0, 0);
    }
    onConfirm(next);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={[styles.modalOverlay, { backgroundColor: colors.overlay }]}>
        <View style={[styles.confirmModalCard, { backgroundColor: colors.white }]}>
          <Text style={[styles.confirmTitle, { color: colors.darkText }]}>
            {mode === "date" ? "Choose delivery date" : "Choose delivery time"}
          </Text>

          <View style={styles.webPickerRow}>
            {mode === "date" ? (
              <>
                <TextInput
                  value={day}
                  onChangeText={setDay}
                  placeholder="DD"
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[styles.webPickerInput, { borderColor: colors.border, color: colors.darkText }]}
                />
                <TextInput
                  value={month}
                  onChangeText={setMonth}
                  placeholder="MM"
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[styles.webPickerInput, { borderColor: colors.border, color: colors.darkText }]}
                />
                <TextInput
                  value={year}
                  onChangeText={setYear}
                  placeholder="YYYY"
                  keyboardType="number-pad"
                  maxLength={4}
                  style={[styles.webPickerInput, styles.webPickerInputWide, { borderColor: colors.border, color: colors.darkText }]}
                />
              </>
            ) : (
              <>
                <TextInput
                  value={hour}
                  onChangeText={setHour}
                  placeholder="HH"
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[styles.webPickerInput, { borderColor: colors.border, color: colors.darkText }]}
                />
                <Text style={[styles.webPickerColon, { color: colors.darkText }]}>:</Text>
                <TextInput
                  value={minute}
                  onChangeText={setMinute}
                  placeholder="MM"
                  keyboardType="number-pad"
                  maxLength={2}
                  style={[styles.webPickerInput, { borderColor: colors.border, color: colors.darkText }]}
                />
              </>
            )}
          </View>

          <View style={styles.confirmButtonsRow}>
            <Pressable onPress={onClose} style={[styles.confirmCancelButton, { borderColor: colors.border }]}>
              <Text style={[styles.confirmCancelText, { color: colors.darkText }]}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleConfirm}
              style={[styles.confirmRemoveButton, { backgroundColor: colors.primaryBlue }]}
            >
              <Text style={styles.confirmRemoveText}>Confirm</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------------------
// EmptyCart
// ---------------------------------------------------------------------------

function EmptyCart({ colors, onStartShopping }: { colors: ThemeColors; onStartShopping: () => void }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(1, { duration: 420 });
  }, []);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View style={[styles.emptyCartContainer, animatedStyle]}>
      <View style={[styles.emptyCartIconCircle, { backgroundColor: colors.inputBackground }]}>
        <Ionicons name="cart-outline" size={40} color={colors.grayText} />
      </View>
      <Text style={[styles.emptyCartTitle, { color: colors.darkText }]}>Your cart is empty.</Text>
      <Text style={[styles.emptyCartSubtitle, { color: colors.grayText }]}>
        Browse our premium water products and add them to your cart.
      </Text>
      <Pressable
        onPress={onStartShopping}
        style={[styles.emptyCartButton, { backgroundColor: colors.primaryBlue }]}
      >
        <Text style={styles.emptyCartButtonText}>Start Shopping</Text>
      </Pressable>
    </Animated.View>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
  },
  backButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    minWidth: 64,
  },
  backLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: "800",
  },
  cartIconWrapper: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  cartBadge: {
    position: "absolute",
    top: 0,
    right: 0,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  cartBadgeText: {
    fontSize: 9,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  section: {
    marginBottom: 4,
  },
  cartLineCard: {
    flexDirection: "row",
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    marginBottom: 12,
  },
  cartLineImageWrapper: {
    width: 64,
    height: 64,
    borderRadius: 12,
    overflow: "hidden",
    marginRight: 12,
  },
  cartLineImage: {
    width: "100%",
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  cartLineBody: {
    flex: 1,
  },
  cartLineTitleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  cartLineTitleColumn: {
    flex: 1,
    marginRight: 8,
  },
  cartLineSize: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  cartLineName: {
    fontSize: 15,
    fontWeight: "800",
  },
  cartLineTagline: {
    fontSize: 11,
    fontStyle: "italic",
    marginTop: 1,
  },
  cartLineFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 10,
  },
  quantityStepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stepperButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperValue: {
    fontSize: 14,
    fontWeight: "800",
    minWidth: 20,
    textAlign: "center",
  },
  cartLineSubtotal: {
    fontSize: 15,
    fontWeight: "800",
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 14,
  },
  cardSectionTitle: {
    fontSize: 15,
    fontWeight: "800",
    marginBottom: 12,
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  summaryLabel: {
    fontSize: 13,
  },
  summaryLabelTotal: {
    fontSize: 15,
    fontWeight: "800",
  },
  summaryValue: {
    fontSize: 13,
    fontWeight: "600",
  },
  summaryValueTotal: {
    fontSize: 16,
    fontWeight: "800",
  },
  summaryDivider: {
    height: 1,
    marginVertical: 6,
  },
  radioRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  radioLabel: {
    fontSize: 14,
    fontWeight: "600",
  },
  scheduleRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 6,
  },
  scheduleButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    flex: 1,
  },
  scheduleButtonText: {
    fontSize: 13,
    fontWeight: "600",
  },
  scheduleSummary: {
    fontSize: 12,
    marginTop: 8,
  },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    marginBottom: 8,
  },
  addressTextColumn: {
    flex: 1,
  },
  addressLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  addressDetail: {
    fontSize: 11,
    marginTop: 1,
  },
  addAddressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 8,
    marginTop: 2,
  },
  addAddressText: {
    fontSize: 13,
    fontWeight: "700",
  },
  paymentOptionsRow: {
    flexDirection: "row",
    gap: 10,
  },
  paymentOptionWrapper: {
    flex: 1,
  },
  paymentOption: {
    alignItems: "center",
    paddingVertical: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    gap: 8,
  },
  paymentOptionLabel: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  cardForm: {
    marginTop: 16,
  },
  cardFormRow: {
    flexDirection: "row",
    gap: 12,
  },
  cardFormHalf: {
    flex: 1,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 6,
  },
  cardInput: {
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
    marginBottom: 12,
  },
  placeOrderButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 56,
    borderRadius: 28,
    marginTop: 4,
  },
  placeOrderText: {
    fontSize: 16,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  modalOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
  },
  confirmModalCard: {
    width: "100%",
    borderRadius: 20,
    padding: 24,
    alignItems: "center",
  },
  confirmIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  confirmTitle: {
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 6,
  },
  confirmSubtitle: {
    fontSize: 13,
    textAlign: "center",
    marginBottom: 20,
  },
  confirmButtonsRow: {
    flexDirection: "row",
    gap: 12,
    width: "100%",
  },
  confirmCancelButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmCancelText: {
    fontSize: 14,
    fontWeight: "700",
  },
  confirmRemoveButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  confirmRemoveText: {
    fontSize: 14,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  webPickerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 20,
  },
  webPickerInput: {
    width: 52,
    height: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "700",
  },
  webPickerInputWide: {
    width: 72,
  },
  webPickerColon: {
    fontSize: 18,
    fontWeight: "800",
  },
  successModalCard: {
    width: "100%",
    borderRadius: 24,
    padding: 28,
    alignItems: "center",
  },
  successIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
  },
  successTitle: {
    fontSize: 19,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: 8,
  },
  successSubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 24,
  },
  successPrimaryButton: {
    width: "100%",
    height: 52,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 10,
  },
  successPrimaryText: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FFFFFF",
  },
  successSecondaryButton: {
    width: "100%",
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  successSecondaryText: {
    fontSize: 14,
    fontWeight: "700",
  },
  emptyCartContainer: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 32,
  },
  emptyCartIconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  emptyCartTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 6,
  },
  emptyCartSubtitle: {
    fontSize: 13,
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 24,
  },
  emptyCartButton: {
    paddingHorizontal: 28,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCartButtonText: {
    fontSize: 14,
    fontWeight: "800",
    color: "#FFFFFF",
  },
});
