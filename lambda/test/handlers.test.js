'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { handler } = require('../index');
const { STATION } = require('../config');

const baseEnvelope = (request) => ({
  version: '1.0',
  session: { new: true, sessionId: 's', application: { applicationId: 'a' }, user: { userId: 'u' } },
  context: {
    System: {
      application: { applicationId: 'a' },
      user: { userId: 'u' },
      device: { deviceId: 'd', supportedInterfaces: { AudioPlayer: {} } },
    },
  },
  request: { requestId: 'r', timestamp: new Date().toISOString(), locale: 'pt-BR', ...request },
});

const intent = (name) => baseEnvelope({ type: 'IntentRequest', intent: { name, confirmationStatus: 'NONE' } });
const invoke = (envelope) =>
  new Promise((resolve, reject) =>
    handler(envelope, {}, (err, res) => (err ? reject(err) : resolve(res))),
  );
const directive = (res, type) => (res.response.directives || []).find((d) => d.type === type);

test('LaunchRequest toca o stream ao vivo da Mais FM', async () => {
  const res = await invoke(baseEnvelope({ type: 'LaunchRequest' }));
  const play = directive(res, 'AudioPlayer.Play');
  assert.equal(play.playBehavior, 'REPLACE_ALL');
  assert.equal(play.audioItem.stream.url, STATION.streamUrl);
  assert.equal(play.audioItem.stream.token, STATION.token);
  assert.equal(play.audioItem.stream.offsetInMilliseconds, 0);
  assert.match(res.response.outputSpeech.ssml, /Mais FM/);
});

test('o stream usa HTTPS', () => {
  assert.ok(STATION.streamUrl.startsWith('https://'));
});

for (const name of ['PlayRadioIntent', 'AMAZON.ResumeIntent', 'AMAZON.StartOverIntent', 'AMAZON.NavigateHomeIntent']) {
  test(`${name} inicia a reprodução`, async () => {
    const res = await invoke(intent(name));
    assert.ok(directive(res, 'AudioPlayer.Play'));
  });
}

for (const name of ['AMAZON.PauseIntent', 'AMAZON.StopIntent', 'AMAZON.CancelIntent']) {
  test(`${name} para o áudio`, async () => {
    const res = await invoke(intent(name));
    assert.ok(directive(res, 'AudioPlayer.Stop'));
    assert.ok(!directive(res, 'AudioPlayer.Play'));
  });
}

test('HelpIntent explica o uso e mantém a sessão aberta', async () => {
  const res = await invoke(intent('AMAZON.HelpIntent'));
  assert.match(res.response.outputSpeech.ssml, /Mais FM/);
  assert.ok(res.response.reprompt);
});

for (const name of ['AMAZON.NextIntent', 'AMAZON.PreviousIntent', 'AMAZON.LoopOnIntent', 'AMAZON.ShuffleOnIntent', 'AMAZON.FallbackIntent']) {
  test(`${name} responde que não é suportado, sem trocar o áudio`, async () => {
    const res = await invoke(intent(name));
    assert.match(res.response.outputSpeech.ssml, /ao vivo/);
    assert.equal((res.response.directives || []).length, 0);
  });
}

test('AudioPlayer.PlaybackFailed reconecta ao stream', async () => {
  const res = await invoke(
    baseEnvelope({ type: 'AudioPlayer.PlaybackFailed', token: STATION.token, error: { type: 'MEDIA_ERROR_UNKNOWN', message: 'x' } }),
  );
  assert.equal(directive(res, 'AudioPlayer.Play').audioItem.stream.url, STATION.streamUrl);
});

test('AudioPlayer.PlaybackStarted devolve resposta vazia', async () => {
  const res = await invoke(baseEnvelope({ type: 'AudioPlayer.PlaybackStarted', token: STATION.token }));
  assert.equal((res.response.directives || []).length, 0);
});

test('PlaybackController Play/Pause', async () => {
  const play = await invoke(baseEnvelope({ type: 'PlaybackController.PlayCommandIssued' }));
  assert.ok(directive(play, 'AudioPlayer.Play'));
  const pause = await invoke(baseEnvelope({ type: 'PlaybackController.PauseCommandIssued' }));
  assert.ok(directive(pause, 'AudioPlayer.Stop'));
  const next = await invoke(baseEnvelope({ type: 'PlaybackController.NextCommandIssued' }));
  assert.equal((next.response.directives || []).length, 0);
});

test('SessionEndedRequest e System.ExceptionEncountered não quebram', async () => {
  const ended = await invoke(baseEnvelope({ type: 'SessionEndedRequest', reason: 'USER_INITIATED' }));
  assert.ok(ended.response);
  const err = await invoke(baseEnvelope({ type: 'SessionEndedRequest', reason: 'ERROR', error: { type: 'X', message: 'm' } }));
  assert.ok(err.response);
  const exc = await invoke(baseEnvelope({ type: 'System.ExceptionEncountered', error: { type: 'X', message: 'm' }, cause: { requestId: 'q' } }));
  assert.ok(exc.response);
});

test('intent desconhecido cai no ErrorHandler com mensagem amigável', async () => {
  const res = await invoke(intent('IntentQueNaoExiste'));
  assert.match(res.response.outputSpeech.ssml, /Desculpe/);
});
