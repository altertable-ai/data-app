import { useEffect, useId, useRef, useState, type ComponentRef } from 'react';

import { Kbd } from '../ui/Kbd.tsx';
import { isPlainKeyEvent } from '../ui/keyboard.ts';
import {
  annotationRoot,
  type AnnotationTargetElement,
  type AnnotationPoint,
  type AnnotationRect,
} from './annotation-targets.ts';

type AnnotationSelectionLayerProps = {
  scope: HTMLElement;
  targets: AnnotationTargetElement[];
  onHover: (target: AnnotationTargetElement | undefined) => void;
  onSelect: (
    target: AnnotationTargetElement,
    point?: AnnotationPoint,
    region?: AnnotationRect
  ) => void;
  disabled: boolean;
  editing: boolean;
};

/** Own pointer selection and keyboard focus while the app underneath is inert. */
export function AnnotationSelectionLayer({
  scope,
  targets,
  onHover,
  onSelect,
  disabled,
  editing,
}: AnnotationSelectionLayerProps) {
  const instructionsId = useId();
  const layer = useRef<ComponentRef<'button'>>(null);
  const start = useRef<AnnotationPoint | undefined>(undefined);
  const keyboardEnd = useRef<AnnotationPoint | undefined>(undefined);
  const [region, setRegion] = useState<AnnotationRect>();
  // An ID, because the list changes as sections load.
  const [targetId, setTargetId] = useState<string>();
  const targetIndex = targets.findIndex(target => target.id === targetId);
  const current = targets[targetIndex];
  useEffect(() => {
    const previouslyFocused = document.activeElement;
    const app = scope.closest<HTMLElement>('.altertable-app-layout') ?? scope;
    const wasInert = app.inert;
    app.toggleAttribute('inert', true);
    layer.current?.focus({ preventScroll: true });
    return () => {
      app.toggleAttribute('inert', wasInert);
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      )
        previouslyFocused.focus({ preventScroll: true });
    };
  }, [scope]);
  useEffect(() => {
    if (!editing) layer.current?.focus({ preventScroll: true });
  }, [editing]);
  function targetAtPoint(point: AnnotationPoint) {
    let targetAtPointer: AnnotationTargetElement | undefined;
    let smallestArea = Infinity;
    for (const target of targets) {
      const rect = target.element.getBoundingClientRect();
      if (
        point.x < rect.left ||
        point.x > rect.right ||
        point.y < rect.top ||
        point.y > rect.bottom
      )
        continue;
      const area = rect.width * rect.height;
      if (area < smallestArea) {
        smallestArea = area;
        targetAtPointer = target;
      }
    }
    return targetAtPointer;
  }
  function areaBetween(point: AnnotationPoint): AnnotationRect | undefined {
    if (!start.current) return undefined;
    // A reserved scrollbar gutter is outside the captured body.
    const documentRect = annotationRoot(scope)?.element.getBoundingClientRect();
    const minX = Math.max(0, documentRect?.left ?? 0);
    const minY = Math.max(0, documentRect?.top ?? 0);
    const maxX = Math.min(
      window.innerWidth,
      document.documentElement.clientWidth,
      documentRect?.right ?? window.innerWidth
    );
    const maxY = Math.min(
      window.innerHeight,
      document.documentElement.clientHeight,
      documentRect?.bottom ?? window.innerHeight
    );
    const left = Math.min(
      maxX,
      Math.max(minX, Math.min(start.current.x, point.x))
    );
    const top = Math.min(
      maxY,
      Math.max(minY, Math.min(start.current.y, point.y))
    );
    const right = Math.max(
      minX,
      Math.min(maxX, Math.max(start.current.x, point.x))
    );
    const bottom = Math.max(
      minY,
      Math.min(maxY, Math.max(start.current.y, point.y))
    );
    return {
      x: left,
      y: top,
      width: Math.max(0, right - left),
      height: Math.max(0, bottom - top),
    };
  }
  function resetAreaSelection() {
    start.current = undefined;
    keyboardEnd.current = undefined;
    setRegion(undefined);
  }
  useEffect(() => {
    document.addEventListener('scroll', resetAreaSelection, true);
    return () =>
      document.removeEventListener('scroll', resetAreaSelection, true);
  }, []);
  function finishSelection(point: AnnotationPoint) {
    const area = areaBetween(point);
    resetAreaSelection();
    if (disabled) return;
    if (area && area.width >= 8 && area.height >= 8) {
      const root = annotationRoot(scope);
      if (root) onSelect(root, point, area);
    } else {
      const target = targetAtPoint(point);
      if (target) {
        setTargetId(target.id);
        onSelect(target, point);
      }
    }
  }
  return (
    <>
      <button
        data-atbl-focus="ring"
        data-atbl-control="action"
        type="button"
        ref={layer}
        data-annotation-ui
        data-selecting={Boolean(region) || undefined}
        data-editing={editing || undefined}
        className="altertable-annotation-selection-layer"
        aria-label="Annotation selection"
        aria-describedby={instructionsId}
        aria-disabled={disabled || editing || undefined}
        tabIndex={disabled || editing ? -1 : 0}
        onKeyDown={event => {
          if (!isPlainKeyEvent(event.nativeEvent, { allowShift: true })) return;
          if (event.key === 'Escape' && start.current) {
            event.preventDefault();
            event.stopPropagation();
            resetAreaSelection();
            return;
          }
          if (disabled || editing) return;
          if (event.key === 'PageDown' || event.key === 'PageUp') {
            event.preventDefault();
            resetAreaSelection();
            window.scrollBy({
              top:
                window.innerHeight * 0.8 * (event.key === 'PageDown' ? 1 : -1),
            });
            return;
          }
          if (event.key === 'Enter' && event.shiftKey && !keyboardEnd.current) {
            event.preventDefault();
            start.current = { x: 20, y: 20 };
            keyboardEnd.current = {
              x: start.current.x + 100,
              y: start.current.y + 80,
            };
            setRegion(areaBetween(keyboardEnd.current));
            onHover(undefined);
            return;
          }
          if (keyboardEnd.current) {
            if (event.key === 'Enter') {
              event.preventDefault();
              finishSelection(keyboardEnd.current);
            } else if (event.key.startsWith('Arrow')) {
              event.preventDefault();
              const movement = {
                x:
                  event.key === 'ArrowRight'
                    ? 10
                    : event.key === 'ArrowLeft'
                      ? -10
                      : 0,
                y:
                  event.key === 'ArrowDown'
                    ? 10
                    : event.key === 'ArrowUp'
                      ? -10
                      : 0,
              };
              keyboardEnd.current = {
                x: keyboardEnd.current.x + movement.x,
                y: keyboardEnd.current.y + movement.y,
              };
              if (event.shiftKey && start.current)
                start.current = {
                  x: start.current.x + movement.x,
                  y: start.current.y + movement.y,
                };
              setRegion(areaBetween(keyboardEnd.current));
            }
            return;
          }
          if (
            [
              'ArrowRight',
              'ArrowLeft',
              'ArrowDown',
              'ArrowUp',
              'Home',
              'End',
            ].includes(event.key)
          ) {
            event.preventDefault();
            if (!targets.length) return;
            const direction = ['ArrowLeft', 'ArrowUp'].includes(event.key)
              ? -1
              : 1;
            let next: number;
            if (event.key === 'Home') next = 0;
            else if (event.key === 'End') next = targets.length - 1;
            else if (targetIndex < 0)
              next = direction < 0 ? targets.length - 1 : 0;
            else
              next =
                (targetIndex + direction + targets.length) % targets.length;
            const target = targets[next];
            setTargetId(target?.id);
            target?.element.scrollIntoView({ block: 'nearest' });
            onHover(target);
          } else if ((event.key === 'Enter' || event.key === ' ') && current) {
            event.preventDefault();
            // Content that loaded since may have pushed it off screen, where
            // it cannot be captured.
            current.element.scrollIntoView({ block: 'nearest' });
            onSelect(current);
          }
        }}
        onPointerDown={event => {
          if (disabled || editing) {
            if (event.pointerType !== 'touch') event.preventDefault();
            return;
          }
          if (event.button !== 0) return;
          if (event.pointerType !== 'touch') event.preventDefault();
          layer.current?.focus({ preventScroll: true });
          keyboardEnd.current = undefined;
          start.current = { x: event.clientX, y: event.clientY };
          setRegion({ ...start.current, width: 0, height: 0 });
          if (event.pointerType !== 'touch')
            event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (disabled || editing) return;
          const point = { x: event.clientX, y: event.clientY };
          if (!start.current) {
            const target = targetAtPoint(point);
            setTargetId(target?.id);
            onHover(target);
            return;
          }
          setRegion(areaBetween(point));
        }}
        onPointerUp={event => {
          if (disabled || editing) return;
          const point = { x: event.clientX, y: event.clientY };
          if (!start.current) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId))
            event.currentTarget.releasePointerCapture(event.pointerId);
          finishSelection(point);
        }}
        onPointerCancel={resetAreaSelection}
      />
      <span id={instructionsId} className="altertable-sr-only">
        Click an item or drag with a mouse or pen to select an area. Scroll or
        use Page Up/Down to move through the app. Use arrow keys to choose an
        item and <Kbd>Enter</Kbd> to annotate it. <Kbd>Shift+Enter</Kbd> starts
        a custom area; arrows resize it, Shift+arrows move it, and{' '}
        <Kbd>Enter</Kbd> confirms. <Kbd>Esc</Kbd> cancels an area, closes the
        editor, then exits annotation mode.
      </span>
      <output
        className="altertable-sr-only"
        aria-live="polite"
        aria-atomic="true"
      >
        {region
          ? `Selected area ${Math.round(region.width)} by ${Math.round(region.height)} pixels.`
          : current
            ? `${current.label}, ${targetIndex + 1} of ${targets.length}`
            : 'Annotation mode'}
      </output>
      {region && (
        <div
          data-annotation-ui
          aria-hidden
          className="altertable-annotation-outline"
          style={{
            left: region.x,
            top: region.y,
            width: region.width,
            height: region.height,
          }}
        />
      )}
    </>
  );
}
