import type { AdmissionSource } from "../admission/admission";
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
  admission: AdmissionSource;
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
  admission,
  actions,
  bedActions,
  onAdmit,
  onClose,
}: Readonly<Props>) {
  const { bed, room } = placed;
  const progress = bedActions.progressOf(bed.id);
  // The map and the cleanings are read together, but a change may come between them.
  const task = tasks?.find(({ bedId, state }) => bedId === bed.id && state === bed.state) ?? null;
  const target: Target = { bedId: bed.id, floorId, name: bedInText(room.name, bed.name), state: bed.state };

  function choose(kind: Kind) {
    if (kind === "unblock") bedActions.ask(target, { kind, bedId: bed.id });
    else if (kind === "block") bedActions.write(target, { kind, bedId: bed.id });
    else if (task && kind === "release") bedActions.ask(target, { kind, taskId: task.id });
    else if (task && kind === "reject") bedActions.write(target, { kind, taskId: task.id });
  }

  return (
    <>
      <BedDetail placed={placed} task={task} now={readAt} admission={admission} actions={actions} onClose={onClose} />
      <BedActions
        key={bed.id}
        name={target.name}
        state={bed.state}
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
  const { form, draft, target } = progress;
  return (
    <ActionDialog
      form={form}
      draft={draft}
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
