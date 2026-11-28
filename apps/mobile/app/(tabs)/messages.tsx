import { useState, useCallback } from 'react';
import {
  View,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { Text } from '@/components/AppText';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/api-client';
import { useLanguage } from '@/contexts/LanguageContext';
import { useTheme } from '@/contexts/ThemeContext';
import { ScreenHeader } from '@/components/ScreenHeader';
import { EmptyState } from '@/components/EmptyState';
import { Avatar } from '@/components/Avatar';
import { useToast } from '@/contexts/ToastContext';
import type { Conversation } from '@dastiyor/types';
import { Alert } from '@/lib/dialog';
import { PressScale, FadeIn } from '@/components/Premium';
import { MaskView } from '@/components/MaskView';

export default function MessagesScreen() {
  const { t } = useLanguage();
  const { colors } = useTheme();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  async function load() {
    try {
      const res = await api.get<{ conversations: Conversation[] }>('/api/conversations');
      setConversations(res.conversations);
    } catch {
      toast.show(t.messages.loadError, 'error');
    }
  }

  useFocusEffect(
    useCallback(() => {
      (async () => { setLoading(true); await load(); setLoading(false); })();
    }, [])
  );

  async function onRefresh() { setRefreshing(true); await load(); setRefreshing(false); }

  function confirmDelete(conv: Conversation) {
    const m = t.messages;
    Alert.alert(m.deleteTitle, m.deleteBody.replace('{name}', conv.partnerName), [
      { text: t.common.cancel, style: 'cancel' },
      {
        text: m.deleteConfirm,
        style: 'destructive',
        onPress: async () => {
          // Optimistic: the row is gone for this user either way, and a failed
          // request just means it comes back on the next refresh.
          setConversations((cs) => cs.filter((c) => c.id !== conv.id));
          try {
            const qs = new URLSearchParams({ userId: conv.partnerId });
            if (conv.taskId) qs.set('taskId', conv.taskId);
            await api.del(`/api/conversations?${qs}`);
          } catch (e) {
            Alert.alert(t.common.error, (e as Error).message);
            await load();
          }
        },
      },
    ]);
  }

  function openChat(conv: Conversation) {
    router.push({
      pathname: '/chat/[partnerId]',
      params: { partnerId: conv.partnerId, partnerName: conv.partnerName, taskId: conv.taskId ?? '', taskTitle: conv.taskTitle ?? '' },
    });
  }

  const renderConversation = useCallback(({ item }: { item: Conversation }) => {
    const roleKey = item.partnerRole as keyof typeof t.profile.roles | undefined;
    const roleLabel = roleKey ? (t.profile.roles[roleKey] ?? item.partnerRole) : null;
    return (
      <PressScale style={[styles.row, { backgroundColor: colors.surface }]} onPress={() => openChat(item)} onLongPress={() => confirmDelete(item)} delayLongPress={350} accessibilityRole="button" accessibilityLabel={item.partnerName}>
        <Avatar name={item.partnerName} avatarUrl={item.partnerAvatar} size={52} />
        <View style={styles.rowBody}>
          <View style={styles.rowTop}>
            <Text style={[styles.partnerName, { color: colors.text }]} numberOfLines={1}>{item.partnerName}</Text>
            {roleLabel ? (
              <View style={[styles.roleBadge, { backgroundColor: colors.iconBg }]}>
                <Text style={[styles.roleBadgeText, { color: colors.accent }]}>{roleLabel}</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.rowBottom}>
            <MaskView style={styles.lastMsgBox}>
              <Text style={[styles.lastMsg, { color: colors.textSecondary }]} numberOfLines={2}>{item.lastMessage}</Text>
            </MaskView>
            {item.unreadCount > 0 ? (
              <View style={[styles.badge, { backgroundColor: colors.accent }]}>
                <Text style={styles.badgeText}>{item.unreadCount}</Text>
              </View>
            ) : null}
          </View>
        </View>
      </PressScale>
    );
  }, [t, colors, confirmDelete]);

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScreenHeader title={t.messages.title} />
      {loading ? (
        <ActivityIndicator style={styles.center} size="large" color="#2563EB" />
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#2563EB" />}
          ListEmptyComponent={
            <EmptyState icon="chatbubbles-outline" title={t.messages.empty} subtitle={t.messages.hint} />
          }
          renderItem={(info) => <FadeIn index={info.index}>{renderConversation(info)}</FadeIn>}
          ItemSeparatorComponent={() => <View style={[styles.sep, { backgroundColor: colors.border, marginLeft: 76 }]} />}
          ListFooterComponent={conversations.length > 0 ? (
            <View style={[styles.footer, { backgroundColor: colors.bg }]}>
              <Text style={[styles.footerText, { color: colors.textTertiary }]}>{t.messages.noMore}</Text>
            </View>
          ) : null}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12 },
  rowBody: { flex: 1 },
  rowTop: { flexDirection: 'row', alignItems: 'center', marginBottom: 4, gap: 8 },
  partnerName: { fontSize: 15, fontWeight: '700', flex: 1 },
  roleBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 12, flexShrink: 0 },
  roleBadgeText: { fontSize: 12, fontWeight: '600' },
  rowBottom: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  lastMsgBox: { flex: 1, marginRight: 8 },
  lastMsg: { fontSize: 13 },
  badge: { borderRadius: 10, minWidth: 20, height: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '700' },
  sep: { height: 1 },
  footer: { paddingVertical: 32, paddingHorizontal: 24, alignItems: 'center' },
  footerText: { fontSize: 13, textAlign: 'center', lineHeight: 18 },
});
