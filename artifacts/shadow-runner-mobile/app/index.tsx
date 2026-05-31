import React, { useEffect, useRef, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  Dimensions,
  PanResponder,
  Platform,
  TouchableOpacity,
  GestureResponderHandlers,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";

import {
  makeInitialState,
  makeDimensions,
  startGame,
  handleInput,
  update,
  CLONE_COLORS,
} from "@/game/engine";
import { GameState, GameDimensions } from "@/game/types";

const CHAR_W_RATIO = 0.034;
const CHAR_H_RATIO = 0.095;

// Obstacle types styling
const OBS_COLORS: Record<string, string> = {
  block: "#cc2222",
  spike: "#bb1111",
  bar: "#aa1111",
};

function useGameDimensions(insets: ReturnType<typeof useSafeAreaInsets>) {
  const [dims, setDims] = useState<GameDimensions>(() => {
    const { width: W, height: H } = Dimensions.get("window");
    const gW = Platform.OS === "web" ? W : W - insets.left - insets.right;
    const gH = Platform.OS === "web" ? H - 67 - 34 : H - insets.top - insets.bottom;
    return makeDimensions(gW, gH);
  });

  useEffect(() => {
    const sub = Dimensions.addEventListener("change", ({ window }) => {
      const { width: W, height: H } = window;
      const gW = Platform.OS === "web" ? W : W - insets.left - insets.right;
      const gH = Platform.OS === "web" ? H - 67 - 34 : H - insets.top - insets.bottom;
      setDims(makeDimensions(gW, gH));
    });
    return () => sub.remove();
  }, [insets]);

  return dims;
}

export default function GameScreen() {
  const insets = useSafeAreaInsets();
  const dims = useGameDimensions(insets);

  const stateRef = useRef<GameState>(makeInitialState(dims));
  const lastTimeRef = useRef<number>(0);
  const animRef = useRef<number>(0);
  const [tick, setTick] = useState(0);

  // Update dims in state when they change
  useEffect(() => {
    stateRef.current.dims = dims;
  }, [dims]);

  const doUp = useCallback(() => {
    stateRef.current = handleInput(stateRef.current, "up");
  }, []);

  const doDown = useCallback(() => {
    stateRef.current = handleInput(stateRef.current, "down");
  }, []);

  const doStart = useCallback(() => {
    stateRef.current = handleInput(stateRef.current, "start");
  }, []);

  // Swipe gesture handler
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dy) > 8,
      onPanResponderGrant: (evt) => {
        const gs = stateRef.current;
        if (gs.phase === "menu" || gs.phase === "dead") {
          stateRef.current = handleInput(gs, "start");
        }
      },
      onPanResponderRelease: (_, gestureState) => {
        if (Math.abs(gestureState.dy) < 8) return;
        if (gestureState.dy < -8) {
          stateRef.current = handleInput(stateRef.current, "up");
        } else if (gestureState.dy > 8) {
          stateRef.current = handleInput(stateRef.current, "down");
        }
      },
    })
  ).current;

  // Game loop
  useEffect(() => {
    const loop = (timestamp: number) => {
      if (lastTimeRef.current === 0) lastTimeRef.current = timestamp;
      const rawDt = (timestamp - lastTimeRef.current) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTimeRef.current = timestamp;

      stateRef.current = update(stateRef.current, dt);
      setTick((t) => (t + 1) & 0xffff);

      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  const gs = stateRef.current;
  const { W, H, lanes, playerX, charW, charH } = gs.dims;

  const leftInset = Platform.OS === "web" ? 0 : insets.left;
  const topInset = Platform.OS === "web" ? 67 : insets.top;

  const secs = Math.floor(gs.time / 1000);
  const mins = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  const nextClone = Math.ceil(
    (10000 - (gs.time - gs.lastCloneTime)) / 1000
  );

  // Speed progress 0–1
  const speedPct = Math.min(1, (gs.scrollSpeed - 280) / (720 - 280));

  return (
    <View style={[styles.root, { backgroundColor: "#020617" }]}>
      <StatusBar hidden />

      {/* Game area */}
      <View
        style={[
          styles.gameArea,
          { width: W, height: H, left: leftInset, top: topInset },
        ]}
        {...panResponder.panHandlers}
      >
        {/* Background starfield */}
        <BackgroundLayer dims={gs.dims} scrollX={gs.scrollX} tick={tick} />

        {/* Lane tracks */}
        {[0, 1, 2].map((lane) => {
          const ly = lanes[lane as 0 | 1 | 2];
          return (
            <View
              key={lane}
              style={[
                styles.laneTrack,
                {
                  top: ly + charH / 2,
                  width: W,
                  opacity: 0.18,
                  borderColor: lane === 1 ? "#38bdf8" : "#1d4ed8",
                },
              ]}
            />
          );
        })}

        {/* Obstacles */}
        {gs.obstacles.map((obs) => {
          const sx = obs.worldX - gs.scrollX;
          if (sx > W + 80 || sx + obs.width < -80) return null;
          const sy = lanes[obs.lane] - obs.height;
          return (
            <View
              key={obs.id}
              style={[
                styles.obstacle,
                {
                  left: sx,
                  top: sy,
                  width: obs.width,
                  height: obs.height,
                  backgroundColor: OBS_COLORS[obs.type],
                  borderRadius: obs.type === "spike" ? 2 : 5,
                  borderColor: "#ff4444",
                },
              ]}
            />
          );
        })}

        {/* Gems */}
        {gs.gemObjects.map((gem) => {
          if (gem.collected) return null;
          const sx = gem.worldX - gs.scrollX;
          if (sx > W + 60 || sx < -60) return null;
          const sy = lanes[gem.lane] - charH * 0.8;
          const gemSize = charW * 1.2;
          return (
            <View
              key={gem.id}
              style={[
                styles.gem,
                {
                  left: sx - gemSize / 2,
                  top: sy - gemSize / 2,
                  width: gemSize,
                  height: gemSize,
                  borderRadius: gemSize / 2,
                },
              ]}
            />
          );
        })}

        {/* Clones */}
        {gs.clones.map((clone) => (
          <View
            key={clone.id}
            style={[
              styles.character,
              {
                left: playerX - charW / 2,
                top: clone.y - charH,
                width: charW,
                height: charH,
                backgroundColor: clone.color,
                opacity: clone.alpha * 0.75,
                borderRadius: 4,
                shadowColor: clone.color,
                shadowRadius: 10,
                shadowOpacity: 0.9,
                elevation: 6,
              },
            ]}
          />
        ))}

        {/* Player */}
        {(gs.phase !== "dead" || gs.deathFlash > 5) && (
          <PlayerCharacter
            x={playerX}
            y={gs.playerY}
            charW={charW}
            charH={charH}
            tick={tick}
          />
        )}

        {/* Touch zones (invisible) — tap top/bottom to change lane */}
        {gs.phase === "playing" && (
          <>
            <TouchableOpacity
              activeOpacity={1}
              style={[styles.touchZone, { top: 0, height: H * 0.4 }]}
              onPress={doUp}
            />
            <TouchableOpacity
              activeOpacity={1}
              style={[styles.touchZone, { bottom: 0, height: H * 0.4 }]}
              onPress={doDown}
            />
          </>
        )}

        {/* Death flash overlay */}
        {gs.deathFlash > 0 && (
          <View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `rgba(200,20,20,${Math.min(0.6, gs.deathFlash * 0.04)})` },
            ]}
          />
        )}
      </View>

      {/* HUD */}
      {gs.phase !== "menu" && (
        <View
          style={[
            styles.hud,
            {
              top: topInset,
              left: leftInset,
              width: W,
            },
          ]}
          pointerEvents="none"
        >
          <View style={styles.hudLeft}>
            <Text style={styles.hudTime}>
              {mins}:{ss}
            </Text>
            <Text style={styles.hudClones}>
              ⬡ {gs.clones.length} clones
            </Text>
            {gs.phase === "playing" && (
              <Text style={styles.hudNext}>
                next: {Math.max(0, nextClone)}s
              </Text>
            )}
          </View>

          <View style={styles.hudCenter}>
            <Text style={styles.hudGems}>◆ {gs.gems}</Text>
          </View>

          <View style={styles.hudRight}>
            <Text style={styles.hudScore}>{Math.floor(gs.score)}</Text>
            <View style={styles.speedBar}>
              <View
                style={[
                  styles.speedFill,
                  {
                    width: `${speedPct * 100}%` as unknown as number,
                    backgroundColor: speedPct > 0.7 ? "#f87171" : speedPct > 0.4 ? "#fbbf24" : "#34d399",
                  },
                ]}
              />
            </View>
          </View>
        </View>
      )}

      {/* Menu overlay */}
      {gs.phase === "menu" && (
        <MenuOverlay
          bestScore={gs.bestScore}
          onStart={doStart}
          panHandlers={panResponder.panHandlers}
        />
      )}

      {/* Death overlay */}
      {gs.phase === "dead" && (
        <DeathOverlay
          state={gs}
          onRestart={doStart}
          panHandlers={panResponder.panHandlers}
        />
      )}
    </View>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────

function PlayerCharacter({
  x, y, charW, charH, tick,
}: {
  x: number; y: number; charW: number; charH: number; tick: number;
}) {
  return (
    <View
      style={{
        position: "absolute",
        left: x - charW / 2,
        top: y - charH,
        width: charW,
        height: charH,
        backgroundColor: "#00e5ff",
        borderRadius: 4,
        shadowColor: "#00e5ff",
        shadowRadius: 14,
        shadowOpacity: 1,
        elevation: 10,
      }}
    >
      {/* Eyes */}
      <View style={styles.eyeRow}>
        <View style={[styles.eye, { backgroundColor: "#020617" }]} />
        <View style={[styles.eye, { backgroundColor: "#020617" }]} />
      </View>
    </View>
  );
}

function BackgroundLayer({
  dims, scrollX, tick,
}: {
  dims: GameDimensions; scrollX: number; tick: number;
}) {
  const { W, H } = dims;
  const buildingData = useRef<Array<{ relX: number; w: number; h: number; color: string }>>(
    Array.from({ length: 18 }, (_, i) => ({
      relX: i * 110 + Math.floor(Math.random() * 60),
      w: 60 + Math.floor(Math.random() * 80),
      h: 50 + Math.floor(Math.random() * 120),
      color: ["#0a1628", "#091220", "#0d1f3c", "#071020"][i % 4],
    }))
  ).current;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {/* Buildings parallax */}
      {buildingData.map((b, i) => {
        const bx = ((b.relX - scrollX * 0.15) % (W * 2.5) + W * 2.5) % (W * 2.5) - 200;
        return (
          <View
            key={i}
            style={{
              position: "absolute",
              left: bx,
              bottom: 0,
              width: b.w,
              height: b.h,
              backgroundColor: b.color,
            }}
          />
        );
      })}
      {/* Ground glow */}
      <View
        style={{
          position: "absolute",
          bottom: 0,
          left: 0,
          right: 0,
          height: H * 0.1,
          backgroundColor: "#0c1a2e",
        }}
      />
      <View
        style={{
          position: "absolute",
          bottom: H * 0.1 - 2,
          left: 0,
          right: 0,
          height: 3,
          backgroundColor: "#38bdf8",
          opacity: 0.6,
        }}
      />
    </View>
  );
}

