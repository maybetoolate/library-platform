import { serviceTsupConfig } from '../../build/tsup.js';

export default serviceTsupConfig({ bundle: ['bullmq', 'ioredis'] });
