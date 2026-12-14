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

const DRIFT_THRESHOLD = 1.4;
const DRIFT_CONFIRM_MS = 2200;
const SEEK_COOLDOWN_MS = 10000;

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
  let driftSince: number | undefined;
  let driftDirection = 0;

  return {
    position(sample: PlaybackSample, player: {
      currentTime: number;
      duration: number;
      readyState: number;
      seeking: boolean;
    }, time: number, recovering = false) {
      if (player.seeking || player.readyState < 1) return;

      const {room, roundTrip, receivedAt} = sample;
      const target = playbackTarget(sample, time - receivedAt, player.duration);
      const drift = target - player.currentTime;
      const command = room.version !== version || room.media_key !== mediaKey;
      version = room.version;
      mediaKey = room.media_key;

      if (command || recovering || !room.playing) {
        driftSince = undefined;
        if (Math.abs(drift) > (room.playing ? 0.35 : 0.18)) {
          lastSeek = time;
          return target;
        }
        return;
      }

      // A buffering decoder needs time to recover before we ask it for a new range.
      if (player.readyState < 3 || roundTrip > 750 || time - lastSeek < SEEK_COOLDOWN_MS
        || Math.abs(drift) < DRIFT_THRESHOLD) {
        driftSince = undefined;
        return;
      }

      const direction = Math.sign(drift);
      if (driftSince === undefined || direction !== driftDirection) {
        driftSince = time;
        driftDirection = direction;
      } else if (time - driftSince >= DRIFT_CONFIRM_MS) {
        driftSince = undefined;
        lastSeek = time;
        return target;
      }
    },
  };
}
