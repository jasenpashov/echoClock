import { MediaStream, mediaDevices } from 'react-native-webrtc';
import { Facing } from '../settings/types';

/**
 * One shared camera + microphone capture for everybody who streams
 * (the Home Assistant/WHIP publisher and the local viewers). A phone can't
 * open its camera twice, so users acquire/release a reference instead of
 * calling getUserMedia themselves. The capture stops when the last user releases.
 */

let stream: MediaStream | null = null;
let opening: Promise<MediaStream> | null = null;
let refs = 0;
let facing: Facing = 'back';
const listeners = new Set<(f: Facing) => void>();

function constraints(f: Facing) {
  return {
    audio: true,
    video: {
      facingMode: f === 'front' ? 'user' : 'environment',
      width: 1280,
      height: 720,
      frameRate: 15,
    },
  };
}

export async function acquireCamera(want: Facing): Promise<MediaStream> {
  refs++;
  try {
    if (!stream) {
      if (!opening) {
        facing = want;
        opening = mediaDevices.getUserMedia(constraints(want)).finally(() => {
          opening = null;
        });
      }
      const s = await opening;
      if (!stream) {
        stream = s;
      } else if (stream !== s) {
        stopTracks(s);
      }
    }
    if (refs <= 0) {
      // everybody released while the camera was opening
      shutdown();
      throw new Error('stopped');
    }
    if (want !== facing) {
      await setCameraFacing(want);
    }
    return stream!;
  } catch (e) {
    refs = Math.max(0, refs - 1);
    if (refs === 0) {
      shutdown();
    }
    throw e;
  }
}

export function releaseCamera(): void {
  refs = Math.max(0, refs - 1);
  if (refs === 0) {
    shutdown();
  }
}

export function currentFacing(): Facing {
  return facing;
}

export function onFacingChange(cb: (f: Facing) => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

/** Switches the running capture between front and back camera. */
export async function setCameraFacing(want: Facing): Promise<void> {
  if (want === facing) {
    return;
  }
  const track = stream?.getVideoTracks()[0] as any;
  if (track) {
    if (typeof track.applyConstraints === 'function') {
      await track.applyConstraints({
        facingMode: want === 'front' ? 'user' : 'environment',
      });
    } else if (typeof track._switchCamera === 'function') {
      track._switchCamera();
    }
  }
  facing = want;
  listeners.forEach(cb => cb(want));
}

function shutdown() {
  const s = stream;
  stream = null;
  if (s) {
    stopTracks(s);
  }
}

function stopTracks(s: MediaStream) {
  try {
    s.getTracks().forEach(t => t.stop());
    s.release();
  } catch {}
}
