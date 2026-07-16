import {
  addPlayer,
  applyAction,
  createRoom,
  setReady,
  startRound,
  type GameAction,
  type RoomState,
  type Tile
} from "@text-mahjong/core";
import {
  getSeatLayouts,
  getWallSideCounts,
  getWallStacks,
  moveItemById,
  type SeatPosition
} from "./layout";
import { ManualPeer, type PeerStatus } from "./webrtc";
import {
  createActionRequest,
  createError,
  createHello,
  createSnapshot,
  createWelcome,
  parseSessionMessage,
  type SessionRole
} from "./session";
import "./styles.css";

type Overlay = "none" | "network" | "win";

type AppState = {
  room: RoomState;
  playerCount: number;
  selectedTileId: string | null;
  phrase: string;
  message: string;
  peerStatus: PeerStatus;
  localSignal: string;
  remoteSignal: string;
  role: SessionRole;
  localPlayerId: string;
  connectedPeers: number;
  overlay: Overlay;
  pointerDrag: PointerDrag | null;
};

type PointerDrag = {
  tileId: string;
  pointerId: number;
  startX: number;
  startY: number;
  dragging: boolean;
};

const appRoot = document.querySelector<HTMLElement>("#app");

if (!appRoot) throw new Error("Missing #app root");

const app = appRoot;
const ROOM_ID = String(Math.floor(1000 + Math.random() * 9000));
const DRAG_THRESHOLD_PX = 8;

let state: AppState = {
  room: createLocalRoom(4),
  playerCount: 4,
  selectedTileId: null,
  phrase: "",
  message: "四方落座，等你开桌。",
  peerStatus: "idle",
  localSignal: "",
  remoteSignal: "",
  role: "local",
  localPlayerId: "host",
  connectedPeers: 0,
  overlay: "none",
  pointerDrag: null
};
let guestPeer: ManualPeer | null = null;
let pendingHostPeer: ManualPeer | null = null;
let hostPeers: ManualPeer[] = [];
const hostPeerStatuses = new Map<ManualPeer, PeerStatus>();
const peerPlayerIds = new Map<ManualPeer, string>();
let suppressNextTileClick = false;

render();

function render(): void {
  const activePlayer = getActivePlayer();
  const selectedTile = activePlayer?.hand.find((tile) => tile.id === state.selectedTileId);
  const canAct = isLocalTurn();
  const canDraw = state.room.phase === "playing" && canAct && !state.room.hasDrawn;
  const canDiscard = state.room.phase === "playing" && canAct && state.room.hasDrawn && Boolean(selectedTile);

  app.innerHTML = `
    <main class="game-shell">
      <header class="game-hud">
        <div class="brand-lockup">
          <span class="brand-kicker">白色失明</span>
          <h1>文字麻将</h1>
        </div>
        <div class="room-chip" aria-label="房间号 ${state.room.id}">
          <span>房</span><strong>${state.room.id}</strong>
        </div>
        <button type="button" class="network-button ${state.peerStatus === "open" ? "is-online" : ""}" data-action="openNetwork" aria-label="打开联机设置">
          <span class="network-dot"></span>
          联机
        </button>
      </header>

      <section class="table-stage" aria-label="麻将桌">
        <div class="table-frame">
          <div class="mahjong-table">
            <div class="felt-mark felt-mark-a">笑</div>
            <div class="felt-mark felt-mark-b">梗</div>
            ${renderTable()}
          </div>
        </div>
      </section>

      <div class="message-ribbon" role="status">
        <span class="message-pin"></span>
        <p>${escapeHtml(state.message)}</p>
        <strong>${phaseLabel(state.room)}</strong>
      </div>

      <section class="hand-dock" aria-label="当前手牌">
        <div class="hand-meta">
          <strong>${escapeHtml(activePlayer?.name ?? "等人入座")}</strong>
          <span>${handStateLabel()}</span>
        </div>
        <div class="hand-rack">
          ${(activePlayer?.hand ?? []).map(renderHandTile).join("") || renderEmptyHand()}
        </div>
      </section>

      ${renderActionDock(canDraw, canDiscard)}
      ${renderOverlay()}
    </main>
  `;
}