function MenuOverlay({
  bestScore, onStart, panHandlers,
}: {
  bestScore: number;
  onStart: () => void;
  panHandlers: GestureResponderHandlers;
}) {
  return (
    <View style={styles.overlayBg} {...panHandlers}>
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={onStart}
      >
        <View style={styles.menuContainer}>
          <Text style={styles.menuTitle}>SHADOW RUN</Text>
          <Text style={styles.menuSub}>Your past haunts you.</Text>
          <View style={styles.menuDivider} />
          <Text style={styles.menuInfo}>Every 10 seconds, a clone appears.</Text>
          <Text style={styles.menuInfo}>Survive as long as possible.</Text>
          <View style={styles.menuDivider} />
          <Text style={styles.menuControls}>Swipe or tap top/bottom to move</Text>
          <View style={styles.menuStartBtn}>
            <Text style={styles.menuStartText}>TAP TO START</Text>
          </View>
          {bestScore > 0 && (
            <Text style={styles.menuBest}>BEST: {Math.floor(bestScore)}</Text>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
}

function DeathOverlay({
  state, onRestart, panHandlers,
}: {
  state: GameState;
  onRestart: () => void;
  panHandlers: GestureResponderHandlers;
}) {
  const secs = Math.floor(state.time / 1000);
  const mins = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");

  return (
    <View style={styles.overlayBg} {...panHandlers}>
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={onRestart}
      >
        <View style={styles.deathContainer}>
          <Text style={styles.deathTitle}>YOU DIED</Text>
          <Text style={styles.deathScore}>{Math.floor(state.score)}</Text>
          <View style={styles.deathStats}>
            <StatItem label="Time" value={`${mins}:${ss}`} />
            <StatItem label="Clones" value={`${state.clones.length}`} />
            <StatItem label="Gems" value={`${state.gems}`} />
          </View>
          {state.score >= state.bestScore && state.score > 0 && (
            <Text style={styles.deathBest}>NEW BEST</Text>
          )}
          <View style={styles.deathRestartBtn}>
            <Text style={styles.deathRestartText}>TAP TO RETRY</Text>
          </View>
        </View>
      </TouchableOpacity>
    </View>
  );
}

function StatItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.statItem}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  gameArea: {
    position: "absolute",
    overflow: "hidden",
  },
  laneTrack: {
    position: "absolute",
    left: 0,
    height: 1,
    borderTopWidth: 1,
  },
  obstacle: {
    position: "absolute",
    borderWidth: 1.5,
  },
  gem: {
    position: "absolute",
    backgroundColor: "#fbbf24",
    shadowColor: "#fbbf24",
    shadowRadius: 12,
    shadowOpacity: 1,
    elevation: 8,
  },
  character: {
    position: "absolute",
  },
  touchZone: {
    position: "absolute",
    left: 0,
    right: 0,
  },
  eyeRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    paddingHorizontal: 4,
    paddingTop: 4,
  },
  eye: {
    width: 4,
    height: 5,
    borderRadius: 2,
  },
  hud: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "flex-start",
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 6,
    backgroundColor: "rgba(2,6,23,0.75)",
    zIndex: 10,
  },
  hudLeft: {
    flex: 1,
    alignItems: "flex-start",
  },
  hudCenter: {
    flex: 1,
    alignItems: "center",
  },
  hudRight: {
    flex: 1,
    alignItems: "flex-end",
  },
  hudTime: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#38bdf8",
    letterSpacing: 2,
  },
  hudClones: {
    fontFamily: "Inter_500Medium",
    fontSize: 11,
    color: "#a78bfa",
    marginTop: 1,
  },
  hudNext: {
    fontFamily: "Inter_400Regular",
    fontSize: 10,
    color: "#64748b",
  },
  hudGems: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fbbf24",
  },
  hudScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#34d399",
    letterSpacing: 1,
  },
  speedBar: {
    width: 60,
    height: 4,
    backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 2,
    marginTop: 3,
    overflow: "hidden",
  },
  speedFill: {
    height: "100%",
    borderRadius: 2,
  },
  overlayBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.78)",
    zIndex: 20,
    justifyContent: "center",
    alignItems: "center",
  },
  menuContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  menuTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 42,
    color: "#00e5ff",
    letterSpacing: 6,
    textShadowColor: "#00e5ff",
    textShadowRadius: 20,
    textShadowOffset: { width: 0, height: 0 },
  },
  menuSub: {
    fontFamily: "Inter_400Regular",
    fontSize: 14,
    color: "#94a3b8",
    marginTop: 6,
    letterSpacing: 1,
  },
  menuDivider: {
    height: 1,
    width: 120,
    backgroundColor: "rgba(56,189,248,0.2)",
    marginVertical: 14,
  },
  menuInfo: {
    fontFamily: "Inter_400Regular",
    fontSize: 12,
    color: "#64748b",
    textAlign: "center",
    marginBottom: 4,
    letterSpacing: 0.5,
  },
  menuControls: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#94a3b8",
    marginTop: 4,
    letterSpacing: 0.5,
  },
  menuStartBtn: {
    marginTop: 24,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: "#00e5ff",
    borderRadius: 8,
  },
  menuStartText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#00e5ff",
    letterSpacing: 3,
  },
  menuBest: {
    fontFamily: "Inter_500Medium",
    fontSize: 12,
    color: "#fbbf24",
    marginTop: 16,
    letterSpacing: 2,
  },
  deathContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 32,
  },
  deathTitle: {
    fontFamily: "Inter_700Bold",
    fontSize: 36,
    color: "#f87171",
    letterSpacing: 6,
    textShadowColor: "#f87171",
    textShadowRadius: 20,
    textShadowOffset: { width: 0, height: 0 },
  },
  deathScore: {
    fontFamily: "Inter_700Bold",
    fontSize: 52,
    color: "#34d399",
    letterSpacing: 2,
    marginTop: 8,
  },
  deathStats: {
    flexDirection: "row",
    gap: 28,
    marginTop: 16,
  },
  statItem: {
    alignItems: "center",
  },
  statValue: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#e2e8f0",
  },
  statLabel: {
    fontFamily: "Inter_400Regular",
    fontSize: 11,
    color: "#64748b",
    marginTop: 2,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  deathBest: {
    fontFamily: "Inter_700Bold",
    fontSize: 13,
    color: "#fbbf24",
    letterSpacing: 3,
    marginTop: 14,
  },
  deathRestartBtn: {
    marginTop: 22,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderWidth: 1.5,
    borderColor: "#22d3ee",
    borderRadius: 8,
  },
  deathRestartText: {
    fontFamily: "Inter_700Bold",
    fontSize: 15,
    color: "#22d3ee",
    letterSpacing: 3,
  },
});
