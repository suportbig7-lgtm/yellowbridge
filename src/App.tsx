import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, X } from 'lucide-react';
import { CharacterCreator } from './components/CharacterCreator';
import { CodexModal } from './components/CodexModal';
import { CrimeEncounterModal } from './components/CrimeEncounterModal';
import { EventsModal, type EventsTab } from './components/EventsModal';
import { type ActiveModalType, GameHUD } from './components/GameHUD';
import { InteractionModals } from './components/InteractionModals';
import { PauseModal } from './components/PauseModal';
import { PhoneRadioModal } from './components/PhoneRadioModal';
import { StageVideoModal } from './components/StageVideoModal';
import { TitleScreen } from './components/TitleScreen';
import { SoundEngine } from './engine/audio';
import { StageAudioEngine } from './engine/stageAudio';
import { type MinimapSnapshot, WorldEngine } from './engine/WorldEngine';
import {
  loadCharacterSaveFromCloud,
  saveCharacterToCloud,
  fetchPublicProfiles,
  type PublicResidentSummary,
} from './db/cloudSave';
import {
  createInitialGameState,
  DEFAULT_APPEARANCE,
  INTERIOR_META,
  normalizeGameState,
  NPCS,
  REGION_META,
} from './game/constants';
import {
  buildSequentialPlaylistIds,
  findStageTrackIndexByVideoId,
  getNextChannelTrackIndex,
  getStageTrackIndexForFrequency,
  RADIO_FREQUENCIES,
  resolveCarRadioTransition,
  STAGE_TRACKS,
} from './game/musicCatalog';
import { MultiplayerClient } from './game/multiplayer';
import {
  applyP2PSaleOutcome,
  applyXpGain,
  awardCommunityEventParticipation,
  buyCaopGood,
  buyFromZungueira,
  buyItem,
  canTriggerRobbery,
  clamp,
  collectWorldItem,
  cookAtHome,
  ensureDailyTasksForDay,
  executeAutomaticRobbery,
  flirtOrDateNPC,
  formatKwanza,
  performWorkShift,
  recordStudioTrack,
  reportCrimeAndRecover,
  resolveRobberyEncounter,
  restAtHome,
  restWhileSitting,
  type RobberyDecision,
  sellAtCaopMarket,
  sellCollectibleItem,
  showerAtHome,
  socializeWithNPC,
  stepNeeds,
  studyCourse,
  travelToRegion,
  triggerDailyTask,
  upgradeHousing,
  useInventoryItem,
  visitHospital,
  visitYoungFineConcert,
} from './game/simulation';
import type {
  CameraMode,
  CatalogItem,
  CharacterAppearance,
  CharacterEmote,
  ChatMessage,
  CriminalEncounter,
  GameScreenState,
  GameState,
  InteriorId,
  MultiplayerWorldEventsState,
  NearbyContext,
  P2PTradeSettlement,
  RegionId,
  RemotePlayer,
} from './game/types';
import {
  auth,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutFirebase,
  testFirestoreConnection,
  type User,
} from './lib/firebase';

const SAVE_STORAGE_KEY = 'yellow_bridgeth_save_v1';

function loadSavedState(): GameState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GameState>;
    if (parsed && typeof parsed.characterName === 'string' && typeof parsed.moneyKz === 'number') {
      return normalizeGameState(parsed);
    }
    return null;
  } catch {
    return null;
  }
}

