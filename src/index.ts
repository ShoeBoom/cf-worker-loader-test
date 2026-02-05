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
	}
> {
	async get(...args: any[]) {
		const func = FunctionCache.get(this.ctx.props.id);
		if (!func) {
			throw new Error(`Function ${this.ctx.props.id} not found`);
		}
		return func(...args);
	}
}
const withFunctionCleanup = async <T>(
	ctx: ExecutionContext,
	callback: (
		makeFunction: (func: (...args: any[]) => any) => Fetcher<DynamicEntryPoint, never>
	) => T | Promise<T>
) => {
	const createdIds: string[] = [];
	const makeFunction = (func: (...args: any[]) => any) => {
		const id = Math.random().toString();
		FunctionCache.set(id, func);
		createdIds.push(id);
		return ctx.exports.DynamicEntryPoint({
			props: {
				id,
			},
		});
	};

	try {
		return await callback(makeFunction);
	} finally {
		for (const id of createdIds) {
			FunctionCache.delete(id);
		}
	}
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
		const res =  withFunctionCleanup(ctx, async (makeFunction) => {
			const url = new URL(request.url);
			const usePython = url.searchParams.get('py') === '1';
			const worker = env.LOADER.get(`code-${Math.random()}`, () => {
				return {
					...(usePython
						? python(
								`name = await self.env.GREETER.get("python")\nreturn f"Hello, {name}!"`
						  )
						: js(
								`const name = await env.GREETER.get("js");\nreturn \`Hello, \${name}!\`;`
						  )),
					globalOutbound: null,
					env: {
						GREETER: makeFunction((suffix: string) => {
							return `Alice...${suffix}`;
						}),
					},
				};
			});
			await new Promise((resolve) => setTimeout(resolve, 1000))
			// @ts-expect-error TODO: fix this
			return worker.getEntrypoint().evaluate(request);
		});
		// console.log(FunctionCache.size);
		return new Response(await res);
	},
} satisfies ExportedHandler<Env>;
