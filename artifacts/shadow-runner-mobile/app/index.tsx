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
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Ionicons } from "@expo/vector-icons";

import {
  makeInitialState,
  makeDimensions,
  startGame,
  handleInput,
  update,
  loadHighScore,
  POWERUP_FLYING_DURATION,
  POWERUP_TICKET_INVULN,
} from "@/game/engine";
import { GameState, GameDimensions, PowerUpType } from "@/game/types";

// ─── Dimensions hook ────────────────────────────────────────────────────────

function useGameDimensions(insets: ReturnType<typeof useSafeAreaInsets>) {
  const calc = () => {
    const { width: W, height: H } = Dimensions.get("window");
    const gW = Platform.OS === "web" ? W : W - insets.left - insets.right;
    const gH = Platform.OS === "web" ? H - 67 - 34 : H - insets.top - insets.bottom;
    return makeDimensions(gW, gH);
  };
  const [dims, setDims] = useState<GameDimensions>(calc);
  useEffect(() => {
    const sub = Dimensions.addEventListener("change", () => setDims(calc()));
    return () => sub.remove();
  }, [insets]);
  return dims;
}

// ─── Main component ─────────────────────────────────────────────────────────

export default function GameScreen() {
  const insets = useSafeAreaInsets();
  const dims = useGameDimensions(insets);

  const stateRef = useRef<GameState>(makeInitialState(dims));
  const lastTimeRef = useRef(0);
  const animRef = useRef(0);
  const [tick, setTick] = useState(0);

  // Load persisted best score on mount
  useEffect(() => {
    loadHighScore().then((hs) => {
      stateRef.current.bestScore = hs;
    });
  }, []);

  // Sync dims into state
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

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
      onPanResponderGrant: () => {
        const gs = stateRef.current;
        if (gs.phase !== "playing") stateRef.current = handleInput(gs, "start");
      },
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dy) < 8) return;
        stateRef.current = handleInput(
          stateRef.current,
          g.dy < -8 ? "up" : "down"
        );
      },
    })
  ).current;

  // Game loop
  useEffect(() => {
    const loop = (ts: number) => {
      if (lastTimeRef.current === 0) lastTimeRef.current = ts;
      const dt = Math.min((ts - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = ts;
      stateRef.current = update(stateRef.current, dt);
      setTick((t) => (t + 1) & 0xffff);
      animRef.current = requestAnimationFrame(loop);
    };
    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, []);

  const gs = stateRef.current;
  const { W, H, lanes, playerX, charW, charH, flyLaneY } = gs.dims;
  const leftInset = Platform.OS === "web" ? 0 : insets.left;
  const topInset = Platform.OS === "web" ? 67 : insets.top;

  const secs = Math.floor(gs.time / 1000);
  const mins = Math.floor(secs / 60);
  const ss = String(secs % 60).padStart(2, "0");
  const speedPct = Math.min(1, (gs.scrollSpeed - 260) / (800 - 260));

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      {/* Background gradient */}
      <LinearGradient
        colors={["#020617", "#0a0a2e", "#040d1a"]}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.3, y: 0 }}
        end={{ x: 0.7, y: 1 }}
      />

      {/* Game area */}
      <View
        style={[styles.gameArea, { width: W, height: H, left: leftInset, top: topInset }]}
        {...panResponder.panHandlers}
      >
        {/* Scrolling grid lines */}
        <GridLayer dims={gs.dims} scrollX={gs.scrollX} />

        {/* Lane indicators */}
        {([0, 1, 2] as const).map((lane) => (
          <View
            key={lane}
            style={[
              styles.laneBar,
              {
                top: lanes[lane] + charH / 2,
                borderColor: lane === 1 ? "#1e40af" : "#172554",
                opacity: 0.35,
              },
            ]}
          />
        ))}

        {/* Obstacles */}
        {gs.obstacles.map((obs) => {
          const sx = obs.worldX - gs.scrollX;
          if (sx > W + 80 || sx + obs.width < -80) return null;
          const sy = lanes[obs.lane] - obs.height;
          return (
            <ObstacleView
              key={obs.id}
              x={sx}
              y={sy}
              width={obs.width}
              height={obs.height}
              type={obs.type}
            />
          );
        })}

        {/* Gems */}
        {gs.gemObjects.map((gem) => {
          if (gem.collected) return null;
          const sx = gem.worldX - gs.scrollX;
          if (sx > W + 60 || sx < -60) return null;
          const sy = lanes[gem.lane] - charH * 0.82;
          return <GemView key={gem.id} x={sx} y={sy} size={charW * 1.3} tick={tick} />;
        })}

        {/* Power-ups */}
        {gs.powerUps.map((pu) => {
          if (pu.collected) return null;
          const sx = pu.worldX - gs.scrollX;
          if (sx > W + 80 || sx < -80) return null;
          const sy = lanes[pu.lane] - charH * 1.1;
          return <PowerUpView key={pu.id} x={sx} y={sy} type={pu.type} size={charH * 0.9} tick={tick} />;
        })}

        {/* Shadow chaser */}
        <ShadowCharacter
          x={gs.shadow.screenX}
          y={gs.shadow.y}
          charW={charW}
          charH={charH}
          closeness={gs.shadow.closeness}
          tick={tick}
        />

        {/* Player */}
        {(gs.phase !== "dead" || gs.deathFlash > 8) && (
          <PlayerCharacter
            x={playerX}
            y={gs.playerY}
            charW={charW}
            charH={charH}
            isFlying={gs.isFlying}
            invulnerable={gs.invulnerable > 0}
            tick={tick}
          />
        )}

        {/* Ticket flash */}
        {gs.ticketFlash > 0 && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `rgba(251,191,36,${gs.ticketFlash * 0.35})` },
            ]}
            pointerEvents="none"
          />
        )}

        {/* Death flash */}
        {gs.deathFlash > 0 && (
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: `rgba(220,20,20,${Math.min(0.55, gs.deathFlash * 0.035)})` },
            ]}
            pointerEvents="none"
          />
        )}

        {/* Touch zones during play */}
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
      </View>

      {/* HUD */}
      {gs.phase !== "menu" && (
        <HUD
          gs={gs}
          topInset={topInset}
          leftInset={leftInset}
          W={W}
          mins={mins}
          ss={ss}
          speedPct={speedPct}
        />
      )}

      {/* Overlays */}
      {gs.phase === "menu" && (
        <MenuOverlay
          bestScore={gs.bestScore}
          onStart={doStart}
          panHandlers={panResponder.panHandlers}
        />
      )}
      {gs.phase === "dead" && (
        <DeathOverlay
          state={gs}
          onRestart={doStart}
          panHandlers={panResponder.panHandlers}
          mins={mins}
          ss={ss}
        />
      )}
    </View>
  );
}

