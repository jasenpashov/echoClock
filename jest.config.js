module.exports = {
  preset: 'react-native',
  setupFiles: ['<rootDir>/jest.setup.js'],
  moduleNameMapper: { '\\.(ttf|otf)$': '<rootDir>/__mocks__/fileMock.js' },
};
