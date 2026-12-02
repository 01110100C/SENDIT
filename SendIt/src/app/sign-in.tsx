import { Image } from 'expo-image';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { COLORS, FONT_SIZES, FONTS, SPACING } from '@/constants/theme';
import { supabase } from '@/services/supabase';
import { useAppStore } from '@/store/AppStore';
import { friendlyError, USERNAME_PATTERN, USERNAME_RULES } from '@/store/Auth';

type Mode = 'sign-in' | 'sign-up';

export default function SignIn() {
  const { status, loadError, refresh, signOut } = useAppStore();
  const [mode, setMode] = useState<Mode>('sign-in');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Logged in, but loading the climber's data failed (offline, or the schema isn't set up).
  if (status === 'error') {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Couldn&apos;t load your account</Text>
        <Text style={styles.errorText}>{loadError}</Text>
        <Pressable style={styles.button} onPress={refresh}>
          <Text style={styles.buttonText}>Try again</Text>
        </Pressable>
        <Pressable onPress={signOut} hitSlop={8}>
          <Text style={styles.link}>Sign out</Text>
        </Pressable>
      </View>
    );
  }

  const switchMode = (next: Mode) => {
    setMode(next);
    setError('');
    setNotice('');
  };

  const submit = async () => {
    const cleanEmail = email.trim();
    const cleanUsername = username.trim().toLowerCase();
    setError('');
    setNotice('');

    if (!cleanEmail || !password) return setError('Enter your email and password.');
    if (mode === 'sign-up') {
      if (!USERNAME_PATTERN.test(cleanUsername)) return setError(`Username: ${USERNAME_RULES}.`);
      if (password.length < 6) return setError('Password must be at least 6 characters.');
    }

    setBusy(true);
    try {
      if (mode === 'sign-in') {
        const { error: e } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (e) setError(friendlyError(e));
        return; // on success the root layout switches to the app
      }

      const { data: taken } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', cleanUsername)
        .maybeSingle();
      if (taken) return setError('That username is taken. Try another.');

      const { data, error: e } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: { data: { username: cleanUsername } },
      });
      if (e) return setError(friendlyError(e));
      if (!data.session) {
        // "Confirm email" is on in Supabase: they must click the link before signing in.
        switchMode('sign-in');
        setNotice(`Check ${cleanEmail} for a confirmation link, then sign in here.`);
      }
    } catch (e) {
      setError(friendlyError(e as Error));
    } finally {
      setBusy(false);
    }
  };

  const signingUp = mode === 'sign-up';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Image
          source={require('../../assets/images/logo.png')}
          style={styles.logo}
          contentFit="contain"
          accessibilityLabel="Send It: climb, track, send"
        />
        <Text style={styles.subtitle}>
          {signingUp ? 'Create your climber account' : 'Welcome back, climber'}
        </Text>

        {signingUp && (
          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor={COLORS.textMuted}
            value={username}
            onChangeText={(t) => setUsername(t.toLowerCase())}
            autoCapitalize="none"
            autoCorrect={false}
            maxLength={24}
            textContentType="username"
          />
        )}
        <TextInput
          style={styles.input}
          placeholder="Email"
          placeholderTextColor={COLORS.textMuted}
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
        />
        <TextInput
          style={styles.input}
          placeholder="Password"
          placeholderTextColor={COLORS.textMuted}
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType={signingUp ? 'newPassword' : 'password'}
          autoComplete={signingUp ? 'new-password' : 'current-password'}
          onSubmitEditing={submit}
          returnKeyType="go"
        />

        {!!error && <Text style={styles.errorText}>{error}</Text>}
        {!!notice && <Text style={styles.notice}>{notice}</Text>}

        <Pressable style={[styles.button, busy && styles.disabled]} onPress={submit} disabled={busy}>
          {busy ? (
            <ActivityIndicator color={COLORS.onPrimary} />
          ) : (
            <Text style={styles.buttonText}>{signingUp ? 'Create account' : 'Sign in'}</Text>
          )}
        </Pressable>

        <Pressable onPress={() => switchMode(signingUp ? 'sign-in' : 'sign-up')} hitSlop={8}>
          <Text style={styles.link}>
            {signingUp ? 'Already have an account? Sign in' : 'New here? Create an account'}
          </Text>
        </Pressable>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  // Dark-background version of the Send It logo (720x424). Never wider than 260pt or
  // 70% of the screen, so it leaves room for the form on small phones.
  logo: {
    width: '70%',
    maxWidth: 260,
    aspectRatio: 720 / 424,
    marginBottom: SPACING.sm,
  },
  title: {
    fontFamily: FONTS.retro,
    fontSize: 13,
    color: COLORS.text,
    textAlign: 'center',
  },
  subtitle: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    marginBottom: SPACING.sm,
  },
  input: {
    width: '100%',
    maxWidth: 400,
    height: 48,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: SPACING.md,
    color: COLORS.text,
    fontSize: FONT_SIZES.md,
  },
  button: {
    width: '100%',
    maxWidth: 400,
    height: 48,
    borderRadius: 12,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.sm,
  },
  buttonText: {
    color: COLORS.onPrimary,
    fontSize: FONT_SIZES.md,
    fontWeight: '700',
  },
  disabled: {
    opacity: 0.6,
  },
  link: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.sm,
    marginTop: SPACING.sm,
  },
  errorText: {
    color: COLORS.like,
    fontSize: FONT_SIZES.sm,
    textAlign: 'center',
    maxWidth: 400,
  },
  notice: {
    color: COLORS.text,
    fontSize: FONT_SIZES.sm,
    textAlign: 'center',
    maxWidth: 400,
  },
});