function renderTable(): string {
  const perspectiveIds = getPerspectivePlayerIds();
  const seats = getSeatLayouts(perspectiveIds);
  const visualDeckCount = state.room.phase === "lobby" ? 144 : state.room.deck.length;
  const wallCounts = getWallSideCounts(visualDeckCount);

  return `
    <div class="wall-layer" aria-label="实体牌墙">
      ${(["top", "right", "bottom", "left"] as SeatPosition[])
        .map((side) => renderWall(side, wallCounts[side]))
        .join("")}
    </div>
    ${seats.map((seat) => renderSeat(seat.playerId, seat.position)).join("")}
    <div class="river-mat">
      ${seats.map((seat) => renderDiscardRiver(seat.playerId, seat.position)).join("")}
      ${renderTurnStone()}
    </div>
  `;
}

function renderWall(side: SeatPosition, tileCount: number): string {
  const stacks = getWallStacks(tileCount);
  return `
    <div class="wall-side wall-${side}" aria-label="${side} 牌墙">
      ${stacks
        .map(
          (layers, stackIndex) => `
            <span class="wall-stack ${layers === 0 ? "is-empty" : ""}" data-stack="${stackIndex}">
              ${Array.from({ length: layers }, (_, layerIndex) => `<i class="wall-tile wall-tile-${layerIndex}"></i>`).join("")}
            </span>
          `
        )
        .join("")}
    </div>
  `;
}

function renderSeat(playerId: string, position: SeatPosition): string {
  const player = state.room.players.find((candidate) => candidate.id === playerId);
  if (!player) return "";
  const isCurrent = state.room.currentPlayerId === player.id;
  const handMarks = Array.from({ length: Math.min(player.hand.length, 8) }, () => "<i></i>").join("");

  return `
    <article class="seat seat-${position} ${isCurrent ? "is-current" : ""}" aria-label="${escapeHtml(player.name)}${isCurrent ? " 当前回合" : ""}">
      <span class="seat-avatar">${escapeHtml(player.name.slice(0, 1))}</span>
      <span class="seat-copy"><strong>${escapeHtml(player.name)}</strong><small>${player.score >= 0 ? "+" : ""}${player.score}</small></span>
      <span class="seat-hand-marks">${handMarks}</span>
    </article>
  `;
}

function renderDiscardRiver(playerId: string, position: SeatPosition): string {
  const player = state.room.players.find((candidate) => candidate.id === playerId);
  const discards = state.room.discards.filter((discard) => discard.playerId === playerId).slice(-10);

  return `
    <div class="discard-river river-${position}" aria-label="${escapeHtml(player?.name ?? "玩家")}弃字区">
      ${discards.map((discard) => `<span class="discard-tile ${tileInkClass(discard.tile)}">${escapeHtml(discard.tile.text)}</span>`).join("")}
    </div>
  `;
}

function renderTurnStone(): string {
  if (state.room.phase === "finished" && state.room.result?.kind === "win") {
    return `
      <div class="turn-stone is-result">
        <span>胡</span>
        <strong>${escapeHtml(state.room.result.phrase)}</strong>
      </div>
    `;
  }

  if (state.room.phase === "finished") {
    return `<div class="turn-stone is-result"><span>荒</span><strong>流局</strong></div>`;
  }

  const current = state.room.players.find((player) => player.id === state.room.currentPlayerId);
  return `
    <div class="turn-stone ${state.room.phase === "playing" ? "is-playing" : ""}">
      <span>${state.room.phase === "playing" ? "轮" : "局"}</span>
      <strong>${state.room.phase === "playing" ? escapeHtml(current?.name ?? "待定") : `${state.playerCount} 人桌`}</strong>
    </div>
  `;
}

