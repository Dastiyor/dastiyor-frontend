import {
  View,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Switch,
  ActivityIndicator,
} from 'react-native';
import { Text } from '@/components/AppText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { Icon, type IconName } from '@/components/Icon';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { formatPhone } from '@/lib/phone';
import { useTheme } from '@/contexts/ThemeContext';
import { useNotifPrefs } from '@/contexts/NotifPrefsContext';
import { Avatar } from '@/components/Avatar';
import { LOCALE_NAMES, type Locale } from '@/lib/i18n';
import { Alert } from '@/lib/dialog';
import { useConfig } from '@/lib/useConfig';
import { storeKey } from '@/lib/purchases';
import { GradientButton } from '@/components/Premium';
import { CurrentPlanCard } from '@/components/CurrentPlanCard';
import { PromotionCard } from '@/components/PromotionCard';
import { TaskAlertsRow } from '@/components/TaskAlertsRow';
import { MaskView } from '@/components/MaskView';

const LOCALES: Locale[] = ['ru', 'tj', 'en'];
/** Typed to delete the account. The same in every language, so it needs no second keyboard. */
const DELETE_PHRASE = 'delete-my-account';

const ROLE_COLORS: Record<string, { color: string; bg: string }> = {
  CUSTOMER: { color: '#2563EB', bg: 'rgba(37,99,235,0.15)' },
  PROVIDER: { color: '#059669', bg: 'rgba(5,150,105,0.15)' },
  ADMIN:    { color: '#7C3AED', bg: 'rgba(124,58,237,0.15)' },
};


function RowItem({
  icon,
  iconBg,
  iconColor,
  label,
  sublabel,
  onPress,
  danger,
  rightText,
}: {
  icon: IconName;
  iconBg?: string;
  iconColor?: string;
  label: string;
  sublabel?: string;
  onPress?: () => void;
  danger?: boolean;
  rightText?: string;
}) {
  const { colors } = useTheme();
  const iconColor_ = danger ? '#EF4444' : (iconColor ?? colors.accent);
  const content = (
    <View style={[styles.rowItem, { borderBottomColor: colors.border }]}>
      <Icon name={icon} size={22} color={iconColor_} style={styles.rowIcon} />
      <View style={styles.rowBody}>
        <Text style={[styles.rowLabel, { color: danger ? '#EF4444' : colors.text }]}>{label}</Text>
        {sublabel ? <Text style={[styles.rowSublabel, { color: colors.textSecondary }]}>{sublabel}</Text> : null}
      </View>
      {rightText ? (
        <Text style={[styles.rowRight, { color: colors.accent }]}>{rightText}</Text>
      ) : (
        <Icon name="chevron-forward" size={16} color={danger ? '#EF4444' : colors.textTertiary} />
      )}
    </View>
  );

  if (!onPress) return content;
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.6}>
      {content}
    </TouchableOpacity>
  );
}

