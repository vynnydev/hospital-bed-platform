interface Props<Value> {
  label: string;
  options: { value: Value; name: string }[];
  chosen: Value;
  onChoose: (value: Value) => void;
}

/** One line of choices on the header. */
export function Choices<Value extends string | null>({
  label,
  options,
  chosen,
  onChoose,
}: Readonly<Props<Value>>) {
  return (
    <fieldset
      aria-label={label}
      className="flex flex-wrap items-center gap-1 rounded-card bg-band-control p-1"
    >
      <span aria-hidden="true" className="px-3 text-sm">
        {label}
      </span>
      {options.map(({ value, name }) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === chosen}
          onClick={() => onChoose(value)}
          className="min-h-10 cursor-pointer rounded-full px-4 text-sm hover:bg-band-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band aria-pressed:bg-on-band aria-pressed:font-medium aria-pressed:text-band-ink"
        >
          {name}
        </button>
      ))}
    </fieldset>
  );
}
