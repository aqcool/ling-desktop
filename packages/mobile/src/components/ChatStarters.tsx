import { useEffect, useRef, useState } from 'react';
import { Alert, Animated, View, type ScrollViewInstance } from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { Icon } from './Icon';
import { dropTarget } from '@/lib/dragOrder';
import { usePalette } from '@/lib/theme';
import {
  DEFAULT_GLOBAL_STARTERS,
  getBuiltInStarter,
  sameStarter,
  starterKey,
  type DraftStarterRef,
} from '../../../ui/src/lib/draftStarters';
import type { NativeHost, PromptAttachment } from '../../../ui/src/lib/opencode/native-host';
import type { Connection } from '@/lib/hosts';
import type { ReadingState } from '@/lib/reading';
import { useI18n } from '@/lib/i18n';
import { Caption, Circle, Row, Sheet } from './Controls';
import { Load } from './LivePanels';

const presets = new Map([
  ['explore', 'starterExplore'],
  ['debug', 'starterDebug'],
  ['review', 'starterReview'],
  ['plan-feature', 'starterPlan'],
  ['catch-up', 'starterCatchup'],
  ['weigh', 'starterWeigh'],
  ['craft-goal', 'starterGoal'],
  ['schedule-task', 'starterSchedule'],
] as const);
type Scope = 'global' | 'personal' | 'shared';
type Project = Awaited<ReturnType<NativeHost['projectStarters']>>;
type Ref = DraftStarterRef;

function DragHandle({
  disabled,
  start,
  move,
  end,
}: {
  disabled: boolean;
  start: () => void;
  move: (dy: number, absoluteY: number) => void;
  end: (canceled: boolean, dy: number) => void;
}) {
  const { t } = useI18n();
  const pan = usePanGesture({
    enabled: !disabled,
    runOnJS: true,
    activateAfterLongPress: 200,
    maxPointers: 1,
    onActivate: start,
    onUpdate: (e) => move(e.translationY, e.absoluteY),
    onDeactivate: (e) => end(e.canceled, e.translationY),
  });
  return (
    <GestureDetector gesture={pan}>
      <View
        accessible
        accessibilityLabel={t('dragOrder')}
        style={{ width: 44, height: 48, justifyContent: 'center', alignItems: 'center' }}
      >
        <Icon name="menu" />
      </View>
    </GestureDetector>
  );
}

