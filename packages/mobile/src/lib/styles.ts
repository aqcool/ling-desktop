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

export const messageStyles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '87%',
    borderRadius: 23,
    borderBottomEndRadius: 6,
    paddingVertical: 11,
    paddingHorizontal: 16,
    fontSize: 16,
    lineHeight: 25,
    marginBottom: 20,
    writingDirection: 'auto',
  },
  author: { fontSize: 16, fontWeight: '700' },
  answer: { fontSize: 16, lineHeight: 27, marginBottom: 14 },
  card: { borderRadius: 24, overflow: 'hidden', paddingBottom: 12, boxShadow: '0 2px 12px #00000008' },
});
