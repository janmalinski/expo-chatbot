import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { useLLMChatSession } from 'react-native-executorch';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MessageBubble } from '@/components/chat/message-bubble';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CHAT_MODEL, CHAT_MODEL_LABEL, LLM_CONTEXT_MESSAGES, SYSTEM_PROMPT } from '@/constants/llm';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  appendChatMessages,
  clearChatHistory,
  loadChatHistory,
  type StoredChatMessage,
} from '@/storage/chat-history';

type DisplayMessage = StoredChatMessage & {
  error?: string;
};

const GENERATION_CONFIG = { enableThinking: false };

function createId(prefix: 'u' | 'a'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function visibleReply(text: string): string {
  const withoutClosed = text.replace(/<think>[\s\S]*?<\/think>/gi, '');
  const open = withoutClosed.search(/<think>/i);
  return open === -1 ? withoutClosed : withoutClosed.slice(0, open);
}

function toLlmMessages(history: readonly DisplayMessage[]) {
  const recent = history
    .filter((message) => !message.error && message.content.trim().length > 0)
    .slice(-LLM_CONTEXT_MESSAGES);

  return [
    { role: 'system' as const, content: SYSTEM_PROMPT },
    ...recent.map((message) => ({ role: message.role, content: message.content })),
  ];
}

export function ChatScreen() {
  const insets = useSafeAreaInsets();
  const [ready, setReady] = useState(false);
  const [seed, setSeed] = useState<DisplayMessage[]>([]);
  const [sessionKey, setSessionKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadChatHistory().then((history) => {
      if (cancelled) return;
      setSeed(history);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleClear = useCallback(async () => {
    await clearChatHistory();
    setSeed([]);
    setSessionKey((key) => key + 1);
  }, []);

  if (!ready) {
    return (
      <ThemedView style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#3c87f7" />
        <ThemedText themeColor="textSecondary">Loading chat…</ThemedText>
      </ThemedView>
    );
  }

  return <ChatSession key={sessionKey} initialHistory={seed} onClear={handleClear} />;
}

type ChatSessionProps = {
  initialHistory: DisplayMessage[];
  onClear: () => Promise<void>;
};

function ChatSession({ initialHistory, onClear }: ChatSessionProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const messagesRef = useRef<DisplayMessage[]>(initialHistory);
  const persistedIdsRef = useRef(new Set(initialHistory.map((message) => message.id)));

  const [messages, setMessages] = useState<DisplayMessage[]>(initialHistory);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

  const llm = useLLMChatSession(CHAT_MODEL, {
    initialMessages: toLlmMessages(initialHistory),
    generationConfig: GENERATION_CONFIG,
  });

  const commit = useCallback((next: DisplayMessage[]) => {
    messagesRef.current = next;
    setMessages(next);
  }, []);

  const persistFresh = useCallback(() => {
    const fresh = messagesRef.current.filter(
      (message) =>
        message.content.trim().length > 0 &&
        !message.error &&
        !persistedIdsRef.current.has(message.id),
    );
    if (fresh.length === 0) return;
    for (const message of fresh) persistedIdsRef.current.add(message.id);
    void appendChatMessages(fresh);
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active') persistFresh();
    });
    return () => subscription.remove();
  }, [persistFresh]);

  const replaceAssistant = useCallback(
    (assistantId: string, patch: Partial<DisplayMessage>) => {
      commit(
        messagesRef.current.map((message) =>
          message.id === assistantId ? { ...message, ...patch } : message,
        ),
      );
    },
    [commit],
  );

  const runGeneration = useCallback(
    async (text: string, assistantId: string) => {
      if (!llm.sendMessage) return;
      setIsGenerating(true);
      let streamed = '';

      try {
        await llm.sendMessage(text, (token) => {
          streamed += token;
          replaceAssistant(assistantId, { content: visibleReply(streamed), error: undefined });
        });
        const visible = visibleReply(streamed).trim();
        if (visible.length === 0) {
          replaceAssistant(assistantId, {
            content: '',
            error: 'The model returned an empty reply.',
          });
          return;
        }
        replaceAssistant(assistantId, { content: visible, error: undefined });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'The reply failed.';
        replaceAssistant(assistantId, { content: visibleReply(streamed).trim(), error: message });
      } finally {
        setIsGenerating(false);
        const assistant = messagesRef.current.find((message) => message.id === assistantId);
        if (assistant && assistant.content.trim().length === 0 && !assistant.error) {
          commit(messagesRef.current.filter((message) => message.id !== assistantId));
        }
        persistFresh();
      }
    },
    [commit, llm, persistFresh, replaceAssistant],
  );

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || isGenerating || !llm.isReady || !llm.sendMessage) return;

    const userMessage: DisplayMessage = { id: createId('u'), role: 'user', content: text };
    const assistantId = createId('a');
    setInput('');
    commit([
      ...messagesRef.current,
      userMessage,
      { id: assistantId, role: 'assistant', content: '' },
    ]);
    void runGeneration(text, assistantId);
  }, [commit, input, isGenerating, llm.isReady, llm.sendMessage, runGeneration]);

  const handleRetry = useCallback(() => {
    if (isGenerating || !llm.isReady || !llm.sendMessage) return;
    const prior = messagesRef.current.filter(
      (message) => !message.error && message.content.trim().length > 0,
    );
    const lastUser = [...prior].reverse().find((message) => message.role === 'user');
    if (!lastUser) return;
    const assistantId = createId('a');
    commit([...prior, { id: assistantId, role: 'assistant', content: '' }]);
    void runGeneration(lastUser.content, assistantId);
  }, [commit, isGenerating, llm.isReady, llm.sendMessage, runGeneration]);

  const handleStop = useCallback(() => {
    llm.stop?.();
    setIsGenerating(false);
    persistFresh();
  }, [llm, persistFresh]);

  const handleReset = useCallback(() => {
    if (isGenerating) return;
    llm.stop?.();
    void onClear();
  }, [isGenerating, llm, onClear]);

  const listData = useMemo(() => {
    const reversed = messages.slice();
    reversed.reverse();
    return reversed;
  }, [messages]);

  let failedId: string | undefined;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    if (messages[index]?.error) {
      failedId = messages[index].id;
      break;
    }
  }

  const renderItem = useCallback(
    ({ item }: { item: DisplayMessage }) => (
      <View>
        <MessageBubble
          role={item.role}
          content={item.content}
          error={item.error}
          pending={isGenerating && item.role === 'assistant' && item.content.length === 0 && !item.error}
        />
        {item.id === failedId && !isGenerating ? (
          <Pressable
            onPress={handleRetry}
            accessibilityRole="button"
            accessibilityLabel="Try again"
            style={({ pressed }) => [styles.retry, pressed && styles.pressed]}>
            <ThemedText type="small" style={styles.retryLabel}>
              Try again
            </ThemedText>
          </Pressable>
        ) : null}
      </View>
    ),
    [failedId, handleRetry, isGenerating],
  );

  if (!llm.isReady) {
    const percent = Math.round(llm.downloadProgress);
    const downloading = percent > 0 && percent < 100;
    return (
      <ThemedView style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#3c87f7" />
        <ThemedText type="subtitle" style={styles.centerTitle}>
          {downloading ? 'Downloading model' : 'Preparing model'}
        </ThemedText>
        <ThemedText themeColor="textSecondary" style={styles.centerText}>
          {llm.error
            ? `Failed to load: ${llm.error.message}`
            : downloading
              ? `Downloading ${CHAT_MODEL_LABEL}… ${percent}%`
              : 'Loading the on-device model…'}
        </ThemedText>
        {downloading && !llm.error ? (
          <View style={[styles.progressTrack, { backgroundColor: theme.backgroundElement }]}>
            <View style={[styles.progressFill, { width: `${Math.max(percent, 2)}%` }]} />
          </View>
        ) : null}
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.headerText}>
          <ThemedText type="subtitle">Chat</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {CHAT_MODEL_LABEL} · on device
          </ThemedText>
        </View>
        {messages.length > 0 ? (
          <Pressable
            onPress={handleReset}
            disabled={isGenerating}
            accessibilityRole="button"
            accessibilityLabel="Clear chat"
            style={({ pressed }) => [styles.resetButton, pressed && styles.pressed]}>
            <ThemedText type="small" themeColor="textSecondary">
              Clear
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={insets.top + Spacing.six}>
        <FlatList
          inverted
          data={listData}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          removeClippedSubviews
          windowSize={7}
          initialNumToRender={16}
          maxToRenderPerBatch={8}
          updateCellsBatchingPeriod={50}
          ListEmptyComponent={
            <View style={styles.empty}>
              <ThemedText type="default" themeColor="textSecondary" style={styles.centerText}>
                Ask in any language. The answer comes back in that language.
              </ThemedText>
            </View>
          }
        />

        <View
          style={[
            styles.inputBar,
            {
              backgroundColor: theme.backgroundElement,
              paddingBottom: Math.max(insets.bottom, Spacing.two),
            },
          ]}>
          <TextInput
            style={[styles.input, { color: theme.text, backgroundColor: theme.background }]}
            value={input}
            onChangeText={setInput}
            placeholder="Message…"
            placeholderTextColor={theme.textSecondary}
            multiline
            editable={!isGenerating}
            onSubmitEditing={handleSend}
            returnKeyType="send"
            accessibilityLabel="Message"
          />
          {isGenerating ? (
            <Pressable
              onPress={handleStop}
              accessibilityRole="button"
              accessibilityLabel="Stop reply"
              style={({ pressed }) => [styles.sendButton, styles.stopButton, pressed && styles.pressed]}>
              <View style={styles.stopIcon} />
            </Pressable>
          ) : (
            <Pressable
              onPress={handleSend}
              disabled={!input.trim()}
              accessibilityRole="button"
              accessibilityLabel="Send message"
              style={({ pressed }) => [
                styles.sendButton,
                !input.trim() && styles.sendButtonDisabled,
                pressed && styles.pressed,
              ]}>
              <ThemedText style={styles.sendIcon}>↑</ThemedText>
            </Pressable>
          )}
        </View>
      </KeyboardAvoidingView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1 },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.three,
  },
  centerTitle: { marginTop: Spacing.two },
  centerText: { textAlign: 'center' },
  progressTrack: {
    width: '80%',
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: '#3c87f7',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.two,
  },
  headerText: { gap: 2 },
  resetButton: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Spacing.four,
  },
  listContent: {
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    flexGrow: 1,
  },
  empty: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    transform: [{ scaleY: -1 }],
  },
  retry: {
    alignSelf: 'flex-start',
    marginTop: Spacing.one,
    marginBottom: Spacing.two,
    paddingVertical: Spacing.one,
  },
  retryLabel: { color: '#3c87f7' },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
  },
  input: {
    flex: 1,
    maxHeight: 120,
    minHeight: 44,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
    borderRadius: Spacing.four,
    fontSize: 16,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#3c87f7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButtonDisabled: { opacity: 0.4 },
  sendIcon: {
    color: '#ffffff',
    fontSize: 22,
    lineHeight: 24,
    fontWeight: '700',
  },
  stopButton: { backgroundColor: '#e5484d' },
  stopIcon: {
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: '#ffffff',
  },
  pressed: { opacity: 0.7 },
});
