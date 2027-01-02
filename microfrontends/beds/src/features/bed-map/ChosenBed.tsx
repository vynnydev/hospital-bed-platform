import type { Answer } from "../../use-answer";
import type { Occupant } from "../admission/admission";
import { ActionDialog } from "../bed-actions/ActionDialog";
import type { BedActionsSource, Kind, Target } from "../bed-actions/bed-actions";
import { BedActions } from "../bed-actions/BedActions";
import type { useBedActions } from "../bed-actions/use-bed-actions";

import type { PlacedBed } from "./bed-map";
import { BedDetail } from "./BedDetail";
import { bedInText, bedLabel } from "./labels";
import type { MapRead } from "./use-map";

interface Props {
  placed: PlacedBed;
  floorId: string;
  map: MapRead;
  occupant: Answer<Occupant | null> | null;
  actions: BedActionsSource;
  bedActions: ReturnType<typeof useBedActions>;
  onAdmit: () => void;
  onClose: () => void;
}

/** One bed, with its actions. */
export function ChosenBed({
  placed,
  floorId,
  map: { tasks, readAt },
  occupant,
  actions,
  bedActions,
  onAdmit,
  onClose,
}: Readonly<Props>) {
  const { bed, room } = placed;
  const progress = bedActions.progressOf(bed.id);
  // The map and the cleanings are read together, but a change may come between them.
  const task = tasks?.find(({ bedId, state }) => bedId === bed.id && state === bed.state) ?? null;
  const stay = occupant?.status === "ready" ? occupant.data : null;
  const target: Target = { bedId: bed.id, floorId, name: bedInText(room.name, bed.name), state: bed.state, stay };

  function choose(kind: Kind) {
    if (stay && kind === "order") bedActions.ask(target, { kind, admissionId: stay.admissionId });
    else if (stay && (kind === "plan" || kind === "cancel" || kind === "depart")) {
      bedActions.write(target, { kind, stay });
    } else if (kind === "unblock") bedActions.ask(target, { kind, bedId: bed.id });
    else if (kind === "block") bedActions.write(target, { kind, bedId: bed.id });
    else if (task && kind === "release") bedActions.ask(target, { kind, taskId: task.id });
    else if (task && kind === "reject") bedActions.write(target, { kind, taskId: task.id });
  }

  return (
    <>
      <BedDetail placed={placed} task={task} now={readAt} occupant={occupant} actions={actions} onClose={onClose} />
      <BedActions
        key={bed.id}
        state={bed.state}
        stay={stay}
        hasTask={task !== null}
        progress={progress}
        onAdmit={onAdmit}
        onChoose={choose}
        onCancel={() => bedActions.dismiss(bed.id)}
        onConfirm={(asked) => void bedActions.confirm(asked)}
        onCheck={(unanswered) => void bedActions.checkAgain(unanswered)}
      />
    </>
  );
}

/** The window of the actions that need a reason, when it is open. */
export function ActionWindow({ placed, actions, bedActions }: Readonly<Pick<Props, "placed" | "actions" | "bedActions">>) {
  const { bed, room, department } = placed;
  const progress = bedActions.progressOf(bed.id);
  if (progress?.phase !== "writing") return null;
  const { form, lost, target } = progress;
  return (
    <ActionDialog
      form={form}
      lost={lost}
      title={bedLabel(room.name, bed.name)}
      state={target.state}
      departmentName={department.name}
      send={actions.send}
      onClose={(result) => {
        if (result) void bedActions.settle(result.command, target, result.sent);
        else bedActions.dismiss(bed.id);
      }}
    />
  );
}
