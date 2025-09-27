// Mock MSW for Jest tests
export const rest = {
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
  delete: jest.fn(),
  patch: jest.fn(),
};

export const setupServer = jest.fn(() => ({
  listen: jest.fn(),
  close: jest.fn(),
  use: jest.fn(),
  resetHandlers: jest.fn(),
}));

export default { rest, setupServer };