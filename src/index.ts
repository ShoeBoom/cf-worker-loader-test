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

import { WorkerEntrypoint } from 'cloudflare:workers';

const FunctionCache = new Map<string, (...args: any[]) => string>();
export class DynamicEntryPoint extends WorkerEntrypoint<
	Env,
	{
		id: string;
		args: any[];
	}
> {
	async get() {
		const func = FunctionCache.get(this.ctx.props.id);
		if (!func) {
			throw new Error(`Function ${this.ctx.props.id} not found`);
		}
		return func(...this.ctx.props.args);
	}
}
const makeFunction = (ctx: ExecutionContext, func: (...args: any[]) => string) => {
	const id = Math.random();
	FunctionCache.set(id.toString(), func);
	return ctx.exports.DynamicEntryPoint({
		props: {
			id: id.toString(),
			args: [],
		},
	});
};

const python = (code: string) => ({
	compatibilityDate: '2025-09-27',
	compatibilityFlags: ['python_workers'],
	allowExperimental: true,
	mainModule: 'child.py',
	modules: {
		'child.py': {
			py: `from workers import Response, WorkerEntrypoint

class Default(WorkerEntrypoint):
    async def evaluate(self, request):
${code
	.split('\n')
	.map((line) => line.padStart(line.length + 8, ' '))
	.join('\n')}
`,
		},
	},
});

const js = (code: string) => ({
	compatibilityDate: '2025-09-27',
	mainModule: 'child.js',
	modules: {
		'child.js': `export default {
  async evaluate(request, env) {
    ${code}
  }
};
`,
	},
});

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const rand = Math.random();
		const url = new URL(request.url);
		const usePython = url.searchParams.get('py') === '1';
		const worker = env.LOADER.get(`code-${Math.random()}`, () => {
			return {
				...(usePython
					? python(`name = await self.env.GREETER.get()\nreturn Response(f"Hello, {name}we!")`)
					: js(`const name = await env.GREETER.get();\nreturn new Response(\`Hello, \${name}!\`);`)),
				globalOutbound: null,
				env: {
					GREETER: makeFunction(ctx, () => {
						return `Alice${rand}...` + FunctionCache.size;
					}),
				},
			};
		});
		// @ts-expect-error TODO: fix this
		return worker.getEntrypoint().evaluate(request);
	},
} satisfies ExportedHandler<Env>;
