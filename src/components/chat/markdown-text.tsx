import { StyleSheet, View } from 'react-native';

import { parseMarkdown } from '@/chat/markdown';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';

type MarkdownTextProps = {
  content: string;
  color: string;
};

export function MarkdownText({ content, color }: MarkdownTextProps) {
  const blocks = parseMarkdown(content);

  return (
    <View style={styles.stack}>
      {blocks.map((block, index) => (
        <View key={`${block.type}-${index}`} style={block.type === 'listItem' ? styles.listItem : undefined}>
          {block.type === 'listItem' ? (
            <ThemedText style={[styles.text, { color }]}>•</ThemedText>
          ) : null}
          <ThemedText style={[styles.text, styles.flex, { color }]}>
            {block.spans.map((span, spanIndex) => (
              <ThemedText
                key={`${spanIndex}-${span.text}`}
                style={[styles.text, { color }, span.bold ? styles.bold : null]}>
                {span.text}
              </ThemedText>
            ))}
          </ThemedText>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: Spacing.one },
  listItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.two,
  },
  flex: { flex: 1 },
  text: {
    fontSize: 16,
    lineHeight: 22,
  },
  bold: { fontWeight: '700' },
});
