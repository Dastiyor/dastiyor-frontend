import { useEffect, useState } from 'react';
import { Modal, Pressable, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/AppText';
import { GradientButton } from '@/components/Premium';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { api } from '@/lib/api-client';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { prepareService, type TaskText } from '@/lib/become-pro';
import { translateServerError } from '@/lib/serverErrors';

interface Preview {
  openTasks: number;
  blocker: string | null;
}

/** Shown when a task reads like a provider's ad: offer it as a service, or publish it anyway. */
export function BecomeProSheet({ task, onDecline, onSignIn, onDone, onClose }: {
  task: TaskText;
  /** "No, I need a specialist": publish the task */
  onDecline: () => void;
  /** a guest signs in first; the draft brings the form back */
  onSignIn: () => void;
  /** the account is a provider now: open the service form with these params */
  onDone: (params: Record<string, string>) => void;
  onClose: () => void;
}) {
  const { t, locale } = useLanguage();
  const { colors } = useTheme();
  const { user, switchRole } = useAuth();
  const insets = useSafeAreaInsets();
  const a = t.adWarning;
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { track(AnalyticsEvent.AdOfferShown); }, []);

  const run = async (work: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const accept = () => run(async () => {
    track(AnalyticsEvent.AdOfferAccepted);
    if (!user) return onSignIn();
    if (user.role === 'PROVIDER') return onDone(await prepareService(task));
    setPreview(await api.get<Preview>('/api/account/role'));
    setBusy(false);
  });

  const confirm = () => run(async () => {
    await switchRole('PROVIDER');
    onDone(await prepareService(task));
  });

  const decline = () => {
    track(AnalyticsEvent.AdOfferDeclined);
    onDecline();
  };

  const primary = (label: string, onPress: () => void) => (
    <GradientButton style={[styles.primary, busy && { opacity: 0.6 }]} onPress={onPress} disabled={busy} accessibilityRole="button">
      <Text style={styles.primaryText}>{label}</Text>
    </GradientButton>
  );
  const secondary = (label: string, onPress: () => void) => (
    <TouchableOpacity style={[styles.secondary, { borderColor: colors.border }]} onPress={onPress} disabled={busy} accessibilityRole="button">
      <Text style={[styles.secondaryText, { color: colors.text }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onClose} accessibilityLabel={t.common.cancel} />
      <Pressable style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
        <Text style={[styles.title, { color: colors.text }]} accessibilityRole="header">{preview ? a.confirmTitle : a.title}</Text>
        <Text style={[styles.body, { color: colors.textSecondary }]}>{preview ? a.confirmBody : a.body}</Text>
        {preview && !preview.blocker && preview.openTasks > 0 ? (
          <Text style={styles.warning}>{t.switchRole.openTasks.replace('{count}', String(preview.openTasks))}</Text>
        ) : null}
        {preview?.blocker ? <Text style={styles.warning}>{translateServerError(preview.blocker, locale)}</Text> : null}
        {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
        {preview ? (
          <>
            {preview.blocker ? null : primary(a.confirm, confirm)}
            {secondary(t.common.cancel, onClose)}
          </>
        ) : (
          <>
            {primary(a.becomeProvider, accept)}
            {secondary(a.postAnyway, decline)}
          </>
        )}
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' },
  sheet: { borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, gap: 12 },
  title: { fontSize: 18, fontWeight: '800' },
  body: { fontSize: 15, lineHeight: 22 },
  warning: { color: '#9A3412', backgroundColor: '#FFF7ED', borderRadius: 8, padding: 12, fontSize: 13 },
  error: { color: '#DC2626', fontSize: 13 },
  primary: { backgroundColor: '#2563EB', borderRadius: 12, padding: 15, alignItems: 'center' },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  secondary: { borderWidth: 1, borderRadius: 12, padding: 15, alignItems: 'center' },
  secondaryText: { fontSize: 15, fontWeight: '600' },
});
