export function christmasVideoSrc(language) {
  const code = language === 'zh' || language === 'ja' ? language.toUpperCase() : 'EN';
  return `/asset/mio/video/web/Mio_Christmas_${code}.mp4`;
}

export function initChristmasFilm(section) {
  const video = section.querySelector('video');
  const play = section.querySelector('.christmas-play');
  const error = section.querySelector('.christmas-error');
  const source = () => christmasVideoSrc(document.documentElement.lang);

  function showCover(failed) {
    const restoreFocus = document.activeElement === video;
    video.removeAttribute('src');
    video.load(); // Cancel pending playback and release the previous language's media.
    video.hidden = true;
    play.hidden = false;
    error.hidden = !failed;
    if (restoreFocus) play.focus({ preventScroll: true });
  }

  play.hidden = false;
  play.addEventListener('click', () => {
    error.hidden = true;
    play.hidden = true;
    video.hidden = false;
    video.src = source();
    video.focus({ preventScroll: true });
    video.play().catch(reason => {
      // Switching languages or pausing during startup can abort play().
      if (reason.name !== 'AbortError' && !video.hidden) showCover(true);
    });
  });
  video.addEventListener('error', () => {
    if (video.error) showCover(true);
  });

  // A new language still needs a click before downloading its film.
  new MutationObserver(([change]) => {
    if (change.oldValue === document.documentElement.lang) return;
    error.hidden = true;
    if (!video.hidden) showCover(false);
  }).observe(document.documentElement, { attributeFilter: ['lang'], attributeOldValue: true });
}

if (typeof document !== 'undefined') initChristmasFilm(document.querySelector('#christmas'));
