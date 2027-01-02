import type { BedState } from "../bed-map/bed-map";

import type { BlockReason } from "./bed-actions";
import { admissionDay, dayText, DEPARTURES } from "./discharge-labels";
import { type Choice, type Draft, FIELDS, type Form } from "./form";
import { BLOCK_EFFECTS, REASONS } from "./labels";

/** The limit of the service. */
const NOTE_LENGTH = 500;

interface Props {
  form: Form;
  draft: Draft;
  state: BedState;
  onChange: (change: Partial<Draft>) => void;
}

/** The fields of each action, with what it does to the bed or to the admission. */
export function Fields({ form, draft, state, onChange }: Readonly<Props>) {
  const note = (label: string, isRequired: boolean) => (
    <Note label={label} isRequired={isRequired} value={draft.note} onChange={(text) => onChange({ note: text })} />
  );
  const choices = (legend: string, options: Option[]) => (
    <Choices
      legend={legend}
      options={options}
      chosen={draft.choice}
      onChoose={(choice) => onChange({ choice })}
    />
  );
  switch (form.kind) {
    case "block":
      return (
        <>
          <p className="mb-4">{BLOCK_EFFECTS[state]}</p>
          {choices(
            "Por que bloquear?",
            (Object.keys(REASONS) as BlockReason[]).map((value) => ({ value, label: REASONS[value] })),
          )}
          {note("Detalhe", draft.choice === "other")}
        </>
      );
    case "reject":
      return (
        <>
          <p className="mb-4">O leito volta para a fila, e a equipe de limpeza lê o motivo.</p>
          {note("O que precisa ser refeito?", true)}
        </>
      );
    case "cancel":
      return (
        <>
          <p className="mb-4">O paciente continua no leito, e a internação volta a ficar ativa.</p>
          {note("Por que cancelar a alta?", true)}
        </>
      );
    case "depart":
      return (
        <>
          {choices("Qual foi o motivo da saída?", departuresFor(form.stay.dischargeOrderedAt !== null))}
          <p className="text-muted">
            O leito vai para a fila de limpeza. A equipe de limpeza não vê o paciente nem o motivo.
          </p>
        </>
      );
    case "plan": {
      const expected = form.stay.expectedDischargeDate;
      return (
        <>
          {expected && choices(`Alta prevista: ${dayText(expected)}`, PLANS)}
          {draft.choice !== "remove" && (
            <ExpectedDay
              label={expected ? "Nova data" : "Data prevista"}
              first={admissionDay(form.stay.admittedAt)}
              value={draft.date}
              onChange={(date) => onChange({ date })}
            />
          )}
        </>
      );
    }
  }
}

interface Option {
  value: Choice;
  label: string;
  hint?: string;
  isOff?: boolean;
}

const PLANS: Option[] = [
  { value: "change", label: "Mudar a data" },
  { value: "remove", label: "Tirar a data", hint: "A internação fica sem previsão" },
];

const departuresFor = (isOrdered: boolean): Option[] =>
  (Object.keys(DEPARTURES) as (keyof typeof DEPARTURES)[]).map((value) =>
    value === "discharge" && !isOrdered
      ? { value, label: DEPARTURES[value].label, hint: "Só depois de registrar a alta", isOff: true }
      : { value, ...DEPARTURES[value] },
  );

interface ChoicesProps {
  legend: string;
  options: Option[];
  chosen: Choice | null;
  onChoose: (choice: Choice) => void;
}

function Choices({ legend, options, chosen, onChoose }: Readonly<ChoicesProps>) {
  const first = options.find(({ isOff }) => !isOff);
  return (
    <fieldset className="mb-4">
      <legend className="mb-1 font-medium">{legend}</legend>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-11 cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 has-checked:bg-raised has-disabled:cursor-default has-disabled:text-muted has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-content"
        >
          <input
            id={option === first ? FIELDS.choice : undefined}
            type="radio"
            name="action-choice"
            disabled={option.isOff}
            checked={option.value === chosen}
            onChange={() => onChoose(option.value)}
            className="size-4.5 shrink-0 accent-content outline-none"
          />
          <span>
            {option.label}
            {option.hint && <span className="block text-sm text-muted">{option.hint}</span>}
          </span>
        </label>
      ))}
    </fieldset>
  );
}

interface FieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
}

const Note = ({ label, isRequired, value, onChange }: Readonly<FieldProps & { isRequired: boolean }>) => (
  <>
    <label htmlFor={FIELDS.note} className="font-medium">
      {label} {isRequired ? "(obrigatório)" : "(opcional)"}
    </label>
    <textarea
      id={FIELDS.note}
      rows={3}
      maxLength={NOTE_LENGTH}
      required={isRequired}
      aria-describedby="action-note-help"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${FIELD} w-full py-2`}
    />
    <p id="action-note-help" className="text-sm text-muted">
      Não escreva dado pessoal nem de saúde. {value.length} de {NOTE_LENGTH} caracteres.
    </p>
  </>
);

const ExpectedDay = ({ label, first, value, onChange }: Readonly<FieldProps & { first: string }>) => (
  <>
    <label htmlFor={FIELDS.date} className="block font-medium">
      {label}
    </label>
    <input
      id={FIELDS.date}
      type="date"
      min={first}
      // Without it, the browser accepts years with six digits.
      max="9999-12-31"
      aria-describedby="action-date-help"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={`${FIELD} min-h-11`}
    />
    <p id="action-date-help" className="mt-1 text-sm text-muted">
      É uma previsão, sempre opcional. Não registra a alta.
    </p>
  </>
);

const FIELD = "focus-ring mt-1 rounded-xl border border-muted bg-surface px-3";
