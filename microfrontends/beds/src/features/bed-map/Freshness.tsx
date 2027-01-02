import { useState } from "react";

import { AlertIcon } from "../../AlertIcon";

import type { MapRead } from "./use-map";

/** How old the map is, and the button that reads it again. It stays the same element, so it keeps the focus. */
export function Freshness({ map, onRead }: Readonly<{ map: MapRead; onRead: () => void }>) {
  // Each answer is a new object, also when nothing changed: while it is the same, the new one did not come.
  const [replaced, setReplaced] = useState<MapRead | null>(null);
  const isReading = replaced === map;
  const time = map.readAt.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const action = map.isOld ? "Tentar de novo" : "Atualizar";
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
      <p role="alert" className="flex gap-2 text-content empty:hidden">
        {map.isOld && (
          <>
            <AlertIcon />
            Não foi possível atualizar. Os dados são das {time}.
          </>
        )}
      </p>
      {!map.isOld && <p>Atualizado às {time}</p>}
      <button
        type="button"
        aria-disabled={isReading}
        onClick={() => {
          if (isReading) return;
          setReplaced(map);
          onRead();
        }}
        className="focus-ring min-h-11 cursor-pointer rounded-full bg-raised px-5 text-content aria-disabled:opacity-60"
      >
        {isReading ? "Atualizando…" : action}
      </button>
    </div>
  );
}
