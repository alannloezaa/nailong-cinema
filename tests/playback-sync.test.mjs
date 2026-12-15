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

test('repeated timing differences below 600ms leave playback alone', () => {
  const sync = createPlaybackSync();
  sync.adjustment(makeSample(), player(20), 0);
  for (let time = 900; time < 30000; time += 900) {
    assert.deepEqual(sync.adjustment(makeSample({}, time), player(19.6 + time / 1000), time), {position: undefined, rate: 1});
  }
});

test('buffering and an unstable connection defer correction until sustained recovery', () => {
  const sync = createPlaybackSync();
  sync.adjustment(makeSample(), player(20), 0);
  for (let time = 900; time <= 3600; time += 900) {
    assert.deepEqual(sync.adjustment(makeSample({}, time), player(20, 2), time), {position: undefined, rate: 1});
  }
  assert.deepEqual(sync.adjustment(makeSample({}, 4500, 1500), player(22), 4500), {position: undefined, rate: 1});
  assert.deepEqual(sync.adjustment(makeSample({}, 5400), player(22), 5400), {position: undefined, rate: 1});
  assert.ok(sync.adjustment(makeSample({}, 8100), player(24), 8100).position > 28);
  assert.equal(sync.adjustment(makeSample({}, 11000), player(24), 11000).position, undefined);
});

test('room seeks and pauses apply immediately, including near the end', () => {
  const sync = createPlaybackSync();
  sync.adjustment(makeSample(), player(20), 0);
  assert.deepEqual(sync.adjustment(makeSample({version: 2, position: 115, playing: 0}), player(20), 0), {position: 115, rate: 1});
  assert.equal(playbackTarget(makeSample({position: 119}), 5000, 120), 120);
});

test('a fresh playback command aligns positions and resets the rate', () => {
  const sync=createPlaybackSync();
  assert.equal(sync.adjustment(makeSample({playing:0}),player(20),0).position,undefined);
  const command=sync.adjustment(makeSample({version:2},100),player(19.6),100);
  assert.ok(command.position>20);
  assert.equal(command.rate,1);
  assert.deepEqual(sync.adjustment(makeSample({version:2},2500),player(22),2500),{position:undefined,rate:1});
});

test('a sustained one-second lead or lag converges without a seek', () => {
  for (const difference of [-1,1]) {
    const sync = createPlaybackSync();
    const interval = 800;
    let rate = sync.adjustment(makeSample(), player(20.04), 0).rate;
    let local = 20.04 + difference;
    let startedCorrection = false;
    for (let time = interval; time <= 28000; time += interval) {
      local += interval / 1000 * rate;
      const result = sync.adjustment(makeSample({}, time), player(local), time);
      assert.equal(result.position, undefined);
      if (result.rate !== 1) {
        assert.equal(result.rate, difference > 0 ? 0.96 : 1.04);
        startedCorrection = true;
      }
      rate = result.rate;
    }
    assert.ok(startedCorrection);
    assert.equal(rate, 1);
    assert.ok(Math.abs(local - 48.04) <= 0.25);
  }
});

test('active correction resets during buffering, seeking and after a pause', () => {
  for (const interruption of [
    {state:{}, player:player(25, 2)},
    {state:{}, player:{...player(25),seeking:true}},
    {state:{version:2,playing:0,position:24}, player:player(25)},
  ]) {
    const sync=createPlaybackSync();
    sync.adjustment(makeSample(),player(20),0);
    sync.adjustment(makeSample({},800),player(21.84),800);
    assert.equal(sync.adjustment(makeSample({},3200),player(24.24),3200).rate,0.96);
    assert.equal(sync.adjustment(makeSample(interruption.state,4000),interruption.player,4000).rate,1);
  }
});
