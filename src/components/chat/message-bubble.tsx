import { memo } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { MarkdownText } from '@/components/chat/markdown-text';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ChatRole = 'user' | 'assistant';

type MessageBubbleProps = {
  role: ChatRole;
  content: string;
  error?: string;
  /** Show a typing indicator when an assistant message has no content yet. */
  pending?: boolean;
};

export const MessageBubble = memo(function MessageBubble({
  role,
  content,
  error,
  pending,
}: MessageBubbleProps) {
  const theme = useTheme();
  const isUser = role === 'user';

  return (
    <View style={[styles.row, isUser ? styles.rowUser : styles.rowAssistant]}>
      <View
        style={[
          styles.bubble,
          {
            backgroundColor: isUser ? '#3c87f7' : theme.backgroundElement,
            borderBottomRightRadius: isUser ? Spacing.half : Spacing.four,
            borderBottomLeftRadius: isUser ? Spacing.four : Spacing.half,
          },
        ]}>
        {pending && content.length === 0 ? (
          <ActivityIndicator size="small" color={theme.textSecondary} />
        ) : (
          <View style={styles.copy}>
            {content.length > 0 ? (
              isUser ? (
                <ThemedText style={[styles.text, styles.textUser]}>{content}</ThemedText>
              ) : (
                <MarkdownText content={content} color={theme.text} />
              )
            ) : null}
            {error ? (
              <ThemedText type="small" themeColor="textSecondary">
                {error}
              </ThemedText>
            ) : null}
          </View>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    marginVertical: Spacing.one,
  },
  rowUser: {
    justifyContent: 'flex-end',
  },
  rowAssistant: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Spacing.four,
  },
  copy: { gap: Spacing.one },
  text: {
    fontSize: 16,
    lineHeight: 22,
  },
  textUser: {
    color: '#ffffff',
  },
});
