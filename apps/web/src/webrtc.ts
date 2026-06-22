type PeerRole = "host" | "guest";

export type PeerStatus = "idle" | "connecting" | "open" | "closed" | "error";

export type PeerMessageHandler = (message: unknown) => void;
export type PeerStatusHandler = (status: PeerStatus) => void;

export class ManualPeer {
  private connection: RTCPeerConnection;
  private channel: RTCDataChannel | null = null;
  private messageHandler: PeerMessageHandler = () => undefined;
  private statusHandler: PeerStatusHandler = () => undefined;

  constructor(private readonly role: PeerRole) {
    this.connection = new RTCPeerConnection({
      iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
    });
    this.connection.onconnectionstatechange = () => {
      const connectionState = this.connection.connectionState;
      if (connectionState === "connected") this.emitStatus("open");
      if (connectionState === "disconnected" || connectionState === "closed") {
        this.emitStatus("closed");
      }
      if (connectionState === "failed") this.emitStatus("error");
    };

    if (role === "host") {
      this.bindChannel(this.connection.createDataChannel("text-mahjong"));
    } else {
      this.connection.ondatachannel = (event) => this.bindChannel(event.channel);
    }
  }

  onMessage(handler: PeerMessageHandler): void {
    this.messageHandler = handler;
  }

  onStatus(handler: PeerStatusHandler): void {
    this.statusHandler = handler;
  }

  async createOffer(): Promise<string> {
    if (this.role !== "host") throw new Error("only host can create offer");
    this.emitStatus("connecting");
    const offer = await this.connection.createOffer();
    await this.connection.setLocalDescription(offer);
    await waitForIceGathering(this.connection);
    return encodeDescription(this.connection.localDescription);
  }

  async acceptOfferAndCreateAnswer(offerText: string): Promise<string> {
    if (this.role !== "guest") throw new Error("only guest can accept offer");
    this.emitStatus("connecting");
    await this.connection.setRemoteDescription(decodeDescription(offerText));
    const answer = await this.connection.createAnswer();
    await this.connection.setLocalDescription(answer);
    await waitForIceGathering(this.connection);
    return encodeDescription(this.connection.localDescription);
  }

  async acceptAnswer(answerText: string): Promise<void> {
    if (this.role !== "host") throw new Error("only host can accept answer");
    await this.connection.setRemoteDescription(decodeDescription(answerText));
  }

  send(message: unknown): void {
    if (!this.channel || this.channel.readyState !== "open") {
      throw new Error("peer channel is not open");
    }
    this.channel.send(JSON.stringify(message));
  }

  close(): void {
    this.channel?.close();
    this.connection.close();
    this.emitStatus("closed");
  }

  private bindChannel(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => this.emitStatus("open");
    channel.onclose = () => this.emitStatus("closed");
    channel.onerror = () => this.emitStatus("error");
    channel.onmessage = (event) => {
      try {
        this.messageHandler(JSON.parse(String(event.data)));
      } catch {
        this.messageHandler(event.data);
      }
    };
  }

  private emitStatus(status: PeerStatus): void {
    this.statusHandler(status);
  }
}

function encodeDescription(description: RTCSessionDescription | null): string {
  if (!description) throw new Error("missing local description");
  return btoa(unescape(encodeURIComponent(JSON.stringify(description))));
}

function decodeDescription(text: string): RTCSessionDescriptionInit {
  const trimmed = text.trim();
  if (!trimmed) throw new Error("missing signal text");
  return JSON.parse(decodeURIComponent(escape(atob(trimmed)))) as RTCSessionDescriptionInit;
}

function waitForIceGathering(connection: RTCPeerConnection): Promise<void> {
  if (connection.iceGatheringState === "complete") return Promise.resolve();

  return new Promise((resolve) => {
    const timeout = window.setTimeout(done, 1800);
    connection.addEventListener("icegatheringstatechange", done);

    function done(): void {
      if (connection.iceGatheringState !== "complete") return;
      window.clearTimeout(timeout);
      connection.removeEventListener("icegatheringstatechange", done);
      resolve();
    }

    window.setTimeout(() => {
      connection.removeEventListener("icegatheringstatechange", done);
      resolve();
    }, 2000);
  });
}
