import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlaybackSync,playbackTarget} from '../app/playback-sync.ts';

const makeSample = (room = {}, time = 0, roundTrip = 80) => ({
  room: {media_key: 'movie', version: 1, position: 20, playing: 1, updated: 1000, ...room},
  now: 1000 + time,
  receivedAt: time,
  roundTrip,
});
const player = (currentTime, readyState = 4) => ({currentTime, duration: 120, readyState, seeking: false});

test('repeated subsecond drift leaves the local decoder alone', () => {
  const sync = createPlaybackSync();
  for (let time = 0; time < 30000; time += 900) {
    assert.equal(sync.position(makeSample({}, time), player(19.2 + time / 1000), time), undefined);
  }
});

test('buffering and an unstable connection defer correction until sustained recovery', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  for (let time = 900; time <= 3600; time += 900) {
    assert.equal(sync.position(makeSample({}, time), player(20, 2), time), undefined);
  }
  assert.equal(sync.position(makeSample({}, 4500, 1500), player(22), 4500), undefined);
  assert.equal(sync.position(makeSample({}, 5400), player(22), 5400), undefined);
  assert.ok(sync.position(makeSample({}, 8100), player(24), 8100) > 28);
  assert.equal(sync.position(makeSample({}, 11000), player(24), 11000), undefined);
});

test('room seeks and pauses apply immediately, including near the end', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  assert.equal(sync.position(makeSample({version: 2, position: 115, playing: 0}), player(20), 0), 115);
  assert.equal(playbackTarget(makeSample({position: 119}), 5000, 120), 120);
});