// ─── HUD ────────────────────────────────────────────────────────────────────

function HUD({
  gs, topInset, leftInset, W, mins, ss, speedPct,
}: {
  gs: GameState; topInset: number; leftInset: number;
  W: number; mins: number; ss: string; speedPct: number;
}) {
  const { H } = gs.dims;
  const threatPct = gs.shadow.closeness;
  const threatColor = threatPct > 0.75
    ? `rgba(239,68,68,${0.9 + Math.sin(gs.time * 0.01) * 0.1})`
    : threatPct > 0.5 ? "#f97316" : "#34d399";

  return (
    <>
      {/* Top bar */}
      <View
        style={[
          styles.hudTop,
          { top: topInset, left: leftInset, width: W },
        ]}
        pointerEvents="none"
      >
        <LinearGradient
          colors={["rgba(2,6,23,0.92)", "rgba(2,6,23,0)"]}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.hudLeft}>
          <Text style={styles.timerText}>{mins}:{ss}</Text>
        </View>
        <View style={styles.hudCenter}>
          <Text style={styles.gemText}>◆ {gs.gems}</Text>
        </View>
        <View style={styles.hudRight}>
          <Text style={styles.scoreText}>{Math.floor(gs.score)}</Text>
          <View style={styles.speedTrack}>
            <View style={[styles.speedFill, { width: `${speedPct * 100}%` as unknown as number, backgroundColor: speedPct > 0.7 ? "#f87171" : "#38bdf8" }]} />
          </View>
        </View>
      </View>

      {/* Power-up indicators */}
      <View
        style={[styles.powerupRow, { top: topInset + 44, left: leftInset + 10 }]}
        pointerEvents="none"
      >
        {gs.isFlying && gs.flyingTimer > 0 && (
          <PowerupPill
            icon="rocket"
            color="#22d3ee"
            pct={gs.flyingTimer / POWERUP_FLYING_DURATION}
            label="FLYING"
          />
        )}
        {gs.ticketTimer > 0 && (
          <PowerupPill
            icon="flash"
            color="#fbbf24"
            pct={gs.ticketTimer / POWERUP_TICKET_INVULN}
            label="CLEAR"
          />
        )}
      </View>

      {/* Shadow threat bar — bottom */}
      <View
        style={[
          styles.threatBar,
          { bottom: topInset > 0 ? topInset : 6, left: leftInset + 10, width: W - 20 },
        ]}
        pointerEvents="none"
      >
        <View style={styles.threatTrack}>
          <View
            style={[
              styles.threatFill,
              {
                width: `${threatPct * 100}%` as unknown as number,
                backgroundColor: threatColor,
              },
            ]}
          />
        </View>
        <Text style={[styles.threatLabel, { color: threatColor }]}>
          {threatPct > 0.85
            ? "SHADOW INCOMING"
            : threatPct > 0.6
            ? "SHADOW CLOSE"
            : "SHADOW"}
        </Text>
      </View>
    </>
  );
}

