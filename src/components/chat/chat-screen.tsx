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
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MessageBubble } from '@/components/chat/message-bubble';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { CHAT_MODEL_LABEL } from '@/constants/llm';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { ChatRequestError, streamChatReply } from '@/llm/chat-client';
import { recentTurns, type ChatTurn } from '@/llm/messages';
import {
  appendChatMessages,
  clearChatHistory,
  loadChatHistory,
  type StoredChatMessage,
} from '@/storage/chat-history';

type DisplayMessage = StoredChatMessage & {
  error?: string;
};

function createId(prefix: 'u' | 'a'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function toTurns(messages: readonly DisplayMessage[]): ChatTurn[] {
  return recentTurns(
    messages
      .filter((message) => !message.error)
      .map((message) => ({ role: message.role, content: message.content })),
  );
}

export function ChatScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const messagesRef = useRef<DisplayMessage[]>([]);
  const persistedIdsRef = useRef(new Set<string>());
  const abortRef = useRef<AbortController | null>(null);

  const [ready, setReady] = useState(false);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);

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
    let cancelled = false;
    loadChatHistory().then((history) => {
      if (cancelled) return;
      messagesRef.current = history;
      persistedIdsRef.current = new Set(history.map((message) => message.id));
      setMessages(history);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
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
    async (prior: readonly DisplayMessage[], assistantId: string) => {
      const controller = new AbortController();
      abortRef.current = controller;
      setIsGenerating(true);
      let streamed = '';

      try {
        await streamChatReply({
          turns: toTurns(prior),
          signal: controller.signal,
          onDelta: (delta) => {
            streamed += delta;
            replaceAssistant(assistantId, { content: streamed, error: undefined });
          },
        });
        if (!controller.signal.aborted && streamed.trim().length === 0) {
          throw new ChatRequestError('The model returned an empty reply.');
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        const message = error instanceof ChatRequestError ? error.message : 'The reply failed.';
        replaceAssistant(assistantId, { content: streamed, error: message });
      } finally {
        if (abortRef.current === controller) abortRef.current = null;
        setIsGenerating(false);
        const assistant = messagesRef.current.find((message) => message.id === assistantId);
        if (assistant && assistant.content.trim().length === 0 && !assistant.error) {
          commit(messagesRef.current.filter((message) => message.id !== assistantId));
        }
        persistFresh();
      }
    },
    [commit, persistFresh, replaceAssistant],
  );

  const handleSend = useCallback(() => {
    const text = input.trim();
    if (!text || isGenerating) return;

    const userMessage: DisplayMessage = { id: createId('u'), role: 'user', content: text };
    const assistantId = createId('a');
    const prior = [...messagesRef.current, userMessage];
    setInput('');
    commit([...prior, { id: assistantId, role: 'assistant', content: '' }]);
    void runGeneration(prior, assistantId);
  }, [commit, input, isGenerating, runGeneration]);

  const handleRetry = useCallback(() => {
    if (isGenerating) return;
    const prior = messagesRef.current.filter((message) => !message.error && message.content.trim().length > 0);
    if (prior[prior.length - 1]?.role !== 'user') return;
    const assistantId = createId('a');
    commit([...prior, { id: assistantId, role: 'assistant', content: '' }]);
    void runGeneration(prior, assistantId);
  }, [commit, isGenerating, runGeneration]);

  const handleStop = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleClear = useCallback(() => {
    if (isGenerating) return;
    abortRef.current?.abort();
    void clearChatHistory();
    persistedIdsRef.current = new Set();
    commit([]);
  }, [commit, isGenerating]);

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

  if (!ready) {
    return (
      <ThemedView style={[styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#3c87f7" />
        <ThemedText themeColor="textSecondary">Loading chat…</ThemedText>
      </ThemedView>
    );
  }

  return (
    <ThemedView style={styles.container}>
      <View style={[styles.header, { paddingTop: insets.top + Spacing.two }]}>
        <View style={styles.headerText}>
          <ThemedText type="subtitle">Chat</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {CHAT_MODEL_LABEL}
          </ThemedText>
        </View>
        {messages.length > 0 ? (
          <Pressable
            onPress={handleClear}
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
  centerText: { textAlign: 'center' },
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
