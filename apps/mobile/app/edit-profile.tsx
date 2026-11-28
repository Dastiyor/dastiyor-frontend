import { useState, useEffect } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';
import { Text } from '@/components/AppText';
import { router } from 'expo-router';
import { Icon } from '@/components/Icon';
import { goBack } from '@/lib/nav';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from '@/lib/useKeyboardOffset';
import { useKeyboardAwareScroll } from '@/lib/useKeyboardAwareScroll';
import * as ImagePicker from 'expo-image-picker';
import { api, uploadFile } from '@/lib/api-client';
import { Avatar } from '@/components/Avatar';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { Alert } from '@/lib/dialog';
import { useConfig } from '@/lib/useConfig';
import { ProviderFields, type ProviderFieldsValue } from '@/components/ProviderFields';
import { GradientButton, Input } from '@/components/Premium';
import { MaskView } from '@/components/MaskView';


interface ProfileData { fullName: string; bio: string; skills: string; avatar: string | null; }
interface ProviderProfileData { experienceYears?: number | null; city?: string | null; categories?: string[] }

/** API stores the full +992XXXXXXXXX; the row shows the 9 local digits next to the +992 prefix. */
function toLocalPhone(full: string | null | undefined): string {
  const digits = (full ?? '').replace(/\D/g, '');
  return digits.startsWith('992') ? digits.slice(3, 12) : digits.slice(-9);
}

