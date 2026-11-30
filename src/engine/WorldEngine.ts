import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { CSS3DObject, CSS3DRenderer } from 'three/addons/renderers/CSS3DRenderer.js';
import { ESQUADRA_LOCATIONS, POLICE_PATROL_POSITIONS, YOUNG_FINE_STAGE_POS } from '../game/constants';
import { buildSequentialPlaylistIds, computeSpatialStageVolume } from '../game/musicCatalog';
import {
  type CriminalArrestStatus,
  evaluatePoliceCriminalPursuit,
  evaluateSecurityAtPosition,
  evaluateZungueiraEnforcement,
  findNearbySeat,
  findRestrictedVendZone,
  resolveCircleAABBCollision,
} from '../game/simulation';
import type {
  CameraMode,
  CharacterAppearance,
  CharacterEmote,
  CriminalEncounter,
  GameScreenState,
  InteractablePoint,
  InteriorId,
  NearbyContext,
  NPCDefinition,
  RegionId,
  RemotePlayer,
} from '../game/types';
import { createAtmosphere, type AtmosphereRig } from './atmosphere';
import type { SoundEngine } from './audio';
import { createCharacterRig, type CharacterRig } from './characterMesh';
import { buildInteriorWorld } from './interiorBuilder';
import { createProceduralTexturePack, type ProceduralTexturePack } from './textures';
import type { VehicleInstance } from './vehicleMesh';
import { buildRegionWorld, type BuiltRegionWorld } from './worldBuilder';

export interface MinimapSnapshot {
  playerX: number;
  playerZ: number;
  playerRotY: number;
  interactables: Array<{ x: number; z: number; type: InteractablePoint['type']; title: string }>;
  npcs: Array<{ x: number; z: number; name: string }>;
  peers: Array<{ x: number; z: number; name: string }>;
  region: RegionId;
}

export interface EngineCallbacks {
  onNearbyChange: (ctx: NearbyContext) => void;
  onPlayerMoveSync: (x: number, y: number, z: number, rotY: number, isDriving: boolean) => void;
  onNeedsStep: (dtGameMinutes: number, isSprinting: boolean, isDriving: boolean) => void;
  onMinimapUpdate: (snap: MinimapSnapshot) => void;
  onInteractTrigger: (ctx: NearbyContext) => void;
  onVehicleStateChange: (vehicleLabel: string | null) => void;
  onCriminalApproach: (encounter: CriminalEncounter) => void;
  onCriminalCatch?: (info: { npcId: string; npcName: string; zoneName: string }) => void;
  onCriminalArrested?: (info: {
    criminalName: string;
    policeName: string;
    esquadraLabel: string;
    phase: 'caught' | 'delivered';
  }) => void;
  onZungueiraConfiscated?: (info: { zungueiraName: string; policeName: string; zoneName: string }) => void;
  onSitStateChange?: (seatTitle: string | null) => void;
  onSitRejected?: (message: string) => void;
  onStageVideoTrackSync?: (videoId: string) => void;
}

interface NPCRuntime {
  def: NPCDefinition;
  rig: CharacterRig;
  x: number;
  z: number;
  rotY: number;
  waypointIdx: number;
  waitTimer: number;
  isChasing: boolean;
  lastCatchMs: number;
  confiscatedUntilMs: number;
  chaseTargetNpc: NPCRuntime | null;
  pursuedByPolice: NPCRuntime | null;
  arrestStatus: CriminalArrestStatus;
  detainedUntilMs: number;
  pursuingCriminal: NPCRuntime | null;
  escortingCriminal: NPCRuntime | null;
  arrestedByPolice: NPCRuntime | null;
  lastArrestNoticeMs: number;
}

// Pre-allocated zero-GC scratch helpers
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _moveVec = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _raycaster = new THREE.Raycaster();

