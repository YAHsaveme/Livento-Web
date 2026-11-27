import { Fragment, type ReactNode } from "react";
import { sortByZ, toCss, type StageLayer } from "./stageLayout";

export type StageItem = StageLayer & { id: string };

// Full-frame media and placed objects share the stage's stacking context. Items with a StageObject
// get a positioned wrapper. Full-frame media without one use their own positioning and z-index.
export function StageCanvas<T extends StageItem>({
  items,
  renderItem,
}: {
  items: readonly T[];
  renderItem: (item: T) => ReactNode;
}) {
  return (
    <div className="livento-stage-canvas">
      {sortByZ(items).map((item) =>
        item.object ? (
          <div
            key={item.id}
            className="livento-stage-object"
            data-stage-id={item.id}
            data-stage-kind={item.kind}
            style={toCss(item.object, item.kind)}
          >
            {renderItem(item)}
          </div>
        ) : (
          <Fragment key={item.id}>{renderItem(item)}</Fragment>
        ),
      )}
    </div>
  );
}
