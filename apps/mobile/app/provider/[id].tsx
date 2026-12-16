import { useEffect, useState } from 'react';
import {
  View,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { Text } from '@/components/AppText';
import { useLocalSearchParams, router, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { api } from '@/lib/api-client';
import { profileQuery } from '@/lib/profileViewSource';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { formatDate, plural } from '@/lib/intl';
import { Avatar } from '@/components/Avatar';
import { ProviderProfileSections } from '@/components/ProviderProfileSections';
import { ProviderServiceList } from '@/components/ProviderServiceList';
import type { PublicProfile } from '@dastiyor/types';
import { GradientButton } from '@/components/Premium';

type ProviderProfile = PublicProfile;

export default function ProviderProfileScreen() {
  const { id, name, service: openService, ...source } = useLocalSearchParams<{ id: string; name?: string; src?: string; taskId?: string; category?: string; city?: string; service?: string }>();
  const { user } = useAuth();
  const { t, tr, locale } = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const pv = t.provider;
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const [profile, setProfile] = useState<ProviderProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<'services' | 'reviews' | 'portfolio' | null>(null);

  useEffect(() => { if (name) navigation.setOptions({ title: name }); }, [name]);

  function loadProfile() {
    if (!id) return;
    setLoading(true);
    setError(null);
    api.get<{ user: ProviderProfile }>(`/api/users/${id}${profileQuery(source)}`)
      .then((res) => setProfile(res.user))
      .catch(() => setError(pv.loadError))
      .finally(() => setLoading(false));
  }

  useEffect(() => { loadProfile(); }, [id]);

  if (loading) return <ActivityIndicator style={styles.center} size="large" color={colors.accent} />;

  // A specialist who switched to customer has no public profile until they switch back.
  if (error || !profile || profile.role !== 'PROVIDER') return (
    <View style={styles.center}>
      <Text style={[styles.errorText, { color: colors.textSecondary }]}>{error ?? pv.notFound}</Text>
      {error ? (
        <GradientButton style={styles.retryBtn} onPress={loadProfile}>
          <Text style={styles.retryBtnText}>{t.common.errorRetry}</Text>
        </GradientButton>
      ) : null}
    </View>
  );

  const sv = t.services;
  // Older servers send no `services`. With none to show, the reviews come first.
  const services = profile.services ?? [];
  const tab = picked ?? (services.length > 0 ? 'services' : 'reviews');
  const tabs = [
    { key: 'services' as const, label: sv.tabServices, count: services.length },
    { key: 'reviews' as const, label: sv.tabReviews, count: profile.reviewCount },
    { key: 'portfolio' as const, label: sv.tabPortfolio, count: profile.portfolio.length },
  ];
  const offerCategory = services.find((x) => x.id === openService)?.category ?? services[0]?.category ?? profile.categories[0];

  return (
    <ScrollView style={[styles.container, { backgroundColor: colors.bg }]} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 }]}>
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <View style={styles.avatarWrap}>
          <Avatar name={profile.fullName} avatarUrl={profile.avatar} size={80} />
        </View>
        <Text style={[styles.name, { color: colors.text }]}>{profile.fullName}</Text>
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: colors.text }]}>{profile.completedCount}</Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{pv.completed}</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: '#F59E0B' }]}>
              {profile.avgRating > 0 ? profile.avgRating.toFixed(1) : '—'}
            </Text>
            <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{profile.reviewCount} {plural(profile.reviewCount, locale, pv.reviews)}</Text>
          </View>
        </View>
      </View>

      <ProviderProfileSections profile={profile} labels={pv} tr={tr} locale={locale} parts={['facts']} />

      {profile.bio ? (
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{pv.bio}</Text>
          <Text style={[styles.cardText, { color: colors.textSecondary }]}>{profile.bio}</Text>
        </View>
      ) : null}

      {profile.skills ? (
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>{pv.skills}</Text>
          <View style={styles.skillsRow}>
            {profile.skills.split(',').map((s) => (
              <View key={s.trim()} style={[styles.skillBadge, { backgroundColor: colors.iconBg }]}>
                <Text style={[styles.skillText, { color: colors.accent }]}>{s.trim()}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}

      {user?.role === 'CUSTOMER' && user.id !== id ? (
        <GradientButton
          style={styles.chatBtn}
          onPress={() => router.push({ pathname: '/chat/[partnerId]', params: { partnerId: profile.id, partnerName: profile.fullName } })}
        >
          <Text style={styles.chatBtnText}>{pv.chat}</Text>
        </GradientButton>
      ) : null}

      {user?.role !== 'PROVIDER' && user?.id !== id ? (
        <TouchableOpacity
          style={[styles.offerBtn, { borderColor: colors.accent }]}
          onPress={() => router.push({ pathname: '/create-task', params: offerCategory ? { category: offerCategory } : {} })}
          accessibilityRole="button"
        >
          <Text style={[styles.offerBtnText, { color: colors.accent }]}>{sv.offerTask}</Text>
        </TouchableOpacity>
      ) : null}

      {/* One row: long labels (Tajik) scroll sideways instead of wrapping. */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabs} contentContainerStyle={styles.tabsRow}>
        {tabs.map((x) => (
          <TouchableOpacity
            key={x.key}
            style={[styles.tab, { borderColor: tab === x.key ? colors.accent : colors.border, backgroundColor: tab === x.key ? colors.accent : colors.surface }]}
            onPress={() => setPicked(x.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === x.key }}
          >
            <Text style={[styles.tabText, { color: tab === x.key ? '#fff' : colors.text }]}>{`${x.label} · ${x.count}`}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {tab === 'services' ? <ProviderServiceList services={services} openId={openService} /> : null}
      {tab === 'portfolio' ? <ProviderProfileSections profile={profile} labels={pv} tr={tr} locale={locale} parts={['portfolio']} /> : null}
      {tab === 'reviews' ? <ProviderProfileSections profile={profile} labels={pv} tr={tr} locale={locale} parts={['ratings']} /> : null}

      {tab === 'reviews' ? <View style={styles.reviewsSection}>
        {profile.reviews.length > 0 ? (
          <>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{pv.reviewsTitle} ({profile.reviewCount})</Text>
            {profile.reviews.map((r) => (
              <View key={r.id} style={[styles.reviewCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <View style={styles.reviewHeader}>
                  <Text style={[styles.reviewerName, { color: colors.text }]}>{r.reviewer.fullName}</Text>
                  <Text style={styles.reviewStars}>{'★'.repeat(r.rating)}{'☆'.repeat(5 - r.rating)}</Text>
                </View>
                <Text style={[styles.reviewTask, { color: colors.textSecondary }]} numberOfLines={1}>{r.task.title}</Text>
                {r.comment ? <Text style={[styles.reviewComment, { color: colors.textSecondary }]}>{r.comment}</Text> : null}
                <Text style={[styles.reviewDate, { color: colors.textTertiary }]}>{formatDate(r.createdAt, locale)}</Text>
              </View>
            ))}
          </>
        ) : (
          <View style={styles.noReviews}><Text style={[styles.noReviewsText, { color: colors.textTertiary }]}>{pv.noReviews}</Text></View>
        )}
      </View> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  offerBtn: { marginHorizontal: 16, marginBottom: 12, borderWidth: 2, borderRadius: 12, padding: 14, alignItems: 'center' },
  offerBtnText: { fontSize: 15, fontWeight: '700' },
  tabs: { flexGrow: 0, marginBottom: 12 },
  tabsRow: { gap: 8, paddingHorizontal: 16 },
  tab: { borderWidth: 1, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  tabText: { fontSize: 13, fontWeight: '700' },
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 60 },
  errorText: { fontSize: 15, marginBottom: 16, textAlign: 'center', paddingHorizontal: 24 },
  retryBtn: { backgroundColor: '#2563EB', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  retryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
  scroll: { paddingBottom: 40 },
  header: { alignItems: 'center', paddingTop: 40, paddingBottom: 28, marginBottom: 16 },
  avatarWrap: { marginBottom: 14 },
  name: { fontSize: 22, fontWeight: '800', color: '#111827', marginBottom: 20 },
  statsRow: { flexDirection: 'row', alignItems: 'center' },
  statBox: { alignItems: 'center', paddingHorizontal: 28 },
  statValue: { fontSize: 22, fontWeight: '800', color: '#111827', marginBottom: 2 },
  statLabel: { fontSize: 12, color: '#6B7280' },
  statDivider: { width: 1, height: 36, backgroundColor: '#E5E7EB' },
  card: { backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 14, padding: 16, marginBottom: 12 },
  cardTitle: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 8 },
  cardText: { fontSize: 15, color: '#374151', lineHeight: 22 },
  skillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  skillBadge: { backgroundColor: '#EFF6FF', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  skillText: { fontSize: 13, fontWeight: '600' },
  chatBtn: { marginHorizontal: 16, backgroundColor: '#2563EB', borderRadius: 14, padding: 15, alignItems: 'center', marginBottom: 16 },
  chatBtnText: { color: '#fff', fontSize: 15, fontWeight: '700' },
  reviewsSection: { marginHorizontal: 16 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#374151', marginBottom: 12 },
  reviewCard: { backgroundColor: '#fff', borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#E5E7EB' },
  reviewHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
  reviewerName: { fontSize: 14, fontWeight: '700', color: '#111827' },
  reviewStars: { fontSize: 13, color: '#F59E0B' },
  reviewTask: { fontSize: 12, color: '#6B7280', marginBottom: 6 },
  reviewComment: { fontSize: 14, color: '#374151', lineHeight: 20, marginBottom: 6 },
  reviewDate: { fontSize: 11, color: '#9CA3AF' },
  noReviews: { alignItems: 'center', paddingVertical: 32 },
  noReviewsText: { color: '#9CA3AF', fontSize: 14 },
});
