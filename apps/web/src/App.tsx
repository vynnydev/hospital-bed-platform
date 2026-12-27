import { Brand } from "@/components/Brand";
import { product } from "@/config/product";
import type { SystemStatus } from "@/features/system-status/system-status";
import { SystemStatusCard } from "@/features/system-status/SystemStatusCard";

export function App({ systemStatus }: { systemStatus: SystemStatus }) {
  return (
    <div className="min-h-screen bg-page text-content">
      <header className="bg-linear-to-b from-band-from from-68% to-band-to xl:bg-linear-to-r xl:from-0% px-6 pt-8 pb-28 lg:px-14">
        <h1>
          <Brand />
        </h1>
        <p className="mt-2">{product.description}</p>
      </header>
      <main className="-mt-10 px-6 pb-6 lg:px-14">
        <SystemStatusCard systemStatus={systemStatus} />
      </main>
    </div>
  );
}