function PowerupPill({ icon, color, pct, label }: {
  icon: keyof typeof Ionicons.glyphMap;
  color: string; pct: number; label: string;
}) {
  return (
    <View style={[styles.powerupPill, { borderColor: color }]}>
      <Ionicons name={icon} size={12} color={color} />
      <View style={styles.powerupTrack}>
        <View style={[styles.powerupFill, { width: `${pct * 100}%` as unknown as number, backgroundColor: color }]} />
      </View>
      <Text style={[styles.powerupLabel, { color }]}>{label}</Text>
    </View>
  );
}

// ─── Game objects ────────────────────────────────────────────────────────────

function GridLayer({ dims, scrollX }: { dims: GameDimensions; scrollX: number; tick?: number }) {
  const { W, H } = dims;
  const lines = [];
  const spacing = 80;
  const offset = scrollX % spacing;
  for (let x = -offset; x < W + spacing; x += spacing) {
    lines.push(
      <View
        key={`v${Math.round(x)}`}
        style={{
          position: "absolute",
          left: x,
          top: 0,
          bottom: 0,
          width: 1,
          backgroundColor: "rgba(56,189,248,0.04)",
        }}
      />
    );
  }
  for (let i = 0; i < 4; i++) {
    const y = H * (0.2 + i * 0.22);
    lines.push(
      <View
        key={`h${i}`}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: y,
          height: 1,
          backgroundColor: "rgba(56,189,248,0.05)",
        }}
      />
    );
  }
  return <>{lines}</>;
}

