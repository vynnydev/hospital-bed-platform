import { AlertIcon } from "../../AlertIcon";

import type { Option } from "./admission";
import { explain, REFUSALS, WARNINGS } from "./labels";

/** Only the chosen option has the field. */
export const REASON_ID = "admission-reason";

/** The limit of the service. */
const REASON_LENGTH = 500;

interface Props {
  option: Option;
  title: string;
  description: string;
  note: string | null;
  isChosen: boolean;
  onChoose: () => void;
  reason: string;
  onReason: (text: string) => void;
}

/** A patient or a bed. The warnings open inside the chosen one, with the field for the reason. */
export function OptionCard({
  option,
  title,
  description,
  note,
  isChosen,
  onChoose,
  reason,
  onReason,
}: Readonly<Props>) {
  const { refusal, warnings } = option.check;
  return (
    <div className="rounded-2xl has-checked:bg-raised has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-content">
      <label className="grid cursor-pointer grid-cols-[1.25rem_minmax(0,1fr)_auto] gap-x-3 px-4 py-3 has-disabled:cursor-default max-sm:grid-cols-[1.25rem_minmax(0,1fr)]">
        <input
          type="radio"
          name="admission-option"
          checked={isChosen}
          disabled={refusal !== null}
          onChange={onChoose}
          className="mt-1 size-4.5 accent-content outline-none"
        />
        <span>
          <span className="block font-medium">{title}</span>
          <span className="block text-sm text-muted">{description}</span>
          {refusal && <span className="block text-sm">{REFUSALS[refusal]}</span>}
          {!isChosen && warnings.length > 0 && (
            <span className="mt-1 flex gap-1.5 text-sm">
              <AlertIcon />
              Alerta: {warnings.map((warning) => WARNINGS[warning].toLowerCase()).join(" e ")}
            </span>
          )}
        </span>
        {note && <span className="text-sm text-muted max-sm:col-start-2">{note}</span>}
      </label>
      {isChosen && (
        <div className="px-4 pb-4 pl-12">
          <div role="status">
            {warnings.length === 0 ? (
              <p className="text-sm">Sem alerta.</p>
            ) : (
              <ul className="grid gap-2">
                {warnings.map((warning) => (
                  <li key={warning} className="flex gap-2">
                    <AlertIcon />
                    <span>
                      <strong className="font-medium">Alerta. {WARNINGS[warning]}:</strong>{" "}
                      {explain(warning, option)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          {warnings.length > 0 && (
            <div className="mt-3">
              <label htmlFor={REASON_ID}>Por que seguir mesmo assim? (obrigatório)</label>
              <textarea
                id={REASON_ID}
                rows={2}
                maxLength={REASON_LENGTH}
                required
                aria-describedby="admission-reason-note"
                value={reason}
                onChange={(event) => onReason(event.target.value)}
                className="focus-ring mt-1 w-full rounded-xl border border-muted bg-surface px-3 py-2"
              />
              <p id="admission-reason-note" className="text-sm">
                Fica registrada com a internação. Não escreva dados pessoais nem de saúde.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
