import { Buffer } from 'buffer';
import TcpSocket from 'react-native-tcp-socket';
import {
  HttpRequest,
  HttpResponse,
  formatHttpResponse,
  parseHttpRequest,
} from './http';

export type Handler = (
  req: HttpRequest,
  remoteAddress: string,
) => Promise<HttpResponse> | HttpResponse;

const SOCKET_TIMEOUT_MS = 15000;

/** Tiny HTTP server on a raw TCP socket (one request per connection). */
export class HttpServer {
  private server?: ReturnType<typeof TcpSocket.createServer>;

  constructor(private readonly handler: Handler) {}

  start(port: number): Promise<void> {
    return new Promise((resolve, reject) => {
      const server = TcpSocket.createServer(socket => {
        let data = Buffer.alloc(0);
        let done = false;
        const timer = setTimeout(() => socket.destroy(), SOCKET_TIMEOUT_MS);

        const reply = (r: HttpResponse) => {
          if (done) {
            return;
          }
          done = true;
          clearTimeout(timer);
          // end(data) closes only after the write is flushed; write() + end()
          // can close the socket before the response is sent.
          try {
            socket.end(formatHttpResponse(r));
          } catch {
            socket.destroy();
          }
        };

        socket.on('data', chunk => {
          if (done) {
            return;
          }
          const bytes =
            typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
          data = Buffer.concat([data, bytes as Buffer]);
          const parsed = parseHttpRequest(data);
          if (parsed.kind === 'incomplete') {
            return;
          }
          if (parsed.kind === 'error') {
            reply({ status: parsed.status, body: parsed.message });
            return;
          }
          Promise.resolve()
            .then(() =>
              this.handler(parsed.request, socket.remoteAddress ?? ''),
            )
            .then(reply, (e: any) =>
              reply({ status: 500, body: String(e?.message ?? e) }),
            );
        });
        socket.on('error', () => {
          clearTimeout(timer);
        });
        socket.on('close', () => {
          clearTimeout(timer);
          done = true;
        });
      });

      let settled = false;
      server.on('error', (e: any) => {
        if (!settled) {
          settled = true;
          reject(new Error(String(e?.message ?? e)));
        }
      });
      server.listen({ port, host: '0.0.0.0', reuseAddress: true }, () => {
        settled = true;
        this.server = server;
        resolve();
      });
    });
  }

  stop(): void {
    const s = this.server;
    this.server = undefined;
    try {
      s?.close();
    } catch {}
  }
}
