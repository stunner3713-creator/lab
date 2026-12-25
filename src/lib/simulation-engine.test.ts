import { describe, expect, it, vi } from 'vitest';
import {
  SimulationEngine,
  estimateReadingTime,
  type SimulationStep,
  type StepChange,
} from './simulation-engine';

type DemoState = { x: number; label: string };

const steps: SimulationStep<DemoState>[] = [
  {
    id: 'first',
    title: 'First step',
    description: 'Start here.',
    takeaways: ['One'],
    formulas: [{ latex: 'x = 0' }],
    stateConfig: { x: 0, label: 'start' },
  },
  {
    id: 'second',
    title: 'Second step',
    description: 'Move to the middle.',
    takeaways: ['Two'],
    formulas: [],
    stateConfig: { x: 0.5, label: 'middle' },
  },
  {
    id: 'third',
    title: 'Third step',
    description: 'Finish here.',
    takeaways: ['Three'],
    formulas: [{ latex: 'x = 1', caption: 'End state' }],
    stateConfig: { x: 1, label: 'end' },
  },
];

describe('SimulationEngine navigation', () => {
  it('starts on the first step and notifies new subscribers immediately', () => {
    const engine = new SimulationEngine(steps);
    const listener = vi.fn();

    engine.subscribe(listener);

    expect(engine.index).toBe(0);
    expect(engine.currentStep.id).toBe('first');
    expect(engine.state).toEqual({ x: 0, label: 'start' });
    expect(engine.position).toEqual({ current: 1, total: 3 });
    expect(engine.canGoBack).toBe(false);
    expect(engine.canGoForward).toBe(true);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener.mock.calls[0]![0]).toMatchObject({
      index: 0,
      previousIndex: null,
      direction: 'init',
      state: { x: 0, label: 'start' },
    });
  });

  it('advances with next() and emits the next stateConfig', () => {
    const engine = new SimulationEngine(steps);
    const changes: StepChange<DemoState>[] = [];
    engine.subscribe((change) => changes.push(change));

    expect(engine.next()).toBe(true);
    expect(engine.index).toBe(1);
    expect(engine.state).toEqual({ x: 0.5, label: 'middle' });
    expect(changes.at(-1)).toMatchObject({
      index: 1,
      previousIndex: 0,
      direction: 'next',
      state: { x: 0.5, label: 'middle' },
      canGoBack: true,
      canGoForward: true,
    });

    expect(engine.next()).toBe(true);
    expect(engine.index).toBe(2);
    expect(engine.next()).toBe(false);
    expect(engine.index).toBe(2);
    expect(engine.canGoForward).toBe(false);
    expect(engine.state).toEqual({ x: 1, label: 'end' });

    // A boundary no-op must not emit.
    const countAtEnd = changes.length;
    engine.next();
    expect(changes.length).toBe(countAtEnd);
  });

  it('goes back with back() and stops at the first step', () => {
    const engine = new SimulationEngine(steps, { initialIndex: 2 });
    const changes: StepChange<DemoState>[] = [];
    engine.subscribe((change) => changes.push(change));

    expect(engine.back()).toBe(true);
    expect(engine.index).toBe(1);
    expect(changes.at(-1)).toMatchObject({
      index: 1,
      previousIndex: 2,
      direction: 'back',
      state: { x: 0.5, label: 'middle' },
    });

    expect(engine.back()).toBe(true);
    expect(engine.index).toBe(0);
    expect(engine.back()).toBe(false);
    expect(engine.index).toBe(0);
    expect(engine.canGoBack).toBe(false);
  });

  it('jumps to any valid step with goTo()', () => {
    const engine = new SimulationEngine(steps);
    const changes: StepChange<DemoState>[] = [];
    engine.subscribe((change) => changes.push(change));

    expect(engine.goTo(2)).toBe(true);
    expect(engine.index).toBe(2);
    expect(engine.currentStep.id).toBe('third');
    expect(changes.at(-1)).toMatchObject({
      index: 2,
      previousIndex: 0,
      direction: 'jump',
      state: { x: 1, label: 'end' },
    });

    const count = changes.length;
    expect(engine.goTo(2)).toBe(false);
    expect(engine.goTo(-1)).toBe(false);
    expect(engine.goTo(3)).toBe(false);
    expect(engine.goTo(1.5)).toBe(false);
    expect(engine.goTo(Number.NaN)).toBe(false);
    expect(engine.index).toBe(2);
    expect(changes.length).toBe(count);
  });

  it('resets to step 0 and emits even when already there', () => {
    const engine = new SimulationEngine(steps, { initialIndex: 2 });
    const changes: StepChange<DemoState>[] = [];
    engine.subscribe((change) => changes.push(change));

    engine.reset();
    expect(engine.index).toBe(0);
    expect(changes.at(-1)).toMatchObject({
      index: 0,
      previousIndex: 2,
      direction: 'reset',
      state: { x: 0, label: 'start' },
    });

    engine.reset();
    expect(changes.at(-1)).toMatchObject({
      index: 0,
      previousIndex: 0,
      direction: 'reset',
    });
  });

  it('stops notifying after unsubscribe', () => {
    const engine = new SimulationEngine(steps);
    const listener = vi.fn();
    const unsubscribe = engine.subscribe(listener);

    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
    engine.next();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('supports unsubscribing from inside a listener', () => {
    const engine = new SimulationEngine(steps);
    const second = vi.fn();
    const unsubscribeSecond = engine.subscribe(second);
    engine.subscribe(() => unsubscribeSecond());
    second.mockClear();

    engine.next();
    expect(second).not.toHaveBeenCalled();
    expect(engine.index).toBe(1);
  });
});

describe('SimulationEngine validation', () => {
  it('rejects an empty step list', () => {
    expect(() => new SimulationEngine([])).toThrow(/at least one step/);
  });

  it('rejects missing and duplicate ids', () => {
    expect(
      () => new SimulationEngine([{ ...steps[0]!, id: '  ' }]),
    ).toThrow(/non-empty id/);

    expect(
      () => new SimulationEngine([steps[0]!, { ...steps[1]!, id: 'first' }]),
    ).toThrow(/Duplicate simulation step id/);
  });

  it('rejects invalid initial indexes', () => {
    expect(() => new SimulationEngine(steps, { initialIndex: -1 })).toThrow(RangeError);
    expect(() => new SimulationEngine(steps, { initialIndex: 3 })).toThrow(RangeError);
    expect(() => new SimulationEngine(steps, { initialIndex: 1.5 })).toThrow(RangeError);
  });
});

describe('estimateReadingTime', () => {
  it('returns at least one minute', () => {
    expect(estimateReadingTime([steps[0]!])).toBe(1);
    expect(estimateReadingTime([])).toBe(1);
  });

  it('counts titles, descriptions, and takeaways across steps', () => {
    const longStep: SimulationStep = {
      id: 'long',
      title: 'One two three',
      description: Array.from({ length: 50 }, () => 'word').join(' '),
      takeaways: ['four five', 'six'],
      formulas: [{ latex: 'x = 1' }],
      stateConfig: {},
    };
    // 3 + 50 + 2 + 1 = 56 words -> ceil(56 / 20) = 3 with 20 wpm
    expect(estimateReadingTime([longStep], 20)).toBe(3);
  });

  it('rejects a non-positive reading speed', () => {
    expect(() => estimateReadingTime(steps, 0)).toThrow(RangeError);
  });
});
