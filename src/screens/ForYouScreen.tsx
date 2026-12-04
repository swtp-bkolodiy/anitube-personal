import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { TitleCard } from '../components/TitleCard';
import { hideRecommendation } from '../db/database';
import { useAppNav } from '../navigation/AppShell';
import { ensureBundledCatalogImported } from '../services/catalogBootstrap';
import { syncCatalogIncremental } from '../services/catalogSync';
import {
  buildRecommendations,
  countHistorySources,
  enrichFromWatchHistory,
  type Recommendation,
} from '../services/recommendations';
import { addTitleByUrl } from '../services/updater';
import { colors, spacing } from '../theme';

const COLD_START_THRESHOLD = 3;
const TOP_GENRE_CHIPS = 8;

type CompletionFilter = 'all' | 'ongoing';

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

export function ForYouScreen() {
  const { openWatch } = useAppNav();
  const [items, setItems] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [enriching, setEnriching] = useState(false);
  const [busyUrl, setBusyUrl] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [coldStart, setColdStart] = useState(false);
  const [completionFilter, setCompletionFilter] = useState<CompletionFilter>('all');
  const [genreFilter, setGenreFilter] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<string | null>(null);

  const load = useCallback(async (withEnrich: boolean) => {
    setLoading(true);
    try {
      const boot = await ensureBundledCatalogImported();
      if (boot.imported) setInfo(boot.reason);

      const stats = await countHistorySources();
      const tasteCount = stats.watching + stats.completed + stats.planned;
      setColdStart(tasteCount < COLD_START_THRESHOLD);
      setInfo(
        `База: Переглядаю ${stats.watching}, Переглянуто ${stats.completed}, Заплановано ${stats.planned}, каталог ${stats.catalog}, схожих ${stats.similar}`,
      );

      if (withEnrich && (stats.watching > 0 || stats.completed > 0 || stats.planned > 0)) {
        setEnriching(true);
        if (stats.catalog === 0) {
          setInfo('Каталог порожній — підтягую перші сторінки AniTube…');
          await syncCatalogIncremental({
            maxPages: 8,
            onProgress: (p) => setInfo(p.message),
          });
        }
        setInfo('Будую рекомендації з каталогу…');
        const recsQuick = await buildRecommendations();
        setItems(recsQuick);

        setInfo(
          `Додатково пробую AniTube «Схоже» (можна пропустити, якщо довго)…`,
        );
        await enrichFromWatchHistory({
          maxWatching: 25,
          maxCompleted: 25,
          onProgress: (done, total, name) => {
            setInfo(`Схоже (бонус): ${done}/${total} · ${name}`);
          },
        });
        setEnriching(false);
      }

      const recs = await buildRecommendations();
      setItems(recs);
      const after = await countHistorySources();
      const afterTaste = after.watching + after.completed + after.planned;
      setColdStart(afterTaste < COLD_START_THRESHOLD);
      setInfo(
        `Переглядаю ${after.watching}, Переглянуто ${after.completed}, Заплановано ${after.planned}, каталог ${after.catalog}, схожих ${after.similar} · показ ${recs.length}`,
      );
    } finally {
      setEnriching(false);
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(true), 0);
    return () => clearTimeout(t);
  }, [load]);

  const genreChips = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      for (const g of item.categories) {
        counts.set(g, (counts.get(g) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'uk'))
      .slice(0, TOP_GENRE_CHIPS)
      .map(([g]) => g);
  }, [items]);

  const typeChips = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) {
      if (item.animeType) set.add(item.animeType);
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'uk'));
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (completionFilter === 'ongoing' && item.completion !== 'ongoing') return false;
      if (genreFilter && !item.categories.includes(genreFilter)) return false;
      if (typeFilter && item.animeType !== typeFilter) return false;
      return true;
    });
  }, [items, completionFilter, genreFilter, typeFilter]);

  const removeFromList = (url: string) => {
    setItems((prev) => prev.filter((i) => i.url !== url));
  };

  const addAndOpen = async (item: Recommendation) => {
    setBusyUrl(item.url);
    try {
      const title = await addTitleByUrl(item.url);
      openWatch({
        titleId: title.id,
        url: title.anitube_url,
        name: title.name,
      });
      removeFromList(item.url);
    } catch (error) {
      Alert.alert('Помилка', error instanceof Error ? error.message : String(error));
    } finally {
      setBusyUrl(null);
    }
  };

  const addToPlanned = async (item: Recommendation) => {
    setBusyUrl(item.url);
    try {
      await addTitleByUrl(item.url, { status: 'planned' });
      removeFromList(item.url);
    } catch (error) {
      Alert.alert('Помилка', error instanceof Error ? error.message : String(error));
    } finally {
      setBusyUrl(null);
    }
  };

  const dismissItem = async (item: Recommendation) => {
    setBusyUrl(item.url);
    try {
      await hideRecommendation(item.url, item.name);
      removeFromList(item.url);
    } catch (error) {
      Alert.alert('Помилка', error instanceof Error ? error.message : String(error));
    } finally {
      setBusyUrl(null);
    }
  };

  if (loading && items.length === 0) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
        {info ? <Text style={styles.info}>{info}</Text> : null}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text style={styles.hint}>
        Підбір за Переглядаю / Переглянуто / Заплановано та обраними ★: жанри, переклад, тип,
        рейтинг. Фільтри нижче · «Не цікавить» ховає з рекомендацій.
      </Text>
      {coldStart ? (
        <Text style={styles.coldStart}>
          Мало записів у списках — імпортуйте більше на «Акаунт», щоб підбір став точнішим.
        </Text>
      ) : null}
      {info ? <Text style={styles.info}>{info}</Text> : null}

      <Pressable
        style={[styles.refreshBtn, enriching && styles.disabled]}
        disabled={enriching}
        onPress={() => void load(true)}
      >
        <Text style={styles.refreshText}>
          {enriching ? 'Оновлення…' : 'Оновити рекомендації'}
        </Text>
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chipRow}
        style={styles.chipScroll}
      >
        <Chip
          label="Усі"
          active={completionFilter === 'all'}
          onPress={() => setCompletionFilter('all')}
        />
        <Chip
          label="Онґоїнґ"
          active={completionFilter === 'ongoing'}
          onPress={() => setCompletionFilter('ongoing')}
        />
        {genreChips.map((g) => (
          <Chip
            key={`g-${g}`}
            label={g}
            active={genreFilter === g}
            onPress={() => setGenreFilter((prev) => (prev === g ? null : g))}
          />
        ))}
        {typeChips.map((t) => (
          <Chip
            key={`t-${t}`}
            label={t}
            active={typeFilter === t}
            onPress={() => setTypeFilter((prev) => (prev === t ? null : t))}
          />
        ))}
      </ScrollView>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.url}
        contentContainerStyle={filtered.length ? undefined : styles.emptyContainer}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {items.length
              ? 'Немає збігів за фільтрами — скиньте чіпи або оновіть список.'
              : 'Спочатку імпортуйте списки на вкладці «Акаунт» (Переглядаю / Переглянуто / Заплановано), зберіть каталог, потім натисніть «Оновити рекомендації».'}
          </Text>
        }
        renderItem={({ item }) => {
          const busy = busyUrl === item.url;
          return (
            <View style={styles.cardBlock}>
              <TitleCard
                name={item.name}
                posterUrl={item.posterUrl}
                subtitle={busy ? 'Зачекайте…' : item.reason}
                onPress={() => void addAndOpen(item)}
              />
              <View style={styles.actions}>
                <Pressable
                  style={[styles.actionBtn, busy && styles.disabled]}
                  disabled={busy}
                  onPress={() => void addToPlanned(item)}
                >
                  <Text style={styles.actionText}>У планую</Text>
                </Pressable>
                <Pressable
                  style={[styles.actionBtn, styles.actionDismiss, busy && styles.disabled]}
                  disabled={busy}
                  onPress={() => void dismissItem(item)}
                >
                  <Text style={[styles.actionText, styles.actionDismissText]}>Не цікавить</Text>
                </Pressable>
              </View>
            </View>
          );
        }}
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
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
    padding: spacing.lg,
  },
  hint: {
    color: colors.textMuted,
    marginBottom: spacing.sm,
    lineHeight: 20,
  },
  coldStart: {
    color: colors.badge,
    fontSize: 13,
    marginBottom: spacing.sm,
    lineHeight: 18,
  },
  info: {
    color: colors.accent,
    fontSize: 12,
    marginBottom: spacing.sm,
  },
  refreshBtn: {
    alignSelf: 'flex-start',
    backgroundColor: colors.accentSoft,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.sm,
  },
  refreshText: {
    color: colors.text,
    fontWeight: '700',
    fontSize: 13,
  },
  disabled: {
    opacity: 0.5,
  },
  chipScroll: {
    maxHeight: 40,
    marginBottom: spacing.md,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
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
  cardBlock: {
    gap: spacing.xs,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingLeft: 64 + spacing.md,
  },
  actionBtn: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  actionDismiss: {
    borderColor: colors.danger,
  },
  actionText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
  },
  actionDismissText: {
    color: colors.danger,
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
});
