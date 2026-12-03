import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { font } from '@/theme/tokens';

const MONO = font.monoRegular;

/** Inline `code` in monospace; everything else as body text. */
function Inline({ text, color }: { text: string; color?: string }) {
  const { colors: c } = useApp();
  const parts = text.split(/(`[^`\n]+`)/g);
  return (
    <Txt color={color} style={{ lineHeight: 22 }} selectable>
      {parts.map((p, i) =>
        p.startsWith('`') && p.endsWith('`') && p.length > 2 ? (
          <Text key={i} style={{ fontFamily: MONO, backgroundColor: c.surface2, fontSize: 14 }}>{p.slice(1, -1)}</Text>
        ) : (
          <Text key={i} style={/^\*\*.+\*\*$/.test(p) ? { fontFamily: font.bold } : undefined}>{p}</Text>
        ),
      )}
    </Txt>
  );
}

/** A mentor answer: paragraphs, inline code and fenced code blocks (scroll sideways, never wrap). */
export function Rich({ text, color }: { text: string; color?: string }) {
  const blocks = text.split(/```([\w+#.-]*)\n?([\s\S]*?)```/g);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i += 3) {
    const prose = blocks[i];
    if (prose?.trim()) {
      prose
        .trim()
        .split(/\n{2,}/)
        .forEach((para, k) => out.push(<Inline key={`p${i}-${k}`} text={para.replace(/\*\*(.+?)\*\*/g, '$1')} color={color} />));
    }
    if (i + 2 < blocks.length) {
      const lang = blocks[i + 1];
      const code = blocks[i + 2].replace(/\n$/, '');
      out.push(
        <View key={`c${i}`} style={{ borderRadius: 12, backgroundColor: '#17160F', overflow: 'hidden' }}>
          {lang ? <Txt variant="caption" style={{ color: '#98A2B3', paddingHorizontal: 12, paddingTop: 8 }}>{lang}</Txt> : null}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ padding: 12 }}>
            <Text selectable style={{ color: '#E9E4D6', fontFamily: MONO, fontSize: 13.5, lineHeight: 20 }}>{code}</Text>
          </ScrollView>
        </View>,
      );
    }
  }
  return <View style={{ gap: 10 }}>{out}</View>;
}