function PlayerCharacter({
  x, y, charW, charH, isFlying, invulnerable, tick,
}: {
  x: number; y: number; charW: number; charH: number;
  isFlying: boolean; invulnerable: boolean; tick: number;
}) {
  if (invulnerable && Math.floor(tick / 4) % 2 === 0) return null;
  const glow = isFlying ? 22 : 14;
  const color = isFlying ? "#a5f3fc" : "#00e5ff";
  const bodyH = charH * 0.55;
  const headH = charH * 0.3;
  const legH = charH * 0.22;
  const runPhase = (tick % 18) / 18;
  const leg1H = legH * (0.7 + Math.sin(runPhase * Math.PI * 2) * 0.3);
  const leg2H = legH * (0.7 - Math.sin(runPhase * Math.PI * 2) * 0.3);

  return (
    <View style={{ position: "absolute", left: x - charW / 2, top: y - charH }}>
      {/* Head */}
      <View style={{
        width: charW * 0.75,
        height: headH,
        borderRadius: charW * 0.2,
        backgroundColor: color,
        alignSelf: "center",
        shadowColor: color,
        shadowRadius: glow,
        shadowOpacity: 1,
        elevation: 12,
      }}>
        <View style={styles.eyeRow}>
          <View style={[styles.eye, { backgroundColor: "#020617" }]} />
          <View style={[styles.eye, { backgroundColor: "#020617" }]} />
        </View>
      </View>
      {/* Body */}
      <View style={{
        width: charW * 0.65,
        height: bodyH,
        backgroundColor: color,
        alignSelf: "center",
        borderRadius: 3,
        marginTop: 1,
        shadowColor: color,
        shadowRadius: glow * 0.6,
        shadowOpacity: 0.8,
        elevation: 10,
      }} />
      {/* Legs */}
      <View style={{ flexDirection: "row", justifyContent: "space-around", paddingHorizontal: charW * 0.1, marginTop: 1 }}>
        <View style={{ width: charW * 0.22, height: leg1H, backgroundColor: color, borderRadius: 2 }} />
        <View style={{ width: charW * 0.22, height: leg2H, backgroundColor: color, borderRadius: 2 }} />
      </View>
      {/* Flying trail */}
      {isFlying && (
        <View style={{
          position: "absolute",
          right: charW * 0.8,
          top: charH * 0.3,
          width: charW * 1.2,
          height: charH * 0.4,
          borderRadius: charH * 0.2,
          backgroundColor: "rgba(0,229,255,0.18)",
        }} />
      )}
    </View>
  );
}

function ShadowCharacter({
  x, y, charW, charH, closeness, tick,
}: {
  x: number; y: number; charW: number; charH: number;
  closeness: number; tick: number;
}) {
  const alpha = 0.35 + closeness * 0.45;
  const red = Math.floor(closeness * 180);
  const shadowColor = closeness > 0.7
    ? `rgba(${150 + red},20,20,${alpha})`
    : `rgba(80,20,180,${alpha})`;

  const bodyH = charH * 0.55;
  const headH = charH * 0.3;
  const legH = charH * 0.22;
  const runPhase = ((tick + 9) % 18) / 18;
  const leg1H = legH * (0.7 + Math.sin(runPhase * Math.PI * 2) * 0.3);
  const leg2H = legH * (0.7 - Math.sin(runPhase * Math.PI * 2) * 0.3);

  return (
    <View style={{ position: "absolute", left: x - charW / 2, top: y - charH, opacity: alpha }}>
      <View style={{
        width: charW * 0.75,
        height: headH,
        borderRadius: charW * 0.2,
        backgroundColor: shadowColor,
        alignSelf: "center",
        shadowColor: closeness > 0.7 ? "#ef4444" : "#7c3aed",
        shadowRadius: 12,
        shadowOpacity: 0.9,
        elevation: 8,
      }}>
        <View style={styles.eyeRow}>
          <View style={[styles.eye, { backgroundColor: closeness > 0.5 ? "#ff4444" : "rgba(255,100,100,0.8)" }]} />
          <View style={[styles.eye, { backgroundColor: closeness > 0.5 ? "#ff4444" : "rgba(255,100,100,0.8)" }]} />
        </View>
      </View>
      <View style={{
        width: charW * 0.65,
        height: bodyH,
        backgroundColor: shadowColor,
        alignSelf: "center",
        borderRadius: 3,
        marginTop: 1,
        shadowColor: closeness > 0.7 ? "#ef4444" : "#7c3aed",
        shadowRadius: 8,
        shadowOpacity: 0.7,
        elevation: 6,
      }} />
      <View style={{ flexDirection: "row", justifyContent: "space-around", paddingHorizontal: charW * 0.1, marginTop: 1 }}>
        <View style={{ width: charW * 0.22, height: leg1H, backgroundColor: shadowColor, borderRadius: 2 }} />
        <View style={{ width: charW * 0.22, height: leg2H, backgroundColor: shadowColor, borderRadius: 2 }} />
      </View>
    </View>
  );
}

