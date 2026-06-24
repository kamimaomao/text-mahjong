import {
  addPlayer,
  applyAction,
  createRoom,
  setReady,
  startRound,
  type GameAction,
  type RoomState
} from "@text-mahjong/core";
import { getSeatLayouts, moveItemById, type SeatPosition } from "./layout";
import { ManualPeer, type PeerStatus } from "./webrtc";
import {
  createActionRequest,
  createError,
  createSnapshot,
  parseSessionMessage,
  type SessionRole
} from "./session";
import "./styles.css";

type AppState = {
  room: RoomState;
  selectedTileId: string | null;
  phrase: string;
  message: string;
  peerStatus: PeerStatus;
  localSignal: string;
  remoteSignal: string;
  role: SessionRole;
  draggedTileId: string | null;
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

if (!appRoot) {
  throw new Error("Missing #app root");
}

const app = appRoot;
const DRAG_THRESHOLD_PX = 8;

let state: AppState = {
  room: createRoom("room-local", "host"),
  selectedTileId: null,
  phrase: "",
  message: "创建房间后，加入一名玩家并准备开局。",
  peerStatus: "idle",
  localSignal: "",
  remoteSignal: "",
  role: "local",
  draggedTileId: null,
  pointerDrag: null
};
let peer: ManualPeer | null = null;
let suppressNextTileClick = false;

render();

function render(): void {
  const currentPlayer = state.room.players.find(
    (player) => player.id === state.room.currentPlayerId
  );
  const activePlayer = currentPlayer ?? state.room.players[0];
  const selectedTile = activePlayer?.hand.find((tile) => tile.id === state.selectedTileId);
  const seats = getSeatLayouts(state.room.players.map((player) => player.id));
  const canStart =
    state.room.phase === "lobby" &&
    state.room.players.length >= 2 &&
    state.room.players.every((player) => player.ready);
  const canDraw = state.room.phase === "playing" && !state.room.hasDrawn;
  const canDiscard = state.room.phase === "playing" && state.room.hasDrawn && Boolean(selectedTile);

  app.innerHTML = `
    <section class="game-shell">
      <header class="topbar">
        <div>
          <p class="label">文字麻将 MVP</p>
          <h1>房间 ${state.room.id}</h1>
        </div>
        <div class="phase">${phaseLabel(state.room)}</div>
      </header>

      <section class="mahjong-table" aria-label="正方形麻将桌">
        ${seats.map((seat) => renderSeat(seat.playerId, seat.position)).join("")}
        ${seats.map((seat) => renderDiscardZone(seat.playerId, seat.position)).join("")}
        <div class="wall-counter" aria-label="牌墙剩余">
          <span>牌墙</span>
          <strong>${state.room.deck.length}</strong>
          <span>剩余</span>
        </div>
      </section>

      <div class="message">${state.message}</div>

      <section class="hand-panel" aria-label="当前手牌">
        <div class="hand-title">
          <span>${activePlayer?.name ?? "无玩家"}</span>
          <span>${state.room.hasDrawn ? "已摸牌" : "待摸牌"}</span>
        </div>
        <div class="hand">
          ${(activePlayer?.hand ?? []).map((tile) => renderTile(tile.id, tile.text, tile.kind)).join("")}
        </div>
      </section>

      <section class="controls" aria-label="操作">
        <button data-action="addGuest" ${state.room.phase !== "lobby" || state.room.players.length >= 4 ? "disabled" : ""}>加玩家</button>
        <button data-action="readyAll" ${state.room.phase !== "lobby" ? "disabled" : ""}>全员准备</button>
        <button data-action="start" ${canStart ? "" : "disabled"}>开局</button>
        <button data-action="draw" ${canDraw ? "" : "disabled"}>摸牌</button>
        <button data-action="discard" ${canDiscard ? "" : "disabled"}>弃牌</button>
      </section>

      <form class="win-form">
        <input name="phrase" type="text" value="${escapeHtml(state.phrase)}" placeholder="输入胡牌文字，例如 我爱你" autocomplete="off" enterkeyhint="done" aria-label="胡牌文字" />
        <button type="submit" ${state.room.phase === "playing" ? "" : "disabled"}>提交胡牌</button>
      </form>

      <section class="network" aria-label="手动联机">
        <div class="network-head">
          <span>WebRTC 手动信令</span>
          <strong>${networkLabel(state.peerStatus)} · ${roleLabel(state.role)}</strong>
        </div>
        <div class="network-actions">
          <button type="button" data-action="createOffer">房主生成</button>
          <button type="button" data-action="createAnswer">客人应答</button>
          <button type="button" data-action="acceptAnswer">房主导入</button>
        </div>
        <label>
          本机信令
          <textarea name="localSignal" readonly>${state.localSignal}</textarea>
        </label>
        <label>
          远端信令
          <textarea name="remoteSignal" placeholder="粘贴对方发来的 offer 或 answer">${state.remoteSignal}</textarea>
        </label>
      </section>
    </section>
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

  void runAction(actionButton.dataset.action ?? "");
});

app.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (!(form instanceof HTMLFormElement)) return;
  const data = new FormData(form);
  const phrase = String(data.get("phrase") ?? "").trim();
  submitWin(phrase);
});

app.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement) || target.name !== "phrase") return;
  state = { ...state, phrase: target.value };
});

app.addEventListener("input", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLTextAreaElement) || target.name !== "remoteSignal") return;
  state = { ...state, remoteSignal: target.value };
});

app.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const tileButton = target.closest<HTMLButtonElement>("[data-tile-id]");
  const tileId = tileButton?.dataset.tileId;
  if (!tileId) return;

  state = {
    ...state,
    draggedTileId: tileId,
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
  if (!drag.dragging) {
    state = { ...state, pointerDrag: { ...drag, dragging: true } };
  }

  const tileButton = getTileButton(drag.tileId);
  if (!tileButton) return;
  tileButton.classList.add("dragging");
  tileButton.style.transform = `translate(${dx}px, ${dy}px)`;
});

window.addEventListener("pointerup", (event) => {
  finishPointerDrag(event);
});

window.addEventListener("pointercancel", (event) => {
  finishPointerDrag(event);
});

app.addEventListener("dragstart", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const tileButton = target.closest<HTMLButtonElement>("[data-tile-id]");
  if (!tileButton) return;

  const tileId = tileButton.dataset.tileId;
  if (!tileId) return;
  state = { ...state, draggedTileId: tileId };
  event.dataTransfer?.setData("text/plain", tileId);
  event.dataTransfer?.setDragImage(tileButton, tileButton.clientWidth / 2, tileButton.clientHeight / 2);
});

app.addEventListener("dragover", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  if (!target.closest("[data-tile-id]")) return;
  event.preventDefault();
});

app.addEventListener("drop", (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;
  const tileButton = target.closest<HTMLButtonElement>("[data-tile-id]");
  const targetTileId = tileButton?.dataset.tileId;
  const draggedTileId = event.dataTransfer?.getData("text/plain") || state.draggedTileId;
  if (!targetTileId || !draggedTileId) return;

  event.preventDefault();
  reorderHand(draggedTileId, targetTileId);
  render();
});

app.addEventListener("dragend", () => {
  state = { ...state, draggedTileId: null };
});

async function runAction(action: string): Promise<void> {
  try {
    if (action === "addGuest") {
      const playerNumber = state.room.players.length + 1;
      state = {
        ...state,
        message: `玩家${playerNumber}已加入。`
      };
      commitRoom(
        addPlayer(state.room, { id: `guest-${playerNumber}`, name: `玩家${playerNumber}` }),
        `玩家${playerNumber}已加入。`
      );
    }
    if (action === "readyAll") {
      let room = state.room;
      for (const player of room.players) {
        room = setReady(room, player.id, true);
      }
      commitRoom(room, "全员已准备。");
    }
    if (action === "start") {
      commitRoom(startRound(state.room, Date.now()), "牌局开始，当前玩家先摸牌。");
      state = { ...state, selectedTileId: null };
    }
    if (action === "draw") {
      const playerId = state.room.currentPlayerId;
      if (!playerId) throw new Error("no current player");
      requestOrApplyAction({ type: "draw", playerId }, "摸牌完成，选择一张牌弃掉或提交胡牌。");
    }
    if (action === "discard") {
      discardSelectedTile();
    }
    if (action === "createOffer") {
      await createOffer();
    }
    if (action === "createAnswer") {
      await createAnswer();
    }
    if (action === "acceptAnswer") {
      await acceptAnswer();
    }
  } catch (error) {
    state = { ...state, message: error instanceof Error ? error.message : "操作失败" };
  }

  render();
}

async function createOffer(): Promise<void> {
  peer?.close();
  peer = createPeer("host");
  const localSignal = await peer.createOffer();
  state = { ...state, localSignal, message: "已生成房主 offer，发给客人。" };
}

async function createAnswer(): Promise<void> {
  peer?.close();
  peer = createPeer("guest");
  const localSignal = await peer.acceptOfferAndCreateAnswer(state.remoteSignal);
  state = { ...state, localSignal, message: "已生成客人 answer，发回房主。" };
}

async function acceptAnswer(): Promise<void> {
  if (!peer) peer = createPeer("host");
  await peer.acceptAnswer(state.remoteSignal);
  state = { ...state, message: "已导入客人 answer，等待通道打开。" };
}

function createPeer(role: "host" | "guest"): ManualPeer {
  const nextPeer = new ManualPeer(role);
  state = { ...state, role };
  nextPeer.onStatus((peerStatus) => {
    state = { ...state, peerStatus };
    if (peerStatus === "open" && role === "host") {
      nextPeer.send(createSnapshot(state.room, "房主同步当前局面。"));
    }
    render();
  });
  nextPeer.onMessage((message) => {
    handlePeerMessage(message);
    render();
  });
  return nextPeer;
}

function handlePeerMessage(message: unknown): void {
  const parsed = parseSessionMessage(message);
  if (!parsed) {
    state = { ...state, message: `收到未知消息：${JSON.stringify(message)}` };
    return;
  }

  if (parsed.type === "snapshot") {
    state = {
      ...state,
      room: parsed.room,
      selectedTileId: null,
      message: parsed.note
    };
    return;
  }

  if (parsed.type === "error") {
    state = { ...state, message: parsed.message };
    return;
  }

  if (state.role !== "host") return;

  try {
    const nextRoom = applyAction(state.room, parsed.action);
    commitRoom(nextRoom, "房主已确认远端操作。");
  } catch (error) {
    peer?.send(createError(error instanceof Error ? error.message : "远端操作失败"));
  }
}

function requestOrApplyAction(action: GameAction, note: string): void {
  if (state.role === "guest") {
    peer?.send(createActionRequest(action));
    state = { ...state, message: "已发送操作请求，等待房主确认。" };
    return;
  }

  commitRoom(applyAction(state.room, action), note);
}

function commitRoom(room: RoomState, note: string): void {
  state = { ...state, room, message: note };
  if (state.role === "host" && state.peerStatus === "open") {
    peer?.send(createSnapshot(room, note));
  }
}

function discardSelectedTile(): void {
  const playerId = state.room.currentPlayerId;
  if (!playerId || !state.selectedTileId) throw new Error("请选择要弃掉的牌");

  requestOrApplyAction(
    {
      type: "discard",
      playerId,
      tileId: state.selectedTileId
    },
    "弃牌完成，轮到下一位玩家。"
  );
  state = { ...state, selectedTileId: null };
}

function reorderHand(draggedTileId: string, targetTileId: string): void {
  const playerId = state.room.currentPlayerId ?? state.room.players[0]?.id;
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
    draggedTileId: null
  };
}

function submitWin(phrase: string): void {
  try {
    const playerId = state.room.currentPlayerId;
    if (!playerId) throw new Error("no current player");
    if (!phrase) throw new Error("请输入胡牌文字");
    const player = state.room.players.find((candidate) => candidate.id === playerId);
    const tileIds = player?.hand.map((tile) => tile.id) ?? [];

    requestOrApplyAction(
      {
        type: "submitWin",
        playerId,
        phrase,
        tileIds,
        accepted: true
      },
      `房主确认「${phrase}」胡牌。`
    );
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    state = { ...state, phrase: "" };
  } catch (error) {
    state = { ...state, message: error instanceof Error ? error.message : "胡牌失败" };
  }

  render();
}

function renderSeat(playerId: string, position: SeatPosition): string {
  const player = state.room.players.find((candidate) => candidate.id === playerId);
  if (!player) return "";
  const isCurrent = state.room.currentPlayerId === player.id;
  const lastDiscard = [...state.room.discards].reverse().find((discard) => discard.playerId === player.id);
  return `
    <article class="table-seat seat-${position} ${isCurrent ? "current" : ""}">
      <strong>${player.name}</strong>
      <span>${player.ready ? "已准备" : "未准备"} · ${player.hand.length}张</span>
      <span>${player.score}分${lastDiscard ? ` · 弃「${lastDiscard.tile.text}」` : ""}</span>
    </article>
  `;
}

function renderDiscardZone(playerId: string, position: SeatPosition): string {
  const player = state.room.players.find((candidate) => candidate.id === playerId);
  const discards = state.room.discards.filter((discard) => discard.playerId === playerId).slice(-8);
  return `
    <div class="discard-zone discard-${position}" aria-label="${player?.name ?? "玩家"}弃牌区">
      ${discards.length === 0 ? `<span class="discard-empty">弃牌区</span>` : discards.map((discard) => renderDiscard(discard.tile.text)).join("")}
    </div>
  `;
}

function renderDiscard(text: string): string {
  return `<span class="mini-tile">${text}</span>`;
}

function renderTile(id: string, text: string, kind: string): string {
  const selected = state.selectedTileId === id;
  return `
    <button type="button" class="tile ${kind === "wildcard" ? "wildcard" : ""} ${selected ? "selected" : ""}" data-tile-id="${id}" draggable="false">
      <span>${text}</span>
    </button>
  `;
}

function finishPointerDrag(event: PointerEvent): void {
  const drag = state.pointerDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;

  const draggedButton = getTileButton(drag.tileId);
  resetDraggedTile(draggedButton);

  state = { ...state, draggedTileId: null, pointerDrag: null };
  if (!drag.dragging) return;

  suppressNextTileClick = true;
  window.setTimeout(() => {
    suppressNextTileClick = false;
  });
  const targetTileId = getTileIdAtPoint(event.clientX, event.clientY, draggedButton);
  if (!targetTileId || targetTileId === drag.tileId) return;

  reorderHand(drag.tileId, targetTileId);
  render();
}

function getTileButton(tileId: string): HTMLButtonElement | null {
  const tileButtons = app.querySelectorAll<HTMLButtonElement>("[data-tile-id]");
  return [...tileButtons].find((tileButton) => tileButton.dataset.tileId === tileId) ?? null;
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
  tileButton.classList.remove("dragging");
  tileButton.style.transform = "";
  tileButton.style.pointerEvents = "";
}

function phaseLabel(room: RoomState): string {
  if (room.phase === "finished" && room.result?.kind === "win") {
    return `胡牌 ${room.result.phrase}`;
  }
  if (room.phase === "finished" && room.result?.kind === "draw") return "流局";
  if (room.phase === "playing") return "对局中";
  return "等待中";
}

function networkLabel(status: PeerStatus): string {
  if (status === "open") return "已连接";
  if (status === "connecting") return "连接中";
  if (status === "closed") return "已关闭";
  if (status === "error") return "错误";
  return "未连接";
}

function roleLabel(role: SessionRole): string {
  if (role === "host") return "房主";
  if (role === "guest") return "客人";
  return "本地";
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