function renderHandTile(tile: Tile): string {
  const selected = state.selectedTileId === tile.id;
  return `
    <button type="button" class="hand-tile ${tileInkClass(tile)} ${tile.kind === "wildcard" ? "is-wildcard" : ""} ${selected ? "is-selected" : ""}" data-tile-id="${escapeHtml(tile.id)}" draggable="false" aria-pressed="${selected}">
      <span>${escapeHtml(tile.text)}</span>
    </button>
  `;
}

function renderEmptyHand(): string {
  return Array.from({ length: 7 }, () => `<span class="hand-slot"></span>`).join("");
}

function renderActionDock(canDraw: boolean, canDiscard: boolean): string {
  if (state.room.phase === "lobby") {
    if (state.role === "guest") {
      return `
        <nav class="action-dock waiting-actions" aria-label="等待房主">
          <button type="button" class="waiting-action" disabled>等待房主开始牌局</button>
        </nav>
      `;
    }
    const lockTableSize = state.connectedPeers > 0;
    return `
      <nav class="action-dock lobby-actions" aria-label="开桌设置">
        <div class="player-segments" aria-label="选择桌型">
          ${[2, 3, 4]
            .map(
              (count) => `<button type="button" data-action="setPlayers" data-count="${count}" class="${state.playerCount === count ? "is-active" : ""}" aria-pressed="${state.playerCount === count}" ${lockTableSize ? "disabled" : ""}>${count}人</button>`
            )
            .join("")}
        </div>
        <button type="button" class="start-button" data-action="startLocal"><span>开</span>${state.role === "host" ? "房主开局" : "开始牌局"}</button>
      </nav>
    `;
  }

  if (state.room.phase === "finished") {
    if (state.role === "guest") {
      return `
        <nav class="action-dock waiting-actions" aria-label="等待房主">
          <button type="button" class="waiting-action" disabled>等待房主再开一局</button>
        </nav>
      `;
    }
    return `
      <nav class="action-dock result-actions" aria-label="牌局结束">
        <button type="button" class="secondary-action" data-action="backToLobby">换桌</button>
        <button type="button" class="start-button" data-action="restart"><span>再</span>来一局</button>
      </nav>
    `;
  }

  return `
    <nav class="action-dock turn-actions" aria-label="回合操作">
      <button type="button" class="game-action action-draw" data-action="draw" ${canDraw ? "" : "disabled"}>
        <span class="action-glyph">摸</span><small>摸字</small>
      </button>
      <button type="button" class="game-action action-discard" data-action="discard" ${canDiscard ? "" : "disabled"}>
        <span class="action-glyph">打</span><small>${state.selectedTileId ? "打出去" : "先选字"}</small>
      </button>
      <button type="button" class="game-action action-win" data-action="openWin" ${isLocalTurn() ? "" : "disabled"}>
        <span class="action-glyph">胡</span><small>说人话</small>
      </button>
    </nav>
  `;
}

function renderOverlay(): string {
  if (state.overlay === "network") return renderNetworkSheet();
  if (state.overlay === "win") return renderWinSheet();
  return "";
}

function renderNetworkSheet(): string {
  return `
    <div class="sheet-backdrop">
      <section class="bottom-sheet network-sheet" role="dialog" aria-modal="true" aria-labelledby="network-title">
        <header class="sheet-head">
          <div><span>弱联网</span><h2 id="network-title">手动直连</h2></div>
          <button type="button" class="icon-button" data-action="closeOverlay" aria-label="关闭">×</button>
        </header>
        <div class="connection-status">
          <span class="status-light status-${state.peerStatus}"></span>
          <strong>${networkLabel(state.peerStatus)}</strong>
          <small>${roleLabel(state.role)}${state.role === "host" ? ` · ${state.connectedPeers}/${Math.max(1, state.playerCount - 1)} 位` : ""}</small>
        </div>
        <div class="signal-actions">
          <button type="button" data-action="createOffer">房主加座</button>
          <button type="button" data-action="createAnswer">客人应答</button>
          <button type="button" data-action="acceptAnswer">房主接入</button>
        </div>
        <label class="signal-field">
          <span>本机口令</span>
          <textarea name="localSignal" readonly>${escapeHtml(state.localSignal)}</textarea>
        </label>
        <button type="button" class="copy-signal" data-action="copySignal" ${state.localSignal ? "" : "disabled"}>复制本机口令</button>
        <label class="signal-field">
          <span>对方口令</span>
          <textarea name="remoteSignal" placeholder="粘贴到这里">${escapeHtml(state.remoteSignal)}</textarea>
        </label>
      </section>
    </div>
  `;
}

