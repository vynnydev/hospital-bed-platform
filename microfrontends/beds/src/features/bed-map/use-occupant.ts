import { useCallback } from "react";

import { type Answer, useAnswer } from "../../use-answer";
import type { AdmissionSource, Occupant } from "../admission/admission";

import type { PlacedBed } from "./bed-map";

/** Who is in the chosen bed. Null when the bed is not occupied. The name appears only in the card, never on the map. */
export function useOccupant(
  { findOccupant }: Pick<AdmissionSource, "findOccupant">,
  placed: PlacedBed | null,
): Answer<Occupant | null> | null {
  const bedId = placed?.bed.state === "occupied" ? placed.bed.id : null;
  const answer = useAnswer(
    useCallback(() => (bedId ? findOccupant(bedId) : Promise.resolve(null)), [findOccupant, bedId]),
  );
  return bedId ? answer : null;
}
