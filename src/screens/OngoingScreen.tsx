import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TitleCard } from '../components/TitleCard';
import { STATUS_LABELS } from '../anitube/lists';
import {
  deleteTitle,
  listTitles,
  markTitleSeen,
  setTitleStatus,
} from '../db/database';
import type { TitleRow, TitleStatus } from '../db/types';
import { useAppNav } from '../navigation/AppShell';
import { checkAllTitlesForUpdates } from '../services/updater';
import { colors, spacing } from '../theme';

type Filter = TitleStatus | 'all' | 'favorites';

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'watching', label: 'Переглядаю' },
  { key: 'planned', label: 'Заплановано' },
  { key: 'completed', label: 'Переглянуто' },
  { key: 'on_hold', label: 'Відкладено' },
  { key: 'dropped', label: 'Покинуто' },
  { key: 'favorites', label: 'Улюблені' },
  { key: 'all', label: 'Усі' },
];

export function OngoingScreen() {
  const { openWatch } = useAppNav();
  const [filter, setFilter] = useState<Filter>('watching');
  const [titles, setTitles] = useState<TitleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [statusText, setStatusText] = useState<string | null>(null);

  const load = useCallback(async () => {
    const rows = await listTitles(filter);
    setTitles(rows);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load]);

  const onRefresh = async () => {
    setRefreshing(true);
    setStatusText('Перевіряю оновлення…');
    try {
      const result = await checkAllTitlesForUpdates({ notify: true });
      await load();
      if (result.updated.length) {
        setStatusText(`Нові серії: ${result.updated.length}`);
      } else if (result.errors.length) {
        setStatusText(`Перевірено. Помилок: ${result.errors.length}`);
      } else {
        setStatusText('Без нових серій');
      }
    } catch (error) {
      setStatusText(error instanceof Error ? error.message : 'Помилка оновлення');
    } finally {
      setRefreshing(false);
    }
  };

  const openTitle = async (item: TitleRow) => {
    await markTitleSeen(item.id);
    openWatch({
      titleId: item.id,
      url: item.anitube_url,
      name: item.name,
    });
    await load();
  };

  const onLongPress = (item: TitleRow) => {
    Alert.alert(item.name, 'Змінити статус списку', [
      ...(['watching', 'planned', 'completed', 'on_hold', 'dropped'] as TitleStatus[]).map(
        (status) => ({
          text: STATUS_LABELS[status],
          onPress: () => {
            void (async () => {
              await setTitleStatus(item.id, status);
              await load();
            })();
          },
        }),
      ),
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            await deleteTitle(item.id);
            await load();
          })();
        },
      },
      { text: 'Скасувати', style: 'cancel' },
    ]);
  };

  return (
    <View style={styles.container}>
      <FlatList
        horizontal
        data={FILTERS}
        keyExtractor={(item) => item.key}
        showsHorizontalScrollIndicator={false}
        style={styles.filters}
        contentContainerStyle={{ gap: spacing.sm, paddingBottom: spacing.sm }}
        renderItem={({ item }) => (
          <Pressable
            onPress={() => setFilter(item.key)}
            style={[styles.chip, filter === item.key && styles.chipActive]}
          >
            <Text style={[styles.chipText, filter === item.key && styles.chipTextActive]}>
              {item.label}
            </Text>
          </Pressable>
        )}
      />

      {statusText ? <Text style={styles.status}>{statusText}</Text> : null}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : (
        <FlatList
          data={titles}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={titles.length ? styles.list : styles.emptyContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.accent}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>
              Порожньо для цього статусу. Імпортуйте списки з вкладки «Акаунт» або додайте тайтл
              вручну.
            </Text>
          }
          renderItem={({ item }) => {
            const total = item.episodes_total != null ? ` з ${item.episodes_total}` : '';
            const statusLabel = STATUS_LABELS[item.status] ?? item.status;
            return (
              <TitleCard
                name={item.name}
                posterUrl={item.poster_url}
                subtitle={`Серій: ${item.episodes_current}${total} · ${statusLabel}${item.is_favorite ? ' · ★' : ''}`}
                badge={item.has_unread ? 'NEW' : null}
                onPress={() => void openTitle(item)}
                onLongPress={() => onLongPress(item)}
              />
            );
          }}
          ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  filters: {
    flexGrow: 0,
    marginBottom: spacing.sm,
  },
  chip: {
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.text,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingBottom: spacing.xl,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  empty: {
    color: colors.textMuted,
    textAlign: 'center',
    lineHeight: 22,
  },
  status: {
    color: colors.accent,
    marginBottom: spacing.sm,
    fontSize: 13,
  },
});