export function ChatStarters({
  host,
  directory,
  global,
  save,
  insert,
  attach,
}: {
  host: Connection;
  directory: string;
  global?: Ref[];
  save: ReadingState['patch'];
  insert: (text: string) => void;
  attach: (part: PromptAttachment) => void;
}) {
  const { t } = useI18n();
  const [project, update] = useState<Project>();
  const [failed, fail] = useState(false);
  const [busy, lock] = useState(false);
  const [menu, open] = useState<Scope>();
  const [expanded, expand] = useState<string>();
  const c = usePalette();
  const centers = useRef(new Map<string, number>());
  const scroll = useRef<ScrollViewInstance>(null);
  const bounds = useRef({ offset: 0, height: 0, top: 0, content: 0 });
  const drag = useRef<{ key: string; order: string[]; offset: number; dy: number; y?: number } | undefined>(undefined);
  const [over, hover] = useState<string>();
  const translation = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    drag.current = undefined;
    hover(undefined);
    expand(undefined);
    if (!menu) bounds.current.offset = 0;
    return () => {
      drag.current = undefined;
    };
  }, [menu]);
  const [revision, reload] = useState(0);
  const action = useRef<AbortController | null>(null);
  useEffect(() => {
    if (host.space) return () => action.current?.abort();
    const controller = new AbortController();
    fail(false);
    void host.api.projectStarters(directory, controller.signal).then(
      (config) => {
        if (!controller.signal.aborted) update(config);
      },
      () => {
        if (!controller.signal.aborted) fail(true);
      }
    );
    return () => {
      controller.abort();
      action.current?.abort();
    };
  }, [directory, host, revision]);
  const rows = (scope: Scope) =>
    scope === 'global' ? global ?? DEFAULT_GLOBAL_STARTERS : project?.[scope].draftStarters ?? [];
  const matches = (ref: Ref) => (other: Ref) => sameStarter(ref, other);
  const title = (ref: Ref) => {
    const label = ref.type === 'command' ? [...presets].find(([name]) => name === ref.name)?.[1] : undefined;
    return label ? t(label) : (ref.type === 'skill' ? '$' : '/') + ref.name;
  };
  function choose(ref: Ref) {
    if (busy) return;
    if (ref.type === 'command') {
      insert((getBuiltInStarter(ref.name)?.command ?? '/' + ref.name) + ' ');
      open(undefined);
      return;
    }
    const controller = new AbortController();
    action.current = controller;
    lock(true);
    void host.api
      .skills(directory, controller.signal)
      .then((list) => {
        if (controller.signal.aborted) return;
        const skill = list.find((s) => s.name === ref.name);
        if (!skill) throw new Error('Skill no longer available');
        attach({ type: 'skill', id: skill.id, name: skill.name });
        open(undefined);
      })
      .catch(() => {
        if (!controller.signal.aborted) Alert.alert(t('actionFailed'));
      })
      .finally(() => {
        action.current = null;
        if (!controller.signal.aborted) lock(false);
      });
  }
  async function change(scope: Scope, next: Ref[], move?: Ref) {
    if (scope === 'global') {
      save({ starters: next });
      return;
    }
    if (!project || action.current) return;
    const controller = new AbortController();
    action.current = controller;
    lock(true);
    try {
      let config = project;
      if (move) {
        const other = scope === 'personal' ? 'shared' : 'personal';
        const before = config[other].draftStarters;
        if (!before.some(matches(move)))
          config = await host.api.projectStarters(directory, controller.signal, {
            scope: other,
            before,
            next: [...before, move],
          });
      }
      config = await host.api.projectStarters(directory, controller.signal, {
        scope,
        before: project[scope].draftStarters,
        next,
      });
      if (!controller.signal.aborted) update(config);
    } catch {
      if (!controller.signal.aborted) {
        Alert.alert(t('actionFailed'));
        reload((n) => n + 1);
      }
    } finally {
      action.current = null;
      if (!controller.signal.aborted) lock(false);
    }
  }
  function settings(scope: Scope) {
    const current = rows(scope);
    const keys = current.map((ref) => scope + starterKey(ref));
    if (!keys.length) return null;
    return (
      <GestureHandlerRootView key={scope} style={{ flex: 0 }}>
        {current.map((ref, index) => {
          const key = keys[index];
          const moving = over !== undefined && drag.current?.key === key;
          const active = expanded === key;
          function target(dy: number) {
            const original = drag.current;
            if (
              !original ||
              original.key !== key ||
              original.order.length !== keys.length ||
              keys.some((id, i) => original.order[i] !== id)
            )
              return;
            return dropTarget(keys, centers.current, key, dy);
          }
          function shift(by: number) {
            const next = [...remaining];
            next.splice(index + by, 0, ref);
            void change(scope, next);
          }
          const remaining = current.filter((r) => !sameStarter(r, ref));
          const share = t(scope === 'shared' ? 'starterUnshare' : 'starterShare');
          return (
            <Animated.View
              key={key}
              onLayout={(event) => {
                const { y, height } = event.nativeEvent.layout;
                centers.current.set(key, y + height / 2);
              }}
              style={{
                borderRadius: 14,
                backgroundColor: moving ? c.tile : over === key ? c.secondary : 'transparent',
                zIndex: moving ? 2 : 0,
                transform: [{ translateY: moving ? translation : 0 }],
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {keys.length > 1 && (
                  <DragHandle
                    disabled={busy}
                    start={() => {
                      drag.current = { key, order: keys, offset: bounds.current.offset, dy: 0 };
                      const started = drag.current;
                      translation.setValue(0);
                      hover(key);
                      scroll.current?.measureInWindow((_, top, _width, height) => {
                        bounds.current.top = top;
                        bounds.current.height = height;
                      });
                      function tick() {
                        const state = drag.current;
                        if (state !== started || !state) return;
                        const box = bounds.current;
                        if (state.y !== undefined && box.height > 0) {
                          const y = state.y - box.top;
                          const step = y < 48 ? -7 : y > box.height - 48 ? 7 : 0;
                          const offset = Math.max(0, Math.min(box.content - box.height, box.offset + step));
                          if (step && offset !== box.offset) {
                            box.offset = offset;
                            scroll.current?.scrollTo({ y: offset, animated: false });
                          }
                        }
                        const distance = state.dy + box.offset - state.offset;
                        translation.setValue(distance);
                        hover(target(distance) ?? key);
                        requestAnimationFrame(tick);
                      }
                      requestAnimationFrame(tick);
                    }}
                    move={(dy, y) => {
                      if (drag.current?.key === key) {
                        drag.current.dy = dy;
                        drag.current.y = y;
                      }
                    }}
                    end={(canceled, dy) => {
                      if (drag.current?.key !== key) return;
                      const landed = target(dy + bounds.current.offset - drag.current.offset);
                      drag.current = undefined;
                      hover(undefined);
                      translation.setValue(0);
                      if (!busy && !canceled && landed && landed !== key) shift(keys.indexOf(landed) - index);
                    }}
                  />
                )}
                <View style={{ flex: 1 }}>
                  <Row label={title(ref)} icon="sparkles" disabled={busy} onPress={() => choose(ref)} />
                </View>
                <Circle
                  label={t('more') + ' · ' + title(ref)}
                  icon={active ? 'down' : 'more'}
                  onPress={() => expand(active ? undefined : key)}
                />
              </View>
              {active && (
                <>
                  {index > 0 && (
                    <Row
                      label={t('starterUp').replace('{label}', title(ref))}
                      disabled={busy}
                      onPress={() => shift(-1)}
                    />
                  )}
                  {index < current.length - 1 && (
                    <Row
                      label={t('starterDown').replace('{label}', title(ref))}
                      disabled={busy}
                      onPress={() => shift(1)}
                    />
                  )}
                  {scope !== 'shared' && (
                    <>
                      {current[0] !== ref && (
                        <Row
                          label={t('starterFront')}
                          disabled={busy}
                          onPress={() => void change(scope, [ref, ...remaining])}
                        />
                      )}
                      <Row label={t('unpin')} disabled={busy} onPress={() => void change(scope, remaining)} />
                    </>
                  )}
                  {scope !== 'global' && (
                    <Row
                      label={share}
                      disabled={busy || project?.shared.status === 'invalid'}
                      onPress={() =>
                        Alert.alert(share, directory + ' · ' + title(ref), [
                          { text: t('cancel'), style: 'cancel' },
                          { text: t('confirm'), onPress: () => void change(scope, remaining, ref) },
                        ])
                      }
                    />
                  )}
                </>
              )}
            </Animated.View>
          );
        })}
      </GestureHandlerRootView>
    );
  }
  function options(list: readonly Ref[], scope: 'global' | 'personal') {
    const pinned = scope === 'global' ? rows('global') : [...rows('personal'), ...rows('shared')];
    return list
      .filter((r) => !pinned.some(matches(r)))
      .map((ref) => (
        <Row
          key={starterKey(ref)}
          label={title(ref)}
          icon="pin"
          disabled={busy}
          onPress={() => void change(scope, [...rows(scope), ref])}
        />
      ));
  }
  const visible = [...rows('personal'), ...rows('shared'), ...rows('global')]
    .filter((ref) => ref.name !== 'new-extension' || (!host.workspace && !host.space))
    .filter((ref, i, all) => all.findIndex(matches(ref)) === i);
  return (
    <>
      {visible.slice(0, 4).map((ref) => (
        <Row key={starterKey(ref)} label={title(ref)} icon="sparkles" onPress={() => choose(ref)} />
      ))}
      <Row label={t('myStarters')} icon="pin" link onPress={() => open('global')} />
      {menu && (
        <Sheet
          title={t('myStarters')}
          scroll={{
            ref: scroll,
            scrollEventThrottle: 16,
            removeClippedSubviews: false,
            onContentSizeChange: (_, height) => {
              bounds.current.content = height;
            },
            onScroll: (e) => {
              bounds.current.offset = e.nativeEvent.contentOffset.y;
            },
          }}
          close={() => {
            if (!busy) open(undefined);
          }}
        >
          <Row label={t('global')} checked={menu === 'global'} onPress={() => open('global')} />
          {!host.space && (
            <Row
              label={host.workspace ? t('project') : directory}
              checked={menu === 'personal'}
              disabled={busy}
              onPress={() => open('personal')}
            />
          )}
          {failed && <Row label={t('refresh')} detail={t('loadFailed')} onPress={() => reload((n) => n + 1)} />}
          {menu === 'personal' && settings('shared')}
          {settings(menu)}
          {(menu === 'global' || project) && menu !== 'shared' && (
            <>
              <Caption>{t('addStarter')}</Caption>
              {options(
                DEFAULT_GLOBAL_STARTERS.filter((r) => r.name !== 'new-extension'),
                menu
              )}
              <Load read={(signal) => host.api.commands(directory, signal)}>
                {(items) =>
                  options(
                    items.filter((r) => !getBuiltInStarter(r.name)).map((r) => ({ type: 'command', name: r.name })),
                    menu
                  )
                }
              </Load>
              <Load read={(signal) => host.api.skills(directory, signal)}>
                {(items) =>
                  options(
                    items.map((r) => ({ type: 'skill', name: r.name })),
                    menu
                  )
                }
              </Load>
            </>
          )}
        </Sheet>
      )}
    </>
  );
}
