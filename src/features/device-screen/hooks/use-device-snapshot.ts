import { useEffect, useState } from "react";

import { deviceScreenService } from "../device-screen.service";
import { DeviceSnapshot } from "../device-screen.types";
import { toError } from "@/src/lib/errors";
import { useBridgeDataSource } from "../../bridge-state/hooks/use-bridge-data-source";

/** The most recently seen edge device: telemetry, screen fields and whether a boat is crossing. */
export const useDeviceSnapshot = () => {
    const source = useBridgeDataSource();

    const [data, setData] = useState<DeviceSnapshot | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<Error | null>(null);

    const [prevSource, setPrevSource] = useState(source);

    if (source !== prevSource) {
        setPrevSource(source);
        setLoading(true);
        setData(null);
        setError(null);
    }

    useEffect(() => {
        const unsubscribe = deviceScreenService.subscribeToDeviceSnapshot(
            (snapshot) => {
                setData(snapshot);
                setLoading(false);
                setError(null);
            },
            (err) => {
                setError(toError(err, "Device fetch error."));
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, [source]);

    return { data, loading, error };
};
