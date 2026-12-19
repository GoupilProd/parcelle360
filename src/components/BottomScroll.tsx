import { createContext, useContext, useMemo } from 'react';
import { PanResponder, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { scrollTarget, verticalDrag } from '../geo/scrollGesture';

type Target = { offset: number; height: number; content: number; move: (y: number, animated: boolean) => void };
type Slot = { current: Target | null };
export const ScrollSlot = createContext<Slot | null>(null);
export function useScrollSlot(): Slot { return useMemo(() => ({ current: null }), []); }

type List = { scrollTo: (opts: {y: number; animated: boolean}) => void } |
  { scrollToOffset: (opts: {offset: number; animated: boolean}) => void };

// Chaque panneau possède sa cible. Une fiche ouverte ne fait pas défiler la liste derrière.
export function useBottomScroll() {
  const slot = useContext(ScrollSlot);
  return useMemo(() => bindScroll(slot), [slot]);
}

function bindScroll(slot: Slot | null) {
  const target: Target = {offset:0, height:0, content:0, move: () => {}};
  const ref = (list: List | null) => {
    if (!slot) return;
    if (!list) {
      if (slot.current === target) slot.current = null;
      target.move = () => {};
      return;
    }
    target.offset = 0;
    target.move = (y, animated) => {
      if ('scrollToOffset' in list) list.scrollToOffset({offset:y, animated});
      else list.scrollTo({y, animated});
    };
    slot.current = target;
  };
  return {
    ref, scrollEventThrottle: 16,
    onLayout: (e: LayoutChangeEvent) => { target.height = e.nativeEvent.layout.height; },
    onContentSizeChange: (_: number, h: number) => { target.content = h; },
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      target.offset = Math.max(0, e.nativeEvent.contentOffset.y);
    },
  };
}

export function useBarGestures(slot: Slot) {
  return useMemo(() => barHandlers(slot), [slot]);
}

function barHandlers(slot: Slot) {
    let drag: Target | null = null;
    let start = 0;
    let pending: number | null = null;
    let latest = 0;
    const stop = () => {
      if (pending !== null) cancelAnimationFrame(pending);
      pending = null;
      drag = null;
    };
    const move = (dy: number, velocity = 0) => {
      if (!drag || drag !== slot.current) return;
      const limit = drag.content - drag.height;
      drag.move(scrollTarget(start, dy, limit, velocity), Math.abs(velocity) >= .25);
    };
    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => {
        const list = slot.current;
        return !!list && list.height > 0 && list.content > list.height &&
          verticalDrag(g.dx,g.dy,g.numberActiveTouches);
      },
      onPanResponderGrant: () => { stop(); drag = slot.current; start = drag?.offset ?? 0; },
      onPanResponderMove: (_, g) => {
        if (g.numberActiveTouches !== 1) { stop(); return; }
        latest = g.dy;
        if (pending === null) pending = requestAnimationFrame(() => {
          pending = null;
          move(latest);
        });
      },
      onPanResponderRelease: (_, g) => { move(g.dy, g.vy); stop(); },
      onPanResponderTerminate: stop,
    }).panHandlers;
}
