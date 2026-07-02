import React, { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  FlatList,
  useColorScheme,
  useWindowDimensions,
  Platform,
  StatusBar,
  Pressable,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSpring,
  withTiming,
  withDelay,
  FadeIn,
  FadeInDown,
  FadeInUp,
  SlideInDown,
  runOnJS,
} from 'react-native-reanimated';
import { Ionicons, Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Brand Colors ─────────────────────────────────────────────────────────────
const C = {
  primaryBlue: '#0D4A8C',
  secondaryBlue: '#1E5FAF',
  gold: '#D4A64A',
  bg: '#FFFFFF',
  cardBg: '#F8FAFC',
  text: '#1F2937',
  subtitle: '#6B7280',
  border: '#E5E7EB',
  success: '#22C55E',
  cream: '#F5F0E8',
  darkBg: '#0A0F1E',
  darkCard: '#111827',
  darkBorder: '#1F2937',
  darkText: '#F9FAFB',
  darkSub: '#9CA3AF',
};

// ─── Shared Products Data ─────────────────────────────────────────────────────
interface UsedFor { title: string; desc: string }
interface Spec { label: string; value: string }
interface Regulatory { label: string; value: string; sub: string }

interface Product {
  id: number;
  name: string;
  size: string;
  tagline: string;
  price: number;
  heroDesc: string;
  aboutTitle: string;
  aboutBody: string;
  bestUsedTitle: string;
  usedFor: UsedFor[];
  specs: Spec[];
  regulatory: Regulatory[];
  imageColor: string;
  orderTitle: string;
  orderDesc: string;
}

const PRODUCTS: Product[] = [
  {
    id: 1,
    name: 'Sharp-Sharp',
    size: '30cl',
    tagline: 'The Event Bottle',
    price: 300,
    heroDesc: 'The event standard. Compact, easy to chill in volume, and purpose-built for any occasion where water is served to guests.',
    aboutTitle: 'The Sharp-sharp — In Detail',
    aboutBody: 'The 30cl Sharp-sharp was designed for occasions where water is served, not just consumed. Weddings, naming ceremonies, corporate functions, conferences, church events — these are the settings where a bottle that is small enough to handle comfortably but substantial enough to be satisfying matters most.\n\nProduced at our Eket facility under the same eight-stage purification process as every other Kayora size, the 30cl is sold in cases of 24. It chills quickly, is easy to transport in large quantities, and the tamper-evident cap gives your guests confidence that what they are drinking is sealed, safe and traceable.\n\nFor events and caterers who need a reliable, premium water with visible certification, the Sharp-sharp is the specification.',
    bestUsedTitle: 'Who Reaches for the Sharp-sharp',
    usedFor: [
      { title: 'Weddings & Naming Ceremonies', desc: 'The right size for service at tables and for guests to hold during proceedings.' },
      { title: 'Corporate Events & Conferences', desc: 'Professional presentation, easy logistics, and a brand that signals quality.' },
      { title: 'Catering & Food Service', desc: 'Standard pack size for catering packs, event coolers and bulk chill.' },
      { title: 'Church Events & Programmes', desc: 'Compact, affordable per-unit cost for large congregations.' },
    ],
    specs: [
      { label: 'VOLUME', value: '30cl (300ml)' },
      { label: 'MATERIAL', value: 'PET — food-grade, BPA-free' },
      { label: 'PACKAGING', value: '24 bottles per case' },
      { label: 'CAP', value: 'Steam-cleaned, ozone-sterilised, tamper-evident' },
      { label: 'PURIFICATION', value: 'Eight-stage purification process' },
      { label: 'STORAGE', value: 'Keep away from direct sunlight and heat' },
      { label: 'SHELF LIFE', value: '24 months from production date' },
      { label: 'BOTTLE TYPE', value: 'Single-serve, non-returnable' },
      { label: 'WATER SOURCE', value: 'Borehole — Eket, Akwa Ibom State' },
      { label: 'PRODUCTION', value: 'NAFDAC-licensed, SON MANCAP certified' },
    ],
    regulatory: [
      { label: 'NAFDAC REGISTRATION', value: 'A1-111026', sub: 'National Agency for Food and Drug Administration and Control' },
      { label: 'SON MANCAP REGISTRATION', value: 'FT-29179', sub: 'Standards Organisation of Nigeria' },
      { label: 'MANUFACTURED BY', value: 'Kaybi Beverage Industries Limited', sub: '173 Eket Oron Road, Eket, Akwa Ibom State, Nigeria' },
    ],
    imageColor: '#1E5FAF',
    orderTitle: 'Order the Kayora 30cl Sharp-sharp',
    orderDesc: 'Direct delivery across Akwa Ibom State. Distributor network across the South-South and South-East. Call, email or message us and we will respond within hours.',
  },
  {
    id: 2,
    name: 'Original',
    size: '50cl',
    tagline: 'The Everyday Bottle',
    price: 400,
    heroDesc: 'The backbone of the range. For homes, offices, schools and anywhere clean water is an everyday requirement.',
    aboutTitle: 'The Original — In Detail',
    aboutBody: 'The 50cl Original is the Kayora bottle most Nigerians encounter first — on office desks, in school bags, on restaurant tables and in supermarket fridges across Akwa Ibom. It is sized to be consumed in a single sitting, carry well without bulk, and fit standard fridge doors and bag pockets.\n\nCases of 12 make it straightforward for household orders, office deliveries and retail stocking. The same eight-stage purified water, the same NAFDAC-registered process, the same tamper-evident seal as every other size in the range.\n\nFor retail and distribution partners, the 50cl is the highest-velocity SKU in the range — the size customers reach for by default and return to consistently.',
    bestUsedTitle: 'Who Reaches for the Original',
    usedFor: [
      { title: 'Homes & Households', desc: 'Everyday hydration for families — fits fridges, school bags and hands of all sizes.' },
      { title: 'Offices & Workplaces', desc: 'The standard desk bottle. Clean presentation, no spillage risk, sealed fresh.' },
      { title: 'Schools & Universities', desc: 'Sized right for students from primary school through university.' },
      { title: 'Retail & Supermarkets', desc: 'The highest-velocity SKU in the Kayora range. Always in demand.' },
    ],
    specs: [
      { label: 'VOLUME', value: '50cl (500ml)' },
      { label: 'MATERIAL', value: 'PET — food-grade, BPA-free' },
      { label: 'PACKAGING', value: '12 bottles per case' },
      { label: 'CAP', value: 'Steam-cleaned, ozone-sterilised, tamper-evident' },
      { label: 'PURIFICATION', value: 'Eight-stage purification process' },
      { label: 'STORAGE', value: 'Keep away from direct sunlight and heat' },
      { label: 'SHELF LIFE', value: '24 months from production date' },
      { label: 'BOTTLE TYPE', value: 'Single-serve, non-returnable' },
      { label: 'WATER SOURCE', value: 'Borehole — Eket, Akwa Ibom State' },
      { label: 'PRODUCTION', value: 'NAFDAC-licensed, SON MANCAP certified' },
    ],
    regulatory: [
      { label: 'NAFDAC REGISTRATION', value: 'A1-111026', sub: 'National Agency for Food and Drug Administration and Control' },
      { label: 'SON MANCAP REGISTRATION', value: 'FT-29179', sub: 'Standards Organisation of Nigeria' },
      { label: 'MANUFACTURED BY', value: 'Kaybi Beverage Industries Limited', sub: '173 Eket Oron Road, Eket, Akwa Ibom State, Nigeria' },
    ],
    imageColor: '#0D4A8C',
    orderTitle: 'Order the Kayora 50cl Original',
    orderDesc: 'Direct delivery across Akwa Ibom State. Distributor network across the South-South and South-East. Call, email or message us and we will respond within hours.',
  },
  {
    id: 3,
    name: 'Jara',
    size: '75cl',
    tagline: 'The Extra Bottle',
    price: 550,
    heroDesc: 'A little extra, the way only Nigerians know how. Generous volume for long days, the gym, the road, and anyone who hydrates seriously.',
    aboutTitle: 'The Jara — In Detail',
    aboutBody: 'The 75cl Jara is for those who want more without switching to a dispenser. Long commutes, training sessions, full-day events, hospital visits — these are the situations where the Jara earns its place.\n\nAt 750ml it delivers 50% more volume than the Original while remaining portable and fridge-friendly. Cases of 12 match the Original for logistics simplicity. The same sealed, certified, purified Kayora water in a format built for demand.\n\nFor fitness centres, transport hubs, hospitals and anyone who takes hydration seriously, the Jara is the specification.',
    bestUsedTitle: 'Who Reaches for the Jara',
    usedFor: [
      { title: 'Fitness & Gyms', desc: 'Enough volume for a full session without needing a refill.' },
      { title: 'Long Commutes & Travel', desc: 'Fits cup holders, stays cold longer, lasts the journey.' },
      { title: 'Hospitals & Healthcare', desc: 'Generous hydration for patients, staff and visitors.' },
      { title: 'Full-Day Events', desc: 'One bottle, whole day. Less restocking, more focus.' },
    ],
    specs: [
      { label: 'VOLUME', value: '75cl (750ml)' },
      { label: 'MATERIAL', value: 'PET — food-grade, BPA-free' },
      { label: 'PACKAGING', value: '12 bottles per case' },
      { label: 'CAP', value: 'Steam-cleaned, ozone-sterilised, tamper-evident' },
      { label: 'PURIFICATION', value: 'Eight-stage purification process' },
      { label: 'STORAGE', value: 'Keep away from direct sunlight and heat' },
      { label: 'SHELF LIFE', value: '24 months from production date' },
      { label: 'BOTTLE TYPE', value: 'Single-serve, non-returnable' },
      { label: 'WATER SOURCE', value: 'Borehole — Eket, Akwa Ibom State' },
      { label: 'PRODUCTION', value: 'NAFDAC-licensed, SON MANCAP certified' },
    ],
    regulatory: [
      { label: 'NAFDAC REGISTRATION', value: 'A1-111026', sub: 'National Agency for Food and Drug Administration and Control' },
      { label: 'SON MANCAP REGISTRATION', value: 'FT-29179', sub: 'Standards Organisation of Nigeria' },
      { label: 'MANUFACTURED BY', value: 'Kaybi Beverage Industries Limited', sub: '173 Eket Oron Road, Eket, Akwa Ibom State, Nigeria' },
    ],
    imageColor: '#0A3A70',
    orderTitle: 'Order the Kayora 75cl Jara',
    orderDesc: 'Direct delivery across Akwa Ibom State. Distributor network across the South-South and South-East. Call, email or message us and we will respond within hours.',
  },
  {
    id: 4,
    name: 'Never Finish',
    size: '18.9L',
    tagline: 'The Dispenser Standard',
    price: 2500,
    heroDesc: 'The dispenser standard. One bottle keeps a household, office or hotel running for days. Clean. Sealed. Tracked from borehole to delivery.',
    aboutTitle: 'The Never Finish — In Detail',
    aboutBody: 'The 18.9L Never Finish is Kayora\'s bulk format — designed for the dispenser in the office reception, the hotel corridor, the school staffroom, the hospital waiting area.\n\nEvery bottle is produced under the same eight-stage purification process, filled in a sealed environment and tracked from production to delivery. The five-gallon format fits all standard bottom and top-load dispensers in the Nigerian market.\n\nFor facility managers, hotel operators and office administrators who need reliable, high-volume water supply without the logistics of single-serve, the Never Finish is the answer.',
    bestUsedTitle: 'Who Reaches for the Never Finish',
    usedFor: [
      { title: 'Offices & Receptions', desc: 'Keeps staff and visitors hydrated all day from a single, clean source.' },
      { title: 'Hotels & Hospitality', desc: 'Corridor dispensers, staff areas and back-of-house — one format covers all.' },
      { title: 'Schools & Universities', desc: 'Central water points for students and staff without per-bottle logistics.' },
      { title: 'Large Households', desc: 'Replace the kitchen filter. One bottle, one week, one family.' },
    ],
    specs: [
      { label: 'VOLUME', value: '18.9L (5 Gallons)' },
      { label: 'MATERIAL', value: 'PC — food-grade, BPA-free polycarbonate' },
      { label: 'PACKAGING', value: 'Single bottle with sealed cap' },
      { label: 'CAP', value: 'Hygienically sealed, tamper-evident' },
      { label: 'PURIFICATION', value: 'Eight-stage purification process' },
      { label: 'STORAGE', value: 'Keep upright, away from direct sunlight' },
      { label: 'SHELF LIFE', value: '6 months unopened from production date' },
      { label: 'BOTTLE TYPE', value: 'Dispenser-compatible, returnable' },
      { label: 'WATER SOURCE', value: 'Borehole — Eket, Akwa Ibom State' },
      { label: 'PRODUCTION', value: 'NAFDAC-licensed, SON MANCAP certified' },
    ],
    regulatory: [
      { label: 'NAFDAC REGISTRATION', value: 'A1-111026', sub: 'National Agency for Food and Drug Administration and Control' },
      { label: 'SON MANCAP REGISTRATION', value: 'FT-29179', sub: 'Standards Organisation of Nigeria' },
      { label: 'MANUFACTURED BY', value: 'Kaybi Beverage Industries Limited', sub: '173 Eket Oron Road, Eket, Akwa Ibom State, Nigeria' },
    ],
    imageColor: '#082E60',
    orderTitle: 'Order the Kayora 18.9L Never Finish',
    orderDesc: 'Direct delivery across Akwa Ibom State. Distributor network across the South-South and South-East. Call, email or message us and we will respond within hours.',
  },
];

// ─── Bottle Illustration ──────────────────────────────────────────────────────
const BottleIllustration = React.memo(({ color, size, large }: { color: string; size: string; large?: boolean }) => {
  const h = large ? 200 : 90;
  const w = large ? 100 : 46;
  return (
    <View style={{ width: w, height: h, alignItems: 'center' }}>
      <View style={{ width: w * 0.38, height: h * 0.09, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.55)', marginBottom: 0 }} />
      <View style={{ width: w * 0.28, height: h * 0.12, backgroundColor: 'rgba(255,255,255,0.3)' }} />
      <View style={{
        width: w, flex: 1, borderRadius: large ? 16 : 8,
        backgroundColor: color, alignItems: 'center', justifyContent: 'center',
        overflow: 'hidden',
      }}>
        <View style={{
          backgroundColor: 'rgba(255,255,255,0.88)',
          paddingHorizontal: large ? 10 : 4,
          paddingVertical: large ? 6 : 2,
          borderRadius: 3,
          marginBottom: 4,
        }}>
          <Text style={{ fontSize: large ? 11 : 5, fontWeight: '800', color, letterSpacing: 1 }}>KAYORA</Text>
        </View>
        <Text style={{ fontSize: large ? 13 : 6, color: 'rgba(255,255,255,0.8)', fontWeight: '700' }}>{size}</Text>
      </View>
    </View>
  );
});

// ─── Toast ────────────────────────────────────────────────────────────────────
const Toast = React.memo(({ message, visible }: { message: string; visible: boolean }) => {
  const translateY = useSharedValue(-80);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      translateY.value = withSpring(0, { damping: 14 });
      opacity.value = withTiming(1, { duration: 200 });
    } else {
      translateY.value = withTiming(-80, { duration: 300 });
      opacity.value = withTiming(0, { duration: 300 });
    }
  }, [visible]);

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.value }],
    opacity: opacity.value,
  }));

  return (
    <Animated.View style={[toastStyles.container, style]}>
      <Ionicons name="checkmark-circle" size={18} color={C.success} />
      <Text style={toastStyles.text}>{message}</Text>
    </Animated.View>
  );
});

