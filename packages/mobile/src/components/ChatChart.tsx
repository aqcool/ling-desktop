import Svg, { Line, Rect, Circle, G } from 'react-native-svg';
import { ScrollView, Text, View } from 'react-native';
import { usePalette } from '@/lib/theme';

type Series = { name: string; values: (number | null)[] };
type Props = {
  kind: 'BarChart' | 'LineChart' | 'Heatmap' | 'Waterfall' | 'Gantt';
  labels: string[];
  series: Series[];
  unit?: string;
  starts?: number[];
};
export function ChatChart({ kind, labels, series, unit = '', starts }: Props) {
  const c = usePalette();
  const horizontal = kind === 'Gantt';
  const rows = horizontal || kind === 'Heatmap';
  const domain = series
    .flatMap((row) => row.values)
    .filter((v): v is number => v !== null)
    .concat(starts ?? []);
  const low = domain.reduce((a, b) => Math.min(a, b), 0);
  const high = domain.reduce((a, b) => Math.max(a, b), 0);
  const pos = (n: number) => (n - low) / (high - low || 1);
  const pitch = Math.max(34, series.length * 10);
  const width = horizontal ? 294 : Math.max(294, pitch * labels.length);
  const height = rows ? 28 * (horizontal ? labels.length : series.length) : 142;
  const step = width / Math.max(1, labels.length);
  const y = (v: number) => 6 + (1 - pos(v)) * (height - 12);
  const bar = (step - 10) / Math.max(1, series.length);
  return (
    <View style={{ gap: 6 }}>
      <ScrollView horizontal>
        <Svg width={width} height={height} accessible={false}>
          {!rows && <Line x1={0} y1={y(0)} x2={width} y2={y(0)} stroke={c.muted} strokeOpacity={0.45} />}
          {series.map((row, j) =>
            row.values.map((v, i) => {
              if (v == null || i >= labels.length) return null;
              const key = j + '-' + i;
              const x = step * (i + 0.5);
              const alpha = 1 - (0.65 * j) / Math.max(1, series.length - 1);
              const start = starts?.[i] ?? 0;
              if (horizontal)
                return (
                  <Rect
                    key={key}
                    x={width * pos(start)}
                    y={i * 28 + 4}
                    width={Math.max(2, width * (pos(v) - pos(start)))}
                    height={18}
                    rx={4}
                    fill={c.ink}
                  />
                );
              if (kind === 'Heatmap')
                return (
                  <Rect
                    key={key}
                    x={step * i + 1}
                    y={28 * j + 1}
                    width={step - 2}
                    height={26}
                    rx={4}
                    fill={c.ink}
                    opacity={0.12 + pos(v) * 0.88}
                  />
                );
              if (kind === 'LineChart') {
                const prev = row.values[i - 1];
                return (
                  <G key={key} opacity={alpha}>
                    {prev != null && (
                      <Line x1={x - step} y1={y(prev)} x2={x} y2={y(v)} stroke={c.ink} strokeWidth={2} />
                    )}
                    <Circle cx={x} cy={y(v)} r={3} fill={c.ink} />
                  </G>
                );
              }
              return (
                <Rect
                  key={key}
                  x={step * i + 5 + bar * j}
                  y={Math.min(y(start), y(v))}
                  width={Math.max(1, bar - 2)}
                  height={Math.max(1, Math.abs(y(start) - y(v)))}
                  fill={c.ink}
                  opacity={alpha}
                  rx={2}
                />
              );
            })
          )}
        </Svg>
      </ScrollView>
      {labels.map((label, i) => (
        <Text key={i} selectable style={{ color: c.ink }}>
          {label +
            '  ' +
            series
              .map((row) => {
                const value = row.values[i];
                if (value == null) return '–';
                const detail = horizontal
                  ? starts?.[i] + '–' + value
                  : kind === 'Waterfall' && starts
                  ? value - starts[i]
                  : value;
                return (row.name ? row.name + ' ' : '') + detail + unit;
              })
              .join(' · ')}
        </Text>
      ))}
    </View>
  );
}
