export type PlaybackState = {
  media_key: string;
  version: number;
  position: number;
  playing: number;
  updated: number;
};

export type PlaybackSample = {
  room: PlaybackState;
  now: number;
  receivedAt: number;
  roundTrip: number;
};

const SEEK_DRIFT_SECONDS = 1.4;
const RATE_START_SECONDS = 0.6;
const RATE_STOP_SECONDS = 0.25;
const RATE_STEP = 0.04;
const DRIFT_CONFIRM_MS = 2200;
const SEEK_COOLDOWN_MS = 10000;

type PlaybackAdjustment = {position: number | undefined; rate: number};

export function playbackTarget(sample: PlaybackSample, elapsed: number, duration: number) {
  const {room, now, roundTrip} = sample;
  const serverTime = now + Math.min(roundTrip / 2, 400) + Math.max(0, elapsed);
  const position = room.position + (room.playing ? Math.max(0, serverTime - room.updated) / 1000 : 0);
  return Math.min(Math.max(0, position), Number.isFinite(duration) ? duration : Infinity);
}

export function createPlaybackSync() {
  let version: number | undefined;
  let mediaKey: string | undefined;
  let lastSeek = -Infinity;
  let driftSince = 0;
  let driftDirection = 0;
  let largeDriftSince: number | undefined;
  let rateDirection = 0;

  function normalRate(position?: number): PlaybackAdjustment {
    driftDirection = 0;
    largeDriftSince = undefined;
    rateDirection = 0;
    return {position, rate: 1};
  }

  return {
    adjustment(sample: PlaybackSample, player: {
      currentTime: number;
      duration: number;
      readyState: number;
      seeking: boolean;
    }, time: number, recovering = false): PlaybackAdjustment {
      if (player.seeking || player.readyState < 1) return normalRate();

      const {room, roundTrip, receivedAt} = sample;
      const target = playbackTarget(sample, time - receivedAt, player.duration);
      const drift = target - player.currentTime;
      const magnitude = Math.abs(drift);
      const command = room.version !== version || room.media_key !== mediaKey;
      version = room.version;
      mediaKey = room.media_key;

      if (command || recovering || !room.playing) {
        if (magnitude > (room.playing ? 0.35 : 0.18)) {
          lastSeek = time;
          return normalRate(target);
        }
        return normalRate();
      }

      // Let the decoder recover and disregard timing samples from an unstable connection.
      if (player.readyState < 3 || roundTrip > 750) return normalRate();

      const direction = Math.sign(drift);
      const rateThreshold = rateDirection === direction ? RATE_STOP_SECONDS : RATE_START_SECONDS;
      if (magnitude < rateThreshold) return normalRate();
      if (direction !== driftDirection) {
        driftSince = time;
        driftDirection = direction;
        largeDriftSince = undefined;
        rateDirection = 0;
      }

      if (magnitude >= SEEK_DRIFT_SECONDS && time - lastSeek >= SEEK_COOLDOWN_MS) {
        largeDriftSince ??= time;
        if (time - largeDriftSince >= DRIFT_CONFIRM_MS) {
          lastSeek = time;
          return normalRate(target);
        }
      } else {
        largeDriftSince = undefined;
      }

      // Brief timing differences need no adjustment. A sustained lead or lag can
      // converge without interrupting playback or requesting another byte range.
      if (time - driftSince >= DRIFT_CONFIRM_MS) rateDirection = direction;
      return {position: undefined, rate: 1 + RATE_STEP * rateDirection};
    },
  };
}
