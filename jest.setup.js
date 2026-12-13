/* eslint-env jest */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('@shopify/react-native-skia', () => {
  const Null = () => null;
  return {
    Skia: {
      RuntimeEffect: { Make: () => ({}) },
      Font: () => null,
      PathBuilder: { Make: () => ({ addRect: () => {}, build: () => ({}) }) },
      XYWHRect: () => ({}),
    },
    Path: Null,
    Rect: Null,
    useFont: () => null,
    BlurMask: Null,
    Canvas: Null,
    Group: Null,
    Mask: Null,
    Paint: Null,
    RuntimeShader: Null,
    Shader: Null,
    Text: Null,
  };
});

jest.mock('@react-native-community/netinfo', () =>
  require('@react-native-community/netinfo/jest/netinfo-mock.js'),
);

jest.mock('react-native-tcp-socket', () => ({
  createServer: jest.fn(() => ({
    on: jest.fn(),
    listen: jest.fn(),
    close: jest.fn(),
  })),
}));

jest.mock('react-native-webrtc', () => ({
  mediaDevices: { getUserMedia: jest.fn() },
  RTCPeerConnection: jest.fn(),
  RTCSessionDescription: jest.fn(),
  MediaStream: jest.fn(),
}));
