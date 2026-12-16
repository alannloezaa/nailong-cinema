import assert from 'node:assert/strict';
import test from 'node:test';
import {createPlaybackSync,playbackTarget} from '../app/playback-sync.ts';

const makeSample = (room = {}, time = 0, roundTrip = 80) => ({
  room: {media_key: 'movie', version: 1, position: 20, playing: 1, updated: 1000, ...room},
  now: 1000 + time,
  receivedAt: time,
  roundTrip,
});
const player = (currentTime, overrides = {}) => ({
  currentTime, duration: 120, readyState: 4, seeking: false, ...overrides,
});

test('polls leave steady playback alone despite sustained drift', () => {
  for (const offset of [-3, -1, 1, 3]) {
    const sync = createPlaybackSync();
    sync.position(makeSample(), player(20), 0);
    for (let time = 900; time < 30000; time += 900) {
      assert.equal(sync.position(makeSample({}, time), player(20 + time / 1000 + offset), time), undefined);
    }
  }
});

test('a fresh room command waits until the decoder can apply it', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  const command = makeSample({version: 2, position: 68}, 1000);
  assert.equal(sync.position(command, player(20, {readyState: 0}), 1000), undefined);
  assert.equal(sync.position(command, player(20, {seeking: true}), 1100), undefined);
  assert.ok(sync.position(command, player(20, {readyState: 1}), 1200) > 68);
  assert.equal(sync.position(command, player(20), 1300), undefined);
});

test('paused positions apply once even after a seeked event or another poll', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  const pause = {version: 2, position: 115, playing: 0};
  assert.equal(sync.position(makeSample(pause), player(20), 0), 115);
  assert.equal(sync.position(makeSample(pause), player(114.5), 100), undefined);
  assert.equal(sync.position(makeSample(pause, 1000), player(114.5), 1000), undefined);
  assert.equal(sync.position(makeSample({...pause, version: 3, position: 20}, 2000), player(115), 2000), 20);
});

test('a fresh command clamps to the end and a replacement film aligns separately', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  assert.equal(playbackTarget(makeSample({position: 119}), 5000, 120), 120);
  const ending = makeSample({version: 2, position: 119}, 5000);
  assert.equal(sync.position(ending, player(40), 5000), 120);
  assert.equal(sync.position(ending, player(119), 5100), undefined);
  const replacement = makeSample({media_key: 'new-film', version: 2, position: 0, playing: 0});
  assert.equal(sync.position(replacement, player(119), 5200), 0);
});

test('returning to the page can align once after a seek and a slow response finish', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  assert.equal(sync.position(makeSample({}, 5000), player(20, {seeking: true}), 5000, true), undefined);
  assert.equal(sync.position(makeSample({}, 6000, 1500), player(20), 6000), undefined);
  assert.ok(sync.position(makeSample({}, 7000), player(20), 7000) > 27);
  assert.equal(sync.position(makeSample({}, 8000), player(20), 8000), undefined);
});

test('a small difference after returning never causes a belated seek', () => {
  const sync = createPlaybackSync();
  sync.position(makeSample(), player(20), 0);
  assert.equal(sync.position(makeSample({}, 5000), player(24), 5000, true), undefined);
  assert.equal(sync.position(makeSample({}, 6000), player(24), 6000), undefined);
});
