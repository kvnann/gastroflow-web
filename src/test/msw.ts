import { endpoints, type EndpointDef, type Me } from '@kvnann/gastroflow-contracts';
import { http, HttpResponse, type JsonBodyType } from 'msw';
import { setupServer } from 'msw/node';

const testApiUrl = 'http://api.test';

/** Absolute URL of an endpoint on the test API. */
export function endpointUrl(endpoint: EndpointDef): string {
  return `${testApiUrl}${endpoint.path}`;
}

export const server = setupServer();

export const testMe: Me = {
  id: '0195f3a0-7b1c-7d2e-8f3a-4b5c6d7e8f90',
  email: 'mia.schneider@example.com',
  firstName: 'Mia',
  lastName: 'Schneider',
  locale: 'de',
  emailVerified: true,
  twoFactorEnabled: false,
  isPlatformAdmin: false,
};

function base64Url(value: string): string {
  return btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** An unsigned JWT-shaped access token whose subject is `userId`; the app only reads `sub`. */
export function accessTokenFor(userId: string): string {
  const header = base64Url(JSON.stringify({ alg: 'none', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({ sub: userId, exp: 1893456000 }));
  return `${header}.${payload}.test`;
}

export function okRefresh(userId: string = testMe.id) {
  return http.post(endpointUrl(endpoints.auth.refresh), () =>
    HttpResponse.json({
      accessToken: accessTokenFor(userId),
      accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
    }),
  );
}

export function failRefresh(status: number) {
  return http.post(endpointUrl(endpoints.auth.refresh), () =>
    HttpResponse.json({ code: 'UNAUTHENTICATED', message: 'Refresh rejected' }, { status }),
  );
}

export function okMe(partial: Partial<Me> = {}) {
  return http.get(endpointUrl(endpoints.me.get), () =>
    HttpResponse.json({ ...testMe, ...partial }),
  );
}

/** Answers an endpoint with an API error body. */
export function failEndpoint(endpoint: EndpointDef, status: number, code: string) {
  const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
  return http[method](endpointUrl(endpoint), () =>
    HttpResponse.json({ code, message: code }, { status }),
  );
}

/** Answers an endpoint with a successful JSON body. */
export function okEndpoint(endpoint: EndpointDef, body: JsonBodyType = {}) {
  const method = endpoint.method.toLowerCase() as 'get' | 'post' | 'patch' | 'put' | 'delete';
  return http[method](endpointUrl(endpoint), () => HttpResponse.json(body));
}

export const testTokens = {
  accessToken: accessTokenFor(testMe.id),
  accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
};
