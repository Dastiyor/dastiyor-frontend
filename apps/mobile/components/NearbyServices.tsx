import { useCallback, useEffect, useState } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { ServiceCard } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { ServiceCardItem } from '@/components/ServiceCardItem';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { useViewerCity } from '@/lib/useViewerCity';

/** "Pros nearby" strip on the home tab. Renders nothing when there is nobody to show. */
export function NearbyServices({ reload = 0 }: {
  /** bump it to fetch again (pull to refresh) */
  reload?: number;
}) {
  const { t } = useLanguage();
  const { colors } = useTheme();
  const city = useViewerCity();
  const [items, setItems] = useState<ServiceCard[]>([]);

  const load = useCallback(() => {
    if (!city) return;
    api.get<{ items: ServiceCard[] }>(`/api/services/nearby?city=${encodeURIComponent(city)}`)
      .then((res) => setItems(res.items ?? []))
      .catch(() => {});
  }, [city]);

  useEffect(() => { load(); }, [load, reload]);

  if (items.length === 0) return null;

  return (
    <View>
      <View style={styles.head}>
        <Text style={[styles.title, { color: colors.text }]}>{t.services.nearby}</Text>
        <TouchableOpacity onPress={() => router.push('/(tabs)/professionals')} accessibilityRole="button">
          <Text style={[styles.all, { color: colors.accent }]}>{t.services.all}</Text>
        </TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip}>
        {items.map((card) => <ServiceCardItem key={card.providerId} card={card} variant="tile" source={{ src: 'directory', city: city ?? undefined }} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, marginTop: 16, marginBottom: 10 },
  title: { fontSize: 18, fontWeight: '800' },
  all: { fontSize: 13, fontWeight: '700' },
  strip: { paddingHorizontal: 16, gap: 10, paddingBottom: 8 },
});
