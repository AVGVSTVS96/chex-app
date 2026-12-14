import type { CallEnding, CallId } from "./calls";
import type {
  AudioStats,
  Levels,
  LiveEvent,
  LiveSnapshot,
  LiveTransport,
  SessionAPI,
  TransportFactory,
} from "./types";
import { DEFAULT_VOICE } from "./voices";
import type { LiveVoice } from "./voices";

const initialSnapshot = (): LiveSnapshot => ({
  status: "idle",
  error: null,
  muted: false,
  elapsedSeconds: 0,
  transcript: [],
  callId: null,
  ending: null,
  interrupted: false,
});

type Caption = Extract<
  LiveEvent,
  { type: "session.input_transcript.delta" | "session.output_transcript.delta" }
>;

type MuteChange = Extract<
  LiveEvent,
  { type: "session.input_audio.muted" | "session.input_audio.unmuted" }
>;

const SILENT: Levels = { input: 0, output: 0 };

const SESSION_CLOSE_MESSAGE =
  "Audio stopped, but the server could not confirm session closure. Check your network before starting another call.";

const CARRIES_ON = new Set(["expired", "connection_lost", "remote_hangup"]);

const RETRY = [0, 1000, 2000, 4000, 8000];

const GIVE_UP = 150_000;

const serverEnding = (reason: string | undefined): CallEnding => {
  if (reason === "expired") {
    return "expired";
  }

  return reason === "connection_lost" ? "dropped" : "chex";
};

export class LiveSession {
  private readonly factory: TransportFactory;
  private readonly api: SessionAPI;
  private snapshot = initialSnapshot();
  private readonly listeners = new Set<() => void>();
  private levels = SILENT;
  private readonly levelListeners = new Set<() => void>();
  private transport: LiveTransport | null = null;
  private sessionId: CallId | null = null;
  private generation = 0;
  private statsTimer?: ReturnType<typeof setInterval>;
  private startupTimer?: ReturnType<typeof setTimeout>;
  private muteTimer?: ReturnType<typeof setTimeout>;
  private startedAt = 0;
  private statsPending: LiveTransport | null = null;
  private serverClosed = false;
  private serverEnding: CallEnding | null = null;
  private muteCommand: { id: string; muted: boolean } | null = null;
  private nextCommand = 0;
  private closing: Promise<void> | null = null;
  private confirmClosed: (() => void) | undefined;
  private reportedDuplex = false;
  private lastSentPackets = 0;
  private appActive = true;
  private shift = 0;
  private lostAt = 0;
  private tries = 0;
  private retryTimer?: ReturnType<typeof setTimeout>;

  constructor(factory: TransportFactory, api: SessionAPI) {
    this.factory = factory;
    this.api = api;
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };
  private update(change: Partial<LiveSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };

    for (const listener of this.listeners) {
      listener();
    }
  }
  getLevels = () => this.levels;
  subscribeLevels = (listener: () => void) => {
    this.levelListeners.add(listener);

    return () => {
      this.levelListeners.delete(listener);
    };
  };
  private hear(change: Partial<Levels>) {
    const levels = { ...this.levels, ...change };

    if (levels.input === this.levels.input && levels.output === this.levels.output) {
      return;
    }

    this.levels = levels;

    for (const listener of this.levelListeners) {
      listener();
    }
  }

  start = async (voice: LiveVoice = DEFAULT_VOICE) => {
    if (this.busy()) {
      return;
    }

    this.generation += 1;
    const { generation } = this;
    this.snapshot = initialSnapshot();
    this.serverClosed = false;
    this.serverEnding = null;
    this.statsPending = null;
    this.shift = 0;
    this.update({ status: "connecting" });
    const isCurrent = () => generation === this.generation;
    let transport: LiveTransport | undefined;

    try {
      transport = await this.connect(generation);

      if (!isCurrent()) {
        transport.close();

        return;
      }

      this.transport = transport;
      const sdp = await transport.offer();

      if (!isCurrent()) {
        return;
      }

      const session = await this.api.create(sdp, voice);

      if (!isCurrent()) {
        try {
          await this.api.close(session.sessionId);
        } catch {
          const message = SESSION_CLOSE_MESSAGE;

          if (this.generation === generation + 1) {
            await this.closing;

            if (this.generation === generation + 1) {
              this.update({ status: "error", error: message });
            } else {
              console.warn("[chex] A cancelled session could not be confirmed closed.");
            }
          } else {
            console.warn("[chex] A cancelled session could not be confirmed closed.");
          }
        }

        return;
      }

      this.sessionId = session.sessionId;
      this.update({ callId: session.sessionId });
      this.startupTimer = setTimeout(() => {
        void this.stop("The voice session did not start. Please try again.");
      }, 25_000);
      await transport.answer(session.sdp);
    } catch (error) {
      if (isCurrent()) {
        await this.stop(
          error instanceof Error ? error.message : "Could not start the conversation.",
        );
      } else {
        transport?.close();
      }
    }
  };

  private async connect(generation: number) {
    const transport: LiveTransport = await this.factory({
      onEvent: (event) => {
        const own = transport === this.transport;

        if (
          (own && generation === this.generation) ||
          (own && event.type === "session.closed" && this.closing)
        ) {
          this.onEvent(event);
        }
      },
      onFailure: (message) => {
        if (transport === this.transport && generation === this.generation && !this.closing) {
          this.lose(message);
        }
      },
    });

    return transport;
  }

  private busy() {
    return (
      this.closing !== null ||
      this.snapshot.status === "connecting" ||
      this.snapshot.status === "connected" ||
      this.snapshot.status === "reconnecting"
    );
  }

  // oxlint-disable-next-line no-comments/no-comments -- a fact the code can't show
  /* Only a hang-up ends a call. A connection that fails, or a session OpenAI ends on its own, has
     the call carry on in a new session chex opens for the same call, with the call so far. */
  private lose(failure: string, reason?: string) {
    const { status } = this.snapshot;

    if (status === "reconnecting") {
      this.retry();

      return;
    }

    if (status !== "connected" || !this.api.carryOn || this.sessionId === null) {
      if (reason !== undefined) {
        this.serverEnding = serverEnding(reason);
      }

      void this.stop(reason === undefined ? failure : undefined);

      return;
    }

    this.refreshElapsed();
    this.lostAt = Date.now();
    this.tries = 0;
    clearInterval(this.statsTimer);
    clearTimeout(this.muteTimer);
    this.muteCommand = null;
    this.statsPending = null;
    this.hear(SILENT);
    this.update({ status: "reconnecting" });
    void this.carryOn();
  }

  private async carryOn() {
    const { generation, sessionId: call } = this;

    const reconnecting = () =>
      generation === this.generation && this.snapshot.status === "reconnecting";

    this.transport?.close();
    this.transport = null;

    if (call === null || !this.api.carryOn) {
      return;
    }

    let transport: LiveTransport | undefined;

    try {
      transport = await this.connect(generation);

      if (!reconnecting()) {
        transport.close();

        return;
      }

      this.transport = transport;
      transport.setMuted(this.snapshot.muted || this.snapshot.interrupted);
      const session = await this.api.carryOn(await transport.offer(), call);

      if (!reconnecting()) {
        return;
      }

      if (session === null) {
        this.serverClosed = true;
        this.serverEnding = "dropped";
        void this.stop();

        return;
      }

      this.startupTimer = setTimeout(() => {
        this.retry();
      }, 25_000);
      await transport.answer(session.sdp);
    } catch {
      if (reconnecting() && transport === this.transport) {
        this.retry();
      }
    }
  }

  private retry() {
    clearTimeout(this.startupTimer);
    clearTimeout(this.retryTimer);

    if (Date.now() - this.lostAt > GIVE_UP) {
      this.serverClosed = true;
      void this.stop("The connection to chex was lost.");

      return;
    }

    const wait = RETRY[Math.min(this.tries, RETRY.length - 1)] ?? 0;
    this.tries += 1;
    this.retryTimer = setTimeout(() => {
      if (this.snapshot.status === "reconnecting") {
        void this.carryOn();
      }
    }, wait);
  }

  private resumed() {
    this.shift = Date.now() - this.startedAt;
    this.update({ status: "connected" });
    this.startStats();
    this.nextCommand += 1;

    if (this.snapshot.muted) {
      this.sendMute(true);
    } else if (this.snapshot.interrupted) {
      this.transport?.send({
        type: "session.input_audio.mute",
        event_id: `interruption-${this.nextCommand}`,
      });
    }
  }

  private onEvent(event: LiveEvent) {
    if (
      event.type !== "session.closed" &&
      this.snapshot.status === "connected" &&
      !this.refreshElapsed()
    ) {
      return;
    }

    switch (event.type) {
      case "session.started": {
        clearTimeout(this.startupTimer);

        if (this.snapshot.status === "reconnecting") {
          this.resumed();
          break;
        }

        if (this.snapshot.status !== "connecting") {
          break;
        }

        this.startedAt = Date.now();
        this.reportedDuplex = false;
        this.lastSentPackets = 0;
        this.update({ status: "connected" });
        this.startStats();
        break;
      }

      case "session.input_transcript.delta":
      case "session.output_transcript.delta": {
        this.caption(event);
        break;
      }

      case "session.input_audio.muted":
      case "session.input_audio.unmuted": {
        this.confirmMute(event);
        break;
      }

      case "session.closed": {
        this.serverClosed = true;
        this.confirmClosed?.();

        if (this.closing) {
          break;
        }

        if (CARRIES_ON.has(event.reason ?? "")) {
          this.lose("The voice session ended.", event.reason);
        } else {
          this.serverEnding = serverEnding(event.reason);
          void this.stop();
        }

        break;
      }

      case "error": {
        console.warn("[chex] The voice service refused a command; the call goes on.", event.error);
        break;
      }
    }
  }

  private caption(event: Caption) {
    if (event.delta === "") {
      return;
    }

    const role = event.type === "session.input_transcript.delta" ? "user" : "assistant";
    const entries = [...this.snapshot.transcript];
    const index = entries.findLastIndex((entry) => entry.role === role);
    const previous = index === -1 ? undefined : entries[index];

    const startMs =
      event.start_ms === undefined
        ? this.snapshot.elapsedSeconds * 1000
        : event.start_ms + this.shift;

    if (previous === undefined || startMs - (previous.endMs ?? previous.startMs) > 2000) {
      entries.push({
        id: `${role}-${startMs}-${entries.length}`,
        role,
        text: event.delta,
        startMs,
        endMs: event.end_ms === undefined ? startMs : event.end_ms + this.shift,
      });

      if ((entries.at(-2)?.startMs ?? startMs) > startMs) {
        entries.sort((a, b) => a.startMs - b.startMs);
      }
    } else {
      entries[index] = {
        ...previous,
        text: previous.text + event.delta,
        endMs: event.end_ms === undefined ? startMs : event.end_ms + this.shift,
      };
    }

    this.update({ transcript: entries });
  }

  private confirmMute(event: MuteChange) {
    const command = this.muteCommand;

    if (
      !command ||
      event.client_event_id !== command.id ||
      (event.type === "session.input_audio.muted") !== command.muted
    ) {
      return;
    }

    clearTimeout(this.muteTimer);
    this.muteCommand = null;

    if (!command.muted && !this.snapshot.muted && !this.snapshot.interrupted) {
      this.transport?.setMuted(false);
    }
  }

  setAppActive = (active: boolean) => {
    this.appActive = active;
    clearInterval(this.statsTimer);

    if (!this.refreshElapsed()) {
      return;
    }

    if (active) {
      this.startStats();
      void this.poll();
    } else {
      this.hear(SILENT);
    }
  };

  private startStats() {
    if (this.appActive && this.snapshot.status === "connected") {
      this.statsTimer = setInterval(() => {
        void this.poll();
      }, 120);
    }
  }

  private refreshElapsed() {
    if (this.snapshot.status !== "connected" && this.snapshot.status !== "reconnecting") {
      return false;
    }

    const elapsedSeconds = Math.max(0, Math.floor((Date.now() - this.startedAt) / 1000));

    if (elapsedSeconds !== this.snapshot.elapsedSeconds) {
      this.update({ elapsedSeconds });
    }

    return true;
  }

  private async poll() {
    const { transport } = this;

    if (!transport || !this.appActive || !this.refreshElapsed()) {
      return;
    }

    if (this.statsPending === transport) {
      return;
    }

    this.statsPending = transport;

    try {
      this.showLevels(transport, await transport.stats());
      // oxlint-disable-next-line no-empty -- a failed stats read only skips this tick's levels; the call goes on
    } catch {}

    if (this.statsPending === transport) {
      this.statsPending = null;
    }
  }

  private showLevels(transport: LiveTransport, stats: AudioStats) {
    if (transport !== this.transport || !this.appActive || !this.refreshElapsed()) {
      return;
    }

    this.hear({
      input: this.snapshot.muted ? 0 : Math.min(1, stats.inputLevel * 5),
      output: Math.min(1, stats.outputLevel * 5),
    });

    if (
      typeof __DEV__ !== "undefined" &&
      __DEV__ &&
      !this.reportedDuplex &&
      !this.snapshot.muted &&
      stats.outputLevel > 0.005 &&
      stats.sentPackets > this.lastSentPackets
    ) {
      console.info(
        "[chex] Duplex transport verified: microphone RTP continues during assistant audio.",
        { sentPackets: stats.sentPackets, receivedPackets: stats.receivedPackets },
      );
      this.reportedDuplex = true;
    }

    this.lastSentPackets = stats.sentPackets;
  }

  interrupt = (began: boolean) => {
    if (this.snapshot.status !== "connected" || !this.transport) {
      return;
    }

    if (began === this.snapshot.interrupted) {
      return;
    }

    if (!this.snapshot.muted) {
      this.transport.setMuted(began);
      this.nextCommand += 1;
      this.transport.send({
        type: began ? "session.input_audio.mute" : "session.input_audio.unmute",
        event_id: `interruption-${this.nextCommand}`,
      });
    }

    this.update({ interrupted: began });
    this.hear({ input: 0 });

    if (this.sessionId) {
      void this.api.mark?.(this.sessionId, began ? "paused" : "resumed").catch(() => {});
    }
  };

  toggleMute = () => {
    if (this.snapshot.status !== "connected" || !this.transport) {
      return;
    }

    if (this.snapshot.interrupted) {
      this.interrupt(false);

      if (!this.snapshot.muted) {
        return;
      }
    }

    const muted = !this.snapshot.muted;

    if (muted) {
      this.transport.setMuted(true);
    }

    this.update({ muted });
    this.hear({ input: 0 });
    this.sendMute(muted);
  };

  // oxlint-disable-next-line no-comments/no-comments -- a fact the code can't show
  /* The microphone stays as he set it until the voice confirms, and an unconfirmed change goes out
     again rather than ending a call that may be fine: a lost connection ends it by its own path. */
  private sendMute(muted: boolean) {
    clearTimeout(this.muteTimer);
    this.nextCommand += 1;
    const id = `mute-${this.nextCommand}`;
    this.muteCommand = { id, muted };
    this.transport?.send({
      type: muted ? "session.input_audio.mute" : "session.input_audio.unmute",
      event_id: id,
    });
    this.muteTimer = setTimeout(() => {
      if (this.muteCommand?.id === id) {
        this.sendMute(muted);
      }
    }, 5000);
  }

  stop = async (reason?: string): Promise<void> => {
    const failure = reason === "" ? undefined : reason;

    if (this.closing) {
      await this.closing;

      return;
    }

    this.refreshElapsed();

    const { status } = this.snapshot;

    if (!this.transport && status !== "connecting" && status !== "reconnecting") {
      if (failure !== undefined) {
        this.update({ status: "error", error: failure });
      }

      return;
    }

    const connected = status === "connected" || status === "reconnecting";
    const failed: CallEnding = connected ? "dropped" : "no-connect";
    const ended = this.serverEnding ?? (connected ? "you" : null);
    const ending = failure === undefined ? ended : failed;

    this.generation += 1;
    clearInterval(this.statsTimer);
    clearTimeout(this.startupTimer);
    clearTimeout(this.retryTimer);
    clearTimeout(this.muteTimer);
    this.muteCommand = null;
    this.statsPending = null;
    const { transport, sessionId: id } = this;
    this.update({ status: "disconnecting" });
    this.hear(SILENT);
    transport?.setMuted(true);
    // oxlint-disable-next-line promise/always-return -- this.closing only marks when the close is over, so it settles with nothing
    this.closing = Promise.resolve().then(async () => {
      let confirmed = this.serverClosed;

      if (transport && !confirmed) {
        // oxlint-disable-next-line promise/avoid-new -- chex's closed event confirms by callback, raced against a timeout
        confirmed = await new Promise<boolean>((resolve) => {
          const timeout = setTimeout(() => {
            this.confirmClosed = undefined;
            resolve(false);
          }, 1500);

          this.confirmClosed = () => {
            clearTimeout(timeout);
            resolve(true);
          };

          if (!transport.send({ type: "session.close", event_id: "close-you-app" })) {
            clearTimeout(timeout);
            resolve(false);
          }
        });
      }

      transport?.close();
      this.transport = null;
      this.sessionId = null;
      let closeError: string | null = null;

      if (!confirmed && id) {
        try {
          await this.api.close(id);
        } catch {
          closeError = SESSION_CLOSE_MESSAGE;
        }
      }

      this.confirmClosed = undefined;
      this.update({
        status: failure !== undefined || closeError !== null ? "error" : "idle",
        error: failure ?? closeError,
        muted: false,
        interrupted: false,
        ending,
      });
      this.closing = null;
    });
    await this.closing;
  };
}