export class WorldEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private cssRenderer: CSS3DRenderer;
  private cssScene: THREE.Scene;
  private stageVideoCssObj: CSS3DObject;
  private stageScreenWrap: HTMLDivElement;
  private stageVideoIframe: HTMLIFrameElement;
  private currentStageVideoId = 'TbaP7d0sZ98';
  private stageAudioAllowed = true;
  private stageTargetVolume = 0.72;
  private stageAudioMuted = false;
  private stageOverlayBlocked = false;
  private userHasInteracted = false;
  private lastStageAudioCmdKey = '';
  private stageAudioSyncAccum = 0;

  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  private atmosphere: AtmosphereRig;
  private sound: SoundEngine;
  private callbacks: EngineCallbacks;

  private currentWorld: BuiltRegionWorld | null = null;
  private playerRig: CharacterRig;
  private npcs: NPCRuntime[] = [];
  private remotePeers = new Map<string, { data: RemotePlayer; rig: CharacterRig; targetX: number; targetZ: number; targetRotY: number }>();

  private screenState: GameScreenState = 'title';
  private activeRegion: RegionId = 'viana';
  private activeInterior: InteriorId | null = null;
  private savedExteriorPos: { region: RegionId; x: number; z: number; rotY: number } | null = null;
  private housingLevel = 1;
  private timeOfDayMinutes = 16 * 60 + 20;

  // Player spatial state
  private playerX = 0;
  private playerZ = 4;
  private playerRotY = Math.PI;
  private playerEmote: CharacterEmote = 'none';
  private stageMusicActive = false;
  private drivingVehicle: VehicleInstance | null = null;
  private playerJumpY = 0;
  private playerJumpVel = 0;
  private isGrounded = true;
  private isSitting = false;
  private seatedTitle: string | null = null;
  private preSitPos: { x: number; z: number } | null = null;

  // Camera & Sims Click-to-Move state
  private cameraMode: CameraMode = 'third_person';
  private camYaw = 0;
  private camPitch = 0.34;
  private camDist = 8.4;
  private isDraggingCam = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private clickMoveTarget: {
    x: number;
    z: number;
    pendingInteract?: InteractablePoint;
  } | null = null;
  private clickTargetMesh: THREE.Mesh;

  // Creator 3D Studio Rig (Pedestal + 3-point lighting + Orbit/Zoom/Anim preview)
  private creatorStudioGroup: THREE.Group;
  private creatorYaw = 0.28;
  private creatorUserDragged = false;
  private creatorZoomDist = 2.85;
  private creatorPreviewAnim: 'idle' | 'walk' | 'run' = 'idle';
  private creatorPreviewRotY = 0.28;

  // Input & network delta state
  private keys = new Set<string>();
  private stepAccum = 0;
  private hudSyncAccum = 0.2;
  private netSyncAccum = 0;
  private lastSentX = NaN;
  private lastSentZ = NaN;
  private lastSentRotY = NaN;
  private lastSentDriving = false;
  private lastSentAtMs = 0;
  private needsAccum = 0;
  private lastNearbyKey = '';
  private collectedIds = new Set<string>();
  private lastCriminalCheckMs = 0;

  private startTimeMs = performance.now();
  private lastFrameTimeMs = performance.now();
  private frameId = 0;
  private disposed = false;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialAppearance: CharacterAppearance,
    sound: SoundEngine,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.sound = sound;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: this.isSoftwareGl,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.setAttribute('data-testid', 'yellow-bridgeth-canvas');

    container.appendChild(this.renderer.domElement);

    // Three.js CSS3D Layer for live in-world YouTube playback on the 3D Palco Young Fine LED screen
    this.cssScene = new THREE.Scene();
    this.cssRenderer = new CSS3DRenderer();
    this.cssRenderer.setSize(width, height);
    this.cssRenderer.domElement.style.position = 'absolute';
    this.cssRenderer.domElement.style.inset = '0';
    this.cssRenderer.domElement.style.width = '100%';
    this.cssRenderer.domElement.style.height = '100%';
    this.cssRenderer.domElement.style.pointerEvents = 'none';
    this.cssRenderer.domElement.style.overflow = 'hidden';
    this.cssRenderer.domElement.style.zIndex = '1';
    this.cssRenderer.domElement.style.display = 'none';
    container.appendChild(this.cssRenderer.domElement);

    const stageScreenWrap = document.createElement('div');
    stageScreenWrap.style.width = '960px';
    stageScreenWrap.style.height = '393px';
    stageScreenWrap.style.background = `#0B0D13 url(https://i.ytimg.com/vi/${this.currentStageVideoId}/hqdefault.jpg) center/cover no-repeat`;
    stageScreenWrap.style.border = '4px solid #F4C430';
    stageScreenWrap.style.boxSizing = 'border-box';
    stageScreenWrap.style.pointerEvents = 'none';
    stageScreenWrap.style.overflow = 'hidden';
    this.stageScreenWrap = stageScreenWrap;

    const iframe = document.createElement('iframe');
    iframe.setAttribute('data-testid', 'stage-3d-youtube-iframe');
    iframe.title = 'Palco Young Fine — Vídeo em Tempo Real';
    iframe.style.width = '100%';
    iframe.style.height = '100%';
    iframe.style.border = '0';
    iframe.style.pointerEvents = 'none';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    const originParam = encodeURIComponent(window.location.origin);
    const playlistIds = buildSequentialPlaylistIds(this.currentStageVideoId).join(',');
    iframe.src = `https://www.youtube.com/embed/${this.currentStageVideoId}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&loop=1&playlist=${playlistIds}&controls=0&modestbranding=1&rel=0&origin=${originParam}`;
    iframe.addEventListener('load', () => {
      try {
        iframe.contentWindow?.postMessage(
          JSON.stringify({ event: 'listening', id: 'stage_3d_yt' }),
          '*'
        );
      } catch {
        // Ignore cross-origin before frame ready
      }
    });
    stageScreenWrap.appendChild(iframe);
    this.stageVideoIframe = iframe;

    this.stageVideoCssObj = new CSS3DObject(stageScreenWrap);
    // Exact 13.2m x 5.4m LED plane dimensions in front of stage backdrop at Z = -22 - 3.64
    this.stageVideoCssObj.position.set(YOUNG_FINE_STAGE_POS.x, 5.2, YOUNG_FINE_STAGE_POS.z - 3.64);
    this.stageVideoCssObj.scale.set(13.2 / 960, 5.4 / 393, 1);
    this.stageVideoCssObj.visible = false;
    this.cssScene.add(this.stageVideoCssObj);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, width / height, 0.25, 420);
    this.camera.position.set(0, 12, 26);

    // Mandatory RoomEnvironment IBL for realistic PBR metals/glass
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createProceduralTexturePack(maxAniso);
    this.atmosphere = createAtmosphere(this.scene, this.isSoftwareGl);

    // Player articulated character rig
    this.playerRig = createCharacterRig(initialAppearance, this.textures.contactShadow);
    this.scene.add(this.playerRig.root);

    // Sims Click-to-Move ground target ring
    this.clickTargetMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.52, 24),
      new THREE.MeshBasicMaterial({
        color: '#F4C430',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.9,
      })
    );
    this.clickTargetMesh.rotation.x = -Math.PI / 2;
    this.clickTargetMesh.visible = false;
    this.scene.add(this.clickTargetMesh);

    // Character Creator 3D Studio Pedestal, Cyclorama Backdrop & 3-Point Lighting (toggled on in 'creator' screen)
    this.creatorStudioGroup = new THREE.Group();
    this.creatorStudioGroup.position.set(0.62, 0, 4);
    this.creatorStudioGroup.visible = false;

    const studioFloor = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 0.04, 48),
      new THREE.MeshStandardMaterial({ color: '#141821', roughness: 0.88, metalness: 0.1 })
    );
    studioFloor.position.y = 0.02;
    studioFloor.receiveShadow = true;

    const studioCyclorama = new THREE.Mesh(
      new THREE.CylinderGeometry(7.2, 7.2, 7.5, 48, 1, true),
      new THREE.MeshStandardMaterial({
        color: '#19202D',
        emissive: '#101520',
        emissiveIntensity: 0.65,
        roughness: 0.92,
        side: THREE.BackSide,
      })
    );
    studioCyclorama.position.y = 3.5;

    const pedestalMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.88, 1.0, 0.14, 36),
      new THREE.MeshStandardMaterial({ color: '#1D2330', roughness: 0.4, metalness: 0.35 })
    );
    pedestalMesh.position.y = 0.07;
    pedestalMesh.receiveShadow = true;
    const pedestalRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.89, 0.024, 8, 44),
      new THREE.MeshStandardMaterial({
        color: '#F4C430',
        emissive: '#F4C430',
        emissiveIntensity: 0.55,
        roughness: 0.28,
      })
    );
    pedestalRing.rotation.x = Math.PI / 2;
    pedestalRing.position.y = 0.142;
    this.creatorStudioGroup.add(studioFloor, studioCyclorama, pedestalMesh, pedestalRing);

    const studioKey = new THREE.PointLight('#FFF3D6', 24, 14, 1.35);
    studioKey.position.set(1.9, 2.55, 2.3);
    const studioFill = new THREE.PointLight('#7DD3FC', 12, 14, 1.35);
    studioFill.position.set(-2.1, 1.85, 1.7);
    const studioRim = new THREE.PointLight('#F4C430', 15, 12, 1.35);
    studioRim.position.set(-0.6, 2.35, -2.1);
    this.creatorStudioGroup.add(studioKey, studioFill, studioRim);
    this.scene.add(this.creatorStudioGroup);

    this.loadRegion('viana', 1);
    this.atmosphere.updateTimeOfDay(this.timeOfDayMinutes, this.isSoftwareGl);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.startTimeMs = performance.now();
    this.lastFrameTimeMs = this.startTimeMs;
    this.frameId = requestAnimationFrame(this.tick);
  }

  public setCallbacks(cb: EngineCallbacks) {
    this.callbacks = cb;
  }

  public setScreenState(state: GameScreenState) {
    this.screenState = state;
    this.creatorStudioGroup.visible = state === 'creator';
    if (state === 'creator') {
      this.creatorUserDragged = false;
      this.creatorYaw = 0.18;
      this.creatorZoomDist = 2.55;
      this.creatorPreviewAnim = 'idle';
      this.creatorPreviewRotY = 0;
      this.playerRig.root.visible = true;
      this.playerRig.root.position.set(0.62, 0.14, 4);
      this.playerRig.root.rotation.y = 0;
      const camX = 0.62 + Math.sin(this.creatorYaw) * this.creatorZoomDist - 0.36;
      const camZ = 4 + Math.cos(this.creatorYaw) * this.creatorZoomDist;
      this.camera.position.set(camX, 1.12, camZ);
      this.camera.lookAt(0.24, 1.02, 4);
      this.renderer.render(this.scene, this.camera);
    }
    if (state !== 'playing') {
      this.keys.clear();
      this.isDraggingCam = false;
      this.clickMoveTarget = null;
      this.clickTargetMesh.visible = false;
      this.playerJumpY = 0;
      this.playerJumpVel = 0;
      this.isGrounded = true;
      if (state !== 'paused' && this.isSitting) {
        this.standUp(false);
      }
    } else if (this.cameraMode === 'third_person') {
      // Snap & orient camera cleanly behind player upon entering play
      this.camYaw = this.playerRotY + Math.PI;
      this.camPitch = 0.32;
      this.camDist = this.activeInterior ? 6.2 : 8.4;
      const horiz = Math.cos(this.camPitch) * this.camDist;
      const py = this.currentWorld ? this.currentWorld.groundHeightAt(this.playerX, this.playerZ) : 0;
      this.camera.position.set(
        this.playerX + Math.sin(this.camYaw) * horiz,
        py + 1.45 + Math.sin(this.camPitch) * this.camDist,
        this.playerZ + Math.cos(this.camYaw) * horiz
      );
      this.camera.lookAt(this.playerX, py + 1.35, this.playerZ);
    }
  }

  public setCreatorPreviewAnim(mode: 'idle' | 'walk' | 'run') {
    this.creatorPreviewAnim = mode;
  }

  public adjustCreatorZoom(delta: number) {
    this.creatorZoomDist = THREE.MathUtils.clamp(this.creatorZoomDist + delta, 1.65, 4.2);
  }

  public resetCreatorRotation() {
    this.creatorUserDragged = false;
    this.creatorYaw = 0.25;
    this.creatorPreviewRotY = 0;
  }

  public setCameraMode(mode: CameraMode) {
    this.cameraMode = mode;
    if (mode === 'sims_topdown') {
      this.camPitch = 0.96;
      this.camDist = this.activeInterior ? 16.5 : 22.0;
      this.camYaw = 0.65;
    } else {
      this.camPitch = 0.34;
      this.camDist = this.activeInterior ? 6.2 : 8.4;
      this.camYaw = this.playerRotY + Math.PI;
    }
  }

  public getCameraMode(): CameraMode {
    return this.cameraMode;
  }

  public getActiveInterior(): InteriorId | null {
    return this.activeInterior;
  }

  public setPlayerAppearance(appearance: CharacterAppearance) {
    this.playerRig.updateAppearance(appearance);
  }

  public setPlayerEmote(emote: CharacterEmote) {
    this.playerEmote = emote;
    this.playerRig.setEmote(emote);
  }

  public setStagePlaybackState(trackTitle: string, artist: string, isPlaying: boolean) {
    this.stageMusicActive = isPlaying;
    this.currentWorld?.updateStageLed(trackTitle, artist, isPlaying);
  }

  public setStageVideoMediaState(opts: {
    videoId: string;
    shouldPlayAudio: boolean;
    volume: number;
    muted: boolean;
    overlayBlocked: boolean;
  }) {
    if (opts.videoId && opts.videoId !== this.currentStageVideoId) {
      this.currentStageVideoId = opts.videoId;
      this.stageScreenWrap.style.backgroundImage = `url(https://i.ytimg.com/vi/${opts.videoId}/hqdefault.jpg)`;
      const originParam = encodeURIComponent(window.location.origin);
      const playlistIds = buildSequentialPlaylistIds(opts.videoId).join(',');
      this.stageVideoIframe.src = `https://www.youtube.com/embed/${opts.videoId}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&loop=1&playlist=${playlistIds}&controls=0&modestbranding=1&rel=0&origin=${originParam}`;
      this.lastStageAudioCmdKey = '';
    }
    this.stageAudioAllowed = opts.shouldPlayAudio;
    this.stageTargetVolume = opts.volume;
    this.stageAudioMuted = opts.muted;
    this.stageOverlayBlocked = opts.overlayBlocked;
    this.syncStageCssVideo(true);
  }

  private onWindowMessage = (event: MessageEvent) => {
    if (event.source !== this.stageVideoIframe.contentWindow) return;
    if (typeof event.data !== 'string') return;
    try {
      const payload = JSON.parse(event.data) as {
        event?: string;
        info?: { videoData?: { video_id?: string } };
      };
      const nextVid = payload?.info?.videoData?.video_id;
      if (nextVid && nextVid !== this.currentStageVideoId) {
        this.currentStageVideoId = nextVid;
        this.stageScreenWrap.style.backgroundImage = `url(https://i.ytimg.com/vi/${nextVid}/hqdefault.jpg)`;
        this.callbacks.onStageVideoTrackSync?.(nextVid);
      }
    } catch {
      // Ignore unrelated non-JSON messages
    }
  };

  private postStageYouTubeCommand(func: string, args: unknown[] = []) {
    try {
      this.stageVideoIframe.contentWindow?.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        '*'
      );
    } catch {
      // Ignore cross-origin frame postMessage before load
    }
  }

  private syncStageCssVideo(forceCommand = false) {
    const stageDist = Math.hypot(
      YOUNG_FINE_STAGE_POS.x - this.playerX,
      YOUNG_FINE_STAGE_POS.z - this.playerZ
    );
    const inFrontOfScreen = this.camera.position.z > YOUNG_FINE_STAGE_POS.z - 3.6;
    const playerFrontSide = this.playerZ > YOUNG_FINE_STAGE_POS.z - 4.2;
    const showScreen =
      this.screenState === 'playing' &&
      this.activeRegion === 'young_fine' &&
      !this.activeInterior &&
      !this.stageOverlayBlocked &&
      stageDist <= 38 &&
      playerFrontSide &&
      inFrontOfScreen;

    this.stageVideoCssObj.visible = showScreen;
    this.cssRenderer.domElement.style.display = showScreen ? 'block' : 'none';

    const spatialVol =
      showScreen && this.stageAudioAllowed && !this.stageAudioMuted && this.userHasInteracted
        ? computeSpatialStageVolume(stageDist, this.stageTargetVolume)
        : 0;
    const volPct = Math.round(spatialVol * 100);
    const cmdKey = `${showScreen ? 1 : 0}|${volPct > 0 ? 1 : 0}|${Math.round(volPct / 4)}`;
    if (forceCommand || cmdKey !== this.lastStageAudioCmdKey) {
      this.lastStageAudioCmdKey = cmdKey;
      if (showScreen) {
        this.postStageYouTubeCommand('playVideo');
      }
      if (volPct > 0) {
        this.postStageYouTubeCommand('unMute');
        this.postStageYouTubeCommand('setVolume', [volPct]);
      } else {
        this.postStageYouTubeCommand('mute');
        this.postStageYouTubeCommand('setVolume', [0]);
      }
    }
  }

  public captureScreenshotDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  public setTimeOfDay(minutes: number) {
    this.timeOfDayMinutes = minutes;
    this.atmosphere.updateTimeOfDay(minutes, this.isSoftwareGl);
    this.currentWorld?.updateNightLighting(this.atmosphere.getNightWeight());
  }

  public setHousingLevel(level: number) {
    this.housingLevel = level;
    this.currentWorld?.updatePlayerHouseVisual(level);
  }

  public setPlayerPosition(x: number, z: number, rotY: number) {
    this.playerX = x;
    this.playerZ = z;
    this.playerRotY = rotY;
    this.playerJumpY = 0;
    this.playerJumpVel = 0;
    this.isGrounded = true;
    const y = this.currentWorld?.groundHeightAt(x, z) ?? 0;
    this.playerRig.root.position.set(x, y, z);
    this.playerRig.root.rotation.y = rotY;
  }

  public sitAtSpot(x: number, z: number, rotY: number, title: string) {
    if (this.screenState !== 'playing' || this.drivingVehicle) return;
    this.clickMoveTarget = null;
    this.clickTargetMesh.visible = false;
    if (!this.isSitting) {
      this.preSitPos = { x: this.playerX, z: this.playerZ };
    }
    this.playerX = x;
    this.playerZ = z;
    this.playerRotY = rotY;
    this.playerJumpY = 0;
    this.playerJumpVel = 0;
    this.isGrounded = true;
    this.isSitting = true;
    this.seatedTitle = title;
    const y = this.currentWorld?.groundHeightAt(x, z) ?? 0;
    this.playerRig.root.position.set(x, y, z);
    this.playerRig.root.rotation.y = rotY;
    this.sound.playInteract();
    this.callbacks.onSitStateChange?.(title);
  }

  public standUp(restorePreSit = true) {
    if (!this.isSitting) return;
    this.isSitting = false;
    this.seatedTitle = null;
    if (restorePreSit && this.preSitPos && this.currentWorld) {
      const bounds = this.activeInterior ? 16 : 108;
      const resolved = resolveCircleAABBCollision(
        this.preSitPos.x,
        this.preSitPos.z,
        0.55,
        this.currentWorld.colliders,
        bounds
      );
      this.playerX = resolved.x;
      this.playerZ = resolved.z;
      const y = this.currentWorld.groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.root.position.set(this.playerX, y, this.playerZ);
    }
    this.preSitPos = null;
    this.callbacks.onSitStateChange?.(null);
  }

  public toggleSitInPlace() {
    if (this.screenState !== 'playing' || this.drivingVehicle) return;
    if (this.isSitting) {
      this.standUp(true);
      this.sound.playInteract();
      return;
    }
    // Strict sitting: only sit when within reach of a bench, sofa, or chair
    if (this.currentWorld) {
      const seat = findNearbySeat(this.currentWorld.interactables, this.playerX, this.playerZ);
      if (seat) {
        this.sitAtSpot(
          seat.seatX ?? seat.x,
          seat.seatZ ?? seat.z,
          seat.seatRotY ?? this.playerRotY,
          seat.title
        );
        return;
      }
    }
    this.callbacks.onSitRejected?.(
      'Só podes sentar em bancos, sofás ou cadeiras. Aproxima-te de um assento!'
    );
  }

  public triggerJump() {
    if (this.screenState !== 'playing' || this.drivingVehicle) return;
    if (this.isSitting) {
      this.standUp(true);
    }
    if (!this.isGrounded) return;
    this.playerJumpVel = 6.9;
    this.isGrounded = false;
    this.sound.playFootstep();
  }

  private spawnWorldNpcs(built: BuiltRegionWorld) {
    for (const def of built.npcDefs) {
      const accentColor =
        def.roleKind === 'police'
          ? '#4AAEE8'
          : def.roleKind === 'criminal'
          ? '#E05A47'
          : def.roleKind === 'zungueira'
          ? '#39A879'
          : '#F4C430';
      const rig = createCharacterRig(
        def.appearance,
        this.textures.contactShadow,
        {
          name: def.name,
          role: def.role,
          accentColor,
        },
        def.heldProp ?? 'none'
      );
      rig.root.position.set(def.homeX, built.groundHeightAt(def.homeX, def.homeZ), def.homeZ);
      this.scene.add(rig.root);
      this.npcs.push({
        def,
        rig,
        x: def.homeX,
        z: def.homeZ,
        rotY: Math.atan2(-def.homeX, -def.homeZ),
        waypointIdx: 0,
        waitTimer: 1.5,
        isChasing: false,
        lastCatchMs: 0,
        confiscatedUntilMs: 0,
        chaseTargetNpc: null,
        pursuedByPolice: null,
        arrestStatus: 'free',
        detainedUntilMs: 0,
        pursuingCriminal: null,
        escortingCriminal: null,
        arrestedByPolice: null,
        lastArrestNoticeMs: 0,
      });
    }
  }

  private clearActiveWorld() {
    this.clickMoveTarget = null;
    this.clickTargetMesh.visible = false;
    this.lastNearbyKey = '';
    this.playerJumpY = 0;
    this.playerJumpVel = 0;
    this.isGrounded = true;
    if (this.isSitting) {
      this.isSitting = false;
      this.seatedTitle = null;
      this.preSitPos = null;
      this.callbacks.onSitStateChange?.(null);
    }

    if (this.drivingVehicle) {
      this.drivingVehicle.isPlayerControlled = false;
      this.drivingVehicle = null;
      this.playerRig.root.visible = true;
      this.callbacks.onVehicleStateChange(null);
    }

    for (const npc of this.npcs) {
      this.scene.remove(npc.rig.root);
      npc.rig.dispose();
    }
    this.npcs = [];

    if (this.currentWorld) {
      this.scene.remove(this.currentWorld.root);
      this.currentWorld.dispose();
      this.currentWorld = null;
    }
  }

  public enterInterior(interiorId: InteriorId) {
    this.savedExteriorPos = {
      region: this.activeRegion,
      x: this.playerX,
      z: this.playerZ,
      rotY: this.playerRotY,
    };
    this.activeInterior = interiorId;
    this.clearActiveWorld();

    const built = buildInteriorWorld(
      interiorId,
      this.activeRegion,
      this.housingLevel,
      this.textures,
      this.atmosphere
    );
    this.scene.add(built.root);
    this.currentWorld = built;
    this.spawnWorldNpcs(built);

    // Spawn just inside the entrance facing north into the room
    this.setPlayerPosition(2.0, 4.4, Math.PI);
    this.camDist = this.cameraMode === 'sims_topdown' ? 16.5 : 6.2;

    for (const peer of this.remotePeers.values()) {
      peer.rig.root.visible = false;
    }
  }

  public exitInterior(): { region: RegionId; x: number; z: number; rotY: number } | null {
    if (!this.activeInterior) return null;
    const saved = this.savedExteriorPos ?? {
      region: this.activeRegion,
      x: 0,
      z: 4,
      rotY: Math.PI,
    };
    this.activeInterior = null;
    this.savedExteriorPos = null;
    this.loadRegion(saved.region, this.housingLevel);
    this.setPlayerPosition(saved.x, saved.z, saved.rotY);
    this.camDist = this.cameraMode === 'sims_topdown' ? 22.0 : 8.4;
    return saved;
  }

  public loadRegion(region: RegionId, housingLevel: number) {
    this.activeRegion = region;
    this.activeInterior = null;
    this.savedExteriorPos = null;
    this.housingLevel = housingLevel;
    this.clearActiveWorld();

    const built = buildRegionWorld(region, this.textures, this.atmosphere);
    built.updatePlayerHouseVisual(housingLevel);
    built.updateNightLighting(this.atmosphere.getNightWeight());
    this.scene.add(built.root);
    this.currentWorld = built;

    this.spawnWorldNpcs(built);
    this.applyCollectedVisibility();

    for (const peer of this.remotePeers.values()) {
      peer.rig.root.visible = peer.data.region === region;
    }
  }

  public syncCollectedItems(ids: string[]) {
    this.collectedIds = new Set(ids);
    this.applyCollectedVisibility();
  }

  private applyCollectedVisibility() {
    if (!this.currentWorld) return;
    for (const [id, meshGroup] of this.currentWorld.collectibleMeshes.entries()) {
      meshGroup.visible = !this.collectedIds.has(id);
    }
  }

  public syncRemotePlayers(peers: RemotePlayer[], selfId: string) {
    const activeIds = new Set<string>();
    for (const p of peers) {
      if (p.id === selfId) continue;
      activeIds.add(p.id);
      const existing = this.remotePeers.get(p.id);
      if (existing) {
        existing.data = p;
        existing.targetX = p.x;
        existing.targetZ = p.z;
        existing.targetRotY = p.rotY;
        existing.rig.setEmote(p.emote ?? 'none');
        existing.rig.root.visible = p.region === this.activeRegion;
      } else {
        const rig = createCharacterRig(p.appearance, this.textures.contactShadow, {
          name: p.name,
          role: 'Online',
        });
        rig.root.position.set(p.x, p.y, p.z);
        rig.root.rotation.y = p.rotY;
        rig.root.visible = p.region === this.activeRegion;
        this.scene.add(rig.root);
        this.remotePeers.set(p.id, {
          data: p,
          rig,
          targetX: p.x,
          targetZ: p.z,
          targetRotY: p.rotY,
        });
      }
    }
    for (const [id, entry] of this.remotePeers.entries()) {
      if (!activeIds.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        this.remotePeers.delete(id);
      }
    }
  }

  public toggleVehicle() {
    if (!this.currentWorld || this.screenState !== 'playing') return;

    if (this.drivingVehicle) {
      // Exit vehicle safely beside the door
      this.drivingVehicle.isPlayerControlled = false;
      this.drivingVehicle.speed = 0;
      const sideX = this.drivingVehicle.x + Math.cos(this.drivingVehicle.rotY) * 2.1;
      const sideZ = this.drivingVehicle.z - Math.sin(this.drivingVehicle.rotY) * 2.1;
      const resolved = resolveCircleAABBCollision(sideX, sideZ, 0.55, this.currentWorld.colliders);
      this.playerX = resolved.x;
      this.playerZ = resolved.z;
      this.drivingVehicle = null;
      this.playerRig.root.visible = true;
      this.callbacks.onVehicleStateChange(null);
      this.sound.playInteract();
      return;
    }

    // Find closest drivable vehicle (non-lane-locked or any within 4.8m)
    let best: VehicleInstance | null = null;
    let bestDist = 5.2;
    for (const v of this.currentWorld.vehicles) {
      if (v.laneAxis) continue; // Autonomous city buses keep their route
      const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = v;
      }
    }

    if (best) {
      if (this.isSitting) this.standUp(false);
      best.isPlayerControlled = true;
      this.drivingVehicle = best;
      this.playerRig.root.visible = false;
      this.callbacks.onVehicleStateChange(best.label);
      this.sound.playInteract();
    }
  }

  private handleResize() {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.cssRenderer.setSize(w, h);
  }

  private onKeyDown = (e: KeyboardEvent) => {
    if (!this.userHasInteracted) {
      this.userHasInteracted = true;
      this.syncStageCssVideo(true);
    }
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    const code = e.code;
    this.keys.add(code);

    if (this.screenState === 'playing') {
      if (code === 'KeyE') {
        const ctx = this.computeNearbyContext();
        if (ctx.interactable) {
          this.callbacks.onInteractTrigger(ctx);
        }
      } else if (code === 'KeyF') {
        this.toggleVehicle();
      } else if (code === 'KeyC') {
        this.toggleSitInPlace();
      } else if (code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onBlur = () => {
    this.keys.clear();
    this.isDraggingCam = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (!this.userHasInteracted) {
      this.userHasInteracted = true;
      this.syncStageCssVideo(true);
    }
    if (this.screenState !== 'playing' && this.screenState !== 'creator') return;
    if (e.target !== this.renderer.domElement) return;
    this.isDraggingCam = true;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCam) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    if (this.screenState === 'creator') {
      this.creatorUserDragged = true;
      this.creatorYaw += dx * 0.011;
      return;
    }
    if (this.screenState !== 'playing') return;
    this.camYaw -= dx * 0.0065;
    const minPitch = this.cameraMode === 'sims_topdown' ? 0.62 : 0.1;
    const maxPitch = this.cameraMode === 'sims_topdown' ? 1.32 : 1.05;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.005, minPitch, maxPitch);
  };

  private onPointerUp = (e: PointerEvent) => {
    const wasDragging = this.isDraggingCam;
    this.isDraggingCam = false;
    if (!wasDragging || this.screenState !== 'playing' || !this.currentWorld) return;

    const dragDist = Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY);
    if (dragDist < 6) {
      this.handleWorldClick(e.clientX, e.clientY);
    }
  };

  private handleWorldClick(clientX: number, clientY: number) {
    if (!this.currentWorld || this.drivingVehicle) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    _pointerNdc.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    _raycaster.setFromCamera(_pointerNdc, this.camera);

    // 1. Check clickable interactable stations/doors/collectibles first
    const clickableHits = _raycaster.intersectObjects(this.currentWorld.clickableMeshes, true);
    for (const hit of clickableHits) {
      const point = hit.object.userData.interactable as InteractablePoint | undefined;
      if (point) {
        if (point.type === 'collectible' && point.collectibleId && this.collectedIds.has(point.collectibleId)) {
          continue;
        }
        const dist = Math.hypot(point.x - this.playerX, point.z - this.playerZ);
        if (dist <= point.radius) {
          this.clickMoveTarget = null;
          this.clickTargetMesh.visible = false;
          this.callbacks.onInteractTrigger({ interactable: point });
        } else {
          this.clickMoveTarget = { x: point.x, z: point.z, pendingInteract: point };
          this.sound.playInteract();
        }
        return;
      }
    }

    // 2. Check non-criminal NPCs clicked directly (including zungueiras!)
    const npcRoots: THREE.Object3D[] = this.npcs
      .filter((n) => n.def.roleKind !== 'criminal')
      .map((n) => n.rig.root);
    if (npcRoots.length > 0) {
      const npcHits = _raycaster.intersectObjects(npcRoots, true);
      if (npcHits.length > 0) {
        let obj: THREE.Object3D | null = npcHits[0].object;
        while (obj && !npcRoots.includes(obj)) obj = obj.parent;
        const matched = this.npcs.find((n) => n.rig.root === obj);
        if (matched) {
          const isZungueira = matched.def.roleKind === 'zungueira';
          const isConfiscated = isZungueira && performance.now() < matched.confiscatedUntilMs;
          const npcPoint: InteractablePoint = {
            id: `npc_${matched.def.id}`,
            region: this.activeRegion,
            type: 'npc',
            title: matched.def.name,
            subtitle: isZungueira
              ? isConfiscated
                ? 'Mercadoria confiscada pela Polícia!'
                : 'Comprar água, sumo de múcua ou ginguba'
              : `${matched.def.role} · Conversar`,
            x: matched.x,
            z: matched.z,
            radius: 3.4,
            npcId: matched.def.id,
          };
          const dist = Math.hypot(matched.x - this.playerX, matched.z - this.playerZ);
          if (dist <= 3.4) {
            this.callbacks.onInteractTrigger({
              interactable: npcPoint,
              zungueiraId: isZungueira ? matched.def.id : undefined,
              zungueiraConfiscated: isConfiscated,
            });
          } else {
            this.clickMoveTarget = { x: matched.x, z: matched.z, pendingInteract: npcPoint };
          }
          return;
        }
      }
    }

    // 3. Otherwise raycast walkable ground to walk to clicked spot (Sims style)
    const groundHits = _raycaster.intersectObjects(this.currentWorld.walkableMeshes, true);
    if (groundHits.length > 0) {
      const pt = groundHits[0].point;
      const worldBounds = this.activeInterior ? 16 : 108;
      const clamped = resolveCircleAABBCollision(pt.x, pt.z, 0.55, this.currentWorld.colliders, worldBounds);
      this.clickMoveTarget = { x: clamped.x, z: clamped.z };
    }
  }

  private onWheel = (e: WheelEvent) => {
    if (this.screenState === 'creator') {
      this.adjustCreatorZoom(e.deltaY * 0.0025);
      return;
    }
    if (this.screenState !== 'playing') return;
    const minDist = this.cameraMode === 'sims_topdown' ? 11.5 : 4.5;
    const maxDist = this.cameraMode === 'sims_topdown' ? 48.0 : 16.5;
    this.camDist = THREE.MathUtils.clamp(this.camDist + e.deltaY * 0.008, minDist, maxDist);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('message', this.onWindowMessage);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
  }

  private unbindEvents() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('message', this.onWindowMessage);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
  }

  private computeNearbyContext(): NearbyContext {
    if (!this.currentWorld) return {};
    let closestInt: InteractablePoint | undefined;
    let closestDist = Infinity;

    for (const item of this.currentWorld.interactables) {
      if (item.type === 'collectible' && item.collectibleId && this.collectedIds.has(item.collectibleId)) {
        continue;
      }
      const d = Math.hypot(item.x - this.playerX, item.z - this.playerZ);
      if (d <= item.radius && d < closestDist) {
        closestDist = d;
        closestInt = item;
      }
    }

    // Also check nearby non-criminal NPCs for direct social talk or Zungueira street purchase
    let closestNpcDist = 3.4;
    let nearbyZungueiraId: string | undefined;
    let nearbyZungueiraConfiscated = false;
    const nowWallMs = performance.now();
    for (const npc of this.npcs) {
      if (npc.def.roleKind === 'criminal') continue;
      const d = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);
      if (d < closestNpcDist) {
        closestNpcDist = d;
        const isZungueira = npc.def.roleKind === 'zungueira';
        const isConfiscated = isZungueira && nowWallMs < npc.confiscatedUntilMs;
        nearbyZungueiraId = isZungueira ? npc.def.id : undefined;
        nearbyZungueiraConfiscated = isConfiscated;
        closestInt = {
          id: `npc_${npc.def.id}`,
          region: this.activeRegion,
          type: 'npc',
          title: npc.def.name,
          subtitle: isZungueira
            ? isConfiscated
              ? 'Bacia confiscada — a aguardar reposição'
              : 'Comprar bebidas & comidas na rua'
            : `${npc.def.role} · Conversar`,
          x: npc.x,
          z: npc.z,
          radius: 3.4,
          npcId: npc.def.id,
        };
      }
    }

    let nearbyVehicle: VehicleInstance | undefined;
    if (!this.drivingVehicle) {
      let vd = 5.0;
      for (const v of this.currentWorld.vehicles) {
        if (v.laneAxis) continue;
        const d = Math.hypot(v.x - this.playerX, v.z - this.playerZ);
        if (d < vd) {
          vd = d;
          nearbyVehicle = v;
        }
      }
    }

    const securityZone = evaluateSecurityAtPosition(
      this.activeRegion,
      this.playerX,
      this.playerZ,
      this.timeOfDayMinutes
    );

    const stageDist = Math.hypot(
      YOUNG_FINE_STAGE_POS.x - this.playerX,
      YOUNG_FINE_STAGE_POS.z - this.playerZ
    );
    const stageZone =
      this.activeRegion === 'young_fine'
        ? {
            title: 'PALCO YOUNG FINE',
            distance: stageDist,
            inZone: stageDist <= 34,
          }
        : undefined;

    const patrolPts = POLICE_PATROL_POSITIONS[this.activeRegion] ?? [];
    let nearPolicePatrol = patrolPts.some(
      (pt) => Math.hypot(pt.x - this.playerX, pt.z - this.playerZ) <= 13.5
    );
    if (!nearPolicePatrol) {
      nearPolicePatrol = this.npcs.some(
        (n) => n.def.roleKind === 'police' && Math.hypot(n.x - this.playerX, n.z - this.playerZ) <= 13.5
      );
    }

    const seatItem = findNearbySeat(this.currentWorld.interactables, this.playerX, this.playerZ);

    return {
      interactable: closestInt,
      vehicleId: nearbyVehicle?.id,
      vehicleLabel: nearbyVehicle?.label,
      securityZone,
      stageZone,
      nearPolicePatrol,
      zungueiraId: nearbyZungueiraId,
      zungueiraConfiscated: nearbyZungueiraConfiscated,
      nearSeat: seatItem ? { id: seatItem.id, title: seatItem.title } : undefined,
    };
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
    gl.flush();
    let attempts = 0;
    const poll = () => {
      if (this.disposed) return;
      attempts++;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.ALREADY_SIGNALED;
      if (state === gl.UNSIGNALED && attempts < 14) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(() => {
          if (!this.disposed) this.frameId = requestAnimationFrame(cb);
        }, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastFrameTimeMs) / 1000);
    this.lastFrameTimeMs = now;
    const dt = Math.min(rawDt, 0.05);
    const elapsed = (now - this.startTimeMs) / 1000;

    this.updateWorld(dt, elapsed);
    this.renderer.render(this.scene, this.camera);
    if (this.stageVideoCssObj.visible) {
      this.cssRenderer.render(this.cssScene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updateWorld(dt: number, elapsed: number) {
    if (!this.currentWorld) return;

    // Spin floating interactable diamonds gently
    for (let i = 0; i < this.currentWorld.interactMarkers.length; i++) {
      const m = this.currentWorld.interactMarkers[i];
      m.rotation.y = elapsed * 1.4 + i;
      m.position.y = 1.45 + Math.sin(elapsed * 2.4 + i) * 0.14;
    }

    const isNight = this.timeOfDayMinutes >= 18 * 60 + 30 || this.timeOfDayMinutes < 6 * 60;

    // Animate Festa da Cidade & Palco Young Fine lights + spot beams
    for (let i = 0; i < this.currentWorld.festivalLights.length; i++) {
      const speed = this.stageMusicActive ? 6.5 : 3.2;
      this.currentWorld.festivalLights[i].emissiveIntensity =
        1.25 + Math.sin(elapsed * speed + i * 1.4) * (this.stageMusicActive ? 1.15 : 0.65);
    }
    for (let i = 0; i < this.currentWorld.stageSpotBeams.length; i++) {
      const beam = this.currentWorld.stageSpotBeams[i];
      beam.rotation.z = Math.sin(elapsed * (this.stageMusicActive ? 2.8 : 1.0) + i) * 0.24;
      beam.visible = this.stageMusicActive || isNight;
    }

    // Update autonomous street traffic
    for (const v of this.currentWorld.vehicles) {
      v.headlights.emissiveIntensity = isNight ? 2.4 : 0.25;
      if (v.laneAxis === 'x' && v.laneDir && v.laneMin !== undefined && v.laneMax !== undefined) {
        v.x += v.laneDir * v.speed * dt;
        if (v.laneDir > 0 && v.x > v.laneMax) v.x = v.laneMin;
        if (v.laneDir < 0 && v.x < v.laneMin) v.x = v.laneMax;
        v.group.position.set(v.x, 0, v.z);
        for (const w of v.wheels) w.rotation.x += v.speed * dt * 2.2;
      }
    }

    // Zungueira <-> Police Enforcement ("Corrida") pair evaluation
    const nowWallMs = performance.now();
    const policeNpcs = this.npcs.filter((n) => n.def.roleKind === 'police');
    for (const p of policeNpcs) p.chaseTargetNpc = null;
    for (const npc of this.npcs) {
      if (npc.def.roleKind !== 'zungueira') continue;
      npc.pursuedByPolice = null;
      const isConfiscated = nowWallMs < npc.confiscatedUntilMs;
      npc.rig.setGoodsVisible?.(!isConfiscated);
      if (isConfiscated || policeNpcs.length === 0) {
        npc.isChasing = false;
        continue;
      }

      // Find nearest patrolling police officer in this region
      let nearestCop = policeNpcs[0];
      let bestDist = Infinity;
      for (const cop of policeNpcs) {
        const d = Math.hypot(cop.x - npc.x, cop.z - npc.z);
        if (d < bestDist) {
          bestDist = d;
          nearestCop = cop;
        }
      }

      const enforcement = evaluateZungueiraEnforcement({
        region: this.activeRegion,
        zungueiraX: npc.x,
        zungueiraZ: npc.z,
        policeX: nearestCop.x,
        policeZ: nearestCop.z,
        wasChasing: npc.isChasing,
        confiscatedUntilMs: npc.confiscatedUntilMs,
        nowMs: nowWallMs,
      });

      if (enforcement.status === 'seized') {
        npc.isChasing = false;
        npc.confiscatedUntilMs = enforcement.confiscatedUntilMs;
        npc.rig.setGoodsVisible?.(false);
        nearestCop.chaseTargetNpc = null;
        if (this.screenState === 'playing' && nowWallMs - npc.lastCatchMs > 12_000) {
          npc.lastCatchMs = nowWallMs;
          this.callbacks.onZungueiraConfiscated?.({
            zungueiraName: npc.def.name,
            policeName: nearestCop.def.name,
            zoneName: enforcement.zone?.label ?? 'zona pública/comercial',
          });
        }
      } else if (enforcement.status === 'chasing') {
        npc.isChasing = true;
        npc.pursuedByPolice = nearestCop;
        nearestCop.chaseTargetNpc = npc;
      } else {
        npc.isChasing = false;
      }
    }

    // Police <-> Criminal ("Marginais") Pursuit, Arrest & Escort to Esquadra
    const esquadraTarget = ESQUADRA_LOCATIONS[this.activeRegion];
    for (const p of policeNpcs) p.pursuingCriminal = null;
    for (const npc of this.npcs) {
      if (npc.def.roleKind !== 'criminal') continue;

      if (npc.arrestStatus === 'detained') {
        const res = evaluatePoliceCriminalPursuit({
          arrestStatus: 'detained',
          detainedUntilMs: npc.detainedUntilMs,
          criminalX: npc.x,
          criminalZ: npc.z,
          policeX: npc.x,
          policeZ: npc.z,
          esquadraX: esquadraTarget.x,
          esquadraZ: esquadraTarget.z,
          wasPursuing: false,
          nowMs: nowWallMs,
        });
        npc.arrestStatus = res.arrestStatus;
        npc.detainedUntilMs = res.detainedUntilMs;
        npc.isChasing = false;
        npc.pursuedByPolice = null;
        npc.arrestedByPolice = null;
        continue;
      }

      if (npc.arrestStatus === 'escorted' && npc.arrestedByPolice) {
        const cop = npc.arrestedByPolice;
        const res = evaluatePoliceCriminalPursuit({
          arrestStatus: 'escorted',
          detainedUntilMs: npc.detainedUntilMs,
          criminalX: npc.x,
          criminalZ: npc.z,
          policeX: cop.x,
          policeZ: cop.z,
          esquadraX: esquadraTarget.x,
          esquadraZ: esquadraTarget.z,
          wasPursuing: true,
          nowMs: nowWallMs,
        });
        if (res.action === 'detained_arrived') {
          npc.arrestStatus = 'detained';
          npc.detainedUntilMs = res.detainedUntilMs;
          npc.arrestedByPolice = null;
          npc.pursuedByPolice = null;
          npc.isChasing = false;
          cop.escortingCriminal = null;
          if (this.screenState === 'playing') {
            this.callbacks.onCriminalArrested?.({
              criminalName: npc.def.name,
              policeName: cop.def.name,
              esquadraLabel: esquadraTarget.label,
              phase: 'delivered',
            });
          }
        }
        continue;
      }

      // Free criminal: check if an unencumbered patrolling police officer spots them
      const wasPursuing = Boolean(npc.pursuedByPolice);
      npc.pursuedByPolice = null;
      const availableCop = policeNpcs
        .filter((c) => !c.escortingCriminal && !c.chaseTargetNpc && !c.pursuingCriminal)
        .sort(
          (a, b) =>
            Math.hypot(a.x - npc.x, a.z - npc.z) - Math.hypot(b.x - npc.x, b.z - npc.z)
        )[0];

      if (!availableCop) continue;

      const res = evaluatePoliceCriminalPursuit({
        arrestStatus: 'free',
        detainedUntilMs: 0,
        criminalX: npc.x,
        criminalZ: npc.z,
        policeX: availableCop.x,
        policeZ: availableCop.z,
        esquadraX: esquadraTarget.x,
        esquadraZ: esquadraTarget.z,
        wasPursuing,
        nowMs: nowWallMs,
        sightRadius: 22,
      });

      if (res.action === 'arrested') {
        npc.arrestStatus = 'escorted';
        npc.isChasing = false;
        npc.arrestedByPolice = availableCop;
        npc.pursuedByPolice = availableCop;
        availableCop.escortingCriminal = npc;
        availableCop.pursuingCriminal = null;
        if (this.screenState === 'playing' && nowWallMs - npc.lastArrestNoticeMs > 10_000) {
          npc.lastArrestNoticeMs = nowWallMs;
          this.callbacks.onCriminalArrested?.({
            criminalName: npc.def.name,
            policeName: availableCop.def.name,
            esquadraLabel: esquadraTarget.label,
            phase: 'caught',
          });
        }
      } else if (res.action === 'chase') {
        npc.pursuedByPolice = availableCop;
        availableCop.pursuingCriminal = npc;
        npc.isChasing = false;
      }
    }

    // Update NPC routines, stage dancers, zungueiras fleeing police, police arresting/escorting criminals, & corner robbers
    for (const npc of this.npcs) {
      if (this.screenState === 'paused') continue;

      // Police escorting an arrested criminal directly to the Esquadra
      if (npc.def.roleKind === 'police' && npc.escortingCriminal) {
        const dx = esquadraTarget.x - npc.x;
        const dz = esquadraTarget.z - npc.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        const escortSpeed = 3.25;
        const step = Math.min(dist, escortSpeed * dt);
        const nextX = npc.x + (dx / dist) * step;
        const nextZ = npc.z + (dz / dist) * step;
        const resolved = resolveCircleAABBCollision(nextX, nextZ, 0.5, this.currentWorld.colliders, 108);
        npc.x = resolved.x;
        npc.z = resolved.z;
        npc.rotY = Math.atan2(dx, dz);
        const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animateGait(step, escortSpeed, elapsed, false, false);
        continue;
      }

      // Police chasing a Zungueira OR a spotted Criminal ("marginal")
      const policeTarget = npc.chaseTargetNpc ?? npc.pursuingCriminal;
      if (npc.def.roleKind === 'police' && policeTarget) {
        const dx = policeTarget.x - npc.x;
        const dz = policeTarget.z - npc.z;
        const dist = Math.max(0.01, Math.hypot(dx, dz));
        const runSpeed = npc.pursuingCriminal ? 5.25 : 4.95;
        const step = Math.min(dist, runSpeed * dt);
        const nextX = npc.x + (dx / dist) * step;
        const nextZ = npc.z + (dz / dist) * step;
        const resolved = resolveCircleAABBCollision(nextX, nextZ, 0.5, this.currentWorld.colliders, 108);
        npc.x = resolved.x;
        npc.z = resolved.z;
        npc.rotY = Math.atan2(dx, dz);
        const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animateGait(step, runSpeed, elapsed, false, false);
        continue;
      }

      // Zungueira fleeing ("a levar corrida") from pursuing police officer
      if (npc.def.roleKind === 'zungueira' && npc.pursuedByPolice) {
        const cop = npc.pursuedByPolice;
        const zone = findRestrictedVendZone(this.activeRegion, npc.x, npc.z);
        // Flee away from both the officer and the restricted zone center
        const ax = zone ? (npc.x - cop.x) * 0.65 + (npc.x - zone.x) * 0.35 : npc.x - cop.x;
        const az = zone ? (npc.z - cop.z) * 0.65 + (npc.z - zone.z) * 0.35 : npc.z - cop.z;
        const len = Math.max(0.01, Math.hypot(ax, az));
        const fleeSpeed = 4.65;
        const step = fleeSpeed * dt;
        const nextX = npc.x + (ax / len) * step;
        const nextZ = npc.z + (az / len) * step;
        const resolved = resolveCircleAABBCollision(nextX, nextZ, 0.5, this.currentWorld.colliders, 108);
        npc.x = resolved.x;
        npc.z = resolved.z;
        npc.rotY = Math.atan2(ax, az);
        const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animateGait(step, fleeSpeed, elapsed, false, false);
        continue;
      }

      // Criminal escorted by police OR detained at Esquadra OR fleeing from police
      if (npc.def.roleKind === 'criminal') {
        if (npc.arrestStatus === 'detained') {
          npc.x = esquadraTarget.x + 1.1;
          npc.z = esquadraTarget.z - 0.6;
          const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
          npc.rig.root.position.set(npc.x, y, npc.z);
          npc.rig.animateGait(0, 0, elapsed, false, false);
          continue;
        }
        if (npc.arrestStatus === 'escorted' && npc.arrestedByPolice) {
          const cop = npc.arrestedByPolice;
          const followX = cop.x - Math.sin(cop.rotY) * 1.15;
          const followZ = cop.z - Math.cos(cop.rotY) * 1.15;
          const dx = followX - npc.x;
          const dz = followZ - npc.z;
          const d = Math.hypot(dx, dz);
          const speed = 3.25;
          const step = Math.min(d, speed * dt);
          if (d > 0.05) {
            npc.x += (dx / d) * step;
            npc.z += (dz / d) * step;
            npc.rotY = cop.rotY;
          }
          const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
          npc.rig.root.position.set(npc.x, y, npc.z);
          npc.rig.root.rotation.y = npc.rotY;
          npc.rig.animateGait(step, speed, elapsed, false, false);
          continue;
        }
        if (npc.pursuedByPolice) {
          const cop = npc.pursuedByPolice;
          const ax = npc.x - cop.x;
          const az = npc.z - cop.z;
          const len = Math.max(0.01, Math.hypot(ax, az));
          const fleeSpeed = 3.65;
          const step = fleeSpeed * dt;
          const resolved = resolveCircleAABBCollision(
            npc.x + (ax / len) * step,
            npc.z + (az / len) * step,
            0.5,
            this.currentWorld.colliders,
            106
          );
          npc.x = resolved.x;
          npc.z = resolved.z;
          npc.rotY = Math.atan2(ax, az);
          const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
          npc.rig.root.position.set(npc.x, y, npc.z);
          npc.rig.root.rotation.y = npc.rotY;
          npc.rig.animateGait(step, fleeSpeed, elapsed, false, false);
          continue;
        }
      }

      if (npc.def.roleKind === 'criminal' && npc.def.lurksAtCorner) {
        const distToPlayer = Math.hypot(this.playerX - npc.x, this.playerZ - npc.z);
        const onFootPlaying = this.screenState === 'playing' && !this.drivingVehicle;
        const offCooldown = nowWallMs - npc.lastCatchMs > 9000;

        if (onFootPlaying && offCooldown && distToPlayer < 10.5) {
          npc.isChasing = true;
        } else if (!onFootPlaying || distToPlayer > 17.5 || !offCooldown) {
          npc.isChasing = false;
        }

        if (npc.isChasing) {
          if (distToPlayer < 1.65) {
            npc.isChasing = false;
            npc.lastCatchMs = nowWallMs;
            const sec = evaluateSecurityAtPosition(
              this.activeRegion,
              this.playerX,
              this.playerZ,
              this.timeOfDayMinutes
            );
            this.callbacks.onCriminalCatch?.({
              npcId: npc.def.id,
              npcName: npc.def.name,
              zoneName: sec.name,
            });
            npc.rig.animateGait(0, 0, elapsed, false, false);
          } else {
            const dx = this.playerX - npc.x;
            const dz = this.playerZ - npc.z;
            const chaseSpeed = 4.35;
            const step = Math.min(distToPlayer, chaseSpeed * dt);
            const nextX = npc.x + (dx / distToPlayer) * step;
            const nextZ = npc.z + (dz / distToPlayer) * step;
            const resolved = resolveCircleAABBCollision(nextX, nextZ, 0.5, this.currentWorld.colliders);
            npc.x = resolved.x;
            npc.z = resolved.z;
            npc.rotY = Math.atan2(dx, dz);
            const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
            npc.rig.root.position.set(npc.x, y, npc.z);
            npc.rig.root.rotation.y = npc.rotY;
            npc.rig.animateGait(step, chaseSpeed, elapsed, false, false);
          }
          continue;
        }

        // Return to corner wall and lean holding cigarette/blunt object
        const hdx = npc.def.homeX - npc.x;
        const hdz = npc.def.homeZ - npc.z;
        const hDist = Math.hypot(hdx, hdz);
        if (hDist > 0.4) {
          const step = Math.min(hDist, 2.0 * dt);
          npc.x += (hdx / hDist) * step;
          npc.z += (hdz / hDist) * step;
          npc.rotY = Math.atan2(hdx, hdz);
          const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
          npc.rig.root.position.set(npc.x, y, npc.z);
          npc.rig.root.rotation.y = npc.rotY;
          npc.rig.animateGait(step, 2.0, elapsed, false, false);
        } else {
          npc.rotY = Math.atan2(-npc.x, -npc.z);
          npc.rig.root.rotation.y = npc.rotY;
          npc.rig.animateGait(0, 0, elapsed, false, true);
        }
        continue;
      }

      // Crowd / stage NPC emotes in Young Fine Street
      if (
        this.activeRegion === 'young_fine' &&
        (npc.def.id === 'npc_mc_young' || npc.def.id === 'npc_dj_fine' || npc.def.id === 'npc_bboy_tuga')
      ) {
        npc.rig.setEmote(
          this.stageMusicActive
            ? npc.def.id === 'npc_mc_young'
              ? 'celebrate'
              : 'dance'
            : npc.def.id === 'npc_bboy_tuga'
            ? 'dance'
            : 'none'
        );
      }

      const target = npc.def.waypoints[npc.waypointIdx];
      const dx = target.x - npc.x;
      const dz = target.z - npc.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 0.45) {
        npc.waitTimer -= dt;
        npc.rig.animateGait(0, 0, elapsed, false);
        if (npc.waitTimer <= 0) {
          npc.waypointIdx = (npc.waypointIdx + 1) % npc.def.waypoints.length;
          npc.waitTimer = 2.0 + Math.random() * 2.5;
        }
      } else {
        const speed = npc.def.roleKind === 'zungueira' ? 1.55 : 1.85;
        const step = Math.min(dist, speed * dt);
        npc.x += (dx / dist) * step;
        npc.z += (dz / dist) * step;
        const targetRot = Math.atan2(dx, dz);
        npc.rotY = THREE.MathUtils.lerp(npc.rotY, targetRot, 1 - Math.exp(-8 * dt));
        const y = this.currentWorld.groundHeightAt(npc.x, npc.z);
        npc.rig.root.position.set(npc.x, y, npc.z);
        npc.rig.root.rotation.y = npc.rotY;
        npc.rig.animateGait(step, speed, elapsed, false);
      }
    }

    // Smoothly interpolate remote multiplayer avatars
    for (const peer of this.remotePeers.values()) {
      const prevX = peer.rig.root.position.x;
      const prevZ = peer.rig.root.position.z;
      const alpha = 1 - Math.exp(-10 * dt);
      const nx = THREE.MathUtils.lerp(prevX, peer.targetX, alpha);
      const nz = THREE.MathUtils.lerp(prevZ, peer.targetZ, alpha);
      const moved = Math.hypot(nx - prevX, nz - prevZ);
      const ny = this.currentWorld.groundHeightAt(nx, nz);
      peer.rig.root.position.set(nx, ny, nz);
      peer.rig.root.rotation.y = THREE.MathUtils.lerp(peer.rig.root.rotation.y, peer.targetRotY, alpha);
      peer.rig.animateGait(moved, moved / Math.max(0.001, dt), elapsed, peer.data.isDriving);
    }

    if (this.screenState === 'title') {
      // Live World Camera Tour around Viana's avenue & landmarks
      const angle = elapsed * 0.12;
      _camDesired.set(Math.sin(angle) * 34, 15 + Math.sin(elapsed * 0.25) * 2.5, Math.cos(angle) * 34);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-3 * dt));
      _camTarget.set(0, 2.5, 0);
      this.camera.lookAt(_camTarget);
      this.playerRig.animateGait(0, 0, elapsed, false);
      return;
    }

    if (this.screenState === 'creator') {
      // Interactive 360° Studio Framing (character positioned on raised studio pedestal to the right of UI)
      this.playerRig.root.visible = true;
      this.playerRig.root.position.set(0.62, 0.14, 4);

      const fwd = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const rgt = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const sprintKey = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

      if (!this.creatorUserDragged) {
        this.creatorYaw = 0.18 + Math.sin(elapsed * 0.4) * 0.22;
      }

      if (fwd !== 0 || rgt !== 0) {
        const desiredRot = Math.atan2(rgt, fwd);
        this.creatorPreviewRotY = THREE.MathUtils.lerp(this.creatorPreviewRotY, desiredRot, 1 - Math.exp(-10 * dt));
        this.playerRig.root.rotation.y = this.creatorPreviewRotY;
        const speed = sprintKey ? 8.2 : 4.8;
        this.playerRig.animateGait(speed * dt, speed, elapsed, false);
      } else if (this.creatorPreviewAnim === 'walk') {
        this.playerRig.root.rotation.y = this.creatorPreviewRotY;
        this.playerRig.animateGait(4.6 * dt, 4.6, elapsed, false);
      } else if (this.creatorPreviewAnim === 'run') {
        this.playerRig.root.rotation.y = this.creatorPreviewRotY;
        this.playerRig.animateGait(8.2 * dt, 8.2, elapsed, false);
      } else {
        this.playerRig.root.rotation.y = this.creatorPreviewRotY;
        this.playerRig.animateGait(0, 0, elapsed, false);
      }

      const camX = 0.62 + Math.sin(this.creatorYaw) * this.creatorZoomDist - 0.36;
      const camZ = 4 + Math.cos(this.creatorYaw) * this.creatorZoomDist;
      const camY = 1.12 + (this.creatorZoomDist - 2.55) * 0.12;
      _camDesired.set(camX, camY, camZ);
      this.camera.position.lerp(_camDesired, 1 - Math.exp(-12 * dt));
      _camTarget.set(0.24, 1.02, 4);
      this.camera.lookAt(_camTarget);
      return;
    }

    if (this.screenState === 'paused') {
      return;
    }

    // PLAYING MODE: Third-person character or Candongueiro driving
    const forwardIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const rightIn = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const isSprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    let movedDist = 0;
    let moveSpeed = 0;

    if (this.drivingVehicle) {
      // Vehicle driving kinematics
      const accel = forwardIn * 16.5;
      if (forwardIn !== 0) {
        this.drivingVehicle.speed = THREE.MathUtils.clamp(this.drivingVehicle.speed + accel * dt, -7.5, 16.5);
      } else {
        this.drivingVehicle.speed *= Math.exp(-3.8 * dt);
      }

      if (Math.abs(this.drivingVehicle.speed) > 0.35 && rightIn !== 0) {
        const steerSign = this.drivingVehicle.speed >= 0 ? 1 : -1;
        this.drivingVehicle.rotY -= rightIn * steerSign * 2.1 * dt;
      }

      const vx = this.drivingVehicle.x + Math.sin(this.drivingVehicle.rotY) * this.drivingVehicle.speed * dt;
      const vz = this.drivingVehicle.z + Math.cos(this.drivingVehicle.rotY) * this.drivingVehicle.speed * dt;
      const resolved = resolveCircleAABBCollision(vx, vz, 1.45, this.currentWorld.colliders);
      movedDist = Math.hypot(resolved.x - this.drivingVehicle.x, resolved.z - this.drivingVehicle.z);
      this.drivingVehicle.x = resolved.x;
      this.drivingVehicle.z = resolved.z;

      const vy = this.currentWorld.groundHeightAt(resolved.x, resolved.z);
      this.drivingVehicle.group.position.set(resolved.x, vy, resolved.z);
      this.drivingVehicle.group.rotation.y = this.drivingVehicle.rotY;
      for (const w of this.drivingVehicle.wheels) {
        w.rotation.x += this.drivingVehicle.speed * dt * 2.5;
      }

      this.playerX = resolved.x;
      this.playerZ = resolved.z;
      this.playerRotY = this.drivingVehicle.rotY;
      this.playerRig.root.position.set(resolved.x, vy, resolved.z);
    } else {
      // On-foot third-person OR Sims click-to-move navigation
      if (forwardIn !== 0 || rightIn !== 0) {
        if (this.isSitting) {
          this.standUp(true);
        }
        // Manual keyboard movement cancels click-to-move target
        this.clickMoveTarget = null;
        this.clickTargetMesh.visible = false;

        const camForwardX = -Math.sin(this.camYaw);
        const camForwardZ = -Math.cos(this.camYaw);
        const camRightX = Math.cos(this.camYaw);
        const camRightZ = -Math.sin(this.camYaw);

        _moveVec.set(
          camForwardX * forwardIn + camRightX * rightIn,
          0,
          camForwardZ * forwardIn + camRightZ * rightIn
        );
        if (_moveVec.lengthSq() > 0.0001) {
          _moveVec.normalize();
          moveSpeed = isSprinting ? 9.2 : 5.4;
          const nextX = this.playerX + _moveVec.x * moveSpeed * dt;
          const nextZ = this.playerZ + _moveVec.z * moveSpeed * dt;
          const resolved = resolveCircleAABBCollision(
            nextX,
            nextZ,
            0.55,
            this.currentWorld.colliders,
            this.activeInterior ? 16 : 108
          );
          movedDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
          this.playerX = resolved.x;
          this.playerZ = resolved.z;

          const desiredRot = Math.atan2(_moveVec.x, _moveVec.z);
          let diff = desiredRot - this.playerRotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerRotY += diff * (1 - Math.exp(-12 * dt));

          this.stepAccum += movedDist;
          if (this.stepAccum > 1.75) {
            this.stepAccum = 0;
            this.sound.playFootstep();
          }
        }
      } else if (this.clickMoveTarget) {
        if (this.isSitting) {
          this.standUp(true);
        }
        const dx = this.clickMoveTarget.x - this.playerX;
        const dz = this.clickMoveTarget.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        const stopRadius = this.clickMoveTarget.pendingInteract
          ? Math.max(1.2, this.clickMoveTarget.pendingInteract.radius - 0.5)
          : 0.35;

        if (dist <= stopRadius) {
          const pending = this.clickMoveTarget.pendingInteract;
          this.clickMoveTarget = null;
          this.clickTargetMesh.visible = false;
          if (pending) {
            this.callbacks.onInteractTrigger({ interactable: pending });
          }
        } else {
          moveSpeed = this.cameraMode === 'sims_topdown' ? 6.2 : 5.6;
          const step = Math.min(dist, moveSpeed * dt);
          const nextX = this.playerX + (dx / dist) * step;
          const nextZ = this.playerZ + (dz / dist) * step;
          const resolved = resolveCircleAABBCollision(
            nextX,
            nextZ,
            0.55,
            this.currentWorld.colliders,
            this.activeInterior ? 16 : 108
          );
          movedDist = Math.hypot(resolved.x - this.playerX, resolved.z - this.playerZ);
          this.playerX = resolved.x;
          this.playerZ = resolved.z;

          const desiredRot = Math.atan2(dx, dz);
          let diff = desiredRot - this.playerRotY;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.playerRotY += diff * (1 - Math.exp(-12 * dt));

          this.stepAccum += movedDist;
          if (this.stepAccum > 1.75) {
            this.stepAccum = 0;
            this.sound.playFootstep();
          }

          if (this.clickMoveTarget) {
            const ty = this.currentWorld.groundHeightAt(this.clickMoveTarget.x, this.clickMoveTarget.z);
            this.clickTargetMesh.position.set(this.clickMoveTarget.x, ty + 0.08, this.clickMoveTarget.z);
            const pulse = 0.85 + Math.sin(elapsed * 6) * 0.16;
            this.clickTargetMesh.scale.set(pulse, pulse, 1);
            this.clickTargetMesh.visible = true;
          }
        }
      } else {
        this.clickTargetMesh.visible = false;
      }

      if (!this.isGrounded || this.playerJumpY > 0) {
        this.playerJumpVel -= 19.5 * dt;
        this.playerJumpY += this.playerJumpVel * dt;
        if (this.playerJumpY <= 0) {
          this.playerJumpY = 0;
          this.playerJumpVel = 0;
          this.isGrounded = true;
        }
      }

      const py = this.currentWorld.groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.root.position.set(this.playerX, py, this.playerZ);
      this.playerRig.root.rotation.y = this.playerRotY;
      this.playerRig.animateGait(movedDist, moveSpeed, elapsed, this.isSitting, false, this.playerJumpY);
    }

    // Damped third-person OR Sims top-down camera
    const py = this.currentWorld.groundHeightAt(this.playerX, this.playerZ);
    _camTarget.set(this.playerX, py + (this.drivingVehicle ? 1.55 : 1.38), this.playerZ);
    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;
    _camDesired.set(
      _camTarget.x + Math.sin(this.camYaw) * horizDist,
      Math.max(py + 1.2, _camTarget.y + vertDist),
      _camTarget.z + Math.cos(this.camYaw) * horizDist
    );

    // Pull third-person camera inside wall boundary if a building collider sits between target and camera
    if (this.cameraMode === 'third_person' && !this.activeInterior) {
      const dx = _camDesired.x - _camTarget.x;
      const dz = _camDesired.z - _camTarget.z;
      let safeT = 1.0;
      const steps = 10;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const sx = _camTarget.x + dx * t;
        const sz = _camTarget.z + dz * t;
        const hit = this.currentWorld.colliders.some(
          (c) => sx >= c.minX - 0.45 && sx <= c.maxX + 0.45 && sz >= c.minZ - 0.45 && sz <= c.maxZ + 0.45
        );
        if (hit) {
          safeT = Math.max(0.24, (s - 1) / steps);
          break;
        }
      }
      if (safeT < 1.0) {
        _camDesired.x = _camTarget.x + dx * safeT;
        _camDesired.z = _camTarget.z + dz * safeT;
        _camDesired.y = Math.max(py + 1.4, _camTarget.y + vertDist * Math.max(0.45, safeT));
      }
    }

    const targetFov =
      this.cameraMode === 'sims_topdown'
        ? 44
        : this.drivingVehicle
        ? 64
        : isSprinting && movedDist > 0.01
        ? 60
        : 56;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
    }

    this.camera.position.lerp(_camDesired, 1 - Math.exp(-10 * dt));
    this.camera.lookAt(_camTarget);

    // Sync live 3D CSS3D YouTube screen & spatial distance volume at ~6 Hz
    this.stageAudioSyncAccum += dt;
    if (this.stageAudioSyncAccum >= 0.16) {
      this.stageAudioSyncAccum = 0;
      this.syncStageCssVideo(false);
    }

    // Throttled HUD & simulation callbacks (<= 8 Hz)
    this.hudSyncAccum += dt;
    if (this.hudSyncAccum >= 0.14) {
      this.hudSyncAccum = 0;
      const ctx = this.computeNearbyContext();
      const key = `${ctx.interactable?.id ?? ''}|${ctx.vehicleId ?? ''}|${ctx.securityZone?.level ?? ''}|${
        ctx.securityZone?.name ?? ''
      }|${ctx.stageZone ? `${ctx.stageZone.inZone ? '1' : '0'}_${Math.round(ctx.stageZone.distance)}` : '0'}|${
        ctx.nearPolicePatrol ? 'patrol1' : 'patrol0'
      }|${ctx.nearSeat?.id ?? ''}`;
      if (key !== this.lastNearbyKey) {
        this.lastNearbyKey = key;
        this.callbacks.onNearbyChange(ctx);
      }

      // Dynamic non-corner criminal NPC encounter check (only outdoors & free)
      const nowMs = performance.now();
      if (
        !this.activeInterior &&
        !this.drivingVehicle &&
        ctx.securityZone &&
        ctx.securityZone.riskScore >= 0.48 &&
        nowMs - this.lastCriminalCheckMs > 1800
      ) {
        this.lastCriminalCheckMs = nowMs;
        for (const npc of this.npcs) {
          if (npc.def.roleKind !== 'criminal' || npc.def.lurksAtCorner || npc.arrestStatus !== 'free') continue;
          const dist = Math.hypot(npc.x - this.playerX, npc.z - this.playerZ);
          if (dist < 4.6) {
            const isPostMidnight = this.timeOfDayMinutes < 360;
            const isNight = this.timeOfDayMinutes >= 1080 || isPostMidnight;
            const demandKz = isPostMidnight ? 5200 : isNight ? 4200 : 3500;
            this.callbacks.onCriminalApproach({
              npcId: npc.def.id,
              npcName: npc.def.name,
              zoneName: ctx.securityZone.name,
              demandKz,
              canCallPolice: ctx.securityZone.riskScore < 0.72,
            });
            break;
          }
        }
      }

      this.callbacks.onMinimapUpdate({
        playerX: this.playerX,
        playerZ: this.playerZ,
        playerRotY: this.playerRotY,
        region: this.activeRegion,
        interactables: this.currentWorld.interactables
          .filter((i) => !(i.type === 'collectible' && i.collectibleId && this.collectedIds.has(i.collectibleId)))
          .map((i) => ({
            x: i.x,
            z: i.z,
            type: i.type,
            title: i.title,
          })),
        npcs: this.npcs.map((n) => ({ x: n.x, z: n.z, name: n.def.name })),
        peers: this.activeInterior
          ? []
          : Array.from(this.remotePeers.values())
              .filter((p) => p.data.region === this.activeRegion)
              .map((p) => ({ x: p.rig.root.position.x, z: p.rig.root.position.z, name: p.data.name })),
      });
    }

    // Needs & Day/Night progression (~1.4 game minutes per real second)
    this.needsAccum += dt;
    if (this.needsAccum >= 1.0) {
      const gameMins = this.needsAccum * 1.4;
      this.needsAccum = 0;
      this.callbacks.onNeedsStep(gameMins, isSprinting && movedDist > 0.01, Boolean(this.drivingVehicle));
    }

    // Delta-filtered network position broadcast (reduces idle proxy/server traffic dramatically)
    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.25) {
      this.netSyncAccum = 0;
      const nowNet = performance.now();
      const drivingNow = Boolean(this.drivingVehicle);
      const movedDelta =
        Number.isNaN(this.lastSentX) ||
        Math.hypot(this.playerX - this.lastSentX, this.playerZ - this.lastSentZ) > 0.06 ||
        Math.abs(this.playerRotY - this.lastSentRotY) > 0.04 ||
        drivingNow !== this.lastSentDriving ||
        nowNet - this.lastSentAtMs >= 4000;

      if (movedDelta && !this.activeInterior) {
        this.lastSentX = this.playerX;
        this.lastSentZ = this.playerZ;
        this.lastSentRotY = this.playerRotY;
        this.lastSentDriving = drivingNow;
        this.lastSentAtMs = nowNet;
        this.callbacks.onPlayerMoveSync(
          this.playerX,
          py,
          this.playerZ,
          this.playerRotY,
          drivingNow
        );
      }
    }
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();

    if (this.currentWorld) {
      this.currentWorld.dispose();
    }
    this.creatorStudioGroup.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    });
    this.clickTargetMesh.geometry.dispose();
    (this.clickTargetMesh.material as THREE.Material).dispose();
    this.playerRig.dispose();
    for (const npc of this.npcs) npc.rig.dispose();
    for (const peer of this.remotePeers.values()) peer.rig.dispose();
    this.textures.dispose();
    this.atmosphere.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
    if (this.cssRenderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.cssRenderer.domElement);
    }
  }
}
