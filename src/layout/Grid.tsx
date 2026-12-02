import React from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import { cell } from './useLayout';

/**
 * A list that becomes a grid. `cols` 1 is a plain stacked list (phones); more wraps the children into equal columns.
 * Each child keeps its own key.
 */
export function Grid({ cols, gap, style, children }: { cols: number; gap: number; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  const items = React.Children.toArray(children).filter(Boolean);
  if (cols <= 1) return <View style={[{ gap }, style]}>{items}</View>;
  return (
    <View style={[{ flexDirection: 'row', flexWrap: 'wrap', gap }, style]}>
      {items.map((child, i) => (
        <View key={React.isValidElement(child) && child.key != null ? child.key : i} style={{ width: cell(cols, gap) }}>
          {child}
        </View>
      ))}
    </View>
  );
}