function ObstacleView({ x, y, width, height, type }: {
  x: number; y: number; width: number; height: number; type: string;
}) {
  if (type === "spike") {
    const count = 3;
    const sw = width / count;
    return (
      <View style={{ position: "absolute", left: x, top: y, width, height, flexDirection: "row" }}>
        {Array.from({ length: count }).map((_, i) => (
          <View key={i} style={{
            width: sw,
            alignItems: "center",
          }}>
            <View style={{
              width: 0,
              height: 0,
              borderLeftWidth: sw * 0.45,
              borderRightWidth: sw * 0.45,
              borderBottomWidth: height,
              borderLeftColor: "transparent",
              borderRightColor: "transparent",
              borderBottomColor: "#dc2626",
              shadowColor: "#ef4444",
              shadowRadius: 6,
              shadowOpacity: 0.9,
            }} />
          </View>
        ))}
      </View>
    );
  }
  return (
    <View
      style={{
        position: "absolute",
        left: x,
        top: y,
        width,
        height,
        backgroundColor: type === "bar" ? "#991b1b" : "#b91c1c",
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: "#f87171",
        shadowColor: "#ef4444",
        shadowRadius: 8,
        shadowOpacity: 0.85,
        elevation: 6,
      }}
    />
  );
}

function GemView({ x, y, size, tick }: { x: number; y: number; size: number; tick: number }) {
  const pulse = 0.9 + Math.sin(tick * 0.12) * 0.1;
  const s = size * pulse;
  return (
    <View
      style={{
        position: "absolute",
        left: x - s / 2,
        top: y - s / 2,
        width: s,
        height: s,
        borderRadius: s / 2,
        backgroundColor: "#fbbf24",
        shadowColor: "#fbbf24",
        shadowRadius: 10,
        shadowOpacity: 1,
        elevation: 8,
        transform: [{ rotate: "45deg" }],
      }}
    />
  );
}

function PowerUpView({ x, y, type, size, tick }: {
  x: number; y: number; type: PowerUpType; size: number; tick: number;
}) {
  const pulse = 0.92 + Math.sin(tick * 0.1) * 0.08;
  const s = size * pulse;
  const isWings = type === "wings";
  const color = isWings ? "#22d3ee" : "#fbbf24";
  const bgColor = isWings ? "rgba(34,211,238,0.15)" : "rgba(251,191,36,0.15)";

  return (
    <View
      style={{
        position: "absolute",
        left: x - s / 2,
        top: y - s / 2,
        width: s,
        height: s,
        borderRadius: 8,
        backgroundColor: bgColor,
        borderWidth: 1.5,
        borderColor: color,
        shadowColor: color,
        shadowRadius: 12,
        shadowOpacity: 1,
        elevation: 10,
        justifyContent: "center",
        alignItems: "center",
      }}
    >
      <Ionicons
        name={isWings ? "rocket" : "flash"}
        size={s * 0.5}
        color={color}
      />
    </View>
  );
}

// ─── Menu / Death overlays ────────────────────────────────────────────────────