function renderWinSheet(): string {
  return `
    <div class="sheet-backdrop">
      <section class="bottom-sheet win-sheet" role="dialog" aria-modal="true" aria-labelledby="win-title">
        <header class="sheet-head">
          <div><span>我要胡</span><h2 id="win-title">这把能说什么？</h2></div>
          <button type="button" class="icon-button" data-action="closeOverlay" aria-label="关闭">×</button>
        </header>
        <div class="phrase-preview">
          ${(getActivePlayer()?.hand ?? []).map((tile) => `<span class="preview-tile ${tileInkClass(tile)}">${escapeHtml(tile.text)}</span>`).join("")}
        </div>
        <form class="win-form" data-win-form>
          <label for="phrase-input">胡牌文字</label>
          <input id="phrase-input" name="phrase" type="text" value="${escapeHtml(state.phrase)}" placeholder="例如：我爱睡觉" autocomplete="off" enterkeyhint="done" maxlength="20" />
          <button type="submit">拍桌确认</button>
        </form>
      </section>
    </div>
  `;
}

app.addEventListener("click", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  const tileButton = target.closest<HTMLButtonElement>("[data-tile-id]");
  if (tileButton) {
    if (suppressNextTileClick) {
      suppressNextTileClick = false;
      return;
    }
    state = { ...state, selectedTileId: tileButton.dataset.tileId ?? null };
    render();
    return;
  }

  const actionButton = target.closest<HTMLButtonElement>("button[data-action]");
  if (!actionButton) return;
  void runAction(actionButton.dataset.action ?? "", actionButton.dataset);
});

app.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement) || !form.matches("[data-win-form]")) return;
  const data = new FormData(form);
  submitWin(String(data.get("phrase") ?? "").trim());
});

app.addEventListener("input", (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.name === "phrase") {
    state = { ...state, phrase: target.value };
  }
  if (target instanceof HTMLTextAreaElement && target.name === "remoteSignal") {
    state = { ...state, remoteSignal: target.value };
  }
});

app.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const tileButton = target.closest<HTMLButtonElement>("[data-tile-id]");
  const tileId = tileButton?.dataset.tileId;
  if (!tileId || !tileButton) return;

  tileButton.setPointerCapture(event.pointerId);
  state = {
    ...state,
    pointerDrag: {
      tileId,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      dragging: false
    }
  };
});

