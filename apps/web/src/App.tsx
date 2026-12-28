import { Brand } from "@/components/Brand";
import { ThemeToggle } from "@/components/ThemeToggle";
import { product } from "@/config/product";
import type { SystemStatus } from "@/features/system-status/system-status";
import { SystemStatusCard } from "@/features/system-status/SystemStatusCard";

export function App({ systemStatus }: { systemStatus: SystemStatus }) {
  return (
    <>
      <header className="bg-linear-to-b from-band-from from-80% to-band-to pt-6 pb-24 text-on-band xl:bg-linear-to-r xl:from-0%">
        <div className="mx-auto max-w-330 px-4 sm:px-8 lg:px-12">
          <div className="flex items-center justify-between gap-4">
            <h1>
              <Brand />
            </h1>
            <ThemeToggle />
          </div>
          <p className="mt-6 text-3xl font-light tracking-tight">{product.description}</p>
        </div>
      </header>
      <main className="mx-auto -mt-14 max-w-330 px-4 pb-8 sm:px-8 lg:px-12">
        <SystemStatusCard systemStatus={systemStatus} />
      </main>
    </>
  );
}
