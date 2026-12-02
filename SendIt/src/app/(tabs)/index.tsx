import { FlatList, KeyboardAvoidingView, Platform, RefreshControl, StyleSheet, Text } from 'react-native';
import CreatePostPrompt from '@/components/CreatePostPrompt';
import PostCard from '@/components/PostCard';
import { COLORS, FONT_SIZES, SPACING } from '@/constants/theme';
import { useAppStore } from '@/store/AppStore';

export default function Home() {
  const { feed, refreshing, refresh } = useAppStore();

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={100}
    >
      <FlatList
        data={feed}
        keyExtractor={(post) => post.id}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={CreatePostPrompt}
        ListEmptyComponent={
          <Text style={styles.empty}>No climbs yet. Log the first one!</Text>
        }
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={COLORS.textMuted} />
        }
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  list: {
    paddingBottom: SPACING.lg,
  },
  empty: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    textAlign: 'center',
    padding: SPACING.lg,
  },
});
