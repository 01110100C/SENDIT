import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Avatar from '@/components/Avatar';
import PostCard from '@/components/PostCard';
import { COLORS, FONT_SIZES, SPACING } from '@/constants/theme';
import { useAppStore } from '@/store/AppStore';
import { USERNAME_PATTERN, USERNAME_RULES } from '@/store/Auth';
import { pickImage } from '@/utils/pickImage';

const EARLIEST_YEAR = 1950; // matches the climbing_since check in supabase/schema.sql

export default function Profile() {
  const router = useRouter();
  const { currentUser, posts, updateProfile, updateAvatar, signOut } = useAppStore();

  const [editing, setEditing] = useState(false);
  const [username, setUsername] = useState(currentUser.username);
  const [bio, setBio] = useState(currentUser.bio);
  const [year, setYear] = useState(String(currentUser.climbingSince));
  const [saving, setSaving] = useState(false);

  const myPosts = posts.filter((p) => p.userId === currentUser.id);

  const changeAvatar = async () => {
    const uri = await pickImage([1, 1]);
    if (!uri) return;
    try {
      await updateAvatar(uri);
    } catch (e) {
      Alert.alert("Couldn't update your photo", (e as Error).message);
    }
  };

  const startEditing = () => {
    setUsername(currentUser.username);
    setBio(currentUser.bio);
    setYear(String(currentUser.climbingSince));
    setEditing(true);
  };

  const save = async () => {
    const parsedYear = Number(year);
    const thisYear = new Date().getFullYear();
    if (!Number.isInteger(parsedYear) || parsedYear < EARLIEST_YEAR || parsedYear > thisYear) {
      Alert.alert('Invalid year', `Enter a year between ${EARLIEST_YEAR} and ${thisYear}.`);
      return;
    }
    const cleanUsername = username.trim().toLowerCase();
    if (!USERNAME_PATTERN.test(cleanUsername)) {
      Alert.alert('Invalid username', `Usernames are ${USERNAME_RULES}.`);
      return;
    }
    setSaving(true);
    try {
      await updateProfile({ username: cleanUsername, bio: bio.trim(), climbingSince: parsedYear });
      setEditing(false);
    } catch (e) {
      Alert.alert("Couldn't save your profile", (e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const confirmSignOut = () => {
    if (Platform.OS === 'web') {
      signOut();
      return;
    }
    Alert.alert('Sign out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: signOut },
    ]);
  };

  const header = (
    <View style={styles.header}>
      <Pressable onPress={changeAvatar} style={styles.avatarWrapper}>
        <Avatar uri={currentUser.avatarUri} name={currentUser.username} size={96} />
        <View style={styles.avatarBadge}>
          <Ionicons name="camera" size={14} color={COLORS.onPrimary} />
        </View>
      </Pressable>

      {editing ? (
        <View style={styles.form}>
          <Text style={styles.label}>Username</Text>
          <TextInput
            style={styles.input}
            value={username}
            onChangeText={(t) => setUsername(t.toLowerCase())}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={24}
          />
          <Text style={styles.label}>Climbing since</Text>
          <TextInput
            style={styles.input}
            value={year}
            onChangeText={(t) => setYear(t.replace(/[^0-9]/g, ''))}
            keyboardType="number-pad"
            maxLength={4}
          />
          <Text style={styles.label}>Bio</Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="Tell people about your climbing..."
            placeholderTextColor={COLORS.textMuted}
            multiline
            maxLength={300}
            textAlignVertical="top"
          />
          <View style={styles.buttonRow}>
            <Pressable style={[styles.button, styles.buttonSecondary]} onPress={() => setEditing(false)}>
              <Text style={styles.buttonSecondaryText}>Cancel</Text>
            </Pressable>
            <Pressable style={[styles.button, saving && styles.saving]} onPress={save} disabled={saving}>
              <Text style={styles.buttonText}>{saving ? 'Saving...' : 'Save'}</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <Text style={styles.username}>{currentUser.username}</Text>
          <Text style={styles.since}>Climbing since {currentUser.climbingSince}</Text>
          {currentUser.bio ? (
            <Text style={styles.bio}>{currentUser.bio}</Text>
          ) : (
            <Text style={[styles.bio, styles.bioEmpty]}>No bio yet.</Text>
          )}

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statValue}>{myPosts.length}</Text>
              <Text style={styles.statLabel}>Climbs</Text>
            </View>
            <View style={styles.stat}>
              <Text style={styles.statValue}>
                {new Date().getFullYear() - currentUser.climbingSince}
              </Text>
              <Text style={styles.statLabel}>Years</Text>
            </View>
          </View>

          <View style={styles.buttonRow}>
            <Pressable style={[styles.button, styles.buttonSecondary]} onPress={startEditing}>
              <Text style={styles.buttonSecondaryText}>Edit Profile</Text>
            </Pressable>
            <Pressable style={styles.button} onPress={() => router.push('/create-climb')}>
              <Text style={styles.buttonText}>Log a Climb</Text>
            </Pressable>
          </View>
          <Pressable onPress={confirmSignOut} hitSlop={8}>
            <Text style={styles.signOut}>Sign out</Text>
          </Pressable>
        </>
      )}

      <Text style={styles.sectionTitle}>My Climbs</Text>
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={100}
    >
      <FlatList
        data={myPosts}
        keyExtractor={(p) => p.id}
        renderItem={({ item }) => <PostCard post={item} />}
        ListHeaderComponent={header}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={<Text style={styles.empty}>You haven&apos;t posted any climbs yet.</Text>}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  saving: {
    opacity: 0.6,
  },
  signOut: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    marginTop: SPACING.md,
  },
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  list: {
    paddingBottom: SPACING.lg,
  },
  header: {
    alignItems: 'center',
    paddingTop: SPACING.lg,
  },
  avatarWrapper: {
    marginBottom: SPACING.sm + 4,
  },
  avatarBadge: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.primary,
    borderWidth: 2,
    borderColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  username: {
    fontSize: FONT_SIZES.xl,
    fontWeight: '700',
    color: COLORS.text,
  },
  since: {
    marginTop: 2,
    fontSize: FONT_SIZES.sm,
    fontWeight: '600',
    color: COLORS.primary,
  },
  bio: {
    marginTop: SPACING.sm + 4,
    paddingHorizontal: SPACING.lg,
    textAlign: 'center',
    color: COLORS.text,
  },
  bioEmpty: {
    color: COLORS.textMuted,
    fontStyle: 'italic',
  },
  stats: {
    flexDirection: 'row',
    gap: SPACING.xl,
    marginTop: SPACING.md,
  },
  stat: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: FONT_SIZES.lg,
    fontWeight: '700',
    color: COLORS.text,
  },
  statLabel: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.textMuted,
  },
  form: {
    alignSelf: 'stretch',
    paddingHorizontal: SPACING.md,
  },
  label: {
    marginTop: SPACING.sm + 4,
    marginBottom: SPACING.xs,
    fontWeight: '600',
    color: COLORS.text,
  },
  input: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: 10,
    fontSize: FONT_SIZES.md,
    color: COLORS.text,
  },
  bioInput: {
    minHeight: 90,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
    marginTop: SPACING.md,
    paddingHorizontal: SPACING.md,
    alignSelf: 'stretch',
  },
  button: {
    flex: 1,
    backgroundColor: COLORS.primary,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
  },
  buttonText: {
    color: COLORS.onPrimary,
    fontWeight: '700',
  },
  buttonSecondary: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  buttonSecondaryText: {
    color: COLORS.text,
    fontWeight: '700',
  },
  sectionTitle: {
    alignSelf: 'stretch',
    marginTop: SPACING.lg,
    marginBottom: SPACING.sm,
    paddingHorizontal: SPACING.md,
    fontSize: FONT_SIZES.md,
    fontWeight: '700',
    color: COLORS.text,
  },
  empty: {
    textAlign: 'center',
    color: COLORS.textMuted,
    marginTop: SPACING.lg,
  },
});
