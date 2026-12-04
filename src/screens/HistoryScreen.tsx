import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { TitleCard } from '../components/TitleCard';
import { listHistory } from '../db/database';
import { useAppNav } from '../navigation/AppShell';
import { colors, spacing } from '../theme';

type HistoryItem = Awaited<ReturnType<typeof listHistory>>[number];

export function HistoryScreen() {
  const { openWatch } = useAppNav();
  const [items, setItems] = useState<HistoryItem[]>([]);

  const load = useCallback(async () => {
    setItems(await listHistory());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => String(item.id)}
        contentContainerStyle={items.length ? undefined : styles.emptyContainer}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          <Text style={styles.empty}>Історія з’явиться після відкриття тайтлів.</Text>
        }
        renderItem={({ item }) => (
          <TitleCard
            name={item.name}
            posterUrl={item.poster_url}
            subtitle={`${item.event === 'opened' ? 'Відкрито' : 'Переглянуто'} · ${new Date(item.at).toLocaleString('uk-UA')}`}
            onPress={() =>
              openWatch({
                titleId: item.title_id,
                url: item.anitube_url,
                name: item.name,
              })
            }
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: spacing.lg,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  empty: {
    color: colors.textMuted,
    textAlign: 'center',
  },
});