'use strict';

const Alexa = require('ask-sdk-core');
const { STATION } = require('./config');

const MSG = Object.freeze({
  welcome: `Tocando a ${STATION.name}. ${STATION.slogan}`,
  resume: `Voltando para a ${STATION.name}.`,
  help: `Você pode dizer: Alexa, abrir ${STATION.name}, para ouvir a rádio ao vivo. Para parar, diga: Alexa, pare.`,
  unsupported: 'Isso não é possível numa transmissão ao vivo.',
  goodbye: 'Até logo!',
  error: 'Desculpe, não consegui tocar a rádio agora. Tente novamente em instantes.',
});

const isIntent = (handlerInput, ...names) =>
  Alexa.getRequestType(handlerInput.requestEnvelope) === 'IntentRequest' &&
  names.includes(Alexa.getIntentName(handlerInput.requestEnvelope));

const playStream = (handlerInput, speech) =>
  handlerInput.responseBuilder
    .speak(speech)
    .addAudioPlayerPlayDirective('REPLACE_ALL', STATION.streamUrl, STATION.token, 0, undefined, {
      title: STATION.name,
      subtitle: STATION.subtitle,
    })
    .withShouldEndSession(true)
    .getResponse();

const LaunchRequestHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'LaunchRequest',
  handle: (h) => playStream(h, MSG.welcome),
};

const PlayIntentHandler = {
  canHandle: (h) => isIntent(h, 'PlayRadioIntent'),
  handle: (h) => playStream(h, MSG.welcome),
};

const ResumeIntentHandler = {
  canHandle: (h) => isIntent(h, 'AMAZON.ResumeIntent', 'AMAZON.StartOverIntent', 'AMAZON.NavigateHomeIntent'),
  // Stream ao vivo: retomar = reconectar ao vivo, não há posição para recuperar.
  handle: (h) => playStream(h, MSG.resume),
};

const StopIntentHandler = {
  canHandle: (h) => isIntent(h, 'AMAZON.PauseIntent', 'AMAZON.StopIntent', 'AMAZON.CancelIntent'),
  handle: (h) =>
    h.responseBuilder.addAudioPlayerStopDirective().withShouldEndSession(true).getResponse(),
};

const HelpIntentHandler = {
  canHandle: (h) => isIntent(h, 'AMAZON.HelpIntent'),
  handle: (h) => h.responseBuilder.speak(MSG.help).reprompt(MSG.help).getResponse(),
};

const UnsupportedIntentHandler = {
  canHandle: (h) =>
    isIntent(
      h,
      'AMAZON.NextIntent',
      'AMAZON.PreviousIntent',
      'AMAZON.RepeatIntent',
      'AMAZON.LoopOnIntent',
      'AMAZON.LoopOffIntent',
      'AMAZON.ShuffleOnIntent',
      'AMAZON.ShuffleOffIntent',
      'AMAZON.FallbackIntent',
    ),
  handle: (h) => h.responseBuilder.speak(MSG.unsupported).withShouldEndSession(true).getResponse(),
};

// Eventos AudioPlayer: se o stream falhar, tenta reconectar uma vez por evento.
const PlaybackFailedHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'AudioPlayer.PlaybackFailed',
  handle: (h) => {
    const { error } = h.requestEnvelope.request;
    console.error('AudioPlayer.PlaybackFailed', JSON.stringify(error));
    return h.responseBuilder
      .addAudioPlayerPlayDirective('REPLACE_ALL', STATION.streamUrl, STATION.token, 0, undefined, {
        title: STATION.name,
        subtitle: STATION.subtitle,
      })
      .getResponse();
  },
};

const AudioPlayerEventHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope).startsWith('AudioPlayer.'),
  handle: (h) => h.responseBuilder.getResponse(),
};

const PlaybackControllerHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope).startsWith('PlaybackController.'),
  handle: (h) => {
    const type = Alexa.getRequestType(h.requestEnvelope);
    return type === 'PlaybackController.PlayCommandIssued'
      ? playStream(h, '')
      : type === 'PlaybackController.PauseCommandIssued'
        ? h.responseBuilder.addAudioPlayerStopDirective().getResponse()
        : h.responseBuilder.getResponse();
  },
};

const SessionEndedRequestHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'SessionEndedRequest',
  handle: (h) => {
    const { reason, error } = h.requestEnvelope.request;
    if (reason === 'ERROR') console.error('SessionEnded', JSON.stringify(error));
    return h.responseBuilder.getResponse();
  },
};

const SystemExceptionHandler = {
  canHandle: (h) => Alexa.getRequestType(h.requestEnvelope) === 'System.ExceptionEncountered',
  handle: (h) => {
    console.error('System.ExceptionEncountered', JSON.stringify(h.requestEnvelope.request));
    return h.responseBuilder.getResponse();
  },
};

const ErrorHandler = {
  canHandle: () => true,
  handle: (h, error) => {
    console.error('Unhandled error', error && error.stack ? error.stack : error);
    return h.responseBuilder.speak(MSG.error).withShouldEndSession(true).getResponse();
  },
};

const handlers = [
  LaunchRequestHandler,
  PlayIntentHandler,
  ResumeIntentHandler,
  StopIntentHandler,
  HelpIntentHandler,
  UnsupportedIntentHandler,
  PlaybackFailedHandler,
  AudioPlayerEventHandler,
  PlaybackControllerHandler,
  SessionEndedRequestHandler,
  SystemExceptionHandler,
];

exports.handler = Alexa.SkillBuilders.custom()
  .addRequestHandlers(...handlers)
  .addErrorHandlers(ErrorHandler)
  .withCustomUserAgent('skill-maisfm/1.0.0')
  .lambda();

exports.handlers = handlers;
exports.ErrorHandler = ErrorHandler;
