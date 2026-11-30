import { useEffect, useState } from 'react';
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import Purchases from 'react-native-purchases';
import type { SubscriptionTier } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { api } from '@/lib/api-client';
import { formatDate } from '@/lib/intl';
import { Alert } from '@/lib/dialog';
import { initPurchases, storeKey } from '@/lib/purchases';
import type { Locale } from '@/lib/i18n';
import { useTheme } from '@/contexts/ThemeContext';

const PLAN_NAMES: Record<SubscriptionTier, string> = { pro: 'PRO', pro_plus: 'PRO+', business: 'BUSINESS' };

interface CurrentPlanLabels { current: string; until: string; manage: string; restore: string; error: string }

interface CurrentSubscription { plan: string; isCurrentlyActive: boolean; endDate: string; source?: 'web' | 'store' }

/**
 * The provider's active plan on the profile while the plans screen is switched
 * off: a plan bought on the iPhone or the website still shows.
 *
 * Where the app has a store (iPhone), it also keeps what that screen held for
 * people who already pay: restore purchases, and manage or cancel an App Store
 * subscription. Elsewhere it renders nothing on FREE.
 *
 * Deliberately no price, buy button or outside link: Google Play (and Apple)
 * forbid pointing users to a payment outside the store from inside the app.
 */
export function CurrentPlanCard({ labels: l, locale }: { labels: CurrentPlanLabels; locale: Locale }) {
  const { colors } = useTheme();
  const [plan, setPlan] = useState<CurrentSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const store = !!storeKey();

  const show = (sub: CurrentSubscription | null | undefined) => setPlan(sub?.isCurrentlyActive ? sub : null);

  useEffect(() => {
    api.get<{ subscription: CurrentSubscription | null }>('/api/subscription')
      .then((r) => show(r?.subscription))
      .catch(() => {});
  }, []);

  async function restore() {
    setBusy(true);
    try {
      initPurchases();
      await Purchases.restorePurchases();
      const r = await api.post<{ subscription: CurrentSubscription | null }>('/api/subscription/sync');
      show(r.subscription);
    } catch (e) {
      Alert.alert(l.error, (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!plan && !store) return null;

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {plan ? (
        <>
          <Text style={[styles.title, { color: colors.text }]}>
            {`${l.current}: ${PLAN_NAMES[plan.plan as SubscriptionTier] ?? plan.plan}`}
          </Text>
          <Text style={{ color: colors.textSecondary }}>{`${l.until} ${formatDate(plan.endDate, locale)}`}</Text>
        </>
      ) : null}
      {store && plan?.source === 'store' ? (
        <TouchableOpacity onPress={() => { initPurchases(); Purchases.showManageSubscriptions(); }} accessibilityRole="button" style={styles.action}>
          <Text style={[styles.link, { color: colors.accent }]}>{l.manage}</Text>
        </TouchableOpacity>
      ) : null}
      {store ? (
        <TouchableOpacity onPress={restore} disabled={busy} accessibilityRole="button" accessibilityState={{ disabled: busy }} style={styles.action}>
          <Text style={[styles.link, { color: colors.accent }, busy && { opacity: 0.5 }]}>{l.restore}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1.5, borderRadius: 14, padding: 16, gap: 4, marginBottom: 12 },
  title: { fontSize: 16, fontWeight: '700' },
  action: { paddingTop: 8 },
  link: { fontSize: 14, fontWeight: '600' },
});