export default function ProfileScreen() {
  const { user, loading, logout, deleteAccount } = useAuth();
  const { config } = useConfig();
  const { locale, setLocale, t, tr } = useLanguage();
  const { colors, isDark, toggleTheme } = useTheme();
  const { popupsEnabled, togglePopups } = useNotifPrefs();
  const insets = useSafeAreaInsets();
  const p = t.profile;

  function handleLogout() {
    Alert.alert(p.logoutTitle, p.logoutMessage, [
      { text: p.logoutCancel, style: 'cancel' },
      // Many logged out to change between customer and specialist.
      { text: t.switchRole.rowLabel, onPress: () => router.push('/switch-role') },
      { text: p.logoutTitle, style: 'destructive', onPress: logout },
    ]);
  }

  function handleDeleteAccount() {
    Alert.alert(p.deleteAccountTitle, p.deleteAccountMessage, [
      { text: p.logoutCancel, style: 'cancel' },
      {
        text: p.deleteAccountConfirm,
        style: 'destructive',
        onPress: async () => {
          try {
            await deleteAccount();
          } catch {
            Alert.alert(p.deleteAccountTitle, p.deleteAccountError);
          }
        },
      },
    ], {
      confirm: { label: p.deleteAccountTypeLabel, phrase: DELETE_PHRASE },
    });
  }

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={colors.accent} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={[styles.container, { backgroundColor: colors.bg }]}>

        <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
          {/* Guest card */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={styles.userRow}>
              <Avatar name={p.guest} size={56} />
              <View style={styles.userInfo}>
                <Text style={[styles.userName, { color: colors.text }]}>{p.guest}</Text>
                <Text style={[styles.userHandle, { color: colors.textSecondary }]}>{p.guestWelcome}</Text>
              </View>
            </View>
          </View>

          {/* Log in / Register */}
          <GradientButton
            style={[styles.guestCtaBtn, { backgroundColor: colors.accent }]}
            onPress={() => router.push('/(auth)/register')}
            accessibilityRole="button"
            accessibilityLabel={p.guestCta}
          >
            <Text style={styles.guestCtaText}>{p.guestCta}</Text>
          </GradientButton>

          {/* Appearance (no account required) */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            {/* Language */}
            <View style={[styles.rowItem, styles.langRow, { borderBottomColor: colors.border }]}>
              <Icon name="language-outline" size={22} color="#7C3AED" style={styles.rowIcon} />
              <View style={styles.langBody}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings?.language ?? 'Language'}</Text>
                <View style={styles.pills}>
                  {LOCALES.map((loc) => (
                    <TouchableOpacity
                      key={loc}
                      style={[styles.pill, { borderColor: locale === loc ? colors.accent : colors.border, backgroundColor: locale === loc ? colors.iconBg : 'transparent' }]}
                      onPress={() => setLocale(loc)}
                    >
                      <Text style={[styles.pillText, { color: locale === loc ? colors.accent : colors.textSecondary }]}>
                        {LOCALE_NAMES[loc]}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
            {/* Theme */}
            <View style={[styles.rowItem, { borderBottomColor: 'transparent' }]}>
              <Icon name={isDark ? 'moon-outline' : 'sunny-outline'} size={22} color="#10B981" style={styles.rowIcon} />
              <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings?.theme ?? 'Theme'}</Text>
                <Text style={[styles.rowSublabel, { color: colors.textSecondary }]}>{isDark ? (t.settings?.dark ?? 'Dark') : (t.settings?.light ?? 'Light')}</Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                trackColor={{ false: colors.border, true: '#2563EB' }}
                thumbColor="#fff"
                accessibilityLabel={t.settings?.theme ?? 'Theme'}
              />
            </View>
          </View>

          <Text style={[styles.versionText, { color: colors.textTertiary }]}>
            v{Constants.expoConfig?.version ?? '—'}
          </Text>
        </ScrollView>
      </View>
    );
  }

  const roleColors = ROLE_COLORS[user.role] ?? { color: '#374151', bg: 'rgba(243,244,246,0.9)' };
  const roleLabel = p.roles[user.role as keyof typeof p.roles] ?? user.role;
  const hasRealEmail = user.email && !user.email.endsWith('@phone.dastiyor.local');
  // Phone-registered users get a generated @phone.dastiyor.local address;
  // showing its local part surfaces "phone_992905550101" as their handle.
  const username = hasRealEmail ? user.email!.split('@')[0] : formatPhone(user.phone ?? '');

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>

      <ScrollView contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>

        {/* User info card */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.userRow}>
            <Avatar name={user.fullName} size={56} avatarUrl={user.avatar} />
            <View style={styles.userInfo}>
              <Text style={[styles.userName, { color: colors.text }]}>{user.fullName}</Text>
              <MaskView>
                <Text style={[styles.userHandle, { color: colors.textSecondary }]}>{username}</Text>
              </MaskView>
            </View>
            <View style={[styles.roleBadge, { backgroundColor: roleColors.bg }]}>
              <Text style={[styles.roleText, { color: roleColors.color }]}>{roleLabel}</Text>
            </View>
          </View>
        </View>

        {/* Account actions */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <RowItem
            icon="person-outline"
            label={p.editProfile}
            onPress={() => router.push('/edit-profile')}
          />
          <RowItem
            icon="lock-closed-outline"
            iconBg="rgba(124,58,237,0.12)"
            iconColor="#7C3AED"
            label={p.changePassword}
            onPress={() => router.push('/change-password')}
          />
          <RowItem
            icon="people-outline"
            iconBg="rgba(234,88,12,0.12)"
            iconColor="#EA580C"
            label={t.switchRole.rowLabel}
            sublabel={t.switchRole.rowHint}
            onPress={() => router.push('/switch-role')}
          />
          {/* Providers had no way to see the reviews customers leave them --
              only other people could, through the public profile. */}
          {user.role === 'PROVIDER' ? (
            <RowItem
              icon="star-outline"
              iconColor="#F59E0B"
              label={p.myReviews}
              onPress={() => router.push({ pathname: '/provider/[id]', params: { id: user.id, name: user.fullName } })}
            />
          ) : null}
          {user.role === 'PROVIDER' ? (
            <RowItem
              icon="briefcase-outline"
              iconColor="#2563EB"
              label={t.services.mine}
              onPress={() => router.push('/my-services')}
            />
          ) : null}
          {/* Analytics: every provider sees the screen; sections are gated by plan on the server. */}
          {user.role === 'PROVIDER' ? (
            <RowItem
              icon="stats-chart-outline"
              iconColor="#2563EB"
              label={t.analytics.title}
              onPress={() => router.push('/analytics')}
            />
          ) : null}
          {/* Paid plans in the app: both switches on (see /api/config). With this platform's store
              connected it is the purchase screen; without one (Android) the same screen only
              describes the plans, under the name "Тарифы". */}
          {user.role === 'PROVIDER' && config.subscriptionsEnabled && config.mobilePurchaseEnabled ? (
            <RowItem
              icon="ribbon-outline"
              iconColor="#7C3AED"
              label={storeKey() ? p.subscription : p.plans}
              onPress={() => router.push('/subscription')}
            />
          ) : null}
        </View>

        {/* Plan and promotions live on the plans screen; where that screen is switched off
            (see /api/config) a paid provider sees them here, and on iPhone can still manage
            and restore the subscription. */}
        {user.role === 'PROVIDER' && !(config.subscriptionsEnabled && config.mobilePurchaseEnabled) ? (
          <>
            <CurrentPlanCard
              labels={{ current: t.subscription.current, until: t.subscription.until, manage: t.subscription.manage, restore: t.subscription.restore, error: t.common.error }}
              locale={locale}
            />
            <PromotionCard labels={{ ...t.promotions, error: t.common.error }} tr={tr} />
          </>
        ) : null}

        {/* New-task alerts (paid plans; the row says so on FREE) */}
        {user.role === 'PROVIDER' ? <TaskAlertsRow /> : null}

        {/* Phone */}
        {user.phone ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={[styles.infoSection, { borderBottomColor: colors.border }]}>
              <Icon name="call-outline" size={22} color={colors.accent} style={styles.rowIcon} />
              <View style={styles.rowBody}>
                <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{p.phone}</Text>
                <MaskView>
                  <Text style={[styles.infoValue, { color: colors.text }]}>{formatPhone(user.phone)}</Text>
                </MaskView>
                <Text style={[styles.infoHint, { color: colors.textTertiary }]}>
                  {p.phoneHint}
                </Text>
              </View>
            </View>
            <TouchableOpacity activeOpacity={0.6} onPress={() => router.push('/verify-phone')}>
              <View style={styles.linkRow}>
                <Text style={[styles.linkText, { color: colors.accent }]}>{p.changePhone}</Text>
                <Icon name="chevron-forward" size={16} color={colors.accent} />
              </View>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Email */}
        {hasRealEmail ? (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={[styles.infoSection, { borderBottomColor: colors.border }]}>
              <Icon name="mail-outline" size={22} color={colors.accent} style={styles.rowIcon} />
              <View style={styles.rowBody}>
                <Text style={[styles.infoLabel, { color: colors.textSecondary }]}>{p.email}</Text>
                <MaskView>
                  <Text style={[styles.infoValue, { color: colors.text }]} numberOfLines={1}>{user.email}</Text>
                </MaskView>
              </View>
            </View>
            <TouchableOpacity activeOpacity={0.6} onPress={() => router.push('/change-email')}>
              <View style={styles.linkRow}>
                <Text style={[styles.linkText, { color: colors.accent }]}>{p.changeEmail}</Text>
                <Icon name="chevron-forward" size={16} color={colors.accent} />
              </View>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <RowItem
              icon="mail-outline"
              iconBg="rgba(245,158,11,0.12)"
              iconColor="#F59E0B"
              label={p.addEmail}
              onPress={() => router.push('/change-email')}
            />
          </View>
        )}

        {/* Appearance */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          {/* Language */}
          <View style={[styles.rowItem, styles.langRow, { borderBottomColor: colors.border }]}>
            <Icon name="language-outline" size={22} color="#7C3AED" style={styles.rowIcon} />
            <View style={styles.langBody}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings?.language ?? 'Language'}</Text>
              <View style={styles.pills}>
                {LOCALES.map((loc) => (
                  <TouchableOpacity
                    key={loc}
                    style={[styles.pill, { borderColor: locale === loc ? colors.accent : colors.border, backgroundColor: locale === loc ? colors.iconBg : 'transparent' }]}
                    onPress={() => setLocale(loc)}
                  >
                    <Text style={[styles.pillText, { color: locale === loc ? colors.accent : colors.textSecondary }]}>
                      {LOCALE_NAMES[loc]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>
          {/* Theme */}
          <View style={[styles.rowItem, { borderBottomColor: colors.border }]}>
            <Icon name={isDark ? 'moon-outline' : 'sunny-outline'} size={22} color="#10B981" style={styles.rowIcon} />
            <View style={styles.rowBody}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings?.theme ?? 'Theme'}</Text>
              <Text style={[styles.rowSublabel, { color: colors.textSecondary }]}>{isDark ? (t.settings?.dark ?? 'Dark') : (t.settings?.light ?? 'Light')}</Text>
            </View>
            <Switch
              value={isDark}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: '#2563EB' }}
              thumbColor="#fff"
              accessibilityLabel={t.settings?.theme ?? 'Theme'}
            />
          </View>
          {/* In-app notification popups */}
          <View style={[styles.rowItem, { borderBottomColor: 'transparent' }]}>
            <Icon name="notifications-outline" size={22} color="#F59E0B" style={styles.rowIcon} />
            <View style={styles.rowBody}>
              <Text style={[styles.rowLabel, { color: colors.text }]}>{t.settings?.notifPopups}</Text>
              <Text style={[styles.rowSublabel, { color: colors.textSecondary }]}>{t.settings?.notifPopupsHint}</Text>
            </View>
            <Switch
              value={popupsEnabled}
              onValueChange={togglePopups}
              trackColor={{ false: colors.border, true: '#2563EB' }}
              thumbColor="#fff"
            />
          </View>
        </View>

        {/* Logout */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <RowItem
            icon="log-out-outline"
            iconColor={colors.textTertiary}
            label={p.logout}
            onPress={handleLogout}
          />
        </View>

        {/* Delete account */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <RowItem
            icon="trash-outline"
            iconBg="rgba(239,68,68,0.1)"
            label={p.deleteAccount}
            onPress={handleDeleteAccount}
            danger
          />
        </View>

        <Text style={[styles.versionText, { color: colors.textTertiary }]}>
          v{Constants.expoConfig?.version ?? '—'}
        </Text>

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  versionText: { textAlign: 'center', fontSize: 12, marginTop: 8, marginBottom: 8 },
  guestCtaBtn: { borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  guestCtaText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  scroll: { padding: 16, gap: 12 },

  card: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },

  userRow: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  userInfo: { flex: 1 },
  userName: { fontSize: 16, fontWeight: '700' },
  userHandle: { fontSize: 13, marginTop: 2 },
  roleBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20 },
  roleText: { fontSize: 12, fontWeight: '600' },

  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowIcon: { width: 28, textAlign: 'center', flexShrink: 0 },
  rowBody: { flex: 1 },
  rowLabel: { fontSize: 15, fontWeight: '600', flexShrink: 1 },
  rowSublabel: { fontSize: 12, marginTop: 1 },
  rowRight: { fontSize: 14, fontWeight: '500' },

  infoSection: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  infoLabel: { fontSize: 12, fontWeight: '500', marginBottom: 4 },
  infoValue: { fontSize: 16, fontWeight: '600' },
  infoHint: { fontSize: 12, marginTop: 4, lineHeight: 16 },

  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
  },
  linkText: { fontSize: 14, fontWeight: '600' },
  // Language: the pills are always the three native names, so their width is
  // fixed while the label changes with locale. Stacking them removes the
  // competition -- "Language" is wide enough to clip the last pill otherwise.
  langRow: { alignItems: 'flex-start' },
  langBody: { flex: 1, gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16, borderWidth: 1.5 },
  pillText: { fontSize: 12, fontWeight: '600' },
  themeValue: { fontSize: 13, marginRight: 6 },
});
