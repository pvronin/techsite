import type { UserProfile } from '../../src/shared/types';

export interface Request {
  method: string;
  path: string;
  params: Record<string, string>;
  query: Record<string, string | string[] | undefined>;
  body: any;
  headers: Record<string, string | undefined>;
  socket: { remoteAddress?: string };
  user?: UserProfile;
  get(name: string): string | undefined;
}

export type NextFunction = (err?: unknown) => void;

export interface Response {
  statusCode: number;
  sent: boolean;
  body: unknown;
  isSecure?: boolean;
  headerPairs: Array<[string, string]>;
  status(code: number): Response;
  json(payload: unknown): Response;
  setHeader(name: string, value: string | string[]): void;
}

export type RequestHandler = (req: Request, res: Response, next: NextFunction) => unknown;

interface Layer {
  type: 'middleware' | 'route';
  method?: string;
  pattern?: string;
  segments?: string[];
  handlers: RequestHandler[];
}

function normalizePath(p: string): string {
  if (!p || p === '/') return '/';
  const cleaned = p.replace(/\/+$/, '');
  return cleaned || '/';
}

function compileSegments(pattern: string): string[] {
  const norm = normalizePath(pattern);
  if (norm === '/') return [];
  return norm.slice(1).split('/');
}

function matchSegments(
  patternSegments: string[],
  pathStr: string
): Record<string, string> | null {
  const norm = normalizePath(pathStr);
  const actual = norm === '/' ? [] : norm.slice(1).split('/');
  if (actual.length !== patternSegments.length) return null;

  const params: Record<string, string> = {};
  for (let i = 0; i < patternSegments.length; i++) {
    const pat = patternSegments[i];
    const seg = actual[i];
    if (pat.startsWith(':')) {
      const key = pat.slice(1);
      try {
        params[key] = decodeURIComponent(seg);
      } catch {
        params[key] = seg;
      }
    } else if (pat !== seg) {
      return null;
    }
  }
  return params;
}

export class MiniRouter {
  private layers: Layer[] = [];

  use(...handlers: RequestHandler[]): this {
    this.layers.push({ type: 'middleware', handlers });
    return this;
  }

  get(pattern: string, ...handlers: RequestHandler[]): this {
    return this.addRoute('GET', pattern, handlers);
  }

  post(pattern: string, ...handlers: RequestHandler[]): this {
    return this.addRoute('POST', pattern, handlers);
  }

  put(pattern: string, ...handlers: RequestHandler[]): this {
    return this.addRoute('PUT', pattern, handlers);
  }

  patch(pattern: string, ...handlers: RequestHandler[]): this {
    return this.addRoute('PATCH', pattern, handlers);
  }

  delete(pattern: string, ...handlers: RequestHandler[]): this {
    return this.addRoute('DELETE', pattern, handlers);
  }

  private addRoute(method: string, pattern: string, handlers: RequestHandler[]): this {
    this.layers.push({
      type: 'route',
      method,
      pattern,
      segments: compileSegments(pattern),
      handlers,
    });
    return this;
  }

  async dispatch(req: Request, res: Response): Promise<boolean> {
    const method = req.method.toUpperCase();
    for (const layer of this.layers) {
      if (res.sent) return true;

      if (layer.type === 'middleware') {
        const cont = await runHandlerChain(layer.handlers, req, res);
        if (res.sent) return true;
        if (!cont) return false;
        continue;
      }

      if (layer.method !== method || !layer.segments) continue;
      const params = matchSegments(layer.segments, req.path);
      if (!params) continue;

      req.params = { ...req.params, ...params };
      const cont = await runHandlerChain(layer.handlers, req, res);
      if (res.sent) return true;
      if (!cont) return false;
    }

    return res.sent;
  }
}

export type Router = MiniRouter;

export function Router(): MiniRouter {
  return new MiniRouter();
}

export function createMiniResponse(isSecure = true): Response {
  const res: Response = {
    statusCode: 200,
    sent: false,
    body: undefined,
    isSecure,
    headerPairs: [],
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(payload: unknown) {
      res.body = payload;
      res.sent = true;
      return res;
    },
    setHeader(name: string, value: string | string[]) {
      if (Array.isArray(value)) {
        for (const v of value) {
          res.headerPairs.push([name, v]);
        }
      } else {
        res.headerPairs.push([name, value]);
      }
    },
  };
  return res;
}

export async function runHandlerChain(
  handlers: RequestHandler[],
  req: Request,
  res: Response
): Promise<boolean> {
  for (const handler of handlers) {
    if (res.sent) return false;
    let nextCalled = false;
    let nextErr: unknown = undefined;
    const next: NextFunction = (err?: unknown) => {
      nextCalled = true;
      if (err !== undefined) nextErr = err;
    };
    await Promise.resolve(handler(req, res, next));
    if (nextErr !== undefined) {
      throw nextErr;
    }
    if (res.sent) return false;
    if (!nextCalled) return false;
  }
  return true;
}
