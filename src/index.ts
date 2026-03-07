/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

import { RpcTarget } from 'cloudflare:workers';

type RpcFunction = (...args: unknown[]) => unknown | Promise<unknown>;
type RpcFunctions = Record<string, RpcFunction>;

class FunctionDispatcher extends RpcTarget {
	#functions: RpcFunctions;

	constructor(functions: RpcFunctions) {
		super();
		this.#functions = functions;
	}

	async call(name: string, argsJson: string): Promise<string> {
		const fn = this.#functions[name];
		if (!fn) {
			return JSON.stringify({ error: `Function "${name}" not found` });
		}

		try {
			const parsedArgs = argsJson ? (JSON.parse(argsJson) as unknown) : [];
			const args = Array.isArray(parsedArgs) ? parsedArgs : [parsedArgs];
			const result = await fn(...args);
			return JSON.stringify({ result });
		} catch (error) {
			return JSON.stringify({
				error: error instanceof Error ? error.message : String(error),
			});
		}
	}
}

const js = (code: string) => ({
	compatibilityDate: '2025-09-27',
	mainModule: 'child.js',
	modules: {
		'child.js': `import { WorkerEntrypoint } from 'cloudflare:workers';

export default class ChildEntrypoint extends WorkerEntrypoint {
  async evaluate(dispatcher) {
    const functions = new Proxy({}, {
      get: (_, functionName) => async (...args) => {
        const responseJson = await dispatcher.call(
          String(functionName),
          JSON.stringify(args)
        );
        const response = JSON.parse(responseJson);
        if (response.error) {
          throw new Error(response.error);
        }
        return response.result;
      },
    });

    ${code}
  }
}
`,
	},
});

export default {
	async fetch(_request, env): Promise<Response> {
		const startedAt = Date.now();
		const dispatcher = new FunctionDispatcher({
			GREETER: async (suffix) => {
				return `Alice...${String(suffix ?? '')}`;
			},
		});
		const worker = env.LOADER.get(`code-${crypto.randomUUID()}`, () => {
			return {
				...js(`const name = await functions.GREETER('js');\nreturn \`Hello, \${name}!\`;`),
				globalOutbound: null,
			};
		});

		const entrypoint = worker.getEntrypoint() as unknown as {
			evaluate(dispatcher: FunctionDispatcher): Promise<unknown>;
		};
		const result = await entrypoint.evaluate(dispatcher);

		return new Response(
			JSON.stringify({
				result,
				timeMs: Date.now() - startedAt,
			})
		);
	},
} satisfies ExportedHandler<Env>;
