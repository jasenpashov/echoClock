/**
 * The page the phone serves at "/". Plain HTML + JS, no build step, works in any
 * current browser (http is fine: receiving WebRTC doesn't need a secure context).
 */
export const VIEWER_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>echoClock camera</title>
<style>
  :root { color-scheme: dark; }
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; background: #000; color: #f2f2f2;
    font: 16px/1.4 -apple-system, system-ui, "Segoe UI", Roboto, sans-serif; }
  #login { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; }
  .card { background: #1d1f23; padding: 24px; border-radius: 16px; width: min(92vw, 340px); }
  h1 { font-size: 20px; margin: 0 0 4px; }
  p.hint { color: #9aa0a6; margin: 0 0 16px; font-size: 14px; }
  input { width: 100%; font-size: 28px; letter-spacing: 8px; text-align: center; padding: 10px;
    border-radius: 10px; border: 0; background: #2a2d32; color: #fff; }
  button { font: inherit; border: 0; border-radius: 10px; padding: 10px 14px; background: #2a2d32; color: #fff; cursor: pointer; }
  button.primary { background: #4da3ff; color: #000; font-weight: 600; width: 100%; margin-top: 12px; padding: 12px; }
  .err { color: #ff453a; min-height: 20px; margin-top: 10px; font-size: 14px; }
  #view { position: fixed; inset: 0; display: none; }
  video { width: 100%; height: 100%; object-fit: contain; background: #000; }
  #bar { position: absolute; left: 0; right: 0; bottom: 0; display: flex; gap: 8px; justify-content: center;
    flex-wrap: wrap; padding: 12px; background: linear-gradient(transparent, rgba(0,0,0,.7)); }
  #status { position: absolute; top: 10px; left: 12px; font-size: 13px; color: #9aa0a6;
    background: rgba(0,0,0,.5); padding: 4px 8px; border-radius: 6px; }
  #status.live::before { content: "\\25CF "; color: #ff3b30; }
</style>
</head>
<body>
<div id="login">
  <div class="card">
    <h1>echoClock camera</h1>
    <p class="hint">Enter the PIN shown in the clock's settings.</p>
    <form id="form">
      <input id="pin" inputmode="numeric" autocomplete="off" maxlength="8" placeholder="PIN" autofocus>
      <button class="primary" type="submit">Connect</button>
    </form>
    <div class="err" id="err"></div>
  </div>
</div>
<div id="view">
  <video id="video" autoplay playsinline muted></video>
  <div id="status">Connecting…</div>
  <div id="bar">
    <button id="sound">Sound on</button>
    <button id="flip">Switch camera</button>
    <button id="full">Fullscreen</button>
    <button id="leave">Disconnect</button>
  </div>
</div>
<script>
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var pc = null, session = null, pingTimer = null, facing = 'back';

  function showLogin(msg) {
    stop();
    $('view').style.display = 'none';
    $('login').style.display = 'flex';
    $('err').textContent = msg || '';
  }
  function setStatus(text, live) {
    $('status').textContent = text;
    $('status').className = live ? 'live' : '';
  }
  function post(path, body) {
    return fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body) });
  }
  function waitIce(p) {
    return new Promise(function (resolve) {
      if (p.iceGatheringState === 'complete') return resolve();
      var t = setTimeout(resolve, 2000);
      p.addEventListener('icegatheringstatechange', function () {
        if (p.iceGatheringState === 'complete') { clearTimeout(t); resolve(); }
      });
    });
  }
  function stop() {
    if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    if (session) { try { navigator.sendBeacon('/api/close', JSON.stringify({ session: session })); } catch (e) {} }
    session = null;
    if (pc) { try { pc.close(); } catch (e) {} pc = null; }
  }

  async function connect(pin) {
    stop();
    $('err').textContent = 'Connecting…';
    var p = new RTCPeerConnection();
    pc = p;
    p.addTransceiver('video', { direction: 'recvonly' });
    p.addTransceiver('audio', { direction: 'recvonly' });
    p.ontrack = function (e) {
      var v = $('video');
      if (!v.srcObject) v.srcObject = e.streams[0] || new MediaStream();
      if (!e.streams[0]) v.srcObject.addTrack(e.track);
    };
    p.onconnectionstatechange = function () {
      if (pc !== p) return;
      if (p.connectionState === 'connected') setStatus('Live', true);
      if (p.connectionState === 'failed') showLogin('Connection lost. Try again.');
    };
    try {
      await p.setLocalDescription(await p.createOffer());
      await waitIce(p);
      var res = await post('/api/offer', { pin: pin, sdp: p.localDescription.sdp });
      var data = {};
      try { data = await res.json(); } catch (e) {}
      if (!res.ok) {
        if (res.status === 401) sessionStorage.removeItem('echoclock-pin');
        throw new Error(data.error || ('HTTP ' + res.status));
      }
      if (pc !== p) return;
      session = data.session;
      facing = data.facing || facing;
      sessionStorage.setItem('echoclock-pin', pin);
      await p.setRemoteDescription({ type: 'answer', sdp: data.sdp });
      $('login').style.display = 'none';
      $('view').style.display = 'block';
      $('err').textContent = '';
      setStatus('Connecting…', false);
      pingTimer = setInterval(function () {
        post('/api/ping', { session: session }).then(function (r) {
          if (r.status === 404) showLogin('The clock ended the session.');
        }).catch(function () {});
      }, 4000);
    } catch (e) {
      if (pc === p) showLogin(e.message || String(e));
    }
  }

  $('form').onsubmit = function (e) {
    e.preventDefault();
    var pin = $('pin').value.trim();
    if (pin) connect(pin);
  };
  $('sound').onclick = function () {
    var v = $('video');
    v.muted = !v.muted;
    v.play().catch(function () {});
    this.textContent = v.muted ? 'Sound on' : 'Sound off';
  };
  $('flip').onclick = async function () {
    if (!session) return;
    var next = facing === 'front' ? 'back' : 'front';
    try {
      var r = await post('/api/camera', { session: session, facing: next });
      var d = await r.json();
      if (r.ok) facing = d.facing;
    } catch (e) {}
  };
  $('full').onclick = function () {
    var el = $('view'), v = $('video');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (el.requestFullscreen) el.requestFullscreen();
    else if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
  };
  $('leave').onclick = function () { sessionStorage.removeItem('echoclock-pin'); showLogin(''); };
  window.addEventListener('pagehide', stop);

  var saved = sessionStorage.getItem('echoclock-pin');
  if (saved) connect(saved);
})();
</script>
</body>
</html>
`;
