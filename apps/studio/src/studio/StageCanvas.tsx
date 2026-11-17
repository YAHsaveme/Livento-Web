import type { ReactNode } from "react";
import { sortByZ, toCss, type StageObject, type StageObjectKind } from "./stageLayout";

export type StageItem = { id: string; kind: StageObjectKind; object: StageObject };

// Absolutely places each item on the frame by its StageObject. The wrapper has no z-index of its
// own, so item z values stack against the rest of the stage instead of inside a private context.
export function StageCanvas<T extends StageItem>({
  items,
  renderItem,
}: {
  items: readonly T[];
  renderItem: (item: T) => ReactNode;
}) {
  return (
    <div className="livento-stage-canvas">
      {sortByZ(items).map((item) => (
        <div
          key={item.id}
          className="livento-stage-object"
          data-stage-id={item.id}
          data-stage-kind={item.kind}
          style={toCss(item.object, item.kind)}
        >
          {renderItem(item)}
        </div>
      ))}
    </div>
  );
}
