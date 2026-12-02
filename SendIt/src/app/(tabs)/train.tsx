import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { PixelCoach } from '@/components/PixelCoach';
import { COLORS, FONT_SIZES, FONTS, SPACING } from '@/constants/theme';
import { askCoach, buildClimberSnapshot, CoachError, type CoachMessage } from '@/services/coach';
import { useAppStore } from '@/store/AppStore';

const STARTER_PROMPTS = [
  'Build me a training plan',
  'How do I get stronger fingers safely?',
  'Look at my logged climbs. What should I work on?',
  'Tips for projecting my first V5',
];

let idCounter = 0;
const makeId = () => `msg_${Date.now()}_${idCounter++}`;

export default function Train() {
  const { currentUser, posts } = useAppStore();
  const [messages, setMessages] = useState<CoachMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const listRef = useRef<FlatList<CoachMessage>>(null);
  // Ignore a reply that arrives after the user started a new chat.
  const chatVersion = useRef(0);

  const send = async (text: string, previous: CoachMessage[] = messages) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const history = [...previous, { id: makeId(), role: 'user' as const, text: trimmed }];
    const version = chatVersion.current;
    setMessages(history);
    setDraft('');
    setError('');
    setSending(true);

    try {
      const reply = await askCoach({
        messages: history.map(({ role, text: t }) => ({ role, text: t })),
        climber: buildClimberSnapshot(currentUser, posts),
      });
      if (version !== chatVersion.current) return;
      setMessages((prev) => [...prev, { id: makeId(), role: 'assistant', text: reply }]);
    } catch (e) {
      if (version !== chatVersion.current) return;
      setError(e instanceof CoachError ? e.message : 'Something went wrong. Try again.');
    } finally {
      if (version === chatVersion.current) setSending(false);
    }
  };

  // Resend the last message after an error, without adding it twice.
  const retry = () => {
    const last = messages[messages.length - 1];
    if (last?.role !== 'user') return;
    send(last.text, messages.slice(0, -1));
  };

  const newChat = () => {
    chatVersion.current++;
    setMessages([]);
    setDraft('');
    setError('');
    setSending(false);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 100 : 0}
    >
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Ionicons name="barbell" size={18} color={COLORS.primary} />
          <Text style={styles.headerTitle}>Coach</Text>
        </View>
        {messages.length > 0 && (
          <Pressable style={styles.newChatButton} onPress={newChat} hitSlop={8}>
            <Ionicons name="add-circle-outline" size={18} color={COLORS.textMuted} />
            <Text style={styles.newChatText}>New chat</Text>
          </Pressable>
        )}
      </View>

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(m) => m.id}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={<Welcome onPick={(prompt) => send(prompt)} />}
        renderItem={({ item }) => <Bubble message={item} />}
        ListFooterComponent={
          <>
            {sending && (
              <View style={[styles.bubble, styles.coachBubble, styles.typing]}>
                <ActivityIndicator size="small" color={COLORS.textMuted} />
                <Text style={styles.typingText}>Coach is thinking...</Text>
              </View>
            )}
            {!!error && (
              <View style={styles.errorRow}>
                <Ionicons name="alert-circle-outline" size={16} color={COLORS.like} />
                <Text style={styles.errorText}>{error}</Text>
                <Pressable onPress={retry} hitSlop={8}>
                  <Text style={styles.retryText}>Retry</Text>
                </Pressable>
              </View>
            )}
          </>
        }
      />

      <View style={styles.inputRow}>
        <View style={styles.coach} pointerEvents="none">
          <PixelCoach busy={sending} />
        </View>
        <TextInput
          style={styles.input}
          placeholder="Ask your coach..."
          placeholderTextColor={COLORS.textMuted}
          value={draft}
          onChangeText={setDraft}
          multiline
          maxLength={2000}
        />
        <Pressable
          style={[styles.sendButton, (!draft.trim() || sending) && styles.disabled]}
          onPress={() => send(draft)}
          disabled={!draft.trim() || sending}
          accessibilityLabel="Send"
        >
          <Ionicons name="arrow-up" size={20} color={COLORS.onPrimary} />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function Welcome({ onPick }: { onPick: (text: string) => void }) {
  return (
    <View style={styles.welcome}>
      <Ionicons name="chatbubbles-outline" size={36} color={COLORS.textMuted} />
      <Text style={styles.welcomeTitle}>Your climbing coach</Text>
      <Text style={styles.welcomeText}>
        Tell it your current grade, goals, schedule, and any injuries, and it will build you a training
        plan. It can also see the climbs you have logged, so ask for feedback on those too.
      </Text>
      <View style={styles.starters}>
        {STARTER_PROMPTS.map((prompt) => (
          <Pressable key={prompt} style={styles.starter} onPress={() => onPick(prompt)}>
            <Text style={styles.starterText}>{prompt}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={styles.disclaimer}>
        General training advice, not medical advice. See a physio for injuries.
      </Text>
    </View>
  );
}

function Bubble({ message }: { message: CoachMessage }) {
  const isUser = message.role === 'user';
  return (
    <View style={[styles.bubble, isUser ? styles.userBubble : styles.coachBubble]}>
      <Text style={[styles.bubbleText, isUser && styles.userBubbleText]} selectable>
        {message.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.border,
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitle: {
    fontFamily: FONTS.retro,
    fontSize: 12,
    color: COLORS.text,
  },
  newChatButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  newChatText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  list: {
    flexGrow: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  welcome: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xl,
    gap: SPACING.md,
  },
  welcomeTitle: {
    fontFamily: FONTS.retro,
    fontSize: 13,
    color: COLORS.text,
    textAlign: 'center',
  },
  welcomeText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  starters: {
    width: '100%',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  starter: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  starterText: {
    color: COLORS.text,
    fontSize: FONT_SIZES.sm,
  },
  disclaimer: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.xs,
    textAlign: 'center',
    marginTop: SPACING.sm,
  },
  bubble: {
    maxWidth: '85%',
    borderRadius: 16,
    paddingVertical: SPACING.sm + 2,
    paddingHorizontal: SPACING.md,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  coachBubble: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderBottomLeftRadius: 4,
  },
  bubbleText: {
    color: COLORS.text,
    fontSize: FONT_SIZES.md,
    lineHeight: 22,
  },
  userBubbleText: {
    color: COLORS.onPrimary,
  },
  typing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  typingText: {
    color: COLORS.textMuted,
    fontSize: FONT_SIZES.sm,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
    marginTop: SPACING.sm,
  },
  errorText: {
    flex: 1,
    color: COLORS.like,
    fontSize: FONT_SIZES.sm,
  },
  retryText: {
    color: COLORS.primary,
    fontSize: FONT_SIZES.sm,
    fontWeight: '600',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
    padding: SPACING.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  coach: {
    // Stand on the bottom edge, in the corner beside the chat box.
    marginBottom: -SPACING.xs,
  },
  input: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: SPACING.md,
    paddingTop: 12,
    paddingBottom: 12,
    color: COLORS.text,
    fontSize: FONT_SIZES.md,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.4,
  },
});
