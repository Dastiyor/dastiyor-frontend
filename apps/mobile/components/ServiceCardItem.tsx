import { View, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { ServiceCard } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { Icon } from '@/components/Icon';
import { TierBadge } from '@/components/TierBadge';
import { CategorySquare } from '@/components/CategorySquare';
import { PressScale } from '@/components/Premium';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { plural } from '@/lib/intl';
import { sourceParams, type ProfileSource } from '@/lib/profileViewSource';

/** One provider on the board (`row`) or in the "Pros nearby" strip (`tile`). */
export function ServiceCardItem({ card, variant = 'row', source }: {
  card: ServiceCard;
  variant?: 'row' | 'tile';
  /** Where the list is, for the provider's view analytics. */
  source?: ProfileSource;
}) {
  const { t, tr, locale } = useLanguage();
  const { colors } = useTheme();
  const s = t.services;
  const tile = variant === 'tile';
  const highlight = card.tier === 'business' ? { borderColor: '#F59E0B', borderWidth: 2 }
    : card.tier === 'pro_plus' ? { borderColor: '#A78BFA', borderWidth: 2 } : null;

  return (
    <PressScale
      style={[tile ? styles.tile : styles.row, { backgroundColor: colors.surface, borderColor: colors.border }, highlight]}
      onPress={() => router.push({
        pathname: '/provider/[id]',
        params: { id: card.providerId, name: card.providerName, ...(card.serviceId ? { service: card.serviceId } : {}), ...sourceParams(source) },
      })}
      accessibilityRole="button"
    >
      <CategorySquare category={card.category} image={card.image} style={tile ? styles.tileCover : styles.cover} />
      <View style={[styles.body, tile && styles.tileBody]}>
        <TierBadge tier={card.tier} />
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={2}>
          {card.title || (card.category ? tr(card.category) : s.provider)}
        </Text>
        {card.serviceId ? (
          <Text style={[styles.price, { color: colors.accent }]}>
            {card.priceFrom === null ? s.onRequest : `${s.from} ${card.priceFrom} TJS`}
          </Text>
        ) : null}
        <View style={styles.who}>
          <Text style={[styles.meta, { color: colors.textSecondary }]} numberOfLines={1}>{card.providerName}</Text>
          {card.reviewCount > 0 && card.avgRating !== null ? (
            <>
              <Icon name="star" size={12} color="#F59E0B" />
              <Text style={styles.rating}>{card.avgRating.toFixed(1)}</Text>
              {tile ? null : <Text style={[styles.label, { color: colors.textSecondary }]}>{`· ${card.reviewCount} ${plural(card.reviewCount, locale, t.provider.reviews)}`}</Text>}
            </>
          ) : (
            <Text style={[styles.label, { color: colors.textTertiary }]}>{s.newPro}</Text>
          )}
        </View>
        {!tile && card.moreCount > 0 ? <Text style={[styles.more, { color: colors.accent }]}>{`${s.more}: ${card.moreCount}`}</Text> : null}
      </View>
    </PressScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12, borderWidth: 1, borderRadius: 14, padding: 12, marginHorizontal: 16, marginBottom: 10 },
  tile: { width: 210, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  cover: { width: 96, height: 96, borderRadius: 12 },
  tileCover: { width: '100%', height: 100 },
  body: { flex: 1, gap: 4, minWidth: 0, padding: 2, alignItems: 'flex-start' },
  tileBody: { padding: 10 },
  title: { fontSize: 15, fontWeight: '700' },
  price: { fontSize: 14, fontWeight: '700' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 },
  // The provider's name is what gives way when the line is too long.
  meta: { fontSize: 12, flexShrink: 1 },
  label: { fontSize: 12, flexShrink: 0 },
  rating: { fontSize: 12, fontWeight: '700', color: '#B45309' },
  more: { fontSize: 12, fontWeight: '700' },
});
