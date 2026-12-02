import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text } from 'react-native';
import { COLORS, FONT_SIZES, FONT_WEIGHTS, SPACING } from '@/constants/theme';

export default function CreatePostPrompt() {
  const router = useRouter();

  return (
    <Pressable
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      onPress={() => router.push('/create-climb')}
      accessibilityRole="button"
      accessibilityLabel="Log a climb"
    >
      <Ionicons name="add" size={18} color={COLORS.onPrimary} />
      <Text style={styles.text}>Log a Climb</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: SPACING.xs,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginVertical: SPACING.sm + 4,
    borderRadius: 999,
    backgroundColor: COLORS.primary,
  },
  pressed: {
    opacity: 0.8,
  },
  text: {
    color: COLORS.onPrimary,
    fontSize: FONT_SIZES.sm,
    fontWeight: FONT_WEIGHTS.semibold,
  },
});
