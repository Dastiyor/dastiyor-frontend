import { useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { Text } from '@/components/AppText';
import { useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/nav';
import { askForStoreRating } from '@/lib/store-review';
import { PROMPT_DELAY_MS } from '@/lib/constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from '@/lib/useKeyboardOffset';
import { useKeyboardAwareScroll } from '@/lib/useKeyboardAwareScroll';
import { api } from '@/lib/api-client';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { Alert } from '@/lib/dialog';
import { GradientButton, Input } from '@/components/Premium';

const STARS = [1, 2, 3, 4, 5];

export default function ReviewScreen() {
  const { taskId, providerName, taskTitle } = useLocalSearchParams<{ taskId: string; providerName: string; taskTitle: string }>();
  const { t } = useLanguage();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const keyboardOffset = useKeyboardOffset();
  const kbScroll = useKeyboardAwareScroll();
  const toast = useToast();
  const rv = t.review;
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit() {
    // Down before the request, not after it -- see lib/nav.ts.
    Keyboard.dismiss();
    if (rating === 0) { Alert.alert(t.common.error, rv.errRating); return; }
    setLoading(true);
    try {
      await api.post('/api/reviews', { taskId, rating, comment: comment.trim() || undefined });
      track(AnalyticsEvent.ReviewLeft, { taskId: String(taskId), rating });
      // Same reason as respond/[id]: this modal sits over the polling task/[id]
      // screen, and dismissing from inside an Alert callback can strand it.
      toast.show(rv.published, 'success');
      goBack();
      // After the modal is gone; only for a customer who is pleased.
      if (rating >= 4) setTimeout(askForStoreRating, PROMPT_DELAY_MS);
    } catch (e) {
      Alert.alert(t.common.error, (e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView {...kbScroll} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 + keyboardOffset }]} keyboardShouldPersistTaps="handled">
        {taskTitle ? (
          <View style={[styles.taskBox, { backgroundColor: colors.surface }]}>
            <Text style={[styles.taskBoxLabel, { color: colors.textTertiary }]}>{rv.task}</Text>
            <Text style={[styles.taskBoxTitle, { color: colors.text }]}>{taskTitle}</Text>
          </View>
        ) : null}

        {providerName ? (
          <Text style={[styles.providerLine, { color: colors.textSecondary }]}>{rv.provider}<Text style={[styles.providerName, { color: colors.text }]}>{providerName}</Text></Text>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>{rv.ratingLabel}</Text>
        <View style={styles.starsRow}>
          {STARS.map((s) => (
            <TouchableOpacity
              key={s}
              onPress={() => setRating(s)}
              style={styles.starBtn}
              accessibilityRole="button"
              accessibilityLabel={rv.ratings[s as keyof typeof rv.ratings]}
              accessibilityState={{ selected: s <= rating }}
            >
              <Text style={[styles.star, s <= rating && styles.starActive]}>★</Text>
            </TouchableOpacity>
          ))}
        </View>
        {rating > 0 ? <Text style={[styles.ratingLabel, { color: colors.text }]}>{rv.ratings[rating as keyof typeof rv.ratings]}</Text> : null}

        <Text style={[styles.label, { marginTop: 24, color: colors.text }]}>{rv.commentLabel}</Text>
        <Input style={[styles.input, styles.textarea, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }]} placeholder={rv.commentPh} placeholderTextColor={colors.textTertiary} value={comment} onChangeText={setComment} multiline textAlignVertical="top" maxLength={1000} />

        <GradientButton style={[styles.btn, (loading || rating === 0) && styles.btnDisabled]} onPress={handleSubmit} disabled={loading || rating === 0}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>{rv.btn}</Text>}
        </GradientButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20, paddingBottom: 40 },
  taskBox: { backgroundColor: '#F3F4F6', borderRadius: 12, padding: 14, marginBottom: 16 },
  taskBoxLabel: { fontSize: 11, color: '#9CA3AF', fontWeight: '600', marginBottom: 4, textTransform: 'uppercase' },
  taskBoxTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  providerLine: { fontSize: 14, color: '#6B7280', marginBottom: 24 },
  providerName: { fontWeight: '700', color: '#111827' },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 12 },
  starsRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  starBtn: { padding: 4 },
  star: { fontSize: 42, color: '#E5E7EB' },
  starActive: { color: '#FBBF24' },
  ratingLabel: { fontSize: 15, fontWeight: '600', color: '#374151', marginBottom: 4, textAlign: 'center' },
  input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, fontSize: 15, color: '#111827', backgroundColor: '#F9FAFB', marginBottom: 24 },
  textarea: { minHeight: 120, lineHeight: 22 },
  btn: { backgroundColor: '#2563EB', borderRadius: 14, padding: 16, alignItems: 'center' },
  btnDisabled: { opacity: 0.4 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
