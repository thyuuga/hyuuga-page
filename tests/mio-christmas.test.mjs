import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { christmasVideoSrc, initChristmasFilm } from '../mio/about/christmas.mjs';

const html = readFileSync(new URL('../mio/about/index.html', import.meta.url), 'utf8');
const assetPath = src => new URL(src, 'https://example.org/mio/about/').pathname;

test('the Christmas film sits between the hero and concept and waits for a click', () => {
  const section = html.match(/<section\b[^>]*\bid="christmas"[^>]*>[\s\S]*?<\/section>/);
  assert(section);
  const hero = html.match(/<section\b[^>]*\bproject-hero\b[^>]*>[\s\S]*?<\/section>/);
  assert(hero && hero.index + hero[0].length <= section.index);
  assert(section.index + section[0].length <= html.indexOf('id="concept"'));
  assert.match(section[0], /<button\b/);

  const video = section[0].match(/<video\b([^>]*)>([\s\S]*?)<\/video>/);
  assert(video);
  const [, attributes, content] = video;
  assert.match(attributes, /\spreload="none"/);
  assert.match(attributes, /\scontrols\b/);
  assert.match(attributes, /\splaysinline\b/);
  assert.doesNotMatch(attributes, /\s(?:autoplay\b|src\s*=|data-src-en\s*=)/);
  assert.doesNotMatch(content, /<source\b/);
  const poster = attributes.match(/\sposter="([^"]+)"/)?.[1];
  assert(poster);
  assert.match(assetPath(poster), /\.webp$/);
  const file = statSync(new URL('..' + assetPath(poster), import.meta.url));
  assert(file.isFile() && file.size > 0, poster);
});

test('each language selects a deployable Christmas film and both fallbacks use English', () => {
  for (const language of ['en', 'zh', 'ja']) {
    const path = assetPath(christmasVideoSrc(language));
    assert.equal(path, '/asset/mio/video/web/Mio_Christmas_' + language.toUpperCase() + '.mp4');
    const file = statSync(new URL('..' + path, import.meta.url));
    assert(file.isFile() && file.size > 0 && file.size <= 25 * 1024 * 1024, path);
  }
  const fallback = html.match(/<noscript>\s*<a href="([^"]+\.mp4)"/);
  assert.equal(assetPath(fallback[1]), christmasVideoSrc('en'));
  assert.equal(christmasVideoSrc('fr'), christmasVideoSrc('en'));
});

test('changing languages stops playback and waits for a new click, including after a failure', t => {
  const root = { lang: 'en' };
  let languageChanged;
  globalThis.document = { documentElement: root };
  globalThis.MutationObserver = class {
    constructor(callback) { languageChanged = callback; }
    observe(target) { assert.equal(target, root); }
  };
  t.after(() => { delete globalThis.document; delete globalThis.MutationObserver; });
  const setLanguage = lang => {
    const oldValue = root.lang;
    root.lang = lang;
    languageChanged([{ oldValue }]);
  };
  const requested = [];
  const video = Object.assign(new EventTarget(), {
    hidden: true, focus() {}, load() { this.error = null; },
    removeAttribute(name) { delete this[name]; },
    async play() { requested.push(this.src); },
  });
  const play = new EventTarget(), error = { hidden: true };
  const elements = { video, '.christmas-play': play, '.christmas-error': error };
  initChristmasFilm({ querySelector: selector => elements[selector] });
  setLanguage('zh');
  assert.equal(video.src, undefined);
  play.dispatchEvent(new Event('click'));
  setLanguage('zh');
  assert.equal(video.hidden, false);
  setLanguage('ja');
  assert.equal(video.src, undefined);
  assert.equal(play.hidden, false);
  assert.deepEqual(requested, [christmasVideoSrc('zh')]);
  play.dispatchEvent(new Event('click'));
  video.error = new Error('offline');
  video.dispatchEvent(new Event('error'));
  assert.equal(error.hidden, false);
  assert.equal(play.hidden, false);
  setLanguage('en');
  assert.equal(error.hidden, true);
  play.dispatchEvent(new Event('click'));
  assert.deepEqual(requested, ['zh', 'ja', 'en'].map(christmasVideoSrc));
});
