import { Feather } from '@expo/vector-icons';
import React from 'react';
import { FlatList, Platform, Pressable, RefreshControl, View, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Txt, type IconName } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand } from '@/theme/tokens';

/**
 * One list as a virtualised FlatList: rows are drawn as they scroll into view, so a long CMS
 * catalogue stays smooth on budget phones. Pull down to fetch fresh content.
 */
export function TabList<T>({
  data,
  renderItem,
  keyOf,
  header,
  footer,
  empty,
  columns,
}: {
  data: T[];
  renderItem: ListRenderItem<T>;
  keyOf: (item: T) => string;
  header?: React.ReactElement | null;
  footer?: React.ReactElement | null;
  empty?: React.ReactElement | null;
  columns?: number;
}) {
  const { colors: c } = useApp();
  const { source, refreshing, refresh } = useContent();
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      key={columns ?? 1}
      data={data}
      renderItem={renderItem}
      keyExtractor={keyOf}
      numColumns={columns}
      columnWrapperStyle={columns ? { gap: 8 } : undefined}
      ListHeaderComponent={header ?? undefined}
      ListFooterComponent={footer ?? undefined}
      ListEmptyComponent={empty ?? undefined}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 110, gap: columns ? 8 : 0 }}
      style={{ flex: 1, backgroundColor: c.bg }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={8}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      refreshControl={source === 'sample' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} />}
    />
  );
}

export function EmptyNote({ text, icon }: { text: string; icon?: IconName }) {
  const { colors: c } = useApp();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
      {icon ? <Feather name={icon} size={28} color={c.muted} /> : null}
      <Txt muted style={{ textAlign: 'center' }}>{text}</Txt>
    </View>
  );
}

/** A list row on the page ground: 1px rule under it, press shade (ripple on Android), 64pt tall. */
export function ListRow({ onPress, label, children, right }: { onPress: () => void; label: string; children: React.ReactNode; right?: React.ReactNode }) {
  const { colors: c } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        android_ripple={{ color: c.lineSoft }}
        style={({ pressed }) => ({ flex: 1, minHeight: 64, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed && Platform.OS !== 'android' ? c.surface2 : 'transparent' })}
      >
        {children}
      </Pressable>
      {right}
    </View>
  );
}
