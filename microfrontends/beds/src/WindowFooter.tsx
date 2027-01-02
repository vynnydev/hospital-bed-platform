import { AlertIcon } from "./AlertIcon";

interface Props {
  problem: string | null;
  isBusy: boolean;
  /** Null when there is nothing to confirm. */
  action: string | null;
  onBack: () => void;
}

/** The end of every window: what is missing, the way back and the button that sends the form. */
export const WindowFooter = ({ problem, isBusy, action, onBack }: Readonly<Props>) => (
  <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-wall px-6 py-4 max-sm:px-4">
    <p role="alert" className="flex flex-1 basis-48 items-start gap-2 empty:hidden max-sm:basis-full">
      {problem && (
        <>
          <AlertIcon />
          {problem}
        </>
      )}
    </p>
    <button
      type="button"
      aria-disabled={isBusy}
      onClick={() => !isBusy && onBack()}
      className="focus-ring min-h-11 cursor-pointer rounded-full bg-raised px-5 aria-disabled:opacity-60 max-sm:grow max-sm:px-4"
    >
      Voltar ao mapa
    </button>
    {action && (
      <button
        type="submit"
        aria-disabled={isBusy}
        className="focus-ring min-h-11 cursor-pointer rounded-full bg-content px-5 text-page aria-disabled:opacity-60 max-sm:grow max-sm:px-4"
      >
        {action}
      </button>
    )}
  </footer>
);