export default function EditProfileScreen() {
  const { user, refreshUser } = useAuth();
  const { t, tr } = useLanguage();
  const { config } = useConfig();
  const isProvider = user?.role === 'PROVIDER';
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardOffset = useKeyboardOffset();
  const kbScroll = useKeyboardAwareScroll();
  const ep = t.editProfile;
  const phone = toLocalPhone(user?.phone);
  // Phone signups get a generated @phone.dastiyor.local address; that is not theirs to show.
  const email = user?.email && !user.email.endsWith('@phone.dastiyor.local') ? user.email : '';
  const [form, setForm] = useState<ProfileData>({ fullName: '', bio: '', skills: '', avatar: null });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [provider, setProvider] = useState<ProviderFieldsValue>({ experience: '', city: '', categories: [] });

  useEffect(() => {
    api.get<{ user: ProfileData & ProviderProfileData & { email: string } }>('/api/profile')
      .then((res) => {
        setForm({ fullName: res.user.fullName ?? '', bio: res.user.bio ?? '', skills: res.user.skills ?? '', avatar: res.user.avatar ?? null });
        setProvider({
          experience: res.user.experienceYears != null ? String(res.user.experienceYears) : '',
          city: res.user.city ?? '',
          categories: res.user.categories ?? [],
        });
      })
      .catch(() => { if (user) setForm((f) => ({ ...f, fullName: user.fullName })); })
      .finally(() => setLoading(false));
  }, []);

  function set(key: keyof ProfileData) {
    return (val: string) => setForm((f) => ({ ...f, [key]: val }));
  }

  async function pickAvatar() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(t.common.error, ep.photoPermission);
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (picked.canceled) return;

    const asset = picked.assets[0];
    setUploading(true);
    try {
      const url = await uploadFile(asset.uri);
      setForm((f) => ({ ...f, avatar: url }));
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message || ep.photoUploadError);
    } finally {
      setUploading(false);
    }
  }

  async function handleSave() {
    if (!form.fullName.trim() || form.fullName.trim().length < 2) {
      Alert.alert(t.common.error, ep.errName);
      return;
    }
    setSaving(true);
    try {
      await api.put('/api/profile', {
        fullName: form.fullName.trim(),
        bio: form.bio.trim() || undefined,
        skills: form.skills.trim() || undefined,
        avatar: form.avatar,
        ...(isProvider ? {
          experienceYears: provider.experience === '' ? null : Number(provider.experience),
          city: provider.city || null,
          categories: provider.categories,
        } : {}),
      });
      await refreshUser();
      Alert.alert(ep.saved, ep.profileUpdated, [{ text: t.common.ok, onPress: () => goBack() }], { icon: 'success' });
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <ActivityIndicator style={styles.center} size="large" color="#2563EB" />;

  const inputStyle = [styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }];

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView {...kbScroll} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 + keyboardOffset }]} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={styles.avatarRow}>
          <Avatar name={form.fullName || user?.fullName || '?'} size={84} avatarUrl={form.avatar} />
          <View style={styles.avatarActions}>
            <Text style={[styles.label, { color: colors.text, marginBottom: 6 }]}>{ep.photo}</Text>
            <TouchableOpacity onPress={pickAvatar} disabled={uploading} accessibilityRole="button">
              {uploading
                ? <ActivityIndicator color="#2563EB" />
                : <Text style={styles.link}>{form.avatar ? ep.changePhoto : ep.addPhoto}</Text>}
            </TouchableOpacity>
            {form.avatar && !uploading ? (
              <TouchableOpacity onPress={() => setForm((f) => ({ ...f, avatar: null }))} accessibilityRole="button">
                <Text style={[styles.link, styles.linkDanger]}>{ep.removePhoto}</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <Text style={[styles.label, { color: colors.text }]}>{ep.fullName}</Text>
        <Input style={inputStyle} value={form.fullName} onChangeText={set('fullName')} autoComplete="name" maxLength={100} />

        <Text style={[styles.label, { color: colors.text }]}>{ep.phone}</Text>
        <View style={[styles.phoneRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
          <View style={styles.phonePrefix}>
            <View style={styles.flagImg}>
              <View style={{ flex: 1, backgroundColor: '#BE0027' }} />
              <View style={{ flex: 1, backgroundColor: '#FFFFFF' }} />
              <View style={{ flex: 1, backgroundColor: '#006B3F' }} />
            </View>
            <Text style={styles.phonePrefixText}>+992</Text>
          </View>
          {/* Shown, not edited: phone and email change from the Profile screen -- the phone only
              through SMS (verify-phone), which the API enforces. */}
          <MaskView style={styles.maskedValue}>
            <Text style={[styles.phoneInput, { color: phone ? colors.text : colors.textTertiary }]}>{phone || '—'}</Text>
          </MaskView>
          <Icon name="lock-closed-outline" size={18} color={colors.textTertiary} style={styles.lock} />
        </View>

        {email ? (
          <>
            <Text style={[styles.label, { color: colors.text }]}>{ep.email}</Text>
            <View style={[styles.phoneRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}>
              <MaskView style={styles.maskedValue}>
                <Text style={[styles.phoneInput, { color: colors.text }]} numberOfLines={1}>{email}</Text>
              </MaskView>
              <Icon name="lock-closed-outline" size={18} color={colors.textTertiary} style={styles.lock} />
            </View>
          </>
        ) : null}
        <Text style={[styles.phoneHint, { color: colors.textTertiary }]}>{ep.contactHint}</Text>

        <Text style={[styles.label, { color: colors.text }]}>{ep.bio}</Text>
        <Input style={[...inputStyle, styles.textarea]} value={form.bio} onChangeText={set('bio')} multiline textAlignVertical="top" placeholder={ep.bioPh} placeholderTextColor={colors.textTertiary} maxLength={500} />
        <Text style={styles.charCount}>{form.bio.length}/500</Text>

        <Text style={[styles.label, { color: colors.text }]}>{ep.skills}</Text>
        <Input style={inputStyle} value={form.skills} onChangeText={set('skills')} placeholder={ep.skillsPh} placeholderTextColor={colors.textTertiary} maxLength={300} />

        {isProvider && (
          <>
            <ProviderFields
              value={provider}
              onChange={setProvider}
              categories={config.categories}
              cities={config.cities}
              tr={tr}
              labels={{ experience: ep.experience, city: ep.city, categories: ep.categories, categoriesHint: ep.categoriesHint }}
            />
            <TouchableOpacity
              style={[styles.portfolioRow, { backgroundColor: colors.surfaceAlt, borderColor: colors.border }]}
              onPress={() => router.push('/portfolio')}
              accessibilityRole="button"
            >
              <Icon name="images-outline" size={20} color="#2563EB" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.label, { color: colors.text, marginBottom: 2 }]}>{ep.portfolio}</Text>
                <Text style={{ fontSize: 12, color: colors.textSecondary }}>{ep.portfolioHint}</Text>
              </View>
              <Icon name="chevron-forward" size={18} color={colors.textTertiary} />
            </TouchableOpacity>
          </>
        )}

        <GradientButton style={[styles.btn, saving && styles.btnDisabled]} onPress={handleSave} disabled={saving} accessibilityLabel={ep.save} accessibilityRole="button">
          {saving ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{ep.save}</Text>}
        </GradientButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, marginTop: 60 },
  scroll: { padding: 20 },
  avatarRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 24 },
  avatarActions: { flex: 1, gap: 6 },
  phoneRow: {
    flexDirection: 'row', borderWidth: 1, borderRadius: 12,
    overflow: 'hidden', marginBottom: 20,
  },
  phonePrefix: {
    paddingHorizontal: 14, backgroundColor: '#F0F4FF',
    borderRightWidth: 1, borderRightColor: '#E5E7EB',
    justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 6,
  },
  flagImg: { width: 24, height: 16, borderRadius: 2, overflow: 'hidden' },
  phonePrefixText: { fontSize: 15, fontWeight: '600', color: '#374151' },
  maskedValue: { flex: 1 },
  phoneInput: { padding: 14, fontSize: 15, backgroundColor: 'transparent' },
  lock: { alignSelf: 'center', marginRight: 14 },
  phoneHint: { fontSize: 12, marginTop: -14, marginBottom: 20 },
  link: { fontSize: 14, fontWeight: '600', color: '#2563EB' },
  linkDanger: { color: '#DC2626' },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, fontSize: 15, color: '#111827', backgroundColor: '#F9FAFB', marginBottom: 20 },
  textarea: { minHeight: 100, lineHeight: 22, marginBottom: 4 },
  portfolioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderRadius: 12, padding: 14, marginBottom: 20 },
  charCount: { fontSize: 11, color: '#9CA3AF', textAlign: 'right', marginBottom: 20 },
  btn: { backgroundColor: '#2563EB', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 },
  btnDisabled: { opacity: 0.6 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