window.addEventListener("pointermove", (event) => {
  const drag = state.pointerDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;

  const dx = event.clientX - drag.startX;
  const dy = event.clientY - drag.startY;
  if (!drag.dragging && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

  event.preventDefault();
  if (!drag.dragging) state = { ...state, pointerDrag: { ...drag, dragging: true } };

  const tileButton = getTileButton(drag.tileId);
  if (!tileButton) return;
  tileButton.classList.add("is-dragging");
  tileButton.style.transform = `translate(${dx}px, ${dy}px) scale(1.04)`;
  markDragTarget(event.clientX, event.clientY, tileButton, drag.tileId);
});

window.addEventListener("pointerup", finishPointerDrag);
window.addEventListener("pointercancel", finishPointerDrag);

async function runAction(action: string, data: DOMStringMap): Promise<void> {
  try {
    if (action === "setPlayers") setPlayerCount(Number(data.count));
    if (action === "startLocal") startLocalRound();
    if (action === "draw") drawTile();
    if (action === "discard") discardSelectedTile();
    if (action === "openNetwork") state = { ...state, overlay: "network" };
    if (action === "openWin") openWinSheet();
    if (action === "closeOverlay") state = { ...state, overlay: "none" };
    if (action === "restart") restartRound();
    if (action === "backToLobby") backToLobby();
    if (action === "createOffer") await createOffer();
    if (action === "createAnswer") await createAnswer();
    if (action === "acceptAnswer") await acceptAnswer();
    if (action === "copySignal") await copyLocalSignal();
  } catch (error) {
    state = { ...state, message: error instanceof Error ? error.message : "操作失败" };
  }

  render();
}

function setPlayerCount(playerCount: number): void {
  if (
    ![2, 3, 4].includes(playerCount) ||
    state.room.phase !== "lobby" ||
    state.role === "guest"
  ) return;
  if (state.connectedPeers > 0) {
    state = { ...state, message: "已有玩家入座，桌型不能再改。" };
    return;
  }
  state = {
    ...state,
    room: createLocalRoom(playerCount),
    playerCount,
    selectedTileId: null,
    message: `${playerCount} 人桌已经摆好。`
  };
}

function startLocalRound(): void {
  let room = state.room;
  for (const player of room.players) room = setReady(room, player.id, true);
  commitRoom(startRound(room, Date.now()), "牌墙已开，先摸一张。");
}

function restartRound(): void {
  let room = createLocalRoom(state.playerCount);
  for (const player of room.players) room = setReady(room, player.id, true);
  commitRoom(startRound(room, Date.now()), "新一局，继续整活。");
  state = { ...state, selectedTileId: null, phrase: "", overlay: "none" };
}

function backToLobby(): void {
  commitRoom(createLocalRoom(state.playerCount), "换个桌型，再开一把。");
  state = { ...state, selectedTileId: null, phrase: "", overlay: "none" };
}

function drawTile(): void {
  const playerId = getLocalActionPlayerId();
  if (!playerId) throw new Error("还没有轮到任何人");
  requestOrApplyAction({ type: "draw", playerId }, "摸到了，留它还是打掉？");
}

function openWinSheet(): void {
  if (!isLocalTurn()) {
    state = { ...state, message: "还没轮到你。" };
    return;
  }
  state = { ...state, overlay: "win" };
  render();
  window.requestAnimationFrame(() => app.querySelector<HTMLInputElement>("#phrase-input")?.focus());
}

async function createOffer(): Promise<void> {
  if (state.role === "guest") closeGuestConnection();
  const pendingStatus = pendingHostPeer ? hostPeerStatuses.get(pendingHostPeer) : null;
  if (pendingHostPeer && pendingStatus !== "closed" && pendingStatus !== "error") {
    throw new Error("先完成当前座位的接入");
  }
  pruneClosedHostPeers();
  if (hostPeers.length >= state.playerCount - 1) throw new Error("这桌已经坐满了");

  const nextPeer = createHostPeer();
  hostPeers.push(nextPeer);
  pendingHostPeer = nextPeer;
  state = { ...state, role: "host", localPlayerId: "host" };
  const localSignal = await nextPeer.createOffer();
  state = { ...state, localSignal, message: `第 ${hostPeers.length} 个客座口令已经生成。` };
}

async function createAnswer(): Promise<void> {
  closeHostConnections();
  closeGuestConnection();
  guestPeer = createGuestPeer();
  const localSignal = await guestPeer.acceptOfferAndCreateAnswer(state.remoteSignal);
  state = { ...state, localSignal, message: "应答口令已经生成。" };
}

async function acceptAnswer(): Promise<void> {
  if (!pendingHostPeer) throw new Error("先生成一个客座口令");
  await pendingHostPeer.acceptAnswer(state.remoteSignal);
  state = { ...state, message: "正在等对方接通。" };
}

async function copyLocalSignal(): Promise<void> {
  if (!state.localSignal) return;
  await navigator.clipboard.writeText(state.localSignal);
  state = { ...state, message: "本机口令已复制。" };
}

function createHostPeer(): ManualPeer {
  const nextPeer = new ManualPeer("host");
  hostPeerStatuses.set(nextPeer, "idle");
  nextPeer.onStatus((peerStatus) => {
    hostPeerStatuses.set(nextPeer, peerStatus);
    if (peerStatus === "open" && pendingHostPeer === nextPeer) pendingHostPeer = null;
    updateHostConnectionState();
    render();
  });
  nextPeer.onMessage((message) => {
    handlePeerMessage(message, nextPeer);
    render();
  });
  return nextPeer;
}

function createGuestPeer(): ManualPeer {
  const nextPeer = new ManualPeer("guest");
  state = {
    ...state,
    role: "guest",
    localPlayerId: "",
    connectedPeers: 0,
    peerStatus: "idle"
  };
  nextPeer.onStatus((peerStatus) => {
    state = { ...state, peerStatus, connectedPeers: peerStatus === "open" ? 1 : 0 };
    if (peerStatus === "open") nextPeer.send(createHello("客人"));
    render();
  });
  nextPeer.onMessage((message) => {
    handlePeerMessage(message, nextPeer);
    render();
  });
  return nextPeer;
}

function handlePeerMessage(message: unknown, sourcePeer: ManualPeer): void {
  const parsed = parseSessionMessage(message);
  if (!parsed) {
    state = { ...state, message: "收到无法识别的联机消息。" };
    return;
  }

  if (parsed.type === "welcome") {
    state = {
      ...state,
      room: parsed.room,
      playerCount: parsed.room.players.length,
      localPlayerId: parsed.playerId,
      selectedTileId: null,
      message: parsed.note
    };
    return;
  }

  if (parsed.type === "snapshot") {
    state = {
      ...state,
      room: parsed.room,
      playerCount: parsed.room.players.length,
      selectedTileId: null,
      message: parsed.note
    };
    return;
  }

  if (parsed.type === "error") {
    state = { ...state, message: parsed.message };
    return;
  }

  if (parsed.type === "hello") {
    if (state.role !== "host") return;
    const assignedPlayerId = assignPeerToSeat(sourcePeer);
    if (!assignedPlayerId) {
      sourcePeer.send(createError("房间没有空座"));
      return;
    }
    sourcePeer.send(createWelcome(assignedPlayerId, state.room, "你已经坐到牌桌前。"));
    const assignedPlayer = state.room.players.find((player) => player.id === assignedPlayerId);
    state = { ...state, message: `${assignedPlayer?.name ?? "客人"} 已经入座。` };
    return;
  }

  if (state.role !== "host" || parsed.type !== "actionRequest") return;

  const assignedPlayerId = peerPlayerIds.get(sourcePeer);
  if (!assignedPlayerId || parsed.action.playerId !== assignedPlayerId) {
    sourcePeer.send(createError("这个座位不能操作其他玩家的牌"));
    return;
  }

  try {
    commitRoom(applyAction(state.room, parsed.action), "房主确认了远端操作。");
  } catch (error) {
    sourcePeer.send(createError(error instanceof Error ? error.message : "远端操作失败"));
  }
}

function requestOrApplyAction(action: GameAction, note: string): void {
  if (state.role === "guest") {
    if (!guestPeer || state.peerStatus !== "open") throw new Error("还没有接通房主");
    guestPeer.send(createActionRequest(action));
    state = { ...state, message: "操作已发给房主。" };
    return;
  }
  commitRoom(applyAction(state.room, action), note);
}

function commitRoom(room: RoomState, note: string, broadcast = true): void {
  state = { ...state, room, message: note, selectedTileId: null };
  if (broadcast && state.role === "host") broadcastSnapshot(room, note);
}

function discardSelectedTile(): void {
  const playerId = getLocalActionPlayerId();
  if (!playerId || !state.selectedTileId) throw new Error("先点一张要打出去的字");
  requestOrApplyAction(
    { type: "discard", playerId, tileId: state.selectedTileId },
    "字落桌，轮到下一家。"
  );
}

function reorderHand(draggedTileId: string, targetTileId: string): void {
  const playerId = getLocalActionPlayerId() ?? state.room.players[0]?.id;
  if (!playerId) return;

  state = {
    ...state,
    room: {
      ...state.room,
      players: state.room.players.map((player) =>
        player.id === playerId
          ? { ...player, hand: moveItemById(player.hand, draggedTileId, targetTileId) }
          : player
      )
    },
    pointerDrag: null
  };
}

function submitWin(phrase: string): void {
  try {
    const playerId = getLocalActionPlayerId();
    if (!playerId) throw new Error("还没轮到任何人");
    if (!isLocalTurn()) throw new Error("还没轮到你");
    if (!phrase) throw new Error("先说一句能胡的话");
    const player = state.room.players.find((candidate) => candidate.id === playerId);

    requestOrApplyAction(
      {
        type: "submitWin",
        playerId,
        phrase,
        tileIds: player?.hand.map((tile) => tile.id) ?? [],
        accepted: true
      },
      `「${phrase}」拍桌成胡。`
    );
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    state = { ...state, phrase: "", overlay: "none" };
  } catch (error) {
    state = { ...state, message: error instanceof Error ? error.message : "胡牌失败" };
  }
  render();
}

function finishPointerDrag(event: PointerEvent): void {
  const drag = state.pointerDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;

  const draggedButton = getTileButton(drag.tileId);
  const targetTileId = getTileIdAtPoint(event.clientX, event.clientY, draggedButton);
  resetDraggedTile(draggedButton);
  clearDragTargets();
  state = { ...state, pointerDrag: null };
  if (!drag.dragging) return;

  suppressNextTileClick = true;
  window.setTimeout(() => {
    suppressNextTileClick = false;
  });
  if (!targetTileId || targetTileId === drag.tileId) return;
  reorderHand(drag.tileId, targetTileId);
  render();
}

function markDragTarget(
  clientX: number,
  clientY: number,
  draggedButton: HTMLButtonElement,
  draggedTileId: string
): void {
  clearDragTargets();
  const targetId = getTileIdAtPoint(clientX, clientY, draggedButton);
  if (!targetId || targetId === draggedTileId) return;
  getTileButton(targetId)?.classList.add("is-drop-target");
}

function clearDragTargets(): void {
  app.querySelectorAll(".is-drop-target").forEach((element) => element.classList.remove("is-drop-target"));
}

function getTileButton(tileId: string): HTMLButtonElement | null {
  return [...app.querySelectorAll<HTMLButtonElement>("[data-tile-id]")].find(
    (tileButton) => tileButton.dataset.tileId === tileId
  ) ?? null;
}

function getTileIdAtPoint(
  clientX: number,
  clientY: number,
  draggedButton: HTMLButtonElement | null
): string | null {
  const previousPointerEvents = draggedButton?.style.pointerEvents ?? "";
  if (draggedButton) draggedButton.style.pointerEvents = "none";
  const target = document.elementFromPoint(clientX, clientY);
  if (draggedButton) draggedButton.style.pointerEvents = previousPointerEvents;
  return target instanceof HTMLElement
    ? (target.closest<HTMLButtonElement>("[data-tile-id]")?.dataset.tileId ?? null)
    : null;
}

function resetDraggedTile(tileButton: HTMLButtonElement | null): void {
  if (!tileButton) return;
  tileButton.classList.remove("is-dragging");
  tileButton.style.transform = "";
  tileButton.style.pointerEvents = "";
}

function createLocalRoom(playerCount: number): RoomState {
  let room = createRoom(ROOM_ID, "host");
  room = {
    ...room,
    players: room.players.map((player) => ({ ...player, name: "你" }))
  };
  for (let index = 2; index <= playerCount; index += 1) {
    room = addPlayer(room, { id: `guest-${index}`, name: `玩家${index}` });
  }
  return room;
}

function assignPeerToSeat(sourcePeer: ManualPeer): string | null {
  const existing = peerPlayerIds.get(sourcePeer);
  if (existing) return existing;
  const occupied = new Set(peerPlayerIds.values());
  const player = state.room.players.find(
    (candidate) => candidate.id !== state.room.hostId && !occupied.has(candidate.id)
  );
  if (!player) return null;
  peerPlayerIds.set(sourcePeer, player.id);
  return player.id;
}

function updateHostConnectionState(): void {
  if (state.role !== "host") return;
  const statuses = hostPeers.map((hostPeer) => hostPeerStatuses.get(hostPeer) ?? "idle");
  const connectedPeers = statuses.filter((status) => status === "open").length;
  let peerStatus: PeerStatus = "idle";
  if (statuses.some((status) => status === "connecting")) peerStatus = "connecting";
  else if (connectedPeers > 0) peerStatus = "open";
  else if (statuses.some((status) => status === "error")) peerStatus = "error";
  else if (statuses.some((status) => status === "closed")) peerStatus = "closed";
  state = { ...state, peerStatus, connectedPeers };
}

function pruneClosedHostPeers(): void {
  hostPeers = hostPeers.filter((hostPeer) => {
    const status = hostPeerStatuses.get(hostPeer);
    if (status !== "closed" && status !== "error") return true;
    hostPeerStatuses.delete(hostPeer);
    peerPlayerIds.delete(hostPeer);
    return false;
  });
}

function closeHostConnections(): void {
  const peersToClose = [...hostPeers];
  hostPeers = [];
  pendingHostPeer = null;
  hostPeerStatuses.clear();
  peerPlayerIds.clear();
  for (const hostPeer of peersToClose) hostPeer.close();
}

function closeGuestConnection(): void {
  const peerToClose = guestPeer;
  guestPeer = null;
  peerToClose?.close();
}

function broadcastSnapshot(room: RoomState, note: string): void {
  for (const hostPeer of hostPeers) {
    if (hostPeerStatuses.get(hostPeer) === "open") {
      hostPeer.send(createSnapshot(room, note));
    }
  }
}

function getLocalActionPlayerId(): string | null {
  if (state.role === "local") return state.room.currentPlayerId;
  return state.localPlayerId || null;
}

function isLocalTurn(): boolean {
  const playerId = getLocalActionPlayerId();
  return Boolean(playerId && state.room.currentPlayerId === playerId);
}

function getActivePlayer() {
  const activeId = state.role === "local" ? state.room.currentPlayerId : state.localPlayerId;
  return state.room.players.find((player) => player.id === activeId) ?? state.room.players[0];
}

function getPerspectivePlayerIds(): string[] {
  const playerIds = state.room.players.map((player) => player.id);
  const activeId = state.role === "local"
    ? (state.room.currentPlayerId ?? playerIds[0])
    : (state.localPlayerId || playerIds[0]);
  const activeIndex = playerIds.indexOf(activeId);
  if (activeIndex <= 0) return playerIds;
  return [...playerIds.slice(activeIndex), ...playerIds.slice(0, activeIndex)];
}

function tileInkClass(tile: Pick<Tile, "id" | "kind">): string {
  if (tile.kind === "wildcard") return "ink-red";
  const hash = [...tile.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return ["ink-black", "ink-red", "ink-blue"][hash % 3] ?? "ink-black";
}

function handStateLabel(): string {
  if (state.room.phase === "lobby") return "牌背朝下";
  if (state.room.phase === "finished") return "本局收官";
  if (!isLocalTurn()) return "等其他玩家出字";
  return state.room.hasDrawn ? "已摸 · 选一张" : "等你摸字";
}

function phaseLabel(room: RoomState): string {
  if (room.phase === "finished" && room.result?.kind === "win") return "胡了";
  if (room.phase === "finished") return "流局";
  if (room.phase === "playing") return room.hasDrawn ? "出字" : "摸字";
  return "待开局";
}

function networkLabel(status: PeerStatus): string {
  if (status === "open") return "已经接通";
  if (status === "connecting") return "正在连接";
  if (status === "closed") return "连接关闭";
  if (status === "error") return "连接出错";
  return "尚未连接";
}

function roleLabel(role: SessionRole): string {
  if (role === "host") return "房主端";
  if (role === "guest") return "客人端";
  return "本地桌";
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;"
    };
    return entities[char] ?? char;
  });
}
