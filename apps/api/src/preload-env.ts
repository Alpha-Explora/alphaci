import { applyFileEnv } from '#kernel/config/file-env.js';
import { loadEnvFiles } from './load-env.js';

applyFileEnv(process.env);
loadEnvFiles();
