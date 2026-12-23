import { StyleSheet } from 'react-native';

export const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  button: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    borderRadius: 28,
    paddingHorizontal: 14,
    gap: 8,
  },
  row: { alignItems: 'center', flexDirection: 'row', minHeight: 50, padding: 12, borderRadius: 16, gap: 12 },
  overlay: { flex: 1, backgroundColor: '#0004', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 620,
    maxHeight: '100%',
    padding: 18,
    borderTopStartRadius: 34,
    borderTopEndRadius: 34,
  },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
});
