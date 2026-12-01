"use client";

import Link from "next/link";
import { BridgeDataSourceToggle } from "@/src/features/bridge-state/components/bridge-data-source-toggle";
import { DeviceScreenCard } from "@/src/features/device-screen/components/device-screen-card";

export default function DeviceUiPage() {
  return (
    <div className="p-4 pb-4 pt-20">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h3 className="text-lg font-semibold">Device UI</h3>

        <Link className="rounded border px-3 py-2" href="/admin/dashboard">
          Back to dashboard
        </Link>
      </div>

      <div style={{ maxWidth: "768px" }}>
        <BridgeDataSourceToggle />
        <br />
        <DeviceScreenCard />
      </div>
    </div>
  );
}