function MenuOverlay({ bestScore, onStart, panHandlers }: {
  bestScore: number; onStart: () => void; panHandlers: GestureResponderHandlers;
}) {
  return (
    <View style={styles.overlayBg} {...panHandlers}>
      <LinearGradient
        colors={["rgba(2,6,23,0.6)", "rgba(10,10,46,0.9)", "rgba(2,6,23,0.6)"]}
        style={StyleSheet.absoluteFill}
      />
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={onStart}
      >
        <View style={styles.menuContainer}>
          <Text style={styles.menuTitle}>SHADOW RUN</Text>
          <Text style={styles.menuSub}>Outrun your past.</Text>

          <View style={styles.menuDivider} />

          <View style={styles.tipRow}>
            <Ionicons name="rocket" size={14} color="#22d3ee" />
            <Text style={styles.tipText}>Wings — fly over obstacles</Text>
          </View>
          <View style={styles.tipRow}>
            <Ionicons name="flash" size={14} color="#fbbf24" />
            <Text style={styles.tipText}>Ticket — clears all obstacles</Text>
          </View>

          <View style={styles.menuDivider} />
          <Text style={styles.menuControls}>Swipe or tap top/bottom to switch lanes</Text>

          <View style={styles.menuStartBtn}>
            <Text style={styles.menuStartText}>TAP TO START</Text>
          </View>

          {bestScore > 0 && (
            <View style={styles.bestScoreRow}>
              <Ionicons name="trophy" size={14} color="#fbbf24" />
              <Text style={styles.menuBest}>{Math.floor(bestScore)}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    </View>
  );
}

function DeathOverlay({ state, onRestart, panHandlers, mins, ss }: {
  state: GameState; onRestart: () => void;
  panHandlers: GestureResponderHandlers; mins: number; ss: string;
}) {
  const isNewBest = state.score >= state.bestScore && state.score > 0;
  return (
    <View style={styles.overlayBg} {...panHandlers}>
      <LinearGradient
        colors={["rgba(2,6,23,0.5)", "rgba(30,5,5,0.92)", "rgba(2,6,23,0.5)"]}
        style={StyleSheet.absoluteFill}
      />
      <TouchableOpacity
        style={StyleSheet.absoluteFill}
        activeOpacity={1}
        onPress={onRestart}
      >
        <View style={styles.deathContainer}>
          <Text style={styles.deathCause}>
            {state.deathReason === "shadow" ? "SHADOW CAUGHT YOU" : "OBSTACLE HIT"}
          </Text>
          <Text style={styles.deathTitle}>GAME OVER</Text>
          <Text style={styles.deathScore}>{Math.floor(state.score)}</Text>

          {isNewBest && (
            <View style={styles.newBestBadge}>
              <Ionicons name="trophy" size={14} color="#fbbf24" />
              <Text style={styles.newBestText}>NEW BEST</Text>
            </View>
          )}

          <View style={styles.statsRow}>
            <StatItem label="TIME" value={`${mins}:${ss}`} />
            <StatItem label="GEMS" value={`${state.gems}`} />
            <StatItem label="BEST" value={`${Math.floor(state.bestScore)}`} />
          </View>

          <View style={styles.restartBtn}>
            <Text style={styles.restartText}>TAP TO RETRY</Text>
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

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#020617" },
  gameArea: { position: "absolute", overflow: "hidden" },
  laneBar: { position: "absolute", left: 0, right: 0, height: 1, borderTopWidth: 1 },
  touchZone: { position: "absolute", left: 0, right: 0 },
  eyeRow: { flexDirection: "row", justifyContent: "space-around", paddingHorizontal: 3, paddingTop: 3 },
  eye: { width: 3, height: 4, borderRadius: 2 },

  // HUD
  hudTop: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    zIndex: 10,
  },
  hudLeft: { flex: 1 },
  hudCenter: { flex: 1, alignItems: "center" },
  hudRight: { flex: 1, alignItems: "flex-end" },
  timerText: {
    fontFamily: "Inter_700Bold",
    fontSize: 20,
    color: "#38bdf8",
    letterSpacing: 2,
    textShadowColor: "#38bdf8",
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  gemText: {
    fontFamily: "Inter_700Bold",
    fontSize: 16,
    color: "#fbbf24",
    textShadowColor: "#fbbf24",
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  scoreText: {
    fontFamily: "Inter_700Bold",
    fontSize: 18,
    color: "#34d399",
    letterSpacing: 1,
    textShadowColor: "#34d399",
    textShadowRadius: 6,
    textShadowOffset: { width: 0, height: 0 },
  },
  speedTrack: {
    width: 52, height: 3, backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 2, marginTop: 3, overflow: "hidden",
  },
  speedFill: { height: "100%", borderRadius: 2 },

  powerupRow: { position: "absolute", flexDirection: "row", gap: 8, zIndex: 10 },
  powerupPill: {
    flexDirection: "row", alignItems: "center", gap: 5,
    borderWidth: 1, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3,
    backgroundColor: "rgba(2,6,23,0.7)",
  },
  powerupTrack: {
    width: 36, height: 3, backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 2, overflow: "hidden",
  },
  powerupFill: { height: "100%", borderRadius: 2 },
  powerupLabel: {
    fontFamily: "Inter_600SemiBold", fontSize: 9, letterSpacing: 1,
  },

  threatBar: {
    position: "absolute", zIndex: 10,
    flexDirection: "row", alignItems: "center", gap: 8,
  },
  threatTrack: {
    flex: 1, height: 4, backgroundColor: "rgba(255,255,255,0.1)",
    borderRadius: 2, overflow: "hidden",
  },
  threatFill: { height: "100%", borderRadius: 2 },
  threatLabel: {
    fontFamily: "Inter_600SemiBold", fontSize: 9, letterSpacing: 1, minWidth: 110,
  },

  // Overlay
  overlayBg: {
    ...StyleSheet.absoluteFillObject, zIndex: 20,
    justifyContent: "center", alignItems: "center",
  },
  menuContainer: {
    flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32,
  },
  menuTitle: {
    fontFamily: "Inter_700Bold", fontSize: 44, color: "#00e5ff",
    letterSpacing: 7,
    textShadowColor: "#00e5ff",
    textShadowRadius: 24,
    textShadowOffset: { width: 0, height: 0 },
  },
  menuSub: {
    fontFamily: "Inter_400Regular", fontSize: 14,
    color: "#94a3b8", marginTop: 4, letterSpacing: 1,
  },
  menuDivider: { height: 1, width: 100, backgroundColor: "rgba(56,189,248,0.2)", marginVertical: 16 },
  tipRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  tipText: { fontFamily: "Inter_400Regular", fontSize: 12, color: "#64748b", letterSpacing: 0.5 },
  menuControls: {
    fontFamily: "Inter_400Regular", fontSize: 11, color: "#475569",
    letterSpacing: 0.4, textAlign: "center",
  },
  menuStartBtn: {
    marginTop: 24, paddingHorizontal: 32, paddingVertical: 12,
    borderWidth: 1.5, borderColor: "#00e5ff", borderRadius: 8,
  },
  menuStartText: {
    fontFamily: "Inter_700Bold", fontSize: 16, color: "#00e5ff", letterSpacing: 3,
  },
  bestScoreRow: {
    flexDirection: "row", alignItems: "center", gap: 6, marginTop: 16,
  },
  menuBest: {
    fontFamily: "Inter_600SemiBold", fontSize: 16, color: "#fbbf24", letterSpacing: 2,
  },

  // Death screen
  deathContainer: {
    flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: 32,
  },
  deathCause: {
    fontFamily: "Inter_600SemiBold", fontSize: 11, color: "#f87171",
    letterSpacing: 3, textTransform: "uppercase", marginBottom: 4,
  },
  deathTitle: {
    fontFamily: "Inter_700Bold", fontSize: 36, color: "#f87171",
    letterSpacing: 5,
    textShadowColor: "#f87171",
    textShadowRadius: 20,
    textShadowOffset: { width: 0, height: 0 },
  },
  deathScore: {
    fontFamily: "Inter_700Bold", fontSize: 54, color: "#34d399",
    letterSpacing: 2, marginTop: 4,
    textShadowColor: "#34d399",
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  newBestBadge: {
    flexDirection: "row", alignItems: "center", gap: 5,
    backgroundColor: "rgba(251,191,36,0.12)",
    borderWidth: 1, borderColor: "#fbbf24",
    borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3,
    marginTop: 8,
  },
  newBestText: {
    fontFamily: "Inter_700Bold", fontSize: 11, color: "#fbbf24", letterSpacing: 2,
  },
  statsRow: { flexDirection: "row", gap: 28, marginTop: 18 },
  statItem: { alignItems: "center" },
  statValue: { fontFamily: "Inter_700Bold", fontSize: 18, color: "#e2e8f0" },
  statLabel: {
    fontFamily: "Inter_400Regular", fontSize: 10, color: "#475569",
    marginTop: 2, letterSpacing: 1.5, textTransform: "uppercase",
  },
  restartBtn: {
    marginTop: 22, paddingHorizontal: 30, paddingVertical: 12,
    borderWidth: 1.5, borderColor: "#22d3ee", borderRadius: 8,
  },
  restartText: {
    fontFamily: "Inter_700Bold", fontSize: 14, color: "#22d3ee", letterSpacing: 3,
  },
});