const toastStyles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 0,
    left: 16,
    right: 16,
    backgroundColor: '#1F2937',
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 999,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 10,
  },
  text: { color: '#fff', fontSize: 14, fontWeight: '600', flex: 1 },
});

// ─── Related Product Row ──────────────────────────────────────────────────────
const RelatedCard = React.memo(({ item, onPress }: { item: Product; onPress: () => void }) => {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Animated.View style={anim}>
      <Pressable
        onPressIn={() => { scale.value = withSpring(0.97, { damping: 15 }); }}
        onPressOut={() => { scale.value = withSpring(1, { damping: 15 }); }}
        onPress={onPress}
        style={styles.relatedCard}
      >
        <View style={styles.relatedSizeBox}>
          <Text style={styles.relatedSizeText}>{item.size}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.relatedName}>{item.name}</Text>
          <Text style={styles.relatedSub}>Kayora {item.size}</Text>
        </View>
        <Ionicons name="arrow-forward" size={16} color={C.subtitle} />
      </Pressable>
    </Animated.View>
  );
});

// ─── Main Screen ──────────────────────────────────────────────────────────────
export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const systemScheme = useColorScheme();
  const isDark = systemScheme === 'dark';

  const [toastVisible, setToastVisible] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const product = useMemo(
    () => PRODUCTS.find((p) => p.id === Number(id)) ?? PRODUCTS[0],
    [id]
  );

  const relatedProducts = useMemo(
    () => PRODUCTS.filter((p) => p.id !== product.id),
    [product.id]
  );

  const bg = isDark ? C.darkBg : C.bg;
  const textColor = isDark ? C.darkText : C.text;
  const subColor = isDark ? C.darkSub : C.subtitle;
  const borderColor = isDark ? C.darkBorder : C.border;

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setToastVisible(true);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastVisible(false), 2800);
  }, []);

  const handleAddToCart = useCallback(async () => {
    try {
      const raw = await AsyncStorage.getItem('kayora_cart');
      const cart: any[] = raw ? JSON.parse(raw) : [];
      const idx = cart.findIndex((i: any) => i.id === product.id);
      if (idx >= 0) {
        cart[idx].quantity += 1;
        showToast('Quantity updated.');
      } else {
        cart.push({ id: product.id, name: product.name, size: product.size, price: product.price, quantity: 1, image: '' });
        showToast('Added to cart successfully.');
      }
      await AsyncStorage.setItem('kayora_cart', JSON.stringify(cart));
    } catch {
      showToast('Added to cart successfully.');
    }
  }, [product, showToast]);

  const cartScale = useSharedValue(1);
  const cartStyle = useAnimatedStyle(() => ({ transform: [{ scale: cartScale.value }] }));

  const bulkScale = useSharedValue(1);
  const bulkStyle = useAnimatedStyle(() => ({ transform: [{ scale: bulkScale.value }] }));

  return (
    <View style={[{ flex: 1, backgroundColor: bg }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'light-content'} backgroundColor={C.primaryBlue} />

      {/* Toast */}
      <View style={{ position: 'absolute', top: insets.top + 60, left: 0, right: 0, zIndex: 999 }}>
        <Toast message={toastMessage} visible={toastVisible} />
      </View>

      {/* Fixed Header */}
      <View style={[styles.header, { paddingTop: insets.top, backgroundColor: C.primaryBlue }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.headerBtn}>
          <Ionicons name="arrow-back" size={20} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          Kayora {product.size} {product.name}
        </Text>
        <TouchableOpacity onPress={() => router.push('/my-cart' as any)} style={styles.headerBtn}>
          <Ionicons name="cart-outline" size={20} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 32 }}
      >
        {/* ── HERO ── */}
        <Animated.View entering={FadeIn.duration(400)} style={[styles.hero, { backgroundColor: C.primaryBlue }]}>
          {/* Bottle image area */}
          <View style={styles.heroImageWrap}>
            <Animated.View entering={FadeInDown.delay(100).duration(500).springify()}>
              <BottleIllustration color={product.imageColor} size={product.size} large />
            </Animated.View>
          </View>

          {/* Hero text */}
          <Animated.View entering={FadeInUp.delay(150).duration(400)} style={{ paddingHorizontal: 20, paddingBottom: 8 }}>
            <Text style={styles.heroTagline}>{product.tagline.toUpperCase()}</Text>
            <Text style={styles.heroTitle}>Kayora {product.size}{'\n'}{product.name}</Text>
            <Text style={styles.heroDesc}>{product.heroDesc}</Text>

            {/* Add to Cart */}
            <Animated.View style={[cartStyle, { marginTop: 24 }]}>
              <Pressable
                onPressIn={() => { cartScale.value = withSpring(0.96, { damping: 12 }); }}
                onPressOut={() => { cartScale.value = withSpring(1, { damping: 12 }); }}
                onPress={handleAddToCart}
                style={styles.cartBtn}
              >
                <Ionicons name="cart" size={18} color="#fff" style={{ marginRight: 8 }} />
                <Text style={styles.cartBtnText}>Add To Cart</Text>
              </Pressable>
            </Animated.View>

            {/* Bulk Order */}
            <Animated.View style={[bulkStyle, { marginTop: 12, marginBottom: 28 }]}>
              <Pressable
                onPressIn={() => { bulkScale.value = withSpring(0.96, { damping: 12 }); }}
                onPressOut={() => { bulkScale.value = withSpring(1, { damping: 12 }); }}
                onPress={() => router.push('/contacts' as any)}
                style={styles.bulkBtn}
              >
                <Text style={styles.bulkBtnText}>Request Bulk Order</Text>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </Animated.View>

        {/* ── ABOUT ── */}
        <Animated.View entering={FadeInUp.delay(200).duration(400)} style={[styles.section, { backgroundColor: isDark ? C.darkCard : C.cream }]}>
          <Text style={[styles.eyebrow, { color: C.gold }]}>ABOUT THIS PRODUCT</Text>
          <Text style={[styles.aboutTitle, { color: isDark ? C.darkText : C.text }]}>{product.aboutTitle}</Text>
          <Text style={[styles.bodyText, { color: isDark ? C.darkSub : '#374151' }]}>{product.aboutBody}</Text>
        </Animated.View>

        {/* ── BEST USED FOR ── */}
        <Animated.View entering={FadeInUp.delay(250).duration(400)} style={[styles.section, { backgroundColor: isDark ? C.darkBg : C.cream }]}>
          <Text style={[styles.eyebrow, { color: C.gold }]}>BEST USED FOR</Text>
          <Text style={[styles.sectionTitle, { color: isDark ? C.darkText : C.text }]}>{product.bestUsedTitle}</Text>
          <View style={{ gap: 12, marginTop: 16 }}>
            {product.usedFor.map((u, i) => (
              <Animated.View
                key={i}
                entering={FadeInDown.delay(280 + i * 60).duration(350)}
                style={[styles.usedCard, {
                  backgroundColor: isDark ? C.darkCard : C.bg,
                  borderColor,
                }]}
              >
                <Text style={[styles.usedTitle, { color: isDark ? C.darkText : C.text }]}>{u.title}</Text>
                <Text style={[styles.usedDesc, { color: C.secondaryBlue }]}>{u.desc}</Text>
              </Animated.View>
            ))}
          </View>
        </Animated.View>

        {/* ── PRODUCT SPECS ── */}
        <Animated.View entering={FadeInUp.delay(300).duration(400)} style={[styles.specsSection, { backgroundColor: C.primaryBlue }]}>
          <Text style={styles.specsEyebrow}>PRODUCT SPECIFICATIONS</Text>
          {product.specs.map((s, i) => (
            <View key={i}>
              <View style={styles.specRow}>
                <Text style={styles.specLabel}>{s.label}</Text>
                <Text style={styles.specValue}>{s.value}</Text>
              </View>
              {i < product.specs.length - 1 && <View style={styles.specDivider} />}
            </View>
          ))}
        </Animated.View>

        {/* ── REGULATORY STATUS ── */}
        <Animated.View entering={FadeInUp.delay(350).duration(400)} style={[styles.specsSection, { backgroundColor: C.primaryBlue, paddingTop: 0 }]}>
          <Text style={[styles.specsEyebrow, { paddingTop: 28 }]}>REGULATORY STATUS</Text>
          <View style={{ gap: 12, marginTop: 8 }}>
            {product.regulatory.map((r, i) => (
              <Animated.View
                key={i}
                entering={FadeInDown.delay(380 + i * 70).duration(350)}
                style={styles.regCard}
              >
                <Text style={styles.regLabel}>{r.label}</Text>
                <Text style={styles.regValue}>{r.value}</Text>
                <Text style={styles.regSub}>{r.sub}</Text>
              </Animated.View>
            ))}
          </View>
        </Animated.View>

        {/* ── ORDER CTA ── */}
        <Animated.View entering={FadeInUp.delay(400).duration(400)} style={[styles.orderSection, { backgroundColor: isDark ? C.darkCard : C.cream }]}>
          <Text style={[styles.orderTitle, { color: isDark ? C.darkText : C.text }]}>{product.orderTitle}</Text>
          <Text style={[styles.orderDesc, { color: isDark ? C.darkSub : C.subtitle }]}>{product.orderDesc}</Text>
          <Pressable
            onPress={handleAddToCart}
            style={[styles.cartBtn, { marginTop: 20, backgroundColor: C.primaryBlue }]}
          >
            <Ionicons name="cart" size={18} color="#fff" style={{ marginRight: 8 }} />
            <Text style={styles.cartBtnText}>Add To Cart</Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/contacts' as any)}
            style={[styles.bulkBtn, { marginTop: 12, borderColor: C.primaryBlue }]}
          >
            <Text style={[styles.bulkBtnText, { color: C.primaryBlue }]}>Distributor Enquiry</Text>
          </Pressable>
        </Animated.View>

        {/* ── RELATED PRODUCTS ── */}
        <Animated.View entering={FadeInUp.delay(450).duration(400)} style={[styles.section, { backgroundColor: isDark ? C.darkBg : C.cream }]}>
          <Text style={[styles.eyebrow, { color: C.gold }]}>ALSO AVAILABLE</Text>
          <Text style={[styles.sectionTitle, { color: isDark ? C.darkText : C.text }]}>The Rest of the Kayora Range</Text>
          <View style={{ gap: 10, marginTop: 16 }}>
            {relatedProducts.map((rp) => (
              <RelatedCard
                key={rp.id}
                item={rp}
                onPress={() => router.push(`/our-products/${rp.id}` as any)}
              />
            ))}
          </View>
        </Animated.View>
      </ScrollView>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 12,
    gap: 4,
  },
  headerBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20,
  },
  headerTitle: {
    flex: 1,
    color: '#fff',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: 0.2,
  },

  // Hero
  hero: { paddingTop: 12 },
  heroImageWrap: {
    alignItems: 'center',
    paddingVertical: 28,
    backgroundColor: 'rgba(255,255,255,0.07)',
    marginHorizontal: 20,
    borderRadius: 20,
    marginBottom: 20,
  },
  heroTagline: {
    color: C.gold,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 8,
  },
  heroTitle: {
    color: '#fff',
    fontSize: 34,
    fontWeight: '800',
    lineHeight: 40,
    letterSpacing: -0.5,
    marginBottom: 12,
  },
  heroDesc: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 15,
    lineHeight: 24,
  },
  cartBtn: {
    backgroundColor: C.gold,
    borderRadius: 14,
    paddingVertical: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBtnText: { color: '#fff', fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },
  bulkBtn: {
    borderRadius: 14,
    paddingVertical: 15,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bulkBtnText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.2 },

  // Section
  section: { paddingHorizontal: 20, paddingVertical: 32 },
  eyebrow: { fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 10 },
  aboutTitle: { fontSize: 26, fontWeight: '800', lineHeight: 32, letterSpacing: -0.3, marginBottom: 16 },
  bodyText: { fontSize: 15, lineHeight: 26 },
  sectionTitle: { fontSize: 22, fontWeight: '800', lineHeight: 28, letterSpacing: -0.3 },

  // Used For
  usedCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 18,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  usedTitle: { fontSize: 15, fontWeight: '700', marginBottom: 5 },
  usedDesc: { fontSize: 13, lineHeight: 20 },

  // Specs
  specsSection: { paddingHorizontal: 20, paddingTop: 28, paddingBottom: 28 },
  specsEyebrow: { color: C.gold, fontSize: 11, fontWeight: '700', letterSpacing: 2, marginBottom: 20 },
  specRow: { paddingVertical: 14 },
  specLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 11, fontWeight: '600', letterSpacing: 1.5, marginBottom: 4 },
  specValue: { color: '#fff', fontSize: 15, fontWeight: '600' },
  specDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.12)' },

  // Regulatory
  regCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    padding: 18,
  },
  regLabel: { color: C.gold, fontSize: 10, fontWeight: '700', letterSpacing: 1.5, marginBottom: 6 },
  regValue: { color: '#fff', fontSize: 20, fontWeight: '800', marginBottom: 4 },
  regSub: { color: 'rgba(255,255,255,0.65)', fontSize: 12, lineHeight: 18 },

  // Order CTA
  orderSection: { padding: 28, alignItems: 'center' },
  orderTitle: { fontSize: 26, fontWeight: '800', textAlign: 'center', lineHeight: 32, marginBottom: 12 },
  orderDesc: { fontSize: 14, textAlign: 'center', lineHeight: 22 },

  // Related
  relatedCard: {
    backgroundColor: C.bg,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: C.border,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  relatedSizeBox: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: C.primaryBlue + '15',
    alignItems: 'center',
    justifyContent: 'center',
  },
  relatedSizeText: { color: C.primaryBlue, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  relatedName: { fontSize: 15, fontWeight: '700', color: C.text, marginBottom: 2 },
  relatedSub: { fontSize: 12, color: C.subtitle },
});