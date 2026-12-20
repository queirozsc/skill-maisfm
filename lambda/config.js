'use strict';

const STATION = Object.freeze({
  name: 'Mais FM',
  subtitle: 'Rádio Mais FM São Luís',
  slogan: 'Tá na Mais, tá bom demais!',
  // Stream Shoutcast (audio/mpeg, 128 kbps) usado pelo player de https://mais.fm.br/
  streamUrl: process.env.STREAM_URL || 'https://cc1.streammaximum.com:20044/;',
  // Token fixo: é um stream ao vivo, sempre há uma única "faixa".
  token: 'mais-fm-live',
});

module.exports = { STATION };
