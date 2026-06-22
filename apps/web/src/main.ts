import {
  addPlayer,
  applyAction,
  createRoom,
  setReady,
  startRound,
  type RoomState
} from "@text-mahjong/core";
import { ManualPeer, type PeerStatus } from "./webrtc";
import "./styles.css";

type AppState = {
  room: RoomState;
  selectedTileId: string | null;
  phrase: string;
  message: string;
  peerStatus: PeerStatus;
  localSignal: string;
  remoteSignal: string;
};

const appRoot = document.querySelector<HTMLElement>("#app");

if (!appRoot) {
  throw new Error("Missing #app root");
}

const app = appRoot;

let state: AppState = {
  room: createRoom("room-local", "host"),
  selectedTileId: null,
  phrase: "",
  message: "创建房间后，加入一名玩家并准备开局。",
  peerStatus: "idle",
  localSignal: "",
  remoteSignal: ""
};
let peer: ManualPeer | null = null;

render();

function render(): void {
  const currentPlayer = state.room.players.find(
    (player) => player.id === state.room.currentPlayerId
  );
  const activePlayer = currentPlayer ?? state.room.players[0];
  const selectedTile = activePlayer?.hand.find((tile) => tile.id === state.selectedTileId);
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

      <section class="players" aria-label="玩家">
        ${state.room.players.map(renderPlayer).join("")}
      </section>

      <section class="table" aria-label="牌桌">
        <div class="table-meta">
          <span>牌墙 ${state.room.deck.length}</span>
          <span>弃牌 ${state.room.discards.length}</span>
          <span>版本 ${state.room.stateVersion}</span>
        </div>
        <div class="discard-stream">
          ${
            state.room.discards.length === 0
              ? `<span class="empty">等待第一张弃牌</span>`
              : state.room.discards
                  .slice(-14)
                  .map((discard) => `<span class="discard">${discard.tile.text}</span>`)
                  .join("")
          }
        </div>
        <div class="message">${state.message}</div>
      </section>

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
        <button data-action="addGuest" ${state.room.players.length >= 2 ? "disabled" : ""}>加客人</button>
        <button data-action="readyAll" ${state.room.phase !== "lobby" ? "disabled" : ""}>全员准备</button>
        <button data-action="start" ${canStart ? "" : "disabled"}>开局</button>
        <button data-action="draw" ${canDraw ? "" : "disabled"}>摸牌</button>
        <button data-action="discard" ${canDiscard ? "" : "disabled"}>弃牌</button>
      </section>

      <form class="win-form" data-action="submitWin">
        <input name="phrase" value="${escapeHtml(state.phrase)}" placeholder="输入胡牌文字，例如 我爱你" />
        <button ${state.room.phase === "playing" ? "" : "disabled"}>提交胡牌</button>
      </form>

      <section class="network" aria-label="手动联机">
        <div class="network-head">
          <span>WebRTC 手动信令</span>
          <strong>${networkLabel(state.peerStatus)}</strong>
        </div>
        <div class="network-actions">
          <button data-action="createOffer">房主生成</button>
          <button data-action="createAnswer">客人应答</button>
          <button data-action="acceptAnswer">房主导入</button>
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
    state = { ...state, selectedTileId: tileButton.dataset.tileId ?? null };
    render();
    return;
  }

  const actionButton = target.closest<HTMLButtonElement>("[data-action]");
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

async function runAction(action: string): Promise<void> {
  try {
    if (action === "addGuest") {
      state = {
        ...state,
        room: addPlayer(state.room, { id: "guest", name: "Guest" }),
        message: "客人已加入。"
      };
    }
    if (action === "readyAll") {
      let room = state.room;
      for (const player of room.players) {
        room = setReady(room, player.id, true);
      }
      state = { ...state, room, message: "全员已准备。" };
    }
    if (action === "start") {
      state = {
        ...state,
        room: startRound(state.room, Date.now()),
        selectedTileId: null,
        message: "牌局开始，当前玩家先摸牌。"
      };
    }
    if (action === "draw") {
      const playerId = state.room.currentPlayerId;
      if (!playerId) throw new Error("no current player");
      state = {
        ...state,
        room: applyAction(state.room, { type: "draw", playerId }),
        message: "摸牌完成，选择一张牌弃掉或提交胡牌。"
      };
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
  nextPeer.onStatus((peerStatus) => {
    state = { ...state, peerStatus };
    render();
  });
  nextPeer.onMessage((message) => {
    state = { ...state, message: `收到联机消息：${JSON.stringify(message)}` };
    render();
  });
  return nextPeer;
}

function discardSelectedTile(): void {
  const playerId = state.room.currentPlayerId;
  if (!playerId || !state.selectedTileId) throw new Error("请选择要弃掉的牌");

  state = {
    ...state,
    room: applyAction(state.room, {
      type: "discard",
      playerId,
      tileId: state.selectedTileId
    }),
    selectedTileId: null,
    message: "弃牌完成，轮到下一位玩家。"
  };
}

function submitWin(phrase: string): void {
  try {
    const playerId = state.room.currentPlayerId;
    if (!playerId) throw new Error("no current player");
    if (!phrase) throw new Error("请输入胡牌文字");
    const player = state.room.players.find((candidate) => candidate.id === playerId);
    const tileIds = player?.hand.map((tile) => tile.id) ?? [];

    state = {
      ...state,
      room: applyAction(state.room, {
        type: "submitWin",
        playerId,
        phrase,
        tileIds,
        accepted: true
      }),
      phrase: "",
      message: `房主确认「${phrase}」胡牌。`
    };
  } catch (error) {
    state = { ...state, message: error instanceof Error ? error.message : "胡牌失败" };
  }

  render();
}

function renderPlayer(player: RoomState["players"][number]): string {
  const isCurrent = state.room.currentPlayerId === player.id;
  return `
    <article class="player ${isCurrent ? "current" : ""}">
      <strong>${player.name}</strong>
      <span>${player.ready ? "已准备" : "未准备"}</span>
      <span>${player.hand.length} 张</span>
      <span>${player.score} 分</span>
    </article>
  `;
}

function renderTile(id: string, text: string, kind: string): string {
  const selected = state.selectedTileId === id;
  return `
    <button class="tile ${kind === "wildcard" ? "wildcard" : ""} ${selected ? "selected" : ""}" data-tile-id="${id}">
      <span>${text}</span>
    </button>
  `;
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
