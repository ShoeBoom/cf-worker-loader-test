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

type ToolArgs = Record<string, unknown>;
type ToolFn = (args: ToolArgs) => unknown | Promise<unknown>;

class ToolDispatcher extends RpcTarget {
	#tools: Record<string, ToolFn>;

	constructor(tools: Record<string, ToolFn>) {
		super();
		this.#tools = tools;
	}

	async call(name: string, argsJson: string): Promise<string> {
		const tool = this.#tools[name];
		if (!tool) {
			return JSON.stringify({ error: `Tool "${name}" not found` });
		}

		try {
			const args = argsJson ? (JSON.parse(argsJson) as ToolArgs) : {};
			const result = await tool(args);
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
    const tools = new Proxy({}, {
      get: (_, toolName) => async (args) => {
        const responseJson = await dispatcher.call(
          String(toolName),
          JSON.stringify(args ?? {})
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
		const dispatcher = new ToolDispatcher({
			GREETER: async ({ suffix }) => {
				return `Alice...${String(suffix ?? '')}`;
			},
		});

		const worker = env.LOADER.get(`code-${crypto.randomUUID()}`, () => {
			return {
				...js(
					`const name = await tools.GREETER({ suffix: 'js' });\nreturn \`Hello, \${name}!\`;`
				),
				globalOutbound: null,
			};
		});

		const entrypoint = worker.getEntrypoint() as unknown as {
			evaluate(dispatcher: ToolDispatcher): Promise<string>;
		};

		await entrypoint.evaluate(dispatcher);

		return new Response(`${Date.now() - startedAt}ms`);
	},
} satisfies ExportedHandler<Env>;
