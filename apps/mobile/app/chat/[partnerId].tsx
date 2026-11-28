import { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  AppState,
  NativeSyntheticEvent,
  NativeScrollEvent,
} from 'react-native';
import { Text } from '@/components/AppText';
import { useLocalSearchParams, useNavigation, useFocusEffect } from 'expo-router';
import type { NavigationProp, ParamListBase } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { api } from '@/lib/api-client';
import { track, AnalyticsEvent } from '@/lib/analytics';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { useToast } from '@/contexts/ToastContext';
import { POLL_INTERVAL_MS } from '@/lib/constants';
import { setActiveConversation } from '@/lib/notifications-handler';
import { enablePush } from '@/lib/push-registration';
import { useKeyboardOffset } from '@/lib/useKeyboardOffset';
import { formatTime, formatDate } from '@/lib/intl';
import type { ChatMessage } from '@dastiyor/types';
import { GradientButton, Input } from '@/components/Premium';
import { MaskView } from '@/components/MaskView';

export default function ChatScreen() {
  const { partnerId, partnerName, taskId, taskTitle } = useLocalSearchParams<{ partnerId: string; partnerName: string; taskId?: string; taskTitle?: string }>();
  const { user } = useAuth();
  const { t, locale } = useLanguage();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NavigationProp<ParamListBase>>();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const listRef = useRef<FlatList>(null);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isAtBottomRef = useRef(true);
  const hasLoadedRef = useRef(false);
  const pollErrorCount = useRef(0);
  const pollDelayRef = useRef(POLL_INTERVAL_MS);
  const appStateRef = useRef(AppState.currentState);

  useEffect(() => { navigation.setOptions({ title: partnerName ?? t.chat.empty }); }, [partnerName]);

  // Suppress push banners for the chat being read; they are redundant here and
  // on iOS the banner overlays the navigation header.
  useFocusEffect(
    useCallback(() => {
      setActiveConversation(partnerId ?? null);
      return () => setActiveConversation(null);
    }, [partnerId])
  );

  async function fetchMessages(isInitial = false) {
    const params = new URLSearchParams({ userId: partnerId });
    if (taskId) params.set('taskId', taskId);
    try {
      const res = await api.get<{ messages: ChatMessage[] }>(`/api/messages?${params}`);
      setMessages(res.messages);
      pollErrorCount.current = 0;
      pollDelayRef.current = POLL_INTERVAL_MS;
      if (isInitial) setLoadError(false);
    } catch {
      if (isInitial) {
        setLoadError(true);
        return;
      }
      pollErrorCount.current += 1;
      if (pollErrorCount.current === 1) {
        toast.show(t.chat.loadError, 'error');
      }
      // exponential backoff: 8s → 16s → 30s cap. Keep polling at the capped
      // cadence so the chat self-heals once connectivity returns instead of
      // going silent for the rest of the session.
      pollDelayRef.current = Math.min(pollDelayRef.current * 2, 30_000);
    }
  }

  function schedulePoll() {
    pollRef.current = setTimeout(async () => {
      if (appStateRef.current === 'active') {
        await fetchMessages(false);
      }
      schedulePoll();
    }, pollDelayRef.current);
  }

  useFocusEffect(
    useCallback(() => {
      pollErrorCount.current = 0;
      pollDelayRef.current = POLL_INTERVAL_MS;
      (async () => {
        // Only blank the thread for a spinner on the very first load. On every
        // later refocus (returning from a screen, an IME/config change) refresh
        // in the background so the already-loaded messages stay on screen
        // instead of flashing empty.
        if (!hasLoadedRef.current) setLoading(true);
        await fetchMessages(true);
        hasLoadedRef.current = true;
        setLoading(false);
        schedulePoll();
      })();

      const sub = AppState.addEventListener('change', (next) => {
        appStateRef.current = next;
      });

      return () => {
        if (pollRef.current) clearTimeout(pollRef.current);
        sub.remove();
      };
    }, [partnerId, taskId])
  );

  useEffect(() => {
    if (messages.length > 0 && isAtBottomRef.current) {
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => listRef.current?.scrollToEnd({ animated: false }), 100);
    }
    return () => { if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current); };
  }, [messages.length]);

  function handleScroll(e: NativeSyntheticEvent<NativeScrollEvent>) {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const distanceFromBottom = contentSize.height - contentOffset.y - layoutMeasurement.height;
    isAtBottomRef.current = distanceFromBottom < 60;
  }

  async function sendMessage() {
    const content = text.trim();
    if (!content || sending || !user) return;
    setSending(true);
    setText('');
    isAtBottomRef.current = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    // Optimistically render the outgoing bubble so the UI feels instant; it is
    // reconciled by the follow-up fetch, or rolled back if the send fails.
    const tempId = `temp-${Date.now()}`;
    const optimistic: ChatMessage = {
      id: tempId,
      content,
      imageUrl: null,
      senderId: user.id,
      receiverId: partnerId,
      taskId: taskId ?? null,
      isRead: false,
      createdAt: new Date().toISOString(),
      sender: { id: user.id, fullName: user.fullName },
    };
    setMessages((prev) => [...prev, optimistic]);
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);

    try {
      await api.post('/api/messages', { receiverId: partnerId, content, taskId: taskId || undefined });
      track(AnalyticsEvent.MessageSent);
      void enablePush();
      await fetchMessages(false);
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 100);
    } catch {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setText(content);
      toast.show(t.chat.sendError, 'error');
    } finally {
      setSending(false);
    }
  }

  function renderMessage({ item, index }: { item: ChatMessage; index: number }) {
    const own = item.senderId === user?.id;
    const prev = messages[index - 1];
    const next = messages[index + 1];
    const showDate = !prev || new Date(item.createdAt).toDateString() !== new Date(prev.createdAt).toDateString();
    const isLastInGroup = !next || next.senderId !== item.senderId;
    const marginBottom = isLastInGroup ? 12 : 3;

    return (
      <View key={item.id}>
        {showDate ? (
          <Text style={styles.dateSep}>
            {formatDate(item.createdAt, locale, { day: 'numeric', month: 'long' })}
          </Text>
        ) : null}
        <View style={[styles.msgRow, own ? styles.msgRowOwn : styles.msgRowOther, { marginBottom }]}>
          <View style={[styles.bubble, own ? styles.bubbleOwn : [styles.bubbleOther, { backgroundColor: colors.surface }]]}>
            {item.content ? <Text style={[styles.bubbleText, own ? styles.bubbleTextOwn : [styles.bubbleTextOther, { color: colors.text }]]}>{item.content}</Text> : null}
            <Text style={[styles.bubbleTime, own ? styles.bubbleTimeOwn : styles.bubbleTimeOther]}>{formatTime(item.createdAt, locale)}</Text>
          </View>
        </View>
      </View>
    );
  }

  // Stack header height = status bar + 44pt nav bar on iOS
  const iosOffset = insets.top + 44;

  // Lift the pinned input bar clear of the keyboard on Android; see the hook.
  const keyboardOffset = useKeyboardOffset();
  const inputPaddingBottom = keyboardOffset > 0 ? 8 : insets.bottom + 8;

  return (
    <KeyboardAvoidingView style={[styles.container, { backgroundColor: colors.bg }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? iosOffset : 0}>
      {taskTitle ? <View style={[styles.taskBar, { backgroundColor: colors.iconBg, borderBottomColor: colors.border }]}><Text style={styles.taskBarText} numberOfLines={1}>{taskTitle}</Text></View> : null}

      {loading ? (
        <ActivityIndicator style={styles.center} size="large" color="#2563EB" />
      ) : loadError ? (
        <View style={styles.center}>
          <Text style={[styles.errorText, { color: colors.textSecondary }]}>{t.chat.loadError}</Text>
          <GradientButton style={styles.retryBtn} onPress={() => { setLoading(true); fetchMessages(true).finally(() => setLoading(false)); }}>
            <Text style={styles.retryBtnText}>{t.common.errorRetry}</Text>
          </GradientButton>
        </View>
      ) : (
        <MaskView style={styles.mask}>
          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={(m) => m.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.list}
            ListEmptyComponent={<Text style={[styles.empty, { color: colors.textTertiary }]}>{t.chat.empty}</Text>}
            onScroll={handleScroll}
            scrollEventThrottle={100}
          />
        </MaskView>
      )}

      <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.border, paddingBottom: inputPaddingBottom, marginBottom: keyboardOffset }]}>
        <Input
          style={[styles.input, { backgroundColor: colors.surfaceAlt, color: colors.text }]}
          placeholder={t.chat.placeholder}
          placeholderTextColor={colors.textTertiary}
          value={text}
          onChangeText={setText}
          multiline
          maxLength={2000}
          returnKeyType="default"
        />
        <GradientButton style={[styles.sendBtn, (!text.trim() || sending) && styles.sendBtnDisabled]} onPress={sendMessage} disabled={!text.trim() || sending} accessibilityRole="button" accessibilityLabel={t.chat.placeholder}>
          {sending ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.sendIcon}>↑</Text>}
        </GradientButton>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  mask: { flex: 1 },
  center: { flex: 1, marginTop: 60 },
  taskBar: { backgroundColor: '#EFF6FF', paddingHorizontal: 16, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#DBEAFE' },
  taskBarText: { fontSize: 13, color: '#2563EB', fontWeight: '600' },
  list: { padding: 12, paddingBottom: 8 },
  dateSep: { textAlign: 'center', color: '#9CA3AF', fontSize: 12, marginVertical: 12 },
  msgRow: { flexDirection: 'row' },
  msgRowOwn: { justifyContent: 'flex-end' },
  msgRowOther: { justifyContent: 'flex-start' },
  bubble: { maxWidth: '78%', borderRadius: 18, paddingHorizontal: 14, paddingVertical: 8, paddingBottom: 4 },
  bubbleOwn: { backgroundColor: '#2563EB', borderBottomRightRadius: 4 },
  bubbleOther: { borderBottomLeftRadius: 4, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 1 },
  bubbleText: { fontSize: 15, lineHeight: 21 },
  bubbleTextOwn: { color: '#fff' },
  bubbleTextOther: {},
  bubbleTime: { fontSize: 10, marginTop: 2, textAlign: 'right' },
  bubbleTimeOwn: { color: 'rgba(255,255,255,0.65)' },
  bubbleTimeOther: { color: '#9CA3AF' },
  inputBar: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 12, paddingTop: 8, borderTopWidth: 1, gap: 8 },
  input: { flex: 1, borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, fontSize: 15, maxHeight: 120 },
  sendBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2563EB', alignItems: 'center', justifyContent: 'center' },
  sendBtnDisabled: { backgroundColor: '#93C5FD' },
  sendIcon: { color: '#fff', fontSize: 18, fontWeight: '700' },
  empty: { textAlign: 'center', color: '#9CA3AF', marginTop: 60, fontSize: 15 },
  errorText: { color: '#6B7280', fontSize: 15, marginBottom: 16, textAlign: 'center' },
  retryBtn: { backgroundColor: '#2563EB', borderRadius: 12, paddingHorizontal: 24, paddingVertical: 12 },
  retryBtnText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
