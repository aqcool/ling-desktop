// Glasscn native-glass, adapted to Ling's two monochrome palettes.
// https://glasscn.app/r/native-glass.json
import { BlurView } from 'expo-blur';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { useContext, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { SurfaceContext, palettes } from '@/lib/theme';

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable() && isGlassEffectAPIAvailable();

export function Glass({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { scheme, solid, target, quiet } = useContext(SurfaceContext);
  const palette = palettes[scheme];
  const shape = [styles.surface, style];
  if (liquid && !solid && !quiet) {
    return (
      <GlassView colorScheme={scheme} glassEffectStyle="regular" style={shape}>
        {children}
      </GlassView>
    );
  }
  const blur = !solid && (Platform.OS !== 'android' || (Number(Platform.Version) >= 31 && target));
  return (
    <View
      style={[
        shape,
        {
          borderColor: palette.rim,
          borderWidth: StyleSheet.hairlineWidth,
          backgroundColor: blur ? palette.glass : palette.tile,
        },
      ]}
    >
      {blur && (
        <BlurView
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
          intensity={40}
          tint={scheme}
          blurTarget={target ?? undefined}
          blurMethod="dimezisBlurViewSdk31Plus"
        />
      )}
      <View>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  surface: { overflow: 'hidden', borderRadius: 32, boxShadow: '0 3px 10px #00000010, 0 1px 2px #0000000c' },
});
