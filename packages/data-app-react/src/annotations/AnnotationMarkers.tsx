import { Kbd } from '../ui/Kbd.tsx';
import {
  anchorPosition,
  type AnnotationPoint,
  type AnnotationRect,
} from './annotation-targets.ts';

export type AnnotationPin = {
  id: string;
  number: number;
  anchor: AnnotationPoint;
  rect: AnnotationRect;
};

type AnnotationMarkersProps = {
  outline?: AnnotationRect;
  rounded: boolean;
  pins: AnnotationPin[];
  pinsVisible: boolean;
  disabled: boolean;
  showHint: boolean;
  hasDuplicateIds: boolean;
  onOpenAnnotation: (id: string) => void;
};

export function AnnotationMarkers({
  outline,
  rounded,
  pins,
  pinsVisible,
  disabled,
  showHint,
  hasDuplicateIds,
  onOpenAnnotation,
}: AnnotationMarkersProps) {
  return (
    <>
      {outline && pinsVisible && (
        <div
          aria-hidden
          data-annotation-ui
          data-widget={rounded || undefined}
          className="altertable-annotation-outline"
          style={{
            left: outline.x,
            top: outline.y,
            width: outline.width,
            height: outline.height,
          }}
        />
      )}
      {pinsVisible &&
        pins.map(pin => {
          const { x, y } = anchorPosition(pin.rect, pin.anchor);
          return (
            <button
              data-atbl-focus="ring"
              data-atbl-control="action"
              type="button"
              data-annotation-ui
              key={pin.id}
              disabled={disabled}
              onClick={() => onOpenAnnotation(pin.id)}
              className="altertable-annotation-pin"
              aria-label={`Annotation ${pin.number}`}
              style={{ left: x - 12, top: y - 12 }}
            >
              {pin.number}
            </button>
          );
        })}
      {showHint && (
        <output data-annotation-ui className="altertable-annotation-hint">
          {hasDuplicateIds ? (
            'Some items cannot be annotated.'
          ) : (
            <>
              Point at an item or drag to select <Kbd>Esc</Kbd> to exit
            </>
          )}
        </output>
      )}
    </>
  );
}
