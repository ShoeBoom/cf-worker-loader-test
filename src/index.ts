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
export class DynamicEntryPoint extends WorkerEntrypoint<Env, {
	id: string;
	args: any[];
}> {
	async get() {
		const func = FunctionCache.get(this.ctx.props.id)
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
}

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const rand  = Math.random();

		const worker = env.LOADER.get(`code-${Math.random()}`, () => {
			return {
				compatibilityDate: '2025-09-27',
				mainModule: 'child.js',
				modules: {
					'child.js': `export default {
  async fetch(request, env) {
    const name = await env.GREETER.get();
    return new Response(\`Hello, \${name}!\`);
  }
};
`,
				},
				globalOutbound: null,
				env: {
					GREETER: makeFunction(ctx, () => {
						return `Alice${rand}...` + FunctionCache.size;
					}),
				},
			};
		});
		return worker.getEntrypoint().fetch(request);
	},
} satisfies ExportedHandler<Env>;
