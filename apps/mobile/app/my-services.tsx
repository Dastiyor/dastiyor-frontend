import { useCallback, useState } from 'react';
import { View, ScrollView, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { MyService, MyServicesResponse, ServiceStatus } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { CategorySquare } from '@/components/CategorySquare';
import { GradientButton } from '@/components/Premium';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { Alert } from '@/lib/dialog';

const STATUS_COLOR: Record<ServiceStatus, string> = { ACTIVE: '#047857', HIDDEN: '#6B7280', BLOCKED: '#DC2626' };

/** The provider's own services: add, edit, hide and delete. */
export default function MyServicesScreen() {
  const { t, tr } = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const s = t.services;
  const [data, setData] = useState<MyServicesResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(null);
    return api.get<MyServicesResponse>('/api/services/mine')
      .then(setData)
      .catch((e) => setError((e as Error).message));
  }, []);

  // Coming back from the form shows what was just saved.
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await action();
      await load();
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = (service: MyService) => Alert.alert(s.deleteQuestion, service.title, [
    { text: t.common.cancel, style: 'cancel' },
    { text: s.delete, style: 'destructive', onPress: () => { run(() => api.del(`/api/services/${service.id}`)); } },
  ]);

  if (!data) {
    return (
      <View style={[styles.center, { backgroundColor: colors.bg }]}>
        {error ? (
          <>
            <Text style={{ color: colors.textSecondary, textAlign: 'center' }}>{error}</Text>
            <GradientButton style={styles.retry} onPress={load}><Text style={styles.btnText}>{t.common.errorRetry}</Text></GradientButton>
          </>
        ) : <ActivityIndicator color="#2563EB" />}
      </View>
    );
  }

  const full = data.services.length >= data.max;
  const action = (label: string, onPress: () => void, color: string = colors.accent) => (
    <TouchableOpacity style={[styles.action, { borderColor: colors.border }]} onPress={onPress} disabled={busy} accessibilityRole="button">
      <Text style={[styles.actionText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 32, gap: 12 }}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
        <View style={styles.between}>
          <Text style={[styles.bold, { color: colors.text }]}>{s.used}</Text>
          <Text style={[styles.bold, { color: colors.text }]}>{`${data.services.length} / ${data.max}`}</Text>
        </View>
        <View style={[styles.track, { backgroundColor: colors.surfaceAlt }]}>
          <View style={[styles.fill, { width: `${Math.min(100, (data.services.length / (data.max || 1)) * 100)}%` }]} />
        </View>
        <Text style={{ color: colors.textSecondary, fontSize: 13 }}>{s.oneCard}</Text>
      </View>

      <GradientButton style={[styles.add, full && { opacity: 0.6 }]} disabled={full} onPress={() => router.push('/service-form')} accessibilityRole="button">
        <Text style={styles.btnText}>{s.add}</Text>
      </GradientButton>

      {data.services.length === 0 ? <Text style={{ color: colors.textSecondary }}>{s.none}</Text> : null}

      {data.services.map((service) => (
        <View key={service.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.head}>
            <CategorySquare category={service.category} image={service.images[0]} style={styles.cover} iconSize={24} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[styles.bold, { color: colors.text }]}>{service.title}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                {`${tr(service.category)} · ${service.priceFrom === null ? s.onRequest : `${s.from} ${service.priceFrom} TJS`}`}
              </Text>
              <Text style={{ color: STATUS_COLOR[service.status], fontSize: 12, fontWeight: '700' }}>
                {service.status === 'ACTIVE' ? s.active : service.status === 'HIDDEN' ? s.hidden : s.blocked}
              </Text>
            </View>
          </View>
          {service.status !== 'BLOCKED' ? (
            <View style={styles.actions}>
              {action(s.edit, () => router.push({ pathname: '/service-form', params: { id: service.id } }))}
              {action(service.status === 'ACTIVE' ? s.hide : s.show, () => {
                run(() => api.patch(`/api/services/${service.id}`, { status: service.status === 'ACTIVE' ? 'HIDDEN' : 'ACTIVE' }));
              })}
              {action(s.delete, () => remove(service), '#DC2626')}
            </View>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  retry: { backgroundColor: '#2563EB', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  card: { borderWidth: 1, borderRadius: 14, padding: 14, gap: 10 },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  bold: { fontSize: 15, fontWeight: '700' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: '#2563EB' },
  add: { backgroundColor: '#2563EB', borderRadius: 12, padding: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  head: { flexDirection: 'row', gap: 12 },
  cover: { width: 64, height: 64, borderRadius: 10 },
  actions: { flexDirection: 'row', gap: 8 },
  action: { flex: 1, borderWidth: 1, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
  actionText: { fontSize: 13, fontWeight: '700' },
});
