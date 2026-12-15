import { useEffect, useMemo, useState } from 'react';
import { View, TouchableOpacity, ScrollView, FlatList, RefreshControl, ActivityIndicator, StyleSheet } from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/Icon';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useConfig } from '@/lib/useConfig';
import { useServiceBoard, type BoardFilters } from '@/lib/useServiceBoard';
import { useViewerCity } from '@/lib/useViewerCity';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { ServiceCardItem } from '@/components/ServiceCardItem';
import type { ProfileSource } from '@/lib/profileViewSource';
import { Input, useFocusGlow, PressScale, FadeIn, useChipStyle } from '@/components/Premium';

export default function ProfessionalsScreen() {
  const { t, tr } = useLanguage();
  const { colors } = useTheme();
  const chipStyle = useChipStyle();
  const searchGlow = useFocusGlow();
  const { config } = useConfig();
  const insets = useSafeAreaInsets();
  const sv = t.services;
  const viewerCity = useViewerCity();
  // null = not chosen yet: the board starts in the viewer's own city.
  const [city, setCity] = useState<string | null>(null);
  const [typed, setTyped] = useState({ q: '', category: '', priceMin: '', priceMax: '' });
  useEffect(() => { if (viewerCity) setCity((c) => c ?? viewerCity); }, [viewerCity]);
  const filters: BoardFilters = { ...typed, city: city ?? '' };
  const { items, total, loading, loadingMore, error, loadMore, refresh } = useServiceBoard(filters);
  const viewSource: ProfileSource = { src: filters.q.trim() ? 'search' : 'directory', category: filters.category, city: filters.city };
  const [refreshing, setRefreshing] = useState(false);

  const rows = useMemo(() => [
    { key: 'category' as const, options: [{ value: '', label: t.categories.all }, ...config.categories.map((c) => ({ value: c, label: tr(c) }))] },
    { key: 'city' as const, options: [{ value: '', label: sv.allCities }, ...config.cities.map((c) => ({ value: c, label: tr(c) }))] },
  ], [config, tr, t.categories.all, sv]);

  const price = (key: 'priceMin' | 'priceMax', label: string) => (
    <Input
      style={[styles.priceInput, { color: colors.text, backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
      placeholder={label}
      accessibilityLabel={label}
      placeholderTextColor={colors.textTertiary}
      keyboardType="number-pad"
      value={typed[key]}
      onChangeText={(v) => setTyped((f) => ({ ...f, [key]: v.replace(/\D/g, '') }))}
      maxLength={8}
    />
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScreenHeader title={sv.title} />
      <View style={[styles.searchWrap, { backgroundColor: colors.surface }]}>
        <View style={[styles.searchBar, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }, searchGlow.style]}>
          <Icon name="search-outline" size={18} color={colors.textTertiary} />
          <Input
            {...searchGlow.handlers}
            style={[styles.searchInput, { color: colors.text }]}
            placeholder={sv.searchPh}
            placeholderTextColor={colors.textTertiary}
            value={filters.q}
            onChangeText={(q) => setTyped((f) => ({ ...f, q }))}
            returnKeyType="search"
            maxLength={100}
          />
          {filters.q.length > 0 && (
            <TouchableOpacity onPress={() => setTyped((f) => ({ ...f, q: '' }))} accessibilityRole="button" accessibilityLabel={t.common.cancel}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
              <Icon name="close-circle" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <View style={[styles.chipRows, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
        {rows.map((row) => (
          <ScrollView key={row.key} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
            {row.options.map((o) => {
              const active = filters[row.key] === o.value;
              return (
                <PressScale
                  key={o.value || '__all__'}
                  style={[styles.chip, chipStyle.box(active)]}
                  onPress={() => (row.key === 'city' ? setCity(o.value) : setTyped((f) => ({ ...f, category: o.value })))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text style={[styles.chipText, chipStyle.text(active)]}>{o.label}</Text>
                </PressScale>
              );
            })}
          </ScrollView>
        ))}
        <View style={styles.priceRow}>
          {price('priceMin', sv.priceMin)}
          {price('priceMax', sv.priceMax)}
        </View>
      </View>

      {loading && !refreshing ? (
        <ActivityIndicator color="#2563EB" style={{ marginTop: 32 }} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(c) => c.providerId}
          renderItem={({ item, index }) => <FadeIn index={index}><ServiceCardItem card={item} source={viewSource} /></FadeIn>}
          contentContainerStyle={{ paddingTop: 12, paddingBottom: insets.bottom + 24 }}
          ListHeaderComponent={items.length > 0 ? <Text style={[styles.found, { color: colors.textSecondary }]}>{`${sv.found}: ${total}`}</Text> : null}
          refreshControl={<RefreshControl refreshing={refreshing} tintColor="#2563EB"
            onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          ListEmptyComponent={
            <EmptyState
              icon="people-outline"
              title={error ?? sv.empty}
              subtitle={error ? undefined : sv.emptyHint}
              actionLabel={error ? t.common.errorRetry : undefined}
              onAction={error ? refresh : undefined}
            />
          }
          ListFooterComponent={loadingMore ? <ActivityIndicator color="#2563EB" style={{ margin: 16 }} /> : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  searchWrap: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 },
  searchBar: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 44 },
  searchInput: { flex: 1, fontSize: 15, alignSelf: 'stretch' }, // full pill height = full tap target
  chipRows: { borderBottomWidth: 1, paddingTop: 2, paddingBottom: 2 },
  // Vertical padding leaves room for the chips' drop shadow, which the ScrollView would clip.
  chipRow: { paddingHorizontal: 16, paddingVertical: 6, gap: 8 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1 },
  chipText: { fontSize: 13, fontWeight: '600' },
  priceRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 8 },
  priceInput: { flex: 1, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 40, fontSize: 14 },
  found: { fontSize: 12, marginHorizontal: 16, marginBottom: 8 },
});
