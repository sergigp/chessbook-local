import { startExternalServices } from './external-services';

/** Runs the external-services stub on its own (for driving the app by hand): `tsx smoke-tests/stubs/serve.ts [port]`. */
const stub = await startExternalServices({ port: Number(process.argv[2] ?? 0) });
console.log(`external services stub on ${stub.url}`);
for (const [name, value] of Object.entries(stub.serviceEnv())) console.log(`${name}=${value}`);
