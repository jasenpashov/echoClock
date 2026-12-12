/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@shopify/react-native-skia', () => {
  const Null = () => null;
  return {
    Skia: { RuntimeEffect: { Make: () => ({}) }, Font: () => null },
    useFont: () => null,
    BlurMask: Null,
    Canvas: Null,
    Group: Null,
    Mask: Null,
    Paint: Null,
    RuntimeShader: Null,
    Text: Null,
  };
});

jest.mock('react-native-webrtc', () => ({
  mediaDevices: { getUserMedia: jest.fn() },
  RTCPeerConnection: jest.fn(),
  RTCSessionDescription: jest.fn(),
  MediaStream: jest.fn(),
}));
