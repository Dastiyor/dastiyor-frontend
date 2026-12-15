import { useState } from 'react';
import { View, TouchableOpacity, Image, StyleSheet } from 'react-native';
import type { ServiceDetail } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { CategorySquare } from '@/components/CategorySquare';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';

/** A provider's services on their profile. Tapping one opens its description and photos. */
export function ProviderServiceList({ services, openId }: {
  services: ServiceDetail[];
  /** the service the visitor tapped on the board */
  openId?: string;
}) {
  const { t, tr } = useLanguage();
  const { colors } = useTheme();
  const s = t.services;
  const [open, setOpen] = useState(openId);

  if (services.length === 0) return <Text style={[styles.none, { color: colors.textTertiary }]}>{s.none}</Text>;

  return (
    <View style={{ gap: 10, marginHorizontal: 16, marginBottom: 12 }}>
      {services.map((service) => {
        const expanded = open === service.id;
        return (
          <TouchableOpacity
            key={service.id}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: expanded ? colors.accent : colors.border }]}
            onPress={() => setOpen(expanded ? undefined : service.id)}
            accessibilityRole="button"
            accessibilityState={{ expanded }}
          >
            <View style={styles.head}>
              <CategorySquare category={service.category} image={service.images[0]} style={styles.cover} iconSize={24} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.title, { color: colors.text }]}>{service.title}</Text>
                <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{tr(service.category)}</Text>
                <Text style={[styles.price, { color: colors.accent }]}>
                  {service.priceFrom === null ? s.onRequest : `${s.from} ${service.priceFrom} TJS`}
                </Text>
              </View>
            </View>
            {expanded && service.description ? <Text style={{ color: colors.textSecondary }}>{service.description}</Text> : null}
            {expanded && service.images.length > 0 ? (
              <View style={styles.photos}>
                {service.images.map((uri, i) => <Image key={uri + i} source={{ uri }} style={styles.photo} accessibilityLabel={`${service.title} ${i + 1}`} />)}
              </View>
            ) : null}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  none: { textAlign: 'center', marginVertical: 20 },
  card: { borderWidth: 1, borderRadius: 14, padding: 12, gap: 10 },
  head: { flexDirection: 'row', gap: 12 },
  cover: { width: 64, height: 64, borderRadius: 10 },
  title: { fontSize: 15, fontWeight: '700' },
  price: { fontSize: 14, fontWeight: '700' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: 96, height: 96, borderRadius: 10 },
});
