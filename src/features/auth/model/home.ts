const WAIT_MS = 15_000;

export function scrollHomeToTop() {
  const until = performance.now() + WAIT_MS;
  const check = () => {
    if (window.location.pathname === "/home") window.scrollTo(0, 0);
    else if (performance.now() < until) requestAnimationFrame(check);
  };
  requestAnimationFrame(check);
}
