import { PermissionsAndroid, Platform } from 'react-native';

/**
 * Asks for camera + microphone. Call it while someone is in front of the phone
 * (app start / settings), not only when HA starts the stream remotely –
 * otherwise the system dialog appears in an empty room.
 * On iOS the system asks on first getUserMedia, so we just return true.
 */
export async function ensureAvPermissions(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  const { CAMERA, RECORD_AUDIO } = PermissionsAndroid.PERMISSIONS;
  const result = await PermissionsAndroid.requestMultiple([
    CAMERA,
    RECORD_AUDIO,
  ]);
  return (
    result[CAMERA] === PermissionsAndroid.RESULTS.GRANTED &&
    result[RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED
  );
}
