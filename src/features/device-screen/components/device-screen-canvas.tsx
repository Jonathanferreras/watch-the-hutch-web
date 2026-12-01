"use client";

import { useEffect, useRef } from "react";

import { type ScreenInput } from "../device-screen.scene-state";
import { PANEL, type Img } from "../screen-art/kit";
import { LiveScene, SCREEN_FPS } from "../screen-art/live-scene";

interface DeviceScreenCanvasProps {
    input: ScreenInput;
    reduceMotion: boolean;
    /** Start with the bridge already raised (the boat demo starts mid-opening). */
    raised?: boolean;
}

const RAISED_POSITIONS = ["opening", "open"];

/**
 * The Pi's round screen, drawn frame by frame from the same scene code at the same 8 fps.
 * With reduced motion it shows one still frame of the current state instead.
 */
export function DeviceScreenCanvas({ input, reduceMotion, raised = false }: DeviceScreenCanvasProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const latestInput = useRef(input);

    const stillInput = reduceMotion ? input : null;

    useEffect(() => {
        latestInput.current = input;
    }, [input]);

    useEffect(() => {
        const canvas = canvasRef.current;
        const context = canvas?.getContext("2d");

        if (!canvas || !context) return;

        const scene = new LiveScene();
        if (raised) scene.lift = 1;
        const image = context.createImageData(PANEL, PANEL);

        const paint = (frame: Img) => {
            const out = image.data;
            for (let k = 0; k < frame.px.length; k++) {
                const v = frame.px[k];
                out[k * 4] = (v >> 16) & 255;
                out[k * 4 + 1] = (v >> 8) & 255;
                out[k * 4 + 2] = v & 255;
                out[k * 4 + 3] = 255;
            }
            context.putImageData(image, 0, 0);
        };

        const draw = (current: ScreenInput) => {
            scene.tempUnit = current.temperatureUnit;
            paint(scene.frame(current.state, current.status, current.ageS, current.quietHours));
        };

        if (stillInput) {
            // reduced motion: one still frame, with the bridge already where it is going
            const position = String(stillInput.state?.bridge?.position ?? "unknown");
            scene.lift = RAISED_POSITIONS.includes(position) ? 1 : 0;
            draw(stillInput);
            return;
        }

        // the animation reads the latest input on every frame; a still frame is redrawn when it changes
        draw(latestInput.current);
        const intervalId = window.setInterval(() => draw(latestInput.current), 1000 / SCREEN_FPS);

        return () => window.clearInterval(intervalId);
    }, [raised, stillInput]);

    return (
        <canvas
            ref={canvasRef}
            width={PANEL}
            height={PANEL}
            aria-hidden="true"
            className="h-60 w-60 rounded-full bg-black shadow-lg ring-4 ring-zinc-800"
            style={{ imageRendering: "pixelated" }}
        />
    );
}