function saveToStorage(state: GameState) {
  try {
    localStorage.setItem(SAVE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const initialParams = useMemo(() => new URLSearchParams(window.location.search), []);
  const autostart = initialParams.get('autostart') === '1';
  const paramRegion = initialParams.get('region') as RegionId | null;
  const validParamRegion: RegionId | null =
    paramRegion && ['viana', 'cazenga', 'ilha', 'young_fine', 'huambo'].includes(paramRegion)
      ? paramRegion
      : null;
  const paramX = Number(initialParams.get('x'));
  const paramZ = Number(initialParams.get('z'));
  const paramTime = Number(initialParams.get('time'));
  const savedOnBoot = useMemo(() => loadSavedState(), []);

  const [screenState, setScreenState] = useState<GameScreenState>(autostart ? 'playing' : 'title');
  const [gameState, setGameState] = useState<GameState>(() => {
    const base =
      autostart && validParamRegion
        ? createInitialGameState('Kiala Mendes', DEFAULT_APPEARANCE, validParamRegion)
        : autostart && savedOnBoot
        ? savedOnBoot
        : createInitialGameState();
    if (!autostart) return base;
    return {
      ...base,
      playerPos: {
        ...base.playerPos,
        x: Number.isFinite(paramX) && initialParams.has('x') ? paramX : base.playerPos.x,
        z: Number.isFinite(paramZ) && initialParams.has('z') ? paramZ : base.playerPos.z,
      },
      timeOfDayMinutes:
        Number.isFinite(paramTime) && initialParams.has('time') ? paramTime : base.timeOfDayMinutes,
    };
  });
  const [activeModal, setActiveModal] = useState<ActiveModalType>(null);
  const [eventsInitialTab, setEventsInitialTab] = useState<EventsTab>('festival');
  const [focusedNpcId, setFocusedNpcId] = useState<string | null>(null);
  const [zungueiraContext, setZungueiraContext] = useState<{ npcId: string; confiscated: boolean } | null>(null);
  const [criminalEncounter, setCriminalEncounter] = useState<CriminalEncounter | null>(null);
  const [codexOpen, setCodexOpen] = useState(false);
  const [nearby, setNearby] = useState<NearbyContext>({});
  const [drivingLabel, setDrivingLabel] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [hudCollapsed, setHudCollapsed] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [stagePlaying, setStagePlaying] = useState(false);
  const [stagePausedByUser, setStagePausedByUser] = useState(false);
  const [stageVideoOpen, setStageVideoOpen] = useState(false);
  const [stageTrackIdx, setStageTrackIdx] = useState(0);
  const [stageVolume, setStageVolume] = useState(0.72);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioFreqIdx, setRadioFreqIdx] = useState(0);
  const [radioTrackIdx, setRadioTrackIdx] = useState(0);
  const [radioAnchorVideoId, setRadioAnchorVideoId] = useState(
    () => STAGE_TRACKS[0]?.youtubeVideoId ?? 'TbaP7d0sZ98'
  );
  const [radioVolume, setRadioVolume] = useState(0.68);
  const [playerEmote, setPlayerEmote] = useState<CharacterEmote>('none');
  const [seatedTitle, setSeatedTitle] = useState<string | null>(null);
  const [caopSector, setCaopSector] = useState<'caop_a' | 'caop_b' | 'caop_c'>('caop_a');
  const [capturedPhotoUrl, setCapturedPhotoUrl] = useState<string | null>(null);

  const [wsConnected, setWsConnected] = useState(false);
  const [peers, setPeers] = useState<RemotePlayer[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [eventsState, setEventsState] = useState<MultiplayerWorldEventsState | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraMode>('third_person');
  const [activeInterior, setActiveInterior] = useState<InteriorId | null>(null);
  const [cloudUser, setCloudUser] = useState<User | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [publicResidents, setPublicResidents] = useState<PublicResidentSummary[]>([]);
  const [cloudLoadedSave, setCloudLoadedSave] = useState<GameState | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const soundRef = useRef<SoundEngine | null>(null);
  const stageAudioRef = useRef<StageAudioEngine | null>(null);
  const radioIframeRef = useRef<HTMLIFrameElement | null>(null);
  const minimapRef = useRef<MinimapSnapshot | null>(null);
  const mpClientRef = useRef<MultiplayerClient | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const playerId = useMemo(() => `yb_${Math.random().toString(36).slice(2, 10)}`, []);

  // Keep latest state refs for engine/websocket callbacks without re-mounting WebGL canvas
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const screenStateRef = useRef(screenState);
  screenStateRef.current = screenState;
  const activeModalRef = useRef(activeModal);
  activeModalRef.current = activeModal;
  const criminalEncounterRef = useRef(criminalEncounter);
  criminalEncounterRef.current = criminalEncounter;
  const nearbyRef = useRef(nearby);
  nearbyRef.current = nearby;
  const stagePlayingRef = useRef(stagePlaying);
  stagePlayingRef.current = stagePlaying;
  const stagePausedByUserRef = useRef(stagePausedByUser);
  stagePausedByUserRef.current = stagePausedByUser;
  const stageTrackIdxRef = useRef(stageTrackIdx);
  stageTrackIdxRef.current = stageTrackIdx;
  const radioPlayingRef = useRef(radioPlaying);
  radioPlayingRef.current = radioPlaying;
  const radioFreqIdxRef = useRef(radioFreqIdx);
  radioFreqIdxRef.current = radioFreqIdx;
  const radioTrackIdxRef = useRef(radioTrackIdx);
  radioTrackIdxRef.current = radioTrackIdx;
  const radioVolumeRef = useRef(radioVolume);
  radioVolumeRef.current = radioVolume;
  const drivingLabelRef = useRef(drivingLabel);
  drivingLabelRef.current = drivingLabel;
  const carRadioAutoStartedRef = useRef(false);
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const playerEmoteRef = useRef(playerEmote);
  playerEmoteRef.current = playerEmote;
  const cameraModeRef = useRef(cameraMode);
  cameraModeRef.current = cameraMode;
  const activeInteriorRef = useRef(activeInterior);
  activeInteriorRef.current = activeInterior;
  const cloudUserRef = useRef(cloudUser);
  cloudUserRef.current = cloudUser;
  const visitedStageRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  // Sync document.body.dataset.state & activeInterior for deterministic tracking
  useEffect(() => {
    document.body.dataset.state = screenState;
    if (activeInterior) {
      document.body.dataset.interior = activeInterior;
    } else {
      delete document.body.dataset.interior;
    }
    document.body.dataset.camera = cameraMode;
  }, [activeInterior, cameraMode, screenState]);

  // Persist changes locally while playing
  useEffect(() => {
    if (screenState === 'playing') {
      saveToStorage(gameState);
    }
  }, [gameState, screenState]);

  // Firebase Auth listener & initial Firestore connection check
  useEffect(() => {
    void testFirestoreConnection();
    const unsub = onAuthStateChanged(auth, async (user) => {
      setCloudUser(user);
      if (!user) {
        setPublicResidents([]);
        setCloudLoadedSave(null);
        return;
      }
      try {
        const [cloudSave, profiles] = await Promise.all([
          loadCharacterSaveFromCloud(user.uid),
          fetchPublicProfiles(),
        ]);
        setPublicResidents(profiles);
        if (cloudSave) {
          setCloudLoadedSave(cloudSave);
          saveToStorage(cloudSave);
        }
      } catch {
        // Non-blocking fallback when offline or restricted
      }
    });
    return () => unsub();
  }, []);

  // Periodic background cloud sync while signed in and playing
  useEffect(() => {
    if (screenState !== 'playing' || !cloudUser) return;
    const timer = window.setInterval(() => {
      void saveCharacterToCloud(cloudUser.uid, gameStateRef.current).catch(() => undefined);
    }, 15000);
    return () => clearInterval(timer);
  }, [cloudUser, screenState]);

  const applyOutcome = useCallback(
    (outcome: { ok: boolean; message: string; state: GameState }, playCoin = false) => {
      setGameState(outcome.state);
      showToast(outcome.message);
      if (outcome.ok) {
        if (playCoin) soundRef.current?.playCoinChime();
        else soundRef.current?.playInteract();
      }
    },
    [showToast]
  );

  const syncRadioIframePlayback = useCallback(
    (playing: boolean, vol: number, isMuted: boolean) => {
      const win = radioIframeRef.current?.contentWindow;
      if (!win) return;
      const post = (func: string, args: unknown[] = []) => {
        try {
          win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
        } catch {
          // Ignore cross-origin frame postMessage before iframe load
        }
      };
      if (playing) {
        post('playVideo');
        if (isMuted) {
          post('mute');
          post('setVolume', [0]);
        } else {
          post('unMute');
          post('setVolume', [Math.round(vol * 100)]);
        }
      } else {
        post('pauseVideo');
        post('mute');
      }
    },
    []
  );

  const stopStageMusic = useCallback((pausedByUser = false) => {
    const track = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
    if (stageAudioRef.current?.getPlaybackMode() === 'stage') {
      stageAudioRef.current.stop();
    }
    engineRef.current?.setStagePlaybackState(track.title, track.artist, false);
    setStagePlaying(false);
    if (pausedByUser) setStagePausedByUser(true);
  }, []);

  const stopRadioMusic = useCallback(() => {
    carRadioAutoStartedRef.current = false;
    if (stageAudioRef.current?.getPlaybackMode() === 'radio') {
      stageAudioRef.current.stop();
    }
    setRadioPlaying(false);
  }, []);

  const toggleStageMusic = useCallback(() => {
    const track = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
    if (!stagePlayingRef.current) {
      soundRef.current?.unlock();
      carRadioAutoStartedRef.current = false;
      setRadioPlaying(false);
      setStagePausedByUser(false);
      stageAudioRef.current?.playTrack(track);
      stageAudioRef.current?.setSpatialState(
        nearbyRef.current.stageZone?.distance ?? 8,
        gameStateRef.current.region === 'young_fine'
      );
      engineRef.current?.setStagePlaybackState(track.title, track.artist, true);
      setStagePlaying(true);

      if (!visitedStageRef.current) {
        visitedStageRef.current = true;
        const res = visitYoungFineConcert(gameStateRef.current);
        applyOutcome(res, true);
      } else {
        showToast(`Palco Young Fine: ${track.title}`);
      }
    } else {
      stopStageMusic(true);
      showToast('Som do Palco Young Fine pausado.');
    }
  }, [applyOutcome, showToast, stopStageMusic]);

  const toggleRadioMusic = useCallback(() => {
    const station = RADIO_FREQUENCIES[radioFreqIdxRef.current] ?? RADIO_FREQUENCIES[0];
    const track = STAGE_TRACKS[radioTrackIdxRef.current] ?? station.track;
    if (!radioPlayingRef.current) {
      soundRef.current?.unlock();
      // Sync stage visual/audio state off so stage & radio never overlap
      const stageTrack = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
      engineRef.current?.setStagePlaybackState(stageTrack.title, stageTrack.artist, false);
      setStagePlaying(false);
      stageAudioRef.current?.playRadioTrack(track);
      setRadioPlaying(true);
      const daily = triggerDailyTask(gameStateRef.current, 'listen_young_fine');
      if (daily.ok) {
        applyOutcome(
          {
            ...daily,
            message: `${drivingLabelRef.current ? 'Rádio do Veículo' : 'Rádio Luanda'} (${station.frequencyMhz}): ${track.title} · ${daily.message}`,
          },
          true
        );
      } else {
        showToast(`${drivingLabelRef.current ? 'Rádio do Veículo' : 'Rádio Luanda'} (${station.frequencyMhz}): ${track.title}`);
      }
    } else {
      stopRadioMusic();
      showToast(drivingLabelRef.current ? 'Rádio do veículo desligada.' : 'Rádio Luanda pausada.');
    }
  }, [applyOutcome, showToast, stopRadioMusic]);

  const handleSelectRadioFrequency = useCallback(
    (nextIdx: number) => {
      const len = RADIO_FREQUENCIES.length;
      const normalized = ((Math.trunc(nextIdx) % len) + len) % len;
      setRadioFreqIdx(normalized);
      const station = RADIO_FREQUENCIES[normalized];
      const nextTrackIdx = getStageTrackIndexForFrequency(normalized);
      const track = STAGE_TRACKS[nextTrackIdx] ?? station.track;
      setRadioTrackIdx(nextTrackIdx);
      if (track.youtubeVideoId) setRadioAnchorVideoId(track.youtubeVideoId);

      if (radioPlayingRef.current) {
        soundRef.current?.unlock();
        setStagePlaying(false);
        stageAudioRef.current?.playRadioTrack(track);
        showToast(`Rádio Luanda · ${station.frequencyMhz} (${station.stationName}) — Só toca YOUNG FINE!`);
      } else {
        showToast(`Sintonizado: ${station.frequencyMhz} · ${station.stationName} (YOUNG FINE)`);
      }
    },
    [showToast]
  );

  const handleNextRadioTrack = useCallback(() => {
    const nextTrackIdx = getNextChannelTrackIndex(radioTrackIdxRef.current);
    const track = STAGE_TRACKS[nextTrackIdx] ?? STAGE_TRACKS[0];
    setRadioTrackIdx(nextTrackIdx);
    if (track.youtubeVideoId) setRadioAnchorVideoId(track.youtubeVideoId);
    soundRef.current?.unlock();
    const stageTrack = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
    engineRef.current?.setStagePlaybackState(stageTrack.title, stageTrack.artist, false);
    setStagePlaying(false);
    stageAudioRef.current?.playRadioTrack(track);
    setRadioPlaying(true);
    const daily = triggerDailyTask(gameStateRef.current, 'listen_young_fine');
    if (daily.ok) {
      applyOutcome(
        { ...daily, message: `@YOUNGFINE: ${track.title} · ${daily.message}` },
        true
      );
    } else {
      showToast(`A tocar @YOUNGFINE: ${track.title}`);
    }
  }, [applyOutcome, showToast]);

  const handleSetRadioVolume = useCallback((vol: number) => {
    const clamped = clamp(vol, 0, 1);
    setRadioVolume(clamped);
    stageAudioRef.current?.setRadioVolume(clamped);
  }, []);

  const handleNextStageTrack = useCallback(() => {
    const nextIdx = (stageTrackIdxRef.current + 1) % STAGE_TRACKS.length;
    setStageTrackIdx(nextIdx);
    setStagePausedByUser(false);
    const track = STAGE_TRACKS[nextIdx];
    setRadioPlaying(false);
    stageAudioRef.current?.playTrack(track);
    stageAudioRef.current?.setSpatialState(
      nearbyRef.current.stageZone?.distance ?? 8,
      gameStateRef.current.region === 'young_fine'
    );
    engineRef.current?.setStagePlaybackState(track.title, track.artist, true);
    setStagePlaying(true);
    showToast(`Palco Young Fine a tocar: ${track.title}`);
  }, [showToast]);

  const handleSetStageVolume = useCallback((vol: number) => {
    const clamped = clamp(vol, 0, 1);
    setStageVolume(clamped);
    stageAudioRef.current?.setMasterVolume(clamped);
  }, []);

  const handleSetPlayerEmote = useCallback((emote: CharacterEmote) => {
    setPlayerEmote(emote);
    engineRef.current?.setPlayerEmote(emote);
    mpClientRef.current?.sendMove(
      gameStateRef.current.region,
      gameStateRef.current.playerPos.x,
      0,
      gameStateRef.current.playerPos.z,
      gameStateRef.current.playerPos.rotY,
      false,
      gameStateRef.current.level,
      emote
    );
  }, []);

  const handleCaptureStagePhoto = useCallback(() => {
    const url = engineRef.current?.captureScreenshotDataUrl();
    if (url) {
      setCapturedPhotoUrl(url);
      soundRef.current?.playInteract();
      showToast('Fotografia da cena capturada!');
    }
  }, [showToast]);

  const handleToggleCameraMode = useCallback(() => {
    const next: CameraMode = cameraModeRef.current === 'third_person' ? 'sims_topdown' : 'third_person';
    setCameraMode(next);
    engineRef.current?.setCameraMode(next);
    showToast(
      next === 'sims_topdown'
        ? 'Vista de Cima (Modo Sims) activada — clica no chão ou objectos para interagir!'
        : 'Câmara em 3ª Pessoa activada.'
    );
  }, [showToast]);

  const handleExitInterior = useCallback(() => {
    const exited = engineRef.current?.exitInterior();
    setActiveInterior(null);
    if (exited) {
      soundRef.current?.playInteract();
      showToast(`Saíste para ${REGION_META[exited.region]?.name ?? 'o exterior'}.`);
    }
  }, [showToast]);

  const handleGoogleSignIn = useCallback(async () => {
    setCloudBusy(true);
    try {
      const user = await signInWithGooglePopup();
      setCloudUser(user);
      const [cloudSave, profiles] = await Promise.all([
        loadCharacterSaveFromCloud(user.uid),
        fetchPublicProfiles(),
      ]);
      setPublicResidents(profiles);
      if (cloudSave) {
        setCloudLoadedSave(cloudSave);
        saveToStorage(cloudSave);
        showToast(`Sessão Google iniciada (${user.displayName ?? 'Jogador'}) · Progresso carregado da nuvem!`);
      } else {
        await saveCharacterToCloud(user.uid, gameStateRef.current);
        const refreshed = await fetchPublicProfiles();
        setPublicResidents(refreshed);
        showToast(`Conta Google ligada (${user.displayName ?? 'Jogador'}) · Guardado na nuvem!`);
      }
    } catch {
      showToast('Não foi possível concluir a autenticação Google neste momento.');
    } finally {
      setCloudBusy(false);
    }
  }, [showToast]);

  const handleGoogleSignOut = useCallback(async () => {
    setCloudBusy(true);
    try {
      await signOutFirebase();
      setCloudUser(null);
      setCloudLoadedSave(null);
      setPublicResidents([]);
      showToast('Sessão Google terminada.');
    } finally {
      setCloudBusy(false);
    }
  }, [showToast]);

  const handleOpenInteractable = useCallback(
    (ctx: NearbyContext) => {
      const int = ctx.interactable;
      if (!int) {
        if (ctx.stageZone?.inZone) {
          toggleStageMusic();
        }
        return;
      }

      if (int.type === 'collectible' && int.collectibleId) {
        const res = collectWorldItem(gameStateRef.current, int.collectibleId);
        applyOutcome(res, true);
        if (res.ok) {
          engineRef.current?.syncCollectedItems(res.state.collectedIds);
        }
        return;
      }

      if (int.type === 'enter_building' && int.interiorId) {
        stopStageMusic();
        soundRef.current?.playInteract();
        engineRef.current?.enterInterior(int.interiorId);
        setActiveInterior(int.interiorId);
        if (cameraModeRef.current !== 'sims_topdown') {
          engineRef.current?.setCameraMode('sims_topdown');
          setCameraMode('sims_topdown');
        }
        if (int.interiorId === 'market' || int.interiorId === 'restaurant') {
          const marketTask = triggerDailyTask(gameStateRef.current, 'visit_market');
          if (marketTask.ok) {
            setGameState(marketTask.state);
            soundRef.current?.playCoinChime();
            showToast(`Entraste em: ${INTERIOR_META[int.interiorId].title} · ${marketTask.message}`);
            return;
          }
        }
        showToast(`Entraste em: ${INTERIOR_META[int.interiorId].title}. Clica no chão ou nos móveis para interagir!`);
        return;
      }

      if (int.type === 'exit_building') {
        handleExitInterior();
        return;
      }

      if (int.type === 'interior_bed') {
        const res = restAtHome(gameStateRef.current);
        applyOutcome(res, false);
        engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
        return;
      }

      if (int.type === 'interior_stove') {
        const res = cookAtHome(gameStateRef.current);
        applyOutcome(res, false);
        engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
        return;
      }

      if (int.type === 'interior_bath') {
        const res = showerAtHome(gameStateRef.current);
        applyOutcome(res, false);
        engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
        return;
      }

      if (int.type === 'interior_studio') {
        const res = recordStudioTrack(gameStateRef.current);
        applyOutcome(res, true);
        engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
        return;
      }

      if (int.type === 'interior_medical_bed' || int.type === 'hospital') {
        soundRef.current?.playInteract();
        setActiveModal('hospital');
        return;
      }

      if (int.type === 'interior_desk') {
        soundRef.current?.playInteract();
        const curInt = engineRef.current?.getActiveInterior();
        if (curInt === 'police') setActiveModal('police');
        else if (curInt === 'school') setActiveModal('study');
        else if (curInt === 'market' || curInt === 'restaurant') {
          const marketTask = triggerDailyTask(gameStateRef.current, 'visit_market');
          if (marketTask.ok) applyOutcome(marketTask, true);
          setActiveModal('shop');
        } else if (curInt === 'civic') {
          setEventsInitialTab('elections');
          setActiveModal('events');
        } else {
          setActiveModal('work');
        }
        return;
      }

      if (int.type === 'stage') {
        if (!stagePlayingRef.current) {
          toggleStageMusic();
        }
        setStageVideoOpen(true);
        return;
      }

      if (int.type === 'bench') {
        engineRef.current?.sitAtSpot(
          int.seatX ?? int.x,
          int.seatZ ?? int.z,
          int.seatRotY ?? 0,
          int.title
        );
        const res = restWhileSitting(gameStateRef.current, int.title);
        applyOutcome(res, false);
        return;
      }

      soundRef.current?.playInteract();
      if (int.type === 'caop_market') {
        setCaopSector(int.caopSector ?? 'caop_a');
        setActiveModal('caop_market');
      } else if (int.type === 'market' || int.type === 'restaurant') {
        const marketTask = triggerDailyTask(gameStateRef.current, 'visit_market');
        if (marketTask.ok) applyOutcome(marketTask, true);
        setActiveModal('shop');
      } else if (int.type === 'workshop' || int.type === 'farm') {
        setActiveModal('work');
      } else if (int.type === 'school') {
        setActiveModal('study');
      } else if (int.type === 'housing') {
        setActiveModal('build');
      } else if (int.type === 'bus_stop') {
        setActiveModal('travel');
      } else if (int.type === 'police') {
        setActiveModal('police');
      } else if (int.type === 'festival') {
        setEventsInitialTab('festival');
        setActiveModal('events');
      } else if (int.type === 'election') {
        setEventsInitialTab('elections');
        setActiveModal('events');
      } else if (int.type === 'auction') {
        setEventsInitialTab('auctions');
        setActiveModal('events');
      } else if (int.type === 'beach') {
        const prev = gameStateRef.current;
        const prog = applyXpGain(prev.level, prev.xp, 15);
        setGameState({
          ...prev,
          level: prog.level,
          xp: prog.xp,
          needs: {
            ...prev.needs,
            energy: clamp(prev.needs.energy + 20, 0, 100),
            hygiene: clamp(prev.needs.hygiene + 25, 0, 100),
            social: clamp(prev.needs.social + 15, 0, 100),
          },
        });
        showToast('Relaxaste na Praia da Ilha de Luanda! +20 Energia · +25 Higiene · +15 XP');
      } else if (int.type === 'npc') {
        const targetNpcId = ctx.zungueiraId ?? int.npcId ?? null;
        const npcDef = targetNpcId ? NPCS.find((n) => n.id === targetNpcId) : undefined;
        if (ctx.zungueiraId || npcDef?.roleKind === 'zungueira') {
          const zId = targetNpcId!;
          setFocusedNpcId(zId);
          setZungueiraContext({
            npcId: zId,
            confiscated: Boolean(ctx.zungueiraConfiscated),
          });
          setActiveModal('zungueira');
        } else {
          setFocusedNpcId(int.npcId ?? null);
          setActiveModal('social');
        }
      }
    },
    [applyOutcome, handleExitInterior, showToast, stopStageMusic, toggleStageMusic]
  );

  // Initialize SoundEngine, StageAudioEngine & Three.js WorldEngine ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const sound = new SoundEngine();
    soundRef.current = sound;
    const stageAudio = new StageAudioEngine();
    stageAudioRef.current = stageAudio;

    const engine = new WorldEngine(mount, gameStateRef.current.appearance, sound, {
      onNearbyChange: (ctx) => {
        setNearby(ctx);
        const inYf = gameStateRef.current.region === 'young_fine' && !activeInteriorRef.current;
        const dist = ctx.stageZone?.distance ?? 999;
        stageAudio.setSpatialState(dist, inYf);
        if (
          inYf &&
          dist <= 34 &&
          !stagePausedByUserRef.current &&
          !radioPlayingRef.current &&
          !stagePlayingRef.current
        ) {
          const track = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
          stageAudio.playTrack(track);
          engineRef.current?.setStagePlaybackState(track.title, track.artist, true);
          setStagePlaying(true);
          if (!visitedStageRef.current) {
            visitedStageRef.current = true;
            const res = visitYoungFineConcert(gameStateRef.current);
            applyOutcome(res, true);
          }
        } else if (stagePlayingRef.current && (!inYf || dist > 38)) {
          stopStageMusic(false);
        }
      },
      onPlayerMoveSync: (x, y, z, rotY, isDriving) => {
        mpClientRef.current?.sendMove(
          gameStateRef.current.region,
          x,
          y,
          z,
          rotY,
          isDriving,
          gameStateRef.current.level,
          playerEmoteRef.current
        );
      },
      onNeedsStep: (dtGameMinutes, isSprinting, isDriving) => {
        setGameState((prev) => {
          const nextTime = (prev.timeOfDayMinutes + dtGameMinutes) % 1440;
          const wrapped = prev.timeOfDayMinutes + dtGameMinutes >= 1440 ? 1 : 0;
          engineRef.current?.setTimeOfDay(nextTime);
          const nextState: GameState = {
            ...prev,
            needs: stepNeeds(prev.needs, dtGameMinutes, isSprinting, isDriving),
            timeOfDayMinutes: nextTime,
            dayCount: prev.dayCount + wrapped,
          };
          return wrapped > 0 ? ensureDailyTasksForDay(nextState) : nextState;
        });
      },
      onMinimapUpdate: (snap) => {
        minimapRef.current = snap;
      },
      onInteractTrigger: handleOpenInteractable,
      onVehicleStateChange: (label) => {
        setDrivingLabel(label);
        const transition = resolveCarRadioTransition({
          radioPlaying: radioPlayingRef.current,
          carRadioAutoStarted: carRadioAutoStartedRef.current,
          enteringVehicle: Boolean(label),
        });
        carRadioAutoStartedRef.current = transition.nextCarRadioAutoStarted;

        if (label) {
          if (transition.shouldPlayRadio) {
            soundRef.current?.unlock();
            const stageTrack = STAGE_TRACKS[stageTrackIdxRef.current] ?? STAGE_TRACKS[0];
            engineRef.current?.setStagePlaybackState(stageTrack.title, stageTrack.artist, false);
            setStagePlaying(false);
            const track = STAGE_TRACKS[radioTrackIdxRef.current] ?? STAGE_TRACKS[0];
            stageAudioRef.current?.playRadioTrack(track);
            setRadioPlaying(true);

            const daily = triggerDailyTask(gameStateRef.current, 'listen_young_fine');
            if (daily.ok) {
              applyOutcome(
                {
                  ...daily,
                  message: `A conduzir ${label} · Rádio do Veículo (@YOUNGFINE): ${track.title} · ${daily.message}`,
                },
                true
              );
            } else {
              showToast(`A conduzir ${label} · Rádio do Veículo ligada (@YOUNGFINE: ${track.title})`);
            }
          } else {
            showToast(`Entraste em: ${label}. Usa WASD para conduzir e [F] para sair.`);
          }
        } else if (!transition.shouldPlayRadio && radioPlayingRef.current) {
          stopRadioMusic();
          showToast('Saíste do veículo · Rádio do veículo desligada.');
        }
      },
      onCriminalApproach: (encounter) => {
        if (screenStateRef.current !== 'playing') return;
        if (criminalEncounterRef.current || activeModalRef.current) return;
        const risk = nearbyRef.current.securityZone?.riskScore ?? 0.65;
        if (!canTriggerRobbery(gameStateRef.current, Date.now(), risk)) return;
        soundRef.current?.playInteract();
        engineRef.current?.setScreenState('paused');
        setCriminalEncounter(encounter);
      },
      onCriminalCatch: (info) => {
        if (screenStateRef.current !== 'playing') return;
        const res = executeAutomaticRobbery(
          gameStateRef.current,
          info.npcName,
          info.zoneName,
          Date.now()
        );
        setGameState(res.state);
        showToast(res.message);
        soundRef.current?.playInteract();
      },
      onZungueiraConfiscated: (info) => {
        if (screenStateRef.current !== 'playing') return;
        showToast(
          `Fiscalização: ${info.policeName} deu corrida a ${info.zungueiraName} junto a ${info.zoneName} e confiscou os produtos!`
        );
        soundRef.current?.playInteract();
      },
      onCriminalArrested: (info) => {
        if (screenStateRef.current !== 'playing') return;
        showToast(
          info.phase === 'caught'
            ? `Polícia: ${info.policeName} capturou ${info.criminalName} e está a levá-lo para ${info.esquadraLabel}!`
            : `Esquadra: ${info.criminalName} foi detido por ${info.policeName} em ${info.esquadraLabel}.`
        );
        soundRef.current?.playInteract();
      },
      onSitStateChange: (seatTitle) => {
        setSeatedTitle(seatTitle);
      },
      onSitRejected: (msg) => {
        showToast(msg);
      },
      onStageVideoTrackSync: (videoId) => {
        const idx = findStageTrackIndexByVideoId(videoId);
        if (idx >= 0) {
          setStageTrackIdx(idx);
          const track = STAGE_TRACKS[idx];
          engineRef.current?.setStagePlaybackState(track.title, track.artist, stagePlayingRef.current);
        }
      },
    });

    engineRef.current = engine;
    if (gameStateRef.current.region !== 'viana' || gameStateRef.current.housingLevel !== 1) {
      engine.loadRegion(gameStateRef.current.region, gameStateRef.current.housingLevel);
    }
    engine.setScreenState(screenStateRef.current);
    engine.syncCollectedItems(gameStateRef.current.collectedIds);
    engine.setPlayerPosition(
      gameStateRef.current.playerPos.x,
      gameStateRef.current.playerPos.z,
      gameStateRef.current.playerPos.rotY
    );
    engine.setTimeOfDay(gameStateRef.current.timeOfDayMinutes);

    return () => {
      engine.dispose();
      sound.dispose();
      stageAudio.dispose();
      engineRef.current = null;
      soundRef.current = null;
      stageAudioRef.current = null;
    };
  }, [applyOutcome, handleOpenInteractable, showToast, stopRadioMusic, stopStageMusic]);

  // Sync live 3D CSS3D YouTube screen & spatial distance audio on Palco Young Fine
  useEffect(() => {
    const track = STAGE_TRACKS[stageTrackIdx] ?? STAGE_TRACKS[0];
    const videoId = track.youtubeVideoId ?? 'TbaP7d0sZ98';
    const overlayBlocked = Boolean(
      screenState !== 'playing' ||
        activeInterior ||
        activeModal ||
        stageVideoOpen ||
        criminalEncounter ||
        codexOpen ||
        capturedPhotoUrl
    );
    engineRef.current?.setStageVideoMediaState({
      videoId,
      shouldPlayAudio: !stagePausedByUser && !radioPlaying,
      volume: stageVolume,
      muted,
      overlayBlocked,
    });
  }, [
    activeInterior,
    activeModal,
    capturedPhotoUrl,
    codexOpen,
    criminalEncounter,
    muted,
    radioPlaying,
    screenState,
    stagePausedByUser,
    stageTrackIdx,
    stageVolume,
    stageVideoOpen,
  ]);

  // Sync offscreen Rádio Luanda real @YOUNGFINE audio bridge + listen for sequential video changes
  useEffect(() => {
    syncRadioIframePlayback(radioPlaying && screenState === 'playing', radioVolume, muted);
  }, [muted, radioAnchorVideoId, radioFreqIdx, radioPlaying, radioVolume, screenState, syncRadioIframePlayback]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== radioIframeRef.current?.contentWindow) return;
      if (typeof event.data !== 'string') return;
      try {
        const payload = JSON.parse(event.data) as {
          info?: { playerState?: number; videoData?: { video_id?: string } };
        };
        const vid = payload?.info?.videoData?.video_id;
        if (vid) {
          const matchedIdx = findStageTrackIndexByVideoId(vid);
          if (matchedIdx >= 0 && matchedIdx !== radioTrackIdxRef.current) {
            setRadioTrackIdx(matchedIdx);
          }
        } else if (payload?.info?.playerState === 0 && radioPlayingRef.current) {
          const nextIdx = getNextChannelTrackIndex(radioTrackIdxRef.current);
          setRadioTrackIdx(nextIdx);
        }
      } catch {
        // Ignore unrelated cross-frame payloads
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // WebSocket Multiplayer Client lifecycle when playing
  useEffect(() => {
    if (screenState !== 'playing') return;

    const mp = new MultiplayerClient(playerId, {
      onStatusChange: (connected) => setWsConnected(connected),
      onPlayersChange: (allPeers) => {
        setPeers(allPeers);
        engineRef.current?.syncRemotePlayers(allPeers, playerId);
      },
      onChatMessage: (msg) => {
        setChatMessages((prev) => [...prev.slice(-39), msg]);
      },
      onChatHistory: (history) => setChatMessages(history),
      onEventsUpdate: (nextEvents) => setEventsState(nextEvents),
      onActionAck: (ack) => {
        if (ack.kind === 'event_reward' && ack.ok) {
          const res = awardCommunityEventParticipation(
            gameStateRef.current,
            ack.eventTitle ?? 'Evento Comunitário',
            ack.rewardKz ?? 4000,
            ack.rewardXp ?? 40
          );
          applyOutcome(res, true);
          return;
        }
        showToast(ack.message);
        if (ack.ok) {
          soundRef.current?.playInteract();
        }
      },
      onP2PTradeSettled: (settlement: P2PTradeSettlement) => {
        const res = applyP2PSaleOutcome(gameStateRef.current, settlement);
        applyOutcome(res, res.ok);
      },
    });

    mpClientRef.current = mp;
    mp.connect({
      name: gameStateRef.current.characterName,
      region: gameStateRef.current.region,
      x: gameStateRef.current.playerPos.x,
      y: 0,
      z: gameStateRef.current.playerPos.z,
      rotY: gameStateRef.current.playerPos.rotY,
      isDriving: false,
      level: gameStateRef.current.level,
      emote: playerEmoteRef.current,
      appearance: gameStateRef.current.appearance,
    });

    return () => {
      mp.disconnect();
      mpClientRef.current = null;
    };
  }, [applyOutcome, playerId, screenState, showToast]);

  const enterPlayingWorld = useCallback(
    (stateToPlay: GameState) => {
      (document.activeElement as HTMLElement | null)?.blur();
      soundRef.current?.unlock();
      soundRef.current?.startAmbient();
      stopStageMusic();
      stopRadioMusic();
      setPlayerEmote('none');
      setActiveInterior(null);
      engineRef.current?.setPlayerEmote('none');

      setGameState(stateToPlay);
      saveToStorage(stateToPlay);
      setCriminalEncounter(null);

      if (engineRef.current) {
        engineRef.current.setPlayerAppearance(stateToPlay.appearance);
        engineRef.current.loadRegion(stateToPlay.region, stateToPlay.housingLevel);
        engineRef.current.syncCollectedItems(stateToPlay.collectedIds);
        engineRef.current.setPlayerPosition(
          stateToPlay.playerPos.x,
          stateToPlay.playerPos.z,
          stateToPlay.playerPos.rotY
        );
        engineRef.current.setTimeOfDay(stateToPlay.timeOfDayMinutes);
        engineRef.current.setScreenState('playing');
      }
      setActiveModal(null);
      setScreenState('playing');
    },
    [stopStageMusic]
  );

  const handleStartNewGame = useCallback(() => {
    const fresh = createInitialGameState('Kiala Mendes', DEFAULT_APPEARANCE, 'viana');
    enterPlayingWorld(fresh);
    showToast('Bem-vindo a Luanda · Viana! Usa WASD ou clique no chão, [V] Vista de Cima e [E] para entrar.');
  }, [enterPlayingWorld, showToast]);

  const handleContinueSaved = useCallback(() => {
    const saved = cloudLoadedSave ?? loadSavedState();
    if (saved) {
      enterPlayingWorld(saved);
      showToast(`Bem-vindo de volta, ${saved.characterName}!`);
    } else {
      handleStartNewGame();
    }
  }, [cloudLoadedSave, enterPlayingWorld, handleStartNewGame, showToast]);

  const handleTravelRegion = useCallback(
    (targetRegion: RegionId) => {
      stopStageMusic(false);
      setStagePausedByUser(false);
      setStageVideoOpen(false);
      setSeatedTitle(null);
      setPlayerEmote('none');
      setActiveInterior(null);
      engineRef.current?.setPlayerEmote('none');
      const res = travelToRegion(gameStateRef.current, targetRegion);
      applyOutcome(res, false);
      if (res.ok) {
        engineRef.current?.loadRegion(res.state.region, res.state.housingLevel);
        engineRef.current?.syncCollectedItems(res.state.collectedIds);
        engineRef.current?.setPlayerPosition(
          res.state.playerPos.x,
          res.state.playerPos.z,
          res.state.playerPos.rotY
        );
        mpClientRef.current?.sendMove(
          res.state.region,
          res.state.playerPos.x,
          0,
          res.state.playerPos.z,
          res.state.playerPos.rotY,
          false,
          res.state.level,
          'none'
        );
        setActiveModal(null);
      }
    },
    [applyOutcome, stopStageMusic]
  );

  // Global keyboard shortcuts (Enter/Space on title, Esc/P pause, M mute, H zen HUD, G dance/docs, E stage fallback)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (screenState === 'title' && !codexOpen && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        if (savedOnBoot) handleContinueSaved();
        else handleStartNewGame();
        return;
      }

      if (e.code === 'Escape' || (e.code === 'KeyP' && screenState === 'playing')) {
        if (stageVideoOpen) {
          setStageVideoOpen(false);
          return;
        }
        if (capturedPhotoUrl) {
          setCapturedPhotoUrl(null);
          return;
        }
        if (codexOpen) {
          setCodexOpen(false);
          return;
        }
        if (criminalEncounter) return;
        if (activeModal) {
          setActiveModal(null);
          return;
        }
        if (screenState === 'playing') {
          engineRef.current?.setScreenState('paused');
          setScreenState('paused');
        } else if (screenState === 'paused') {
          engineRef.current?.setScreenState('playing');
          setScreenState('playing');
        }
        return;
      }

      if (screenState === 'playing') {
        if (e.code === 'KeyM') {
          const nowMuted = soundRef.current?.toggleMute() ?? false;
          stageAudioRef.current?.setMuted(nowMuted);
          setMuted(nowMuted);
        } else if (e.code === 'KeyH') {
          setHudCollapsed((c) => !c);
        } else if (e.code === 'KeyV') {
          handleToggleCameraMode();
        } else if (e.code === 'KeyT') {
          setActiveModal((prev) => (prev === 'phone' ? null : 'phone'));
        } else if (e.code === 'KeyE') {
          if (!nearbyRef.current.interactable && nearbyRef.current.stageZone?.inZone) {
            toggleStageMusic();
          }
        } else if (e.code === 'KeyG') {
          if (nearbyRef.current.stageZone?.inZone || gameStateRef.current.region === 'young_fine') {
            const nextEmote: CharacterEmote = playerEmoteRef.current === 'dance' ? 'none' : 'dance';
            handleSetPlayerEmote(nextEmote);
          } else {
            setCodexOpen((o) => !o);
          }
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    activeModal,
    capturedPhotoUrl,
    codexOpen,
    criminalEncounter,
    handleContinueSaved,
    handleSetPlayerEmote,
    handleStartNewGame,
    handleToggleCameraMode,
    savedOnBoot,
    screenState,
    stageVideoOpen,
    toggleStageMusic,
  ]);

  const effectiveSaved = cloudLoadedSave ?? savedOnBoot;
  const savedSummary = useMemo(() => {
    if (!effectiveSaved) return null;
    return {
      name: effectiveSaved.characterName,
      regionLabel: REGION_META[effectiveSaved.region]?.name ?? 'Luanda · Viana',
      moneyKz: formatKwanza(effectiveSaved.moneyKz),
    };
  }, [effectiveSaved]);

  const currentStageTrack = STAGE_TRACKS[stageTrackIdx] ?? STAGE_TRACKS[0];
  const currentRadioStation = RADIO_FREQUENCIES[radioFreqIdx] ?? RADIO_FREQUENCIES[0];
  const currentRadioTrack = STAGE_TRACKS[radioTrackIdx] ?? currentRadioStation.track;
  const radioPlaylistIds = buildSequentialPlaylistIds(radioAnchorVideoId).join(',');
  const radioEmbedOrigin = typeof window !== 'undefined' ? encodeURIComponent(window.location.origin) : '';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#17191F]">
      {/* Dedicated WebGL Mount Container isolated from React HUD updates */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Offscreen Real @YOUNGFINE YouTube Audio Bridge for Rádio Luanda / Car Radio (Sequential All-Channel Loop) */}
      {screenState === 'playing' && radioPlaying && (
        <iframe
          ref={radioIframeRef}
          key={radioAnchorVideoId}
          data-testid="radio-youtube-iframe"
          src={`https://www.youtube.com/embed/${radioAnchorVideoId}?enablejsapi=1&autoplay=1&mute=${muted ? 1 : 0}&playsinline=1&loop=1&playlist=${radioPlaylistIds}&controls=0&rel=0&origin=${radioEmbedOrigin}`}
          title={`Rádio Luanda @YOUNGFINE — ${currentRadioTrack.title}`}
          allow="autoplay; encrypted-media"
          aria-hidden="true"
          tabIndex={-1}
          onLoad={() => {
            try {
              radioIframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'listening', id: 'radio_yt_bridge' }),
                '*'
              );
            } catch {
              // Ignore cross-origin before frame ready
            }
            syncRadioIframePlayback(
              radioPlayingRef.current,
              radioVolumeRef.current,
              mutedRef.current
            );
          }}
          className="fixed -left-[9999px] top-0 w-64 h-36 opacity-0 pointer-events-none border-0"
        />
      )}

      {screenState === 'title' && (
        <TitleScreen
          hasSavedGame={Boolean(savedSummary)}
          savedSummary={savedSummary}
          cloudUser={cloudUser ? { uid: cloudUser.uid, displayName: cloudUser.displayName } : null}
          cloudBusy={cloudBusy}
          onNewGame={handleStartNewGame}
          onContinue={handleContinueSaved}
          onOpenCreator={() => {
            engineRef.current?.setScreenState('creator');
            setScreenState('creator');
          }}
          onOpenExplore={() => {
            const fresh = createInitialGameState('Viajante', DEFAULT_APPEARANCE, 'young_fine');
            enterPlayingWorld(fresh);
            showToast('A explorar YOUNG FINE STREET em Luanda!');
          }}
          onOpenCodex={() => setCodexOpen(true)}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onGoogleSignOut={() => void handleGoogleSignOut()}
        />
      )}

      {screenState === 'creator' && (
        <CharacterCreator
          initialName={gameState.characterName}
          initialAppearance={gameState.appearance}
          initialRegion={gameState.region}
          onAppearancePreview={(app: CharacterAppearance) => {
            engineRef.current?.setPlayerAppearance(app);
          }}
          onPreviewAnimChange={(mode) => {
            engineRef.current?.setCreatorPreviewAnim(mode);
          }}
          onZoomDelta={(delta) => {
            engineRef.current?.adjustCreatorZoom(delta);
          }}
          onResetCamera={() => {
            engineRef.current?.resetCreatorRotation();
          }}
          onConfirm={(name, appearance, region) => {
            const created = createInitialGameState(name, appearance, region);
            enterPlayingWorld(created);
            showToast(`Bem-vindo a ${REGION_META[region].name}, ${name}!`);
          }}
          onBack={() => {
            engineRef.current?.setCreatorPreviewAnim('idle');
            engineRef.current?.setScreenState('title');
            setScreenState('title');
          }}
        />
      )}

      {screenState === 'playing' && (
        <>
          <GameHUD
            gameState={gameState}
            minimapRef={minimapRef}
            nearby={nearby}
            drivingLabel={drivingLabel}
            seatedTitle={seatedTitle}
            muted={muted}
            hudCollapsed={hudCollapsed}
            wsConnected={wsConnected}
            onlineCount={peers.length}
            toast={toast}
            stagePlaying={stagePlaying}
            stageTrack={currentStageTrack}
            stageVolume={stageVolume}
            radioPlaying={radioPlaying}
            radioStation={currentRadioStation}
            radioTrack={currentRadioTrack}
            playerEmote={playerEmote}
            cameraMode={cameraMode}
            activeInterior={activeInterior}
            onToggleMute={() => {
              const nowMuted = soundRef.current?.toggleMute() ?? false;
              stageAudioRef.current?.setMuted(nowMuted);
              setMuted(nowMuted);
            }}
            onToggleCollapse={() => setHudCollapsed((c) => !c)}
            onOpenPause={() => {
              engineRef.current?.setScreenState('paused');
              setScreenState('paused');
            }}
            onOpenModal={(m) => {
              if (m === 'codex') {
                setCodexOpen(true);
              } else if (m === 'events') {
                setEventsInitialTab('festival');
                setActiveModal('events');
              } else {
                setFocusedNpcId(null);
                setActiveModal(m);
                if (m === 'shop') {
                  const marketTask = triggerDailyTask(gameStateRef.current, 'visit_market');
                  if (marketTask.ok) applyOutcome(marketTask, true);
                }
                if (m === 'social' && cloudUserRef.current) {
                  void fetchPublicProfiles()
                    .then((profiles) => setPublicResidents(profiles))
                    .catch(() => undefined);
                }
              }
            }}
            onTriggerNearbyInteract={() => handleOpenInteractable(nearby)}
            onToggleVehicle={() => engineRef.current?.toggleVehicle()}
            onToggleSit={() => engineRef.current?.toggleSitInPlace()}
            onTriggerJump={() => engineRef.current?.triggerJump()}
            onToggleCameraMode={handleToggleCameraMode}
            onExitInterior={handleExitInterior}
            onToggleStageMusic={toggleStageMusic}
            onOpenStageVideo={() => setStageVideoOpen(true)}
            onNextStageTrack={handleNextStageTrack}
            onSetStageVolume={handleSetStageVolume}
            onToggleRadio={toggleRadioMusic}
            onNextRadioTrack={handleNextRadioTrack}
            onSetPlayerEmote={handleSetPlayerEmote}
            onCaptureStagePhoto={handleCaptureStagePhoto}
          />

          <InteractionModals
            modal={activeModal}
            gameState={gameState}
            playerId={playerId}
            focusedNpcId={focusedNpcId}
            wsConnected={wsConnected}
            peers={peers}
            chatMessages={chatMessages}
            p2pOffers={eventsState?.p2pOffers ?? []}
            nearPolicePatrol={Boolean(nearby.nearPolicePatrol)}
            caopSector={caopSector}
            zungueiraState={
              zungueiraContext
                ? {
                    npcId: zungueiraContext.npcId,
                    confiscated:
                      nearby.zungueiraId === zungueiraContext.npcId
                        ? Boolean(nearby.zungueiraConfiscated)
                        : zungueiraContext.confiscated,
                  }
                : null
            }
            cloudUser={cloudUser ? { uid: cloudUser.uid, displayName: cloudUser.displayName } : null}
            publicResidents={publicResidents}
            onClose={() => setActiveModal(null)}
            onWork={(jobId) => {
              const res = performWorkShift(gameState, jobId);
              applyOutcome(res, true);
              if (res.ok) engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
            }}
            onStudy={(courseId) => {
              const res = studyCourse(gameState, courseId);
              applyOutcome(res, false);
              if (res.ok) engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
            }}
            onBuy={(item: CatalogItem, consumeNow: boolean) => {
              applyOutcome(buyItem(gameState, item, consumeNow), true);
            }}
            onBuyCaopGood={(good: CatalogItem) => {
              applyOutcome(buyCaopGood(gameState, good), true);
            }}
            onSellCaopGood={(itemId: string, sector: 'caop_a' | 'caop_b' | 'caop_c') => {
              applyOutcome(
                sellAtCaopMarket(gameState, itemId, sector, Boolean(nearby.nearPolicePatrol)),
                true
              );
            }}
            onBuyZungueira={(item: CatalogItem, zungueiraName: string, confiscated: boolean, consumeNow: boolean) => {
              applyOutcome(buyFromZungueira(gameState, item, zungueiraName, confiscated, consumeNow), true);
            }}
            onUseItem={(itemId) => applyOutcome(useInventoryItem(gameState, itemId), false)}
            onSellCollectible={(itemId) => applyOutcome(sellCollectibleItem(gameState, itemId), true)}
            onOfferP2P={(itemId, itemName, rarity, priceKz) => {
              mpClientRef.current?.sendP2POffer(
                itemId,
                itemName,
                rarity,
                priceKz,
                Boolean(nearby.nearPolicePatrol)
              );
            }}
            onCancelP2P={(offerId) => mpClientRef.current?.cancelP2POffer(offerId)}
            onBuyP2P={(offerId) =>
              mpClientRef.current?.buyP2POffer(
                offerId,
                gameState.moneyKz,
                Boolean(nearby.nearPolicePatrol)
              )
            }
            onReportPolice={() => applyOutcome(reportCrimeAndRecover(gameState), true)}
            onVisitHospital={(serviceId) => {
              const res = visitHospital(gameState, serviceId);
              applyOutcome(res, false);
              if (res.ok) engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
            }}
            onRest={() => {
              const res = restAtHome(gameState);
              applyOutcome(res, false);
              engineRef.current?.setTimeOfDay(res.state.timeOfDayMinutes);
            }}
            onUpgradeHouse={() => {
              const res = upgradeHousing(gameState);
              applyOutcome(res, true);
              if (res.ok) {
                engineRef.current?.setHousingLevel(res.state.housingLevel);
              }
            }}
            onTalkNpc={(npcId, npcName) => {
              applyOutcome(socializeWithNPC(gameState, npcId, npcName), false);
            }}
            onRomanceAction={(npcId, npcName, kind) => {
              applyOutcome(flirtOrDateNPC(gameState, npcId, npcName, kind), kind === 'gift');
            }}
            onTravel={handleTravelRegion}
            onSendChat={(text) => {
              mpClientRef.current?.sendChat(text);
            }}
          />

          <StageVideoModal
            open={stageVideoOpen}
            activeTrack={currentStageTrack}
            activeTrackIdx={stageTrackIdx}
            stagePlaying={stagePlaying}
            playerEmote={playerEmote}
            onSelectTrack={(idx) => {
              setStageTrackIdx(idx);
              setStagePausedByUser(false);
              const track = STAGE_TRACKS[idx] ?? STAGE_TRACKS[0];
              setRadioPlaying(false);
              stageAudioRef.current?.playTrack(track);
              engineRef.current?.setStagePlaybackState(track.title, track.artist, true);
              setStagePlaying(true);
              showToast(`Videoclipe seleccionado: ${track.title}`);
            }}
            onToggleStageMusic={toggleStageMusic}
            onSetPlayerEmote={handleSetPlayerEmote}
            onClose={() => setStageVideoOpen(false)}
          />

          <PhoneRadioModal
            open={activeModal === 'phone'}
            gameState={gameState}
            radioPlaying={radioPlaying}
            radioFreqIdx={radioFreqIdx}
            radioVolume={radioVolume}
            muted={muted}
            activeTrack={currentRadioTrack}
            onTogglePlay={toggleRadioMusic}
            onSelectFrequency={handleSelectRadioFrequency}
            onNextTrack={handleNextRadioTrack}
            onSetRadioVolume={handleSetRadioVolume}
            onToggleMute={() => {
              const nowMuted = soundRef.current?.toggleMute() ?? false;
              stageAudioRef.current?.setMuted(nowMuted);
              setMuted(nowMuted);
            }}
            onClose={() => setActiveModal(null)}
          />

          <EventsModal
            open={activeModal === 'events'}
            initialTab={eventsInitialTab}
            playerId={playerId}
            playerBalanceKz={gameState.moneyKz}
            wsConnected={wsConnected}
            eventsState={eventsState}
            onClose={() => setActiveModal(null)}
            onJoinEvent={(eventId) => mpClientRef.current?.joinEvent(eventId)}
            onRegisterCandidate={(roleTitle, proposal) =>
              mpClientRef.current?.registerCandidate(roleTitle, proposal)
            }
            onVoteCandidate={(candidateId) => mpClientRef.current?.voteCandidate(candidateId)}
            onPlaceBid={(lotId, amountKz) =>
              mpClientRef.current?.placeAuctionBid(lotId, amountKz, gameState.moneyKz)
            }
            onTravelRegion={handleTravelRegion}
          />

          <CrimeEncounterModal
            encounter={criminalEncounter}
            playerEnergy={gameState.needs.energy}
            playerHealth={gameState.needs.health}
            playerMoneyKz={gameState.moneyKz}
            onDecide={(decision: RobberyDecision) => {
              if (!criminalEncounter) return;
              const res = resolveRobberyEncounter(gameState, criminalEncounter, decision, Date.now());
              applyOutcome(res, false);
              setCriminalEncounter(null);
              engineRef.current?.setScreenState('playing');
            }}
          />

          {capturedPhotoUrl && (
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Fotografia capturada no jogo"
              className="fixed inset-0 z-40 bg-[#17191F]/80 flex items-center justify-center p-4"
            >
              <div className="w-full max-w-lg bg-[#17191F] border border-[#F4C430]/55 rounded-2xl overflow-hidden shadow-2xl">
                <div className="flex items-center justify-between px-4 py-3 bg-[#252B36] border-b border-[#E8E5DC]/12">
                  <span className="inline-flex items-center gap-2 font-display font-bold text-sm text-[#F4C430]">
                    <Camera className="w-4 h-4" />
                    Recordação de Yellow Bridgeth
                  </span>
                  <button
                    type="button"
                    aria-label="Fechar fotografia"
                    onClick={() => setCapturedPhotoUrl(null)}
                    className="p-1 rounded-lg bg-[#17191F] text-[#E8E5DC] hover:text-[#F4C430] cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="p-4 space-y-3">
                  <img
                    src={capturedPhotoUrl}
                    alt="Captura de ecrã da zona Young Fine Street"
                    className="w-full rounded-xl border border-[#E8E5DC]/15"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <a
                      href={capturedPhotoUrl}
                      download={`yellow-bridgeth-${gameState.region}.png`}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4C430] text-[#17191F] font-bold text-xs hover:bg-[#f7d054]"
                    >
                      <Download className="w-4 h-4" />
                      Guardar Fotografia
                    </a>
                  </div>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {screenState === 'paused' && (
        <PauseModal
          gameState={gameState}
          cloudUser={cloudUser ? { uid: cloudUser.uid, displayName: cloudUser.displayName } : null}
          cloudBusy={cloudBusy}
          onResume={() => {
            engineRef.current?.setScreenState('playing');
            setScreenState('playing');
          }}
          onSave={() => {
            saveToStorage(gameState);
            if (cloudUser) {
              setCloudBusy(true);
              void saveCharacterToCloud(cloudUser.uid, gameState)
                .then(() => fetchPublicProfiles())
                .then((profiles) => {
                  setPublicResidents(profiles);
                  showToast('Progresso guardado localmente e na Nuvem Firebase!');
                })
                .catch(() => {
                  showToast('Guardado localmente (sincronização na nuvem pendente).');
                })
                .finally(() => setCloudBusy(false));
            } else {
              showToast('Progresso guardado no navegador!');
            }
            engineRef.current?.setScreenState('playing');
            setScreenState('playing');
          }}
          onGoogleSignIn={() => void handleGoogleSignIn()}
          onSetTimeOfDay={(mins) => {
            setGameState((prev) => ({ ...prev, timeOfDayMinutes: mins }));
            engineRef.current?.setTimeOfDay(mins);
          }}
          onReturnTitle={() => {
            saveToStorage(gameState);
            if (cloudUser) {
              void saveCharacterToCloud(cloudUser.uid, gameState).catch(() => undefined);
            }
            stopStageMusic();
            stopRadioMusic();
            setPlayerEmote('none');
            engineRef.current?.setPlayerEmote('none');
            setActiveModal(null);
            setCriminalEncounter(null);
            setActiveInterior(null);
            engineRef.current?.loadRegion('viana', gameState.housingLevel);
            engineRef.current?.setScreenState('title');
            setScreenState('title');
          }}
        />
      )}

      <CodexModal open={codexOpen} onClose={() => setCodexOpen(false)} />
    </main>
  );
}
