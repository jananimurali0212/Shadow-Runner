import { useEffect, useRef, useCallback } from "react";
import { GameState } from "./types";
import { makeInitialState, update, handleInput } from "./engine";
import { render } from "./renderer";
import { CANVAS_WIDTH, CANVAS_HEIGHT } from "./constants";

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<GameState>(makeInitialState());
  const lastTimeRef = useRef<number>(0);
  const animRef = useRef<number>(0);
  const keysRef = useRef<Set<string>>(new Set());
  const keyHandledRef = useRef<Set<string>>(new Set());

  const loop = useCallback((timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (lastTimeRef.current === 0) lastTimeRef.current = timestamp;
    const rawDt = (timestamp - lastTimeRef.current) / 1000;
    const dt = Math.min(rawDt, 0.05); // cap at 50ms to prevent huge jumps
    lastTimeRef.current = timestamp;

    const keys = keysRef.current;
    const handled = keyHandledRef.current;

    // Space: start/restart (on keydown, not held)
    if (keys.has("Space") && !handled.has("Space")) {
      handled.add("Space");
      stateRef.current = handleInput(stateRef.current, "start");
    }

    if (stateRef.current.phase === "playing") {
      // Up/Down: lane switch (on keydown, not held)
      if (
        (keys.has("ArrowUp") || keys.has("KeyW")) &&
        !handled.has("up")
      ) {
        handled.add("up");
        stateRef.current = handleInput(stateRef.current, "up");
      }
      if (
        (keys.has("ArrowDown") || keys.has("KeyS")) &&
        !handled.has("down")
      ) {
        handled.add("down");
        stateRef.current = handleInput(stateRef.current, "down");
      }
    }

    stateRef.current = update(stateRef.current, dt);
    render(ctx, stateRef.current);

    animRef.current = requestAnimationFrame(loop);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      keysRef.current.add(e.code);
      // Prevent page scrolling
      if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      keyHandledRef.current.delete(e.code);
      if (e.code === "ArrowUp" || e.code === "KeyW") keyHandledRef.current.delete("up");
      if (e.code === "ArrowDown" || e.code === "KeyS") keyHandledRef.current.delete("down");
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    animRef.current = requestAnimationFrame(loop);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      cancelAnimationFrame(animRef.current);
    };
  }, [loop]);

  // Touch / click controls
  const handleTouchUp = useCallback(() => {
    if (stateRef.current.phase === "menu" || stateRef.current.phase === "dead") {
      stateRef.current = handleInput(stateRef.current, "start");
    } else {
      stateRef.current = handleInput(stateRef.current, "up");
    }
  }, []);

  const handleTouchDown = useCallback(() => {
    if (stateRef.current.phase === "playing") {
      stateRef.current = handleInput(stateRef.current, "down");
    }
  }, []);

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        background: "#020617",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
      }}
    >
      <canvas
        ref={canvasRef}
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        style={{
          display: "block",
          maxWidth: "100%",
          maxHeight: "100%",
          imageRendering: "crisp-edges",
          cursor: "none",
        }}
        tabIndex={0}
      />
      {/* Mobile touch controls */}
      <div
        style={{
          position: "fixed",
          bottom: 0,
          left: 0,
          right: 0,
          display: "flex",
          gap: 0,
          height: "100px",
          opacity: 0.001,
          pointerEvents: "auto",
        }}
      >
        <button
          style={{ flex: 1, background: "transparent", border: "none", cursor: "pointer" }}
          onTouchStart={(e) => { e.preventDefault(); handleTouchUp(); }}
          onClick={handleTouchUp}
          aria-label="Move up"
        />
        <button
          style={{ flex: 1, background: "transparent", border: "none", cursor: "pointer" }}
          onTouchStart={(e) => { e.preventDefault(); handleTouchDown(); }}
          onClick={handleTouchDown}
          aria-label="Move down"
        />
      </div>

      {/* Visible mobile buttons */}
      <div
        style={{
          position: "fixed",
          bottom: 16,
          left: "50%",
          transform: "translateX(-50%)",
          display: "flex",
          gap: 16,
          pointerEvents: "auto",
        }}
        className="mobile-controls"
      >
        <button
          onTouchStart={(e) => { e.preventDefault(); handleTouchUp(); }}
          onClick={handleTouchUp}
          style={{
            background: "rgba(0,229,255,0.15)",
            border: "1px solid rgba(0,229,255,0.4)",
            color: "#00e5ff",
            borderRadius: 12,
            padding: "12px 28px",
            fontSize: 20,
            fontFamily: "monospace",
            cursor: "pointer",
            backdropFilter: "blur(4px)",
            WebkitTapHighlightColor: "transparent",
            userSelect: "none",
          }}
        >
          ▲
        </button>
        <button
          onTouchStart={(e) => { e.preventDefault(); handleTouchDown(); }}
          onClick={handleTouchDown}
          style={{
            background: "rgba(0,229,255,0.15)",
            border: "1px solid rgba(0,229,255,0.4)",
            color: "#00e5ff",
            borderRadius: 12,
            padding: "12px 28px",
            fontSize: 20,
            fontFamily: "monospace",
            cursor: "pointer",
            backdropFilter: "blur(4px)",
            WebkitTapHighlightColor: "transparent",
            userSelect: "none",
          }}
        >
          ▼
        </button>
      </div>
    </div>
  );
}
