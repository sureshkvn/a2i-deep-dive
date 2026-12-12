import { useEffect, useState } from 'react';
import { A2uiSurface, type ReactCatalogComponent } from '@a2ui/react';
import type { MessageProcessor, SurfaceModel } from '@a2ui/web_core/v1_0';

/**
 * Renders every live A2UI surface. Rendering of individual components is
 * delegated to @a2ui/react's version-agnostic <A2uiSurface>, which resolves
 * bindings and checks through @a2ui/web_core and calls our catalog's React
 * implementations.
 */
export function SurfaceHost({ processor }: { processor: MessageProcessor<ReactCatalogComponent> }) {
  const [surfaces, setSurfaces] = useState<SurfaceModel<ReactCatalogComponent>[]>(() => [
    ...processor.model.surfacesMap.values(),
  ]);

  useEffect(() => {
    const sync = () => setSurfaces([...processor.model.surfacesMap.values()]);
    const created = processor.model.onSurfaceCreated.subscribe(sync);
    const deleted = processor.model.onSurfaceDeleted.subscribe(sync);
    sync();
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [processor]);

  if (!surfaces.length) return <p className="cp-empty">Waiting for the profile…</p>;
  return (
    <>
      {surfaces.map((s) => (
        <div key={s.id} className="cp-surface" data-surface={s.id}>
          <A2uiSurface surface={s} />
        </div>
      ))}
    </>
  );
}
