import { storeKey } from '@/lib/purchases';
import { useState } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Linking,
  Keyboard,
} from 'react-native';
import { Text } from '@/components/AppText';
import { router, useLocalSearchParams } from 'expo-router';
import { goBack } from '@/lib/nav';
import { enablePush } from '@/lib/push-registration';
import { PROMPT_DELAY_MS } from '@/lib/constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useKeyboardOffset } from '@/lib/useKeyboardOffset';
import { useKeyboardAwareScroll } from '@/lib/useKeyboardAwareScroll';
import * as Haptics from 'expo-haptics';
import { api } from '@/lib/api-client';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useConfig } from '@/lib/useConfig';
import { ChipGroup } from '@/components/ChipGroup';
import { useToast } from '@/contexts/ToastContext';
import { Alert } from '@/lib/dialog';
import { GradientButton, Input } from '@/components/Premium';

export default function RespondScreen() {
  const { id: taskId, title } = useLocalSearchParams<{ id: string; title: string }>();
  const { t, tr } = useLanguage();
  const { colors } = useTheme();
  const { config } = useConfig();
  const insets = useSafeAreaInsets();
  const keyboardOffset = useKeyboardOffset();
  const kbScroll = useKeyboardAwareScroll();
  const toast = useToast();
  const r = t.respond;
  const [message, setMessage] = useState('');
  const [price, setPrice] = useState('');
  const [estimatedTime, setEstimatedTime] = useState('');
  const [loading, setLoading] = useState(false);
  // Inline validation notice. `Alert` (lib/dialog) renders from the root and on
  // iOS is drawn *behind* this modally-presented screen, so a user who taps
  // Send with an empty field would otherwise get no feedback at all.
  const [validationError, setValidationError] = useState('');

  async function handleSubmit() {
    // Down before the request, not after it -- the keyboard's hide animation
    // then finishes well before goBack() tears the modal down. See lib/nav.ts.
    Keyboard.dismiss();
    if (!message.trim()) { setValidationError(r.errMsg); Alert.alert(t.common.error, r.errMsg); return; }
    if (!price.trim() || isNaN(Number(price)) || Number(price) <= 0) { setValidationError(r.errPrice); Alert.alert(t.common.error, r.errPrice); return; }
    setValidationError('');
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await api.post('/api/responses', { taskId, message: message.trim(), price: Number(price), estimatedTime: estimatedTime || undefined });
      track(AnalyticsEvent.ResponseSubmitted, { taskId: String(taskId), price: Number(price) });
      // Confirm with a toast and leave immediately, rather than dismissing from
      // inside an Alert callback. This screen is a modal over task/[id], which
      // polls every TASK_POLL_MS; a tick landing while an alert is presented
      // re-renders the screen underneath it, and on iOS that leaves the view
      // hierarchy unresponsive -- the modal stops dismissing and back goes dead.
      // Same failure the busyRef guard in task/[id].tsx was added for; no alert
      // here means there is nothing to re-render underneath.
      toast.show(r.sent, 'success');
      goBack();
      setTimeout(enablePush, PROMPT_DELAY_MS);
    } catch (e) {
      const err = e as { code?: string; message: string };
      const msg = err.message ?? '';
      // Prefer the typed error code; fall back to legacy string matching.
      if (err.code === 'PHONE_VERIFICATION_REQUIRED' || msg.includes('PHONE_VERIFICATION')) {
        Alert.alert(t.phoneVerify.required, t.phoneVerify.message, [
          { text: t.common.cancel, style: 'cancel' },
          { text: t.phoneVerify.openWebsite, onPress: () => { Linking.openURL('https://www.dastiyor.com/verify-phone').catch(() => {}); } },
          { text: t.phoneVerify.verifyNow, onPress: () => router.push('/verify-phone') },
        ]);
      } else if (
        err.code === 'SUBSCRIPTION_REQUIRED' ||
        msg.includes('subscription') || msg.includes('SUBSCRIPTION') || msg.includes('подписк')
      ) {
        // Store rules: the plans screen (in-app purchase) is the only purchase path offered here.
        Alert.alert(t.subscription.required, t.subscription.message,
          config.subscriptionsEnabled && config.mobilePurchaseEnabled && storeKey()
            ? [{ text: t.common.cancel, style: 'cancel' }, { text: t.subscription.viewPlans, onPress: () => router.push('/subscription') }]
            : undefined);
      } else {
        Alert.alert(t.common.error, msg);
      }
    } finally {
      setLoading(false);
    }
  }

  const inputStyle = [styles.input, { backgroundColor: colors.surfaceAlt, borderColor: colors.border, color: colors.text }];

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView {...kbScroll} contentContainerStyle={[styles.scroll, { paddingBottom: insets.bottom + 40 + keyboardOffset }]} keyboardShouldPersistTaps="handled">
        {title ? (
          <View style={[styles.taskBox, { backgroundColor: colors.surface }]}>
            <Text style={[styles.taskBoxLabel, { color: colors.textTertiary }]}>{r.task}</Text>
            <Text style={[styles.taskBoxTitle, { color: colors.text }]} numberOfLines={2}>{title}</Text>
          </View>
        ) : null}

        <Text style={[styles.label, { color: colors.text }]}>{r.offerLabel}</Text>
        <Input style={[...inputStyle, styles.textareaNoMb]} placeholder={r.offerPh} placeholderTextColor={colors.textTertiary} value={message} onChangeText={(v) => { setMessage(v); if (validationError) setValidationError(''); }} multiline numberOfLines={5} textAlignVertical="top" maxLength={1000} />
        <Text style={styles.charCount}>{message.length}/1000</Text>

        <Text style={[styles.label, { color: colors.text }]}>{r.priceLabel}</Text>
        <Input style={inputStyle} placeholder={r.pricePh} placeholderTextColor={colors.textTertiary} value={price} onChangeText={(v) => { setPrice(v); if (validationError) setValidationError(''); }} keyboardType="numeric" maxLength={10} />

        <Text style={[styles.label, { color: colors.text }]}>{r.timeLabel}</Text>
        {/* Canonical Russian goes to the API; the chip label is display-only. */}
        <ChipGroup
          options={['', ...config.estimatedTimes]}
          value={estimatedTime}
          onChange={setEstimatedTime}
          getLabel={(o) => (o === '' ? r.timeNone : tr(o as string))}
          colors={colors}
        />

        {validationError ? (
          <Text style={styles.errorText} accessibilityRole="alert">{validationError}</Text>
        ) : null}

        <GradientButton style={[styles.button, loading && styles.buttonDisabled]} onPress={handleSubmit} disabled={loading} accessibilityLabel={r.btn} accessibilityRole="button">
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>{r.btn}</Text>}
        </GradientButton>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 20 },
  taskBox: { backgroundColor: '#F3F4F6', borderRadius: 12, padding: 14, marginBottom: 24 },
  taskBoxLabel: { fontSize: 11, color: '#9CA3AF', fontWeight: '600', marginBottom: 4, textTransform: 'uppercase' },
  taskBoxTitle: { fontSize: 15, fontWeight: '700', color: '#111827' },
  label: { fontSize: 13, fontWeight: '700', color: '#374151', marginBottom: 8 },
  input: { borderWidth: 1, borderColor: '#E5E7EB', borderRadius: 12, padding: 14, fontSize: 15, color: '#111827', backgroundColor: '#F9FAFB', marginBottom: 18 },
  textareaNoMb: { minHeight: 120, lineHeight: 22 },
  charCount: { fontSize: 11, color: '#9CA3AF', textAlign: 'right', marginBottom: 18 },
  button: { backgroundColor: '#2563EB', borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 8 },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  errorText: { color: '#DC2626', fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 4 },
});
