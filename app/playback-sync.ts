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

const PLAYING_SEEK_TOLERANCE = 0.35;
const PAUSED_SEEK_TOLERANCE = 0.18;
const RESUME_SEEK_TOLERANCE = 1.25;
const MAX_RESUME_ROUND_TRIP = 750;

export function playbackTarget(sample: PlaybackSample, elapsed: number, duration: number) {
  const {room, now, roundTrip} = sample;
  const serverTime = now + Math.min(roundTrip / 2, 400) + Math.max(0, elapsed);
  const position = room.position + (room.playing ? Math.max(0, serverTime - room.updated) / 1000 : 0);
  return Math.min(Math.max(0, position), Number.isFinite(duration) ? duration : Infinity);
}

export function createPlaybackSync() {
  let version: number | undefined;
  let mediaKey: string | undefined;
  let recoveryPending = false;

  return {
    position(sample: PlaybackSample, player: {
      currentTime: number;
      duration: number;
      readyState: number;
      seeking: boolean;
    }, time: number, recovering = false): number | undefined {
      if (recovering) recoveryPending = true;
      if (player.seeking || player.readyState < 1) return;
      const {room, roundTrip, receivedAt} = sample;
      const newCommand = room.version !== version || room.media_key !== mediaKey;
      if (!newCommand && (!recoveryPending || roundTrip > MAX_RESUME_ROUND_TRIP)) return;

      // Consume the authorization to seek before setting currentTime. A seeked
      // event can run synchronization again while the room version is unchanged.
      version = room.version;
      mediaKey = room.media_key;
      recoveryPending = false;

      const commandTolerance = room.playing ? PLAYING_SEEK_TOLERANCE : PAUSED_SEEK_TOLERANCE;
      const tolerance = newCommand ? commandTolerance : RESUME_SEEK_TOLERANCE;
      const target = playbackTarget(sample, time - receivedAt, player.duration);
      if (Math.abs(target - player.currentTime) > tolerance) return target;
    },
  };
}
