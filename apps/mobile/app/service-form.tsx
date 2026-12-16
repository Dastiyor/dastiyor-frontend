import { useCallback, useEffect, useRef, useState } from 'react';
import { View, ScrollView, TouchableOpacity, Image, ActivityIndicator, StyleSheet } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import type { MyServicesResponse } from '@dastiyor/types';
import { Text } from '@/components/AppText';
import { ChipGroup } from '@/components/ChipGroup';
import { Icon } from '@/components/Icon';
import { GradientButton, Input } from '@/components/Premium';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { api, uploadFile } from '@/lib/api-client';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { Alert } from '@/lib/dialog';
import { findContactDetail } from '@/lib/contact-details';
import { useKeyboardOffset } from '@/lib/useKeyboardOffset';
import { useKeyboardAwareScroll } from '@/lib/useKeyboardAwareScroll';

const MAX_PHOTOS = 4;

/** Add a service, or edit one when opened with `id`. */
export default function ServiceFormScreen() {
  // `fromTask` and the text fields: a task that read like an ad, turned into a service.
  const params = useLocalSearchParams<{ id?: string; fromTask?: string; category?: string; title?: string; price?: string; description?: string }>();
  const { id } = params;
  const { t, tr } = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Android: room to scroll past the keyboard, and the focused field kept above it.
  const keyboardOffset = useKeyboardOffset();
  const kbScroll = useKeyboardAwareScroll();
  const navigation = useNavigation();
  const s = t.services;
  const [categories, setCategories] = useState<string[] | null>(null);
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState(params.title ?? '');
  const [price, setPrice] = useState(params.price ?? '');
  const [description, setDescription] = useState(params.description ?? '');
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => { if (id) navigation.setOptions({ title: s.editTitle }); }, [id, navigation, s.editTitle]);

  useEffect(() => {
    Promise.all([
      api.get<{ user: { categories: string[] } }>('/api/profile'),
      id ? api.get<MyServicesResponse>('/api/services/mine') : null,
    ])
      .then(([profile, mine]) => {
        const own = profile.user.categories ?? [];
        const service = mine?.services.find((x) => x.id === id);
        setCategories(own);
        setCategory(service?.category ?? (params.category && own.includes(params.category) ? params.category : own[0] ?? ''));
        if (!service) return;
        setTitle(service.title);
        setPrice(service.priceFrom === null ? '' : String(service.priceFrom));
        setDescription(service.description ?? '');
        setImages(service.images);
      })
      .catch((e) => Alert.alert(t.common.error, (e as Error).message));
    // Load once per screen; a language change mid-edit must not wipe what was typed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Back from Edit profile: the categories there may have changed. Only they are
  // read again, so nothing typed here is lost.
  const editingProfile = useRef(false);
  useFocusEffect(useCallback(() => {
    if (!editingProfile.current) return;
    editingProfile.current = false;
    api.get<{ user: { categories: string[] } }>('/api/profile')
      .then((profile) => {
        const own = profile.user.categories ?? [];
        setCategories(own);
        setCategory((current) => (own.includes(current) ? current : own[0] ?? ''));
      })
      .catch((e) => Alert.alert(t.common.error, (e as Error).message));
  }, [t.common.error]));

  async function addPhotos() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert(t.common.error, s.photoPermission); return; }
    const room = MAX_PHOTOS - images.length;
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: room, quality: 0.7,
      // iPhone photos are HEIC, which /api/upload refuses; this makes iOS hand over a JPEG.
      preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
    });
    if (picked.canceled) return;
    setBusy(true);
    setUploading(true);
    try {
      for (const asset of picked.assets.slice(0, room)) {
        const url = await uploadFile(asset.uri);
        setImages((list) => [...list, url]);
      }
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setBusy(false);
      setUploading(false);
    }
  }

  const hasContacts = findContactDetail(`${title}\n${description}`) !== null;
  const blocked = busy || hasContacts || !category || title.trim().length < 5;
  // Why the button is off, next to the button. The category and contact warnings are already on screen.
  const waitingFor = uploading ? s.uploading : title.trim().length < 5 ? s.titleShort : null;

  async function save() {
    setBusy(true);
    const body = { category, title, priceFrom: price ? Number(price) : null, description, images };
    try {
      if (id) await api.patch(`/api/services/${id}`, body);
      else await api.post('/api/services', body);
      if (params.fromTask) track(AnalyticsEvent.ServiceCreatedFromTask, { category });
      // Out of the offer there is no sensible screen underneath: show the new service.
      if (params.fromTask) router.replace('/my-services');
      else router.back();
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
      setBusy(false);
    }
  }

  if (!categories) return <ActivityIndicator color="#2563EB" style={{ marginTop: 40 }} />;

  const input = [styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }];
  const label = (text: string) => <Text style={[styles.label, { color: colors.text }]}>{text}</Text>;

  return (
    <ScrollView {...kbScroll} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 + keyboardOffset, gap: 10 }}
      keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {categories.length === 0 ? (
        <Text style={{ color: colors.textSecondary }}>{s.needCategory}</Text>
      ) : (
        <>
          {label(s.category)}
          <ChipGroup options={categories} value={category} onChange={(v) => setCategory(v as string)} getLabel={(o) => tr(o as string)} colors={colors} />
          <Text style={{ color: colors.textSecondary, fontSize: 12 }}>{s.fromProfile}</Text>
        </>
      )}
      <TouchableOpacity onPress={() => { editingProfile.current = true; router.push('/edit-profile'); }} accessibilityRole="button">
        <Text style={{ color: colors.accent, fontWeight: '700' }}>{s.editProfile}</Text>
      </TouchableOpacity>

      {label(s.name)}
      <Input accessibilityLabel={s.name} style={input} value={title} onChangeText={setTitle} maxLength={80} />
      {label(s.priceFromLabel)}
      <Input accessibilityLabel={s.priceFromLabel} style={input} value={price} placeholder={s.onRequest} placeholderTextColor={colors.textTertiary}
        keyboardType="number-pad" onChangeText={(v) => setPrice(v.replace(/\D/g, '').slice(0, 6))} />
      {label(s.description)}
      <Input accessibilityLabel={s.description} style={[...input, { minHeight: 100 }]} value={description} onChangeText={setDescription}
        multiline textAlignVertical="top" maxLength={600} />
      {hasContacts ? <Text style={styles.warning} accessibilityRole="alert">{s.noContacts}</Text> : null}

      {label(s.photos)}
      <View style={styles.photos}>
        {images.map((src, i) => (
          <TouchableOpacity key={src + i} onPress={() => setImages(images.filter((_, j) => j !== i))}>
            <Image source={{ uri: src }} style={styles.thumb} accessibilityLabel={`${s.photo} ${i + 1}`} />
            <Icon name="close-circle" size={20} color="#DC2626" style={styles.thumbX} />
          </TouchableOpacity>
        ))}
        {images.length < MAX_PHOTOS ? (
          <TouchableOpacity style={[styles.thumb, styles.addThumb, { borderColor: colors.border }]} onPress={addPhotos}
            disabled={busy} accessibilityRole="button" accessibilityLabel={s.addPhotos}>
            {busy ? <ActivityIndicator color="#2563EB" /> : <Icon name="images-outline" size={24} color={colors.textSecondary} />}
          </TouchableOpacity>
        ) : null}
      </View>

      {waitingFor ? <Text style={[styles.hint, { color: colors.textSecondary }]}>{waitingFor}</Text> : null}

      <GradientButton style={[styles.submit, blocked && { opacity: 0.6 }]} onPress={save} disabled={blocked} accessibilityRole="button">
        <Text style={styles.submitText}>{id ? s.save : s.publish}</Text>
      </GradientButton>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '700', marginTop: 6 },
  input: { borderWidth: 1, borderRadius: 12, padding: 12, fontSize: 15 },
  warning: { color: '#B45309', fontSize: 13 },
  hint: { fontSize: 13, textAlign: 'center', marginTop: 8 },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  thumb: { width: 72, height: 72, borderRadius: 8 },
  thumbX: { position: 'absolute', top: -6, right: -6 },
  addThumb: { borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  submit: { backgroundColor: '#2563EB', borderRadius: 12, padding: 16, alignItems: 'center', marginTop: 12 },
  submitText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
