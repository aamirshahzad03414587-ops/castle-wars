import { settleState, type HeroRecord, type PrivateState } from "@castle-wars/shared";
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from "firebase/auth";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { auth, callGame, db, explain, onRealmWake } from "./firebase";
import { play, setSoundEnabled, soundEnabled, unlockAudio } from "./sound";

interface GameValue {
  user: User | null;
  player: PrivateState | null;
  view: PrivateState | null;
  heroes: HeroRecord[];
  stateId: string | null;
  warOpen: boolean;
  now: number;
  ready: boolean;
  waking: boolean;
  error: string;
  notice: string;
  busy: boolean;
  soundOn: boolean;
  toggleSound: () => void;
  signOut: () => Promise<void>;
  retryRealm: () => void;
  act: <T>(action: string, payload?: Record<string, unknown>, quiet?: boolean) => Promise<T>;
  clearNotice: () => void;
}

const GameContext = createContext<GameValue | null>(null);

export function GameProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [player, setPlayer] = useState<PrivateState | null>(null);
  const [heroes, setHeroes] = useState<HeroRecord[]>([]);
  const [stateId, setStateId] = useState<string | null>(null);
  const [warOpen, setWarOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [waking, setWaking] = useState(false);
  const [error, setError] = useState("");
  const [realmTry, setRealmTry] = useState(0);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [soundOn, setSoundOn] = useState(soundEnabled());
  const synced = useRef(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return onAuthStateChanged(auth, (next) => {
      setUser(next);
      setReady(true);
      if (!next) {
        setPlayer(null);
        setHeroes([]);
        setStateId(null);
      }
    });
  }, []);

  useEffect(() => onRealmWake(setWaking), []);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setError("");
    void callGame<{ stateId: string; war?: { open: boolean } }>("ensurePlayer")
      .then((result) => {
        if (cancelled) return;
        setStateId(result.stateId);
        setWarOpen(Boolean(result.war?.open));
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(explain(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [user, realmTry]);

  useEffect(() => {
    if (!user || !stateId) return;
    const unsubPlayer = onSnapshot(doc(db, "states", stateId, "castles", user.uid), (snap) => {
      setPlayer(snap.exists() ? (snap.data() as PrivateState) : null);
    });
    const unsubHeroes = onSnapshot(collection(db, "states", stateId, "castles", user.uid, "heroes"), (snap) => {
      setHeroes(snap.docs.map((item) => item.data() as HeroRecord));
    });
    return () => {
      unsubPlayer();
      unsubHeroes();
    };
  }, [user, stateId]);

  const view = useMemo(() => (player ? settleState(player, now) : null), [player, now]);

  useEffect(() => {
    if (!player || !view) return;
    const due = [
      ...Object.values(view.buildings).map((building) => building.upgradeFinishAt),
      ...Object.values(view.troops).map((troop) => troop.tierUpgradeFinishAt),
      ...view.training.map((order) => order.finishAt),
    ].filter((time): time is number => time != null && time <= now && time > player.lastResourceAt - 1000);
    if (due.length > 0 && now - synced.current > 4000) {
      synced.current = now;
      play("upgrade");
      void callGame("sync").catch(() => undefined);
    }
  }, [now, player, view]);

  async function act<T>(action: string, payload: Record<string, unknown> = {}, quiet = false): Promise<T> {
    unlockAudio();
    if (!quiet) setBusy(true);
    setError("");
    try {
      const result = await callGame<T & { message?: string }>(action, payload);
      if (!quiet && result && typeof result === "object" && "message" in result && result.message) {
        setNotice(result.message);
        play("coin");
      }
      return result;
    } catch (reason) {
      const message = explain(reason);
      if (!quiet) {
        setError(message);
        play("error");
      }
      throw new Error(message);
    } finally {
      if (!quiet) setBusy(false);
    }
  }

  const value: GameValue = {
    user,
    player,
    view,
    heroes,
    stateId,
    warOpen,
    now,
    ready,
    waking,
    error,
    notice,
    busy,
    soundOn,
    toggleSound: () => {
      const next = !soundOn;
      setSoundOn(next);
      setSoundEnabled(next);
      if (next) {
        unlockAudio();
        play("click");
      }
    },
    signOut: async () => {
      await firebaseSignOut(auth);
    },
    retryRealm: () => setRealmTry((value) => value + 1),
    act,
    clearNotice: () => setNotice(""),
  };

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}

export function useGame(): GameValue {
  const value = useContext(GameContext);
  if (!value) throw new Error("Game missing");
  return value;
}